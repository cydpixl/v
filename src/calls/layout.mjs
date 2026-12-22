// Pure geometry for the call stage. Every tile keeps its video's own shape, so
// nobody's camera is ever stretched or chopped to fill an arbitrary box.
const clampAspect = a => Math.max(.45, Math.min(2.4, a || 16 / 9));

function rowsLayout(aspects, rows, W, H, gap) {
  const width = W, heights = rows.map(row => (width - gap * (row.length - 1)) / row.reduce((n, i) => n + aspects[i], 0));
  const room = H - gap * (rows.length - 1), total = heights.reduce((a, b) => a + b, 0);
  if (room <= 0) return null;
  const scale = Math.min(1, room / total);
  const used = total * scale + gap * (rows.length - 1);
  let y = (H - used) / 2, area = 0, min = Infinity, max = 0;
  const rects = [];
  rows.forEach((row, r) => {
    const h = heights[r] * scale, w = row.reduce((n, i) => n + aspects[i] * h, 0) + gap * (row.length - 1);
    let x = (W - w) / 2;
    for (const i of row) {
      const tw = aspects[i] * h, size = tw * h;
      rects[i] = {x, y, w: tw, h};
      area += size; min = Math.min(min, size); max = Math.max(max, size);
      x += tw + gap;
    }
    y += h + gap;
  });
  return {rects, score: area * (.55 + .45 * min / max)};
}
export function packTiles(shapes, W, H, gap = 8) {
  const aspects = shapes.map(clampAspect), n = aspects.length;
  if (!n || W <= 0 || H <= 0) return [];
  let best = null;
  const consider = rows => {const next = rowsLayout(aspects, rows, W, H, gap); if (next && (!best || next.score > best.score)) best = next;};
  if (n <= 8) for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const rows = [[0]];
    for (let i = 1; i < n; i++) mask >> (i - 1) & 1 ? rows.push([i]) : rows.at(-1).push(i);
    consider(rows);
  } else for (let cols = 1; cols <= n; cols++) {
    const rows = [];
    for (let i = 0; i < n; i += cols) rows.push(Array.from({length: Math.min(cols, n - i)}, (_, k) => i + k));
    consider(rows);
  }
  return best?.rects || [];
}
// One large tile with everyone else in a strip beside or beneath it.
export function focusTiles(shapes, focus, W, H, gap = 8, {fillFocus = false} = {}) {
  const others = shapes.map((_, i) => i).filter(i => i !== focus);
  const place = (rect, i) => {
    if (fillFocus) return rect;
    const a = clampAspect(shapes[i]), w = Math.min(rect.w, rect.h * a), h = w / a;
    return {x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h};
  };
  const out = [];
  if (!others.length) {out[focus] = place({x: 0, y: 0, w: W, h: H}, focus); return out;}
  const side = W / H > 1.25;
  const strip = side ? Math.max(110, Math.min(300, W * .22)) : Math.max(78, Math.min(190, H * .24));
  const main = side ? {x: 0, y: 0, w: W - strip - gap, h: H} : {x: 0, y: 0, w: W, h: H - strip - gap};
  out[focus] = place(main, focus);
  const area = side ? {x: W - strip, y: 0, w: strip, h: H} : {x: 0, y: H - strip, w: W, h: strip};
  packTiles(others.map(i => shapes[i]), area.w, area.h, gap).forEach((r, n) => {out[others[n]] = {x: area.x + r.x, y: area.y + r.y, w: r.w, h: r.h};});
  return out;
}
// Fill the frame when little would be lost; otherwise show the whole picture.
export function shouldFill(video, box, mode = 'smart') {
  if (mode === 'fill') return true;
  if (mode === 'fit') return false;
  return Math.min(video, box) / Math.max(video, box) > .58;
}
export function snapCorner(x, y, w, h, W, H) {return (y + h / 2 < H / 2 ? 't' : 'b') + (x + w / 2 < W / 2 ? 'l' : 'r');}

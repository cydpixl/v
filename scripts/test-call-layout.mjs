import assert from 'node:assert/strict';
import {packTiles, focusTiles, shouldFill} from '../src/calls/layout.mjs';
const inside = (r, W, H) => r.x >= -.5 && r.y >= -.5 && r.x + r.w <= W + .5 && r.y + r.h <= H + .5;
const apart = rects => rects.every((a, i) => rects.every((b, j) => i === j || a.x + a.w <= b.x + .5 || b.x + b.w <= a.x + .5 || a.y + a.h <= b.y + .5 || b.y + b.h <= a.y + .5));
for (const [W, H] of [[1200, 600], [390, 700], [700, 390], [320, 220], [500, 900]]) for (const shapes of [[16 / 9], [16 / 9, 9 / 16], [9 / 16, 9 / 16], [4 / 3, 16 / 9, 9 / 16], Array(6).fill(16 / 9), Array(12).fill(4 / 3)]) {
  const packed = packTiles(shapes, W, H, 8);
  assert.equal(packed.length, shapes.length);
  packed.forEach((r, i) => {assert.ok(inside(r, W, H), JSON.stringify(r)); assert.ok(Math.abs(r.w / r.h - shapes[i]) < .01, 'a tile lost its shape');});
  assert.ok(apart(packed));
  const focus = focusTiles(shapes, 0, W, H, 8);
  assert.ok(focus.every(r => inside(r, W, H)) && apart(focus));
}
// Two landscape cameras sit side by side on a wide stage, stacked on a phone.
const wide = packTiles([16 / 9, 16 / 9], 1400, 500), tall = packTiles([16 / 9, 16 / 9], 390, 700);
assert.equal(wide[0].y, wide[1].y); assert.ok(tall[1].y > tall[0].y);
assert.equal(shouldFill(9 / 16, 390 / 844), true); assert.equal(shouldFill(16 / 9, 390 / 844), false);
console.log('PASS call layout keeps every camera shape and never overlaps.');

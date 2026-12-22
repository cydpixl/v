// Small helpers that update the page in place, so an unrelated change never
// rebuilds (and flickers) images, videos or animations that are already shown.
const last = new WeakMap();
export function setHTML(el, html) {
  if (!el || last.get(el) === html) return false;
  last.set(el, html);
  el.innerHTML = html;
  return true;
}
const template = document.createElement('template');
function build(html) {
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}
// items: [{key, html, slots?: {name: html}}]. A slot is an element with
// data-slot="name"; its live node is carried over while its own html is unchanged.
export function patchList(box, items, {onNew} = {}) {
  const old = new Map([...box.children].map(n => [n.dataset.key, n]));
  let cursor = box.firstElementChild;
  for (const item of items) {
    let node = old.get(item.key);
    if (!node || node._html !== item.html || !sameSlots(node._slots, item.slots)) {
      const next = build(item.html);
      next.dataset.key = item.key;
      next._html = item.html;
      next._slots = item.slots;
      for (const [name, html] of Object.entries(item.slots || {})) {
        const target = next.querySelector(`[data-slot="${name}"]`);
        const live = node && node._slots?.[name] === html && node.querySelector(`[data-slot="${name}"]`);
        if (live) target.replaceWith(live);
        else if (target) target.innerHTML = html;
      }
      if (node) {
        if (cursor === node) cursor = next;
        node.replaceWith(next);
      }
      node = next;
      onNew?.(node);
    }
    old.delete(item.key);
    if (cursor === node) cursor = node.nextElementSibling;
    else box.insertBefore(node, cursor);
  }
  for (const node of old.values()) node.remove();
}
function sameSlots(a, b) {
  const x = Object.entries(a || {}), y = b || {};
  return x.length === Object.keys(y).length && x.every(([k, v]) => y[k] === v);
}
// Call after replacing an element's contents some other way.
export const forgetHTML = el => {if (el) last.delete(el);};

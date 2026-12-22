import {createPad} from '../drawing/pad.js';
import {iconButton, toast} from '../ui/kit.js';

export function create({root, me, send, attach}) {
  const pad = createPad(root, {me, onOp: send, extra: attach ? iconButton('send', 'Send to chat', 'data-send', 18) : ''});
  root.querySelector('[data-send]')?.addEventListener('click', async () => {
    if (pad.empty()) return toast('Draw something first.');
    const blob = await pad.image(); if (blob) attach(new File([blob], 'Whiteboard.png', {type: 'image/png'}));
  });
  return {receive: (from, d) => pad.apply(d, from), snapshot: pad.snapshot, restore: pad.restore, destroy: pad.destroy};
}

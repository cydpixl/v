import {modal, toast, confirmDialog} from '../ui/kit.js';
import {icon} from '../ui/icons.js';
import {createPad} from './pad.js';

const PAPERS = [['#ffffff', 'White'], ['#171a2b', 'Night'], ['#fff1d3', 'Sand'], ['transparent', 'Clear']];
export function openPaper(attach) {
  let sent = false;
  const d = modal('Draw something', `<div class="pad-host"></div><footer class="pad-foot"><div class="pad-papers" role="group" aria-label="Paper">${PAPERS.map(([c, l], i) => `<button type="button" data-paper="${c}" style="--ink:${c}" aria-label="${l} paper" aria-pressed="${!i}" data-tip="${l}"></button>`).join('')}</div><button class="btn ghost" data-save>${icon('download', 17)} Save</button><button class="btn primary" data-attach>${icon('send', 17)} Add to chat</button></footer>`, {wide: true, className: 'pad-dialog', onclose: () => pad.destroy()});
  const $ = q => d.querySelector(q), pad = createPad($('.pad-host'), {onOp: () => {}});
  d.querySelectorAll('[data-paper]').forEach(b => b.onclick = () => {pad.setPaper(b.dataset.paper); d.querySelectorAll('[data-paper]').forEach(x => x.setAttribute('aria-pressed', x === b));});
  async function finish(send) {
    if (pad.empty()) return toast('Draw something first.');
    const blob = await pad.image(); if (!blob) return toast('Couldn’t save this drawing.', {tone: 'error'});
    const file = new File([blob], 'Drawing.png', {type: 'image/png'});
    if (send) {sent = true; d.close(); return attach(file);}
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000); sent = true;
  }
  $('[data-save]').onclick = () => finish(false); $('[data-attach]').onclick = () => finish(true);
  // Don't lose a drawing to a stray click or Escape.
  const guard = async ev => {if (sent || pad.empty()) return; ev?.preventDefault(); if (await confirmDialog('Discard this drawing?', 'It hasn’t been added to the chat.', {confirm: 'Discard', danger: true})) {sent = true; d.close();}};
  d.addEventListener('cancel', guard);
  d.addEventListener('click', ev => {if ((ev.target === d || ev.target.closest('[data-close]')) && !sent && !pad.empty()) {ev.stopImmediatePropagation(); guard();}}, true);
}

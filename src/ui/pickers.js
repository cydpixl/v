import {icon} from './icons.js';
import {escape as e, renderEmoji} from '../util.js';
import {assetURL} from '../config.js';

let data;
const loadData = () => data ||= fetch(assetURL('emoji-data.json')).then(r => r.json());
const CATS = [['recent', 'clock', 'Recently used'], ['people', 'emoji', 'Smileys & people'], ['nature', 'sparkles', 'Nature'], ['foods', 'gif', 'Food & drink'], ['activity', 'play', 'Activities'], ['places', 'monitor', 'Travel & places'], ['objects', 'file', 'Objects'], ['symbols', 'hash', 'Symbols'], ['flags', 'pin', 'Flags']];
const recentKey = 'vela.emoji.recent';
const recents = () => {try {return JSON.parse(localStorage.getItem(recentKey)) || [];} catch {return [];}};
const remember = native => localStorage.setItem(recentKey, JSON.stringify([native, ...recents().filter(x => x !== native)].slice(0, 32)));

let open = null;
export function closePicker() {open?.remove(); open = null;}
document.addEventListener('pointerdown', ev => {if (open && !open.contains(ev.target) && !ev.target.closest('[data-picker-toggle]')) closePicker();}, true);

// Floating picker with Emoji and GIF tabs. onEmoji(native), onGif(item).
export function openPicker(anchor, {tab = 'emoji', onEmoji, onGif, api}) {
  if (open && open.dataset.tab === tab) return closePicker();
  closePicker();
  const el = document.createElement('div');
  el.className = 'picker';
  el.dataset.tab = tab;
  el.innerHTML = `<div class="picker-tabs" role="tablist"><button role="tab" data-tab="emoji">${icon('emoji', 16)}Emoji</button>${onGif ? `<button role="tab" data-tab="gif">${icon('gif', 16)}GIFs</button>` : ''}</div><div class="picker-search">${icon('search', 16)}<input type="search" placeholder="Search" aria-label="Search"></div><div class="picker-body"></div><nav class="picker-cats"></nav>`;
  document.body.append(el);
  open = el;
  const r = anchor.getBoundingClientRect();
  const place = () => {const w = el.offsetWidth, h = el.offsetHeight; el.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px'; el.style.top = Math.max(8, r.top - h - 8) + 'px';};
  const body = el.querySelector('.picker-body'), input = el.querySelector('input'), cats = el.querySelector('.picker-cats');
  let mode = tab, timer, gifReq = 0;
  async function drawEmoji(q = '') {
    const d = await loadData();
    if (mode !== 'emoji') return;
    const term = q.trim().toLowerCase();
    const item = id => d.emojis[id];
    const btn = em => `<button class="emo" data-native="${e(em.skins[0].native)}" title=":${e(em.id)}:">${em.skins[0].native}</button>`;
    if (term) {
      const found = Object.values(d.emojis).filter(x => x.id.includes(term) || x.name.toLowerCase().includes(term) || x.keywords?.some(k => k.includes(term))).slice(0, 160);
      body.innerHTML = found.length ? `<div class="emo-grid">${found.map(btn).join('')}</div>` : '<p class="picker-empty">No emoji found</p>';
      cats.hidden = true;
    } else {
      const rec = recents();
      body.innerHTML = (rec.length ? `<section data-cat="recent"><h4>Recently used</h4><div class="emo-grid">${rec.map(n => `<button class="emo" data-native="${e(n)}">${n}</button>`).join('')}</div></section>` : '') + d.categories.map(c => `<section data-cat="${c.id}"><h4>${e(CATS.find(x => x[0] === c.id)?.[2] || c.id)}</h4><div class="emo-grid">${c.emojis.map(id => item(id)).filter(Boolean).map(btn).join('')}</div></section>`).join('');
      cats.hidden = false;
      cats.innerHTML = CATS.filter(([id]) => id !== 'recent' || rec.length).map(([id, ic, label]) => `<button data-jump="${id}" aria-label="${e(label)}" title="${e(label)}">${icon(ic, 16)}</button>`).join('');
      cats.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => body.querySelector(`[data-cat="${b.dataset.jump}"]`)?.scrollIntoView({block: 'start'}));
    }
    renderEmoji(body);
  }
  async function drawGifs(q = '') {
    const id = ++gifReq;
    cats.hidden = true;
    body.innerHTML = '<div class="gif-grid loading">' + '<span></span>'.repeat(8) + '</div>';
    try {
      const res = await api('/gifs?' + new URLSearchParams(q ? {q} : {}));
      if (id !== gifReq || mode !== 'gif') return;
      body.innerHTML = res.items.length ? `<div class="gif-grid">${res.items.map((g, i) => `<button data-gif="${i}" title="${e(g.name)}"><img src="${e(g.preview || g.url)}" alt="${e(g.name)}" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div><p class="picker-credit">Powered by GIPHY</p>` : '<p class="picker-empty">No GIFs found</p>';
      body.querySelectorAll('[data-gif]').forEach(b => b.onclick = () => {onGif(res.items[+b.dataset.gif]); closePicker();});
    } catch (error) {
      if (id === gifReq) body.innerHTML = `<p class="picker-empty">${e(error.message)}</p>`;
    }
  }
  function setMode(m) {
    mode = m;
    el.dataset.tab = m;
    el.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === m));
    input.value = '';
    input.placeholder = m === 'gif' ? 'Search GIPHY' : 'Search emoji';
    (m === 'gif' ? drawGifs : drawEmoji)();
    input.focus();
  }
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => setMode(b.dataset.tab));
  input.oninput = () => {clearTimeout(timer); timer = setTimeout(() => (mode === 'gif' ? drawGifs : drawEmoji)(input.value), mode === 'gif' ? 350 : 80);};
  body.addEventListener('click', ev => {
    const b = ev.target.closest('[data-native]');
    if (!b) return;
    remember(b.dataset.native);
    onEmoji(b.dataset.native, ev.shiftKey);
    if (!ev.shiftKey) closePicker();
  });
  el.addEventListener('keydown', ev => {if (ev.key === 'Escape') {ev.preventDefault(); ev.stopPropagation(); closePicker(); anchor.focus();}});
  setMode(tab);
  place();
  return el;
}

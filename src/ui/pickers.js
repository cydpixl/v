import {icon} from './icons.js';
import {escape as e, renderEmoji} from '../util.js';
import {assetURL} from '../config.js';

let data;
const loadData = () => data ||= fetch(assetURL('emoji-data.json')).then(r => r.json()).catch(err=>{data=null;throw err;});
const CATS = [['recent', 'clock', 'Recently used'], ['people', 'emoji', 'Smileys & people'], ['nature', 'sparkles', 'Nature'], ['foods', 'gif', 'Food & drink'], ['activity', 'play', 'Activities'], ['places', 'monitor', 'Travel & places'], ['objects', 'file', 'Objects'], ['symbols', 'hash', 'Symbols'], ['flags', 'pin', 'Flags']];
const tones = [['Default','#ffc442'],['Light','#ffdcba'],['Medium-light','#eac395'],['Medium','#bd895e'],['Medium-dark','#936444'],['Dark','#654331']];
function get(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback;}catch{return fallback;}}
function save(k,value){try{localStorage.setItem(k,JSON.stringify(value));}catch{}}

let open = null;
export function closePicker() {open?.teardown?.();open?.remove(); open = null;}
document.addEventListener('pointerdown', ev => {if (open && !open.contains(ev.target) && !ev.target.closest('[data-picker-toggle]')) closePicker();}, true);

// Floating picker with Emoji and GIF tabs. onEmoji(native), onGif(item).
export function openPicker(anchor, {tab = 'emoji', onEmoji, onGif, api, owner='local'}) {
  if (open && open.dataset.tab === tab) return closePicker();
  closePicker();
  const el = document.createElement('div');
  const key='vela.next.emoji.'+owner,recents=()=>{const a=get(key+'.recent',[]);return Array.isArray(a)?a.filter(n=>typeof n==='string'&&n.length<32).slice(0,32):[];};
  const remember=native=>save(key+'.recent',[native,...recents().filter(n=>n!==native)].slice(0,32));
  let tone=Number(get(key+'.tone',0));
  if(!Number.isInteger(tone)||!tones[tone])tone=0;
  el.className = 'picker';
  el.dataset.tab = tab;
  el.innerHTML = `<div class="picker-tabs" role="tablist"><button role="tab" data-tab="emoji">${icon('emoji', 16)}Emoji</button>${onGif ? `<button role="tab" data-tab="gif">${icon('gif', 16)}GIFs</button>` : ''}<div class="v-tone" role="group" aria-label="Skin tone">${tones.map(([label,c],n)=>`<button data-tone="${n}" style="--tone:${c}" title="${label}" aria-label="${label} skin tone" aria-pressed="${tone===n}"></button>`).join('')}</div><span class="v-giphy" hidden>Powered by GIPHY</span></div><div class="picker-search">${icon('search', 16)}<input type="search" placeholder="Search" aria-label="Search"></div><div class="v-moods" hidden>${['Happy','LOL','Hugs','Wow','Love','Oops'].map(m=>`<button data-mood="${m}">${m}</button>`).join('')}</div><div class="picker-body"></div><nav class="picker-cats"></nav>`;
  document.body.append(el);
  open = el;
  const place = () => {
    const viewport=window.visualViewport, top=viewport?.offsetTop||0, height=viewport?.height||innerHeight;
    const r=(anchor.offsetWidth?anchor:document.querySelector('#composer')||anchor).getBoundingClientRect();
    el.style.maxHeight=Math.max(0,height-24)+'px';
    el.style.left=Math.max(8,Math.min(r.right-el.offsetWidth,innerWidth-el.offsetWidth-8))+'px';
    el.style.top=Math.max(8+top,Math.min(r.top,top+height)-el.offsetHeight-8)+'px';
  };
  const events=new AbortController();
  for(const target of [window,window.visualViewport])target?.addEventListener('resize',place,{signal:events.signal});
  window.visualViewport?.addEventListener('scroll',place,{signal:events.signal});
  const body = el.querySelector('.picker-body'), input = el.querySelector('input'), cats = el.querySelector('.picker-cats');
  let mode = tab, timer, gifReq = 0,emojiReq = 0;
  el.teardown=()=>{events.abort();clearTimeout(timer);gifReq++;emojiReq++;};
  const toneBar=el.querySelector('.v-tone'),moods=el.querySelector('.v-moods');
  toneBar.onclick=ev=>{
    const b=ev.target.closest('[data-tone]');if(!b)return;
    tone=+b.dataset.tone;save(key+'.tone',tone);
    for(const btn of toneBar.children)btn.setAttribute('aria-pressed',+btn.dataset.tone===tone);
    drawEmoji(input.value);
  };
  moods.onclick=ev=>{const b=ev.target.closest('[data-mood]');if(b){clearTimeout(timer);input.value=b.dataset.mood;drawGifs(input.value);}};
  async function drawEmoji(q = '') {
    const id=++emojiReq;
    let d;
    try{d=await loadData();} catch {if(id===emojiReq&&mode==='emoji')body.innerHTML='<p class="picker-empty">Emoji are unavailable right now. Reopen to retry.</p>';return;}
    if (id!==emojiReq||mode !== 'emoji') return;
    const term = q.trim().toLowerCase();
    const item = id => d.emojis[id];
    const btn = em => {const native=e((em.skins[tone]||em.skins[0]).native);return `<button class="emo" data-native="${native}" title=":${e(em.id)}:">${native}</button>`;};
    if (term) {
      const found = Object.values(d.emojis).filter(x => x.id.includes(term) || x.name.toLowerCase().includes(term) || x.keywords?.some(k => k.includes(term))).slice(0, 160);
      body.innerHTML = found.length ? `<div class="emo-grid">${found.map(btn).join('')}</div>` : '<p class="picker-empty">No emoji found</p>';
      cats.hidden = true;
    } else {
      const rec = recents();
      body.innerHTML = (rec.length ? `<section data-cat="recent"><h4>Recently used</h4><div class="emo-grid">${rec.map(n => `<button class="emo" data-native="${e(n)}">${e(n)}</button>`).join('')}</div></section>` : '') + d.categories.map(c => `<section data-cat="${c.id}"><h4>${e(CATS.find(x => x[0] === c.id)?.[2] || c.id)}</h4><div class="emo-grid">${c.emojis.map(id => item(id)).filter(Boolean).map(btn).join('')}</div></section>`).join('');
      cats.hidden = false;
      cats.innerHTML = CATS.filter(([id]) => id !== 'recent' || rec.length).map(([id, ic, label]) => `<button data-jump="${id}" aria-label="${e(label)}" title="${e(label)}">${icon(ic, 16)}</button>`).join('');
      cats.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => body.querySelector(`[data-cat="${b.dataset.jump}"]`)?.scrollIntoView({block: 'start'}));
    }
    renderEmoji(body);
  }
  async function drawGifs(q = '',offset=0) {
    const id = ++gifReq;
    cats.hidden = true;
    if(!offset)body.innerHTML = '<div class="gif-grid loading">' + '<span></span>'.repeat(8) + '</div>';
    try {
      const res = await api('/gifs?' + new URLSearchParams({...(q?{q}:{}),offset:String(offset)}));
      if (id !== gifReq || mode !== 'gif') return;
      const page=document.createElement('div');
      page.innerHTML = res.items.length ? `<div class="gif-grid">${res.items.map((g, i) => `<button data-gif="${i}" title="${e(g.name)}"><img src="${e(g.preview || g.url)}" alt="${e(g.name)}" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>` : '<p class="picker-empty">No GIFs found</p>';
      if(!offset)body.replaceChildren();else body.querySelector('[data-more]')?.remove();
      body.append(page);
      if(res.more&&res.nextOffset>offset){
        const more=document.createElement('button');more.className='btn ghost small';more.dataset.more='';more.textContent='More GIFs';
        more.onclick=()=>{more.disabled=true;more.textContent='Loading…';drawGifs(q,res.nextOffset);};body.append(more);
      }
      page.querySelectorAll('[data-gif]').forEach(b => b.onclick = () => {onGif(res.items[+b.dataset.gif]); closePicker();});
    } catch (error) {
      if(id!==gifReq||mode!=='gif')return;
      if(offset){const b=body.querySelector('[data-more]');if(b){b.disabled=false;b.textContent='Retry';}return;}
      body.innerHTML = `<p class="picker-empty">${e(error.message)}</p>`;
    }
  }
  function setMode(m) {
    clearTimeout(timer);gifReq++;emojiReq++;
    mode = m;
    toneBar.hidden=m!=='emoji';moods.hidden=el.querySelector('.v-giphy').hidden=m!=='gif';
    body.scrollTop=0;
    el.dataset.tab = m;
    el.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === m));
    input.value = '';
    input.placeholder = m === 'gif' ? 'Search GIPHY' : 'Search emoji';
    (m === 'gif' ? drawGifs : drawEmoji)();
    if(!matchMedia('(pointer:coarse)').matches)input.focus({preventScroll:true});
  }
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => setMode(b.dataset.tab));
  input.oninput = () => {clearTimeout(timer);gifReq++;emojiReq++; timer = setTimeout(() => (mode === 'gif' ? drawGifs : drawEmoji)(input.value), mode === 'gif' ? 350 : 80);};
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

import {confetti} from '../games/boards.js';
import {escape as e, renderEmoji} from '../util.js';
const FACES = ['🍓', '🐙', '🚀', '🌵', '🎧', '🦊', '🍩', '⚡', '🐳', '🎈', '🍄', '🦄', '🌻', '🍉', '🐝', '🎲', '🧊', '🪐', '🐸', '🍕'];
export function create({root, me, host, players, user, sound, send, solo}) {
  const PAIRS = 12, them = solo ? '' : players.find(p => p !== me), playing = players.includes(me); let st = null, timer = null, last = '';
  root.innerHTML = '<div class="mem"><div class="mem-top"></div><div class="mem-grid"></div></div>';
  const top = root.querySelector('.mem-top'), grid = root.querySelector('.mem-grid');
  grid.innerHTML = Array.from({length: PAIRS * 2}, (_, i) => `<button type="button" data-i="${i}" aria-label="Card ${i + 1}"><span class="mem-back"></span><span class="mem-face"></span></button>`).join('');
  function deal(first) {const f = FACES.slice().sort(() => Math.random() - .5).slice(0, PAIRS); st = {cards: [...f, ...f].sort(() => Math.random() - .5), up: [], won: {}, turn: first, moves: 0, busy: false}; share();}
  // Followers only ever receive the faces that are turned over.
  const pub = () => ({...st, cards: st.cards.map((c, i) => st.up.includes(i) || i in st.won ? c : '')});
  function share() {paint(st); send({st: pub()});}
  function flip(uid, i) {
    if (!st || st.busy || st.turn !== uid || !Number.isInteger(i) || i < 0 || i >= st.cards.length || i in st.won || st.up.includes(i)) return;
    st = {...st, up: [...st.up, i]}; if (st.up.length < 2) return share();
    st.moves++; const [a, b] = st.up;
    if (st.cards[a] === st.cards[b]) {st = {...st, won: {...st.won, [a]: uid, [b]: uid}, up: []}; return share();}
    st.busy = true; share(); timer = setTimeout(() => {st = {...st, up: [], busy: false, turn: solo ? uid : players.find(p => p !== uid) || uid}; share();}, 1000);
  }
  function paint(s) {
    const score = u => Object.values(s.won).filter(x => x === u).length / 2, over = Object.keys(s.won).length === s.cards.length;
    [...grid.children].forEach((b, i) => {const up = s.up.includes(i) || i in s.won; if (up && b._f !== s.cards[i]) {b._f = s.cards[i]; b.lastElementChild.textContent = s.cards[i]; renderEmoji(b.lastElementChild);} b.className = (up ? 'up ' : '') + (i in s.won ? 'won ' + (s.won[i] === me ? 'me' : 'other') : ''); b.disabled = !playing || up || s.busy || s.turn !== me;});
    top.innerHTML = solo ? `<strong>${over ? `Done in ${s.moves} moves` : 'Find all the pairs'}</strong><span>Moves <b>${s.moves}</b></span>` : `<span class="${s.turn === me && !over ? 'turn' : ''}">You <b>${score(me)}</b></span><strong>${over ? score(me) === score(them) ? 'It’s a tie!' : score(me) > score(them) ? 'You won!' : e(user(them).name) + ' won' : s.turn === me ? 'Your turn' : `${e(user(s.turn).name)}’s turn`}</strong><span class="${s.turn === them && !over ? 'turn' : ''}">${e(user(them).name)} <b>${score(them)}</b></span>`;
    if (over) {top.insertAdjacentHTML('beforeend', '<button class="btn primary small">Play again</button>'); top.querySelector('button').onclick = () => host ? deal(solo ? me : players[Math.random() < .5 ? 0 : 1]) : send({again: 1});}
    const key = s.up.length + '|' + Object.keys(s.won).length + '|' + over; if (key !== last) {if (over && last) {const won = solo || score(me) > score(them); sound(won ? 'win' : 'lose'); if (won) confetti(root);} else if (last) sound(+key.split('|')[1] > +last.split('|')[1] ? 'good' : 'tick'); last = key;}
  }
  grid.onclick = ev => {const b = ev.target.closest('[data-i]'); if (b) host ? flip(me, +b.dataset.i) : send({f: +b.dataset.i});};
  if (host) deal(me);
  const take = s => {if (!host && Array.isArray(s?.cards) && s.won && Array.isArray(s.up)) paint(s);};
  return {receive(from, d) {if (host) {if (!players.includes(from)) return; if (d?.again && Object.keys(st.won).length === st.cards.length) deal(from); else flip(from, d?.f);} else if (from === players[0]) take(d?.st);}, snapshot: () => pub(), restore: take, destroy() {clearTimeout(timer);}};
}

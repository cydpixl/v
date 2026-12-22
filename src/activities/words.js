import {confetti} from '../games/boards.js';
import {escape as e} from '../util.js';
const WORDS = 'about above actor adult after again agent agree alarm album alive allow alone angel anger angry ankle apple apron arrow aside award awake bacon badge baker basic beach beard beast begin below bench berry birth black blade blame blank blaze blend bless blind block bloom blush board boast bonus boost booth brain brave bread break brick bride brief bring broad broke brown brush build bunch burst cabin cable camel candy cargo carry catch cause chain chair chalk charm chart chase cheap check cheek cheer chess chest chief child chili china choir chore cider circle civic claim class clean clear clerk click cliff climb clock close cloth cloud clown coach coast color comet comic coral couch count court cover crack craft crane crash cream creek crisp cross crowd crown crush curly curve cycle daily dairy daisy dance delay depth diary diner dizzy doubt dough dozen draft drain drama dream dress drift drink drive eager eagle early earth elbow empty enjoy enter equal event every exact exist extra fable faint fairy faith fancy favor feast fence ferry fever field fight final flame flash fleet float flood floor flour fluid flute focus force forest forum found frame fresh front frost fruit funny ghost giant glass globe glory glove grace grade grain grand grape graph grass great green greet grill group guard guess guest guide habit happy harsh heart heavy hello honey honor horse hotel house human humor hurry ideal image index inner jelly jewel joint joker juice jumbo karma kayak knock known label labor large laser later laugh layer learn lemon level light lilac limit local logic loose lover lower loyal lucky lunar lunch magic major maker mango maple march match maybe mayor medal melon merry metal might minor model money month moral motor mount mouse mouth movie music nacho nerve never night noble noise north novel nurse ocean offer olive onion opera orbit order other outer owner paint panel panic paper party pasta patch pause peace peach pearl pedal penny phone photo piano piece pilot pinch pizza place plain plane plant plate plaza point polar porch pouch power press price pride prime print prize proof proud punch pupil puppy queen quick quiet quilt quite radio raise ranch range rapid reach ready relax reply rider ridge right rival river roast robot rocky rough round route royal rugby ruler salad salsa sauce scale scarf scene scent scoop score scout seven shade shake shape share shark sharp sheep sheet shelf shell shift shine shirt shock shore short shout sight silly since skate skill skirt sleep slice slide slope small smart smell smile smoke snack snake solar solid solve sound south space spare spark speak speed spell spend spice spoon sport spray squad stage stair stamp stand start state steak steam steel stick still stone store storm story stove straw street strip study style sugar sunny super surge swamp sweet swift swing sword table taste teach thank theme thick thing think third three throw tiger title toast today token tooth topic torch total touch tower track trade trail train treat trend trial tribe trick truck truly trunk trust truth tulip twice twist uncle under union until upper urban usual valid value video virus visit vital vivid vocal voice wagon waist watch water weary wheat wheel where white whole windy witch woman world worry worth wound wrist write yacht young youth zebra'.split(' ').filter(w => w.length === 5);
const mark = (guess, word) => {const out = Array(5).fill(0), left = [...word]; [...guess].forEach((c, i) => {if (c === word[i]) {out[i] = 2; left[i] = '';}}); [...guess].forEach((c, i) => {const j = left.indexOf(c); if (!out[i] && j >= 0) {out[i] = 1; left[j] = '';}}); return out;};

export function create({root, me, host, players, user, sound, send, solo, typing}) {
  const them = solo ? '' : players.find(p => p !== me), playing = players.includes(me);
  let word = '', rows = [], typed = '', over = '', wins = {}, theirs = [], round = 0;
  root.innerHTML = `<div class="words"><div class="words-top"></div><div class="words-area"><div class="words-grid"></div>${them ? '<div class="words-them"><small></small><div></div></div>' : ''}</div><div class="words-keys">${['qwertyuiop', 'asdfghjkl', '↵zxcvbnm⌫'].map(r => `<div>${[...r].map(k => `<button type="button" data-k="${k}" class="${/[a-z]/.test(k) ? '' : 'wide'}" aria-label="${k === '↵' ? 'Enter' : k === '⌫' ? 'Delete' : k}">${k === '↵' ? 'Enter' : k}</button>`).join('')}</div>`).join('')}</div></div>`;
  const $ = q => root.querySelector(q), grid = $('.words-grid'); grid.innerHTML = '<i></i>'.repeat(30);
  function deal() {begin(WORDS[Math.floor(Math.random() * WORDS.length)], round + 1); send({n: btoa(word), r: round, w: wins});}
  function begin(w, r) {word = w; round = r; rows = []; typed = ''; over = ''; theirs = []; paint();}
  function press(k) {
    if (over || !word || !playing) return;
    if (k === '⌫') typed = typed.slice(0, -1); else if (k === '↵') return enter(); else if (typed.length < 5) typed += k; paint();
  }
  function enter() {
    if (typed.length < 5) {grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake'); return;}
    const m = mark(typed, word); rows.push({w: typed, m}); typed = ''; send({g: m, r: round}); sound('move');
    if (m.every(x => x === 2)) finish(me); else if (rows.length === 6) {if (!them || theirs.length >= 6) finish('none'); else paint('Out of guesses. Hang on for them…');} paint();
  }
  function finish(who) {if (over) return; over = who; if (who !== 'none') wins[who] = (wins[who] || 0) + 1; sound(who === me ? 'win' : 'lose'); if (who === me) confetti(root); paint();}
  function paint(note) {
    const cells = grid.children, best = {};
    for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {const row = rows[r], x = row ? row.w[c] : r === rows.length && !over ? typed[c] || '' : '', el = cells[r * 5 + c]; if (el.textContent !== x) el.textContent = x; el.className = row ? 's m' + row.m[c] : x ? 'typed' : ''; el.style.setProperty('--n', c);}
    for (const r of rows) [...r.w].forEach((c, i) => best[c] = Math.max(best[c] ?? 0, r.m[i])); root.querySelectorAll('[data-k]').forEach(b => b.dataset.m = best[b.dataset.k] ?? '');
    if (them) {$('.words-them small').textContent = user(them).name; $('.words-them div').innerHTML = Array.from({length: 6}, (_, r) => `<p>${Array.from({length: 5}, (_, c) => `<i class="${theirs[r] ? 'm' + theirs[r][c] : ''}"></i>`).join('')}</p>`).join('');}
    const done = over && (over === me ? 'You got it!' : over === 'none' ? `It was “${word}”` : `${e(user(over).name)} got it first. It was “${word}”`);
    $('.words-top').innerHTML = `${them ? `<span>You <b>${wins[me] || 0}</b></span>` : `<span>Solved <b>${wins[me] || 0}</b></span>`}<strong>${done || note || (word ? them ? 'First to find the word' : 'Find the word in six tries' : 'Getting a word…')}</strong>${over ? '<button class="btn primary small">Next word</button>' : them ? `<span>${e(user(them).name)} <b>${wins[them] || 0}</b></span>` : ''}`;
    $('.words-top button')?.addEventListener('click', () => host ? deal() : send({next: 1}));
  }
  $('.words-keys').addEventListener('click', ev => {const k = ev.target.closest('[data-k]')?.dataset.k; if (k) {press(k); ev.target.blur();}});
  const key = ev => {if (ev.ctrlKey || ev.metaKey || ev.altKey || !typing() || ev.target.matches?.('input,textarea')) return; const k = ev.key === 'Enter' ? '↵' : ev.key === 'Backspace' ? '⌫' : /^[a-z]$/i.test(ev.key) ? ev.key.toLowerCase() : ''; if (!k || k === '↵' && ev.target.matches?.('button:not([data-k])')) return; ev.preventDefault(); press(k);};
  addEventListener('keydown', key); paint(); if (host) deal();
  const load = d => {try {const w = atob(d.n); if (/^[a-z]{5}$/.test(w)) {wins = d.w && typeof d.w === 'object' ? {...d.w} : wins; begin(w, d.r);}} catch {}};
  return {
    receive(from, d) {
      if (!d) return; if (!host && d.n) return load(d); if (host && d.next && over) return deal();
      if (from === them && Array.isArray(d.g) && d.r === round && d.g.length === 5) {theirs.push(d.g.map(x => x === 2 ? 2 : x === 1 ? 1 : 0)); if (d.g.every(x => x === 2)) finish(them); else if (theirs.length >= 6 && rows.length >= 6) finish('none'); paint();}
    },
    snapshot: () => ({n: btoa(word), r: round, w: wins}), restore(d) {if (!host && d?.n && d.r !== round) load(d);}, destroy() {removeEventListener('keydown', key);}
  };
}

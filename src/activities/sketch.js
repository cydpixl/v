import {createPad} from '../drawing/pad.js';
import {confetti} from '../games/boards.js';
import {escape as e} from '../util.js';
const WORDS = 'airplane,alien,anchor,angel,ant,apple,backpack,balloon,banana,bandage,barn,basketball,bat,bathtub,beach,bear,bed,bee,bicycle,bird,birthday cake,boat,book,bow tie,bowling,brain,bread,bridge,broccoli,broom,bubble,bus,butterfly,cactus,camel,camera,campfire,candle,candy,car,carrot,castle,cat,caterpillar,ceiling fan,chair,cheese,cherry,chicken,church,clock,cloud,clown,coconut,coffee,comb,compass,computer,cookie,corn,couch,cow,crab,crayon,crown,cupcake,curtain,dentist,desert,diamond,dice,dinosaur,doctor,dog,dolphin,donut,door,dragon,drum,duck,eagle,ear,earth,egg,elephant,envelope,eye,feather,fire truck,fish,fishing,flag,flamingo,flashlight,flower,football,fork,fox,french fries,frog,ghost,giraffe,glasses,globe,glove,goat,grapes,guitar,hamburger,hammer,hat,headphones,heart,hedgehog,helicopter,honey,horse,hot dog,house,ice cream,igloo,island,jellyfish,juice,kangaroo,key,king,kite,koala,ladder,ladybug,lamp,laptop,lemon,library,light bulb,lighthouse,lightning,lion,lipstick,lobster,lollipop,magnet,mailbox,map,mermaid,microphone,microwave,milk,mirror,monkey,moon,mountain,mouse,mushroom,necklace,nest,ninja,nose,octopus,onion,owl,paint,palm tree,pancake,panda,parachute,parrot,peanut,pear,pencil,penguin,piano,pig,pillow,pineapple,pirate,pizza,plane,planet,popcorn,potato,present,princess,pumpkin,puppy,rabbit,rainbow,refrigerator,robot,rocket,roller coaster,rose,sandcastle,sandwich,santa,saturn,scarecrow,scissors,shark,sheep,shoe,shower,skateboard,skeleton,sleeping,snail,snake,snowman,soap,sock,spaghetti,spider,spoon,squirrel,starfish,strawberry,submarine,sun,sunflower,surfing,sushi,swan,swing,sword,taco,teapot,teeth,telephone,telescope,tent,tiger,toaster,toilet,tomato,toothbrush,tornado,tractor,traffic light,train,treasure,tree,trophy,trumpet,turtle,umbrella,unicorn,vampire,violin,volcano,waffle,watch,waterfall,watermelon,whale,wheel,windmill,wizard,worm,yoga,zebra,zombie'.split(',');
const TIME = 80, plain = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

export function create({root, me, host, players, user, sound, send, sendTo, peers}) {
  root.innerHTML = '<div class="sk"><div class="sk-top"><b class="sk-time"></b><strong class="sk-word"></strong><span class="sk-score"></span></div><div class="sk-pad"></div><div class="sk-cover" hidden></div><div class="sk-foot"><div class="sk-feed" aria-live="polite"></div><form><input maxlength="40" autocomplete="off" autocapitalize="off" placeholder="Type your guess" aria-label="Your guess"><button class="btn primary">Guess</button></form></div></div>';
  const $ = q => root.querySelector(q), cover = $('.sk-cover'), form = $('form'), input = $('input');
  const pad = createPad($('.sk-pad'), {me, tools: ['pen', 'eraser', 'fill', 'line', 'round', 'box'], onOp: d => send({op: d})});
  let st = {phase: 'wait', drawer: '', mask: '', left: 0, round: 0, scores: {}, feed: []}, word = '', choices = [], secret = '', timer = null, until = 0, clock = null, used = new Set(), order = [], got = new Set(), shown = '';
  const crowd = () => [me, ...peers()].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => players.indexOf(b) - players.indexOf(a)), rounds = () => Math.max(6, order.length * 3);
  const name = u => u === me ? 'You' : user(u).name;
  // ----- host -----
  function next() {
    clearTimeout(timer); order = [...order.filter(u => crowd().includes(u)), ...crowd().filter(u => !order.includes(u))];
    if (order.length < 2) {st = {...st, phase: 'wait'}; return share();}
    if (st.round >= rounds()) {st = {...st, phase: 'over', left: 0}; return share();}
    if (used.size > WORDS.length - 10) used.clear();
    const pick = []; while (pick.length < 3) {const w = WORDS[Math.floor(Math.random() * WORDS.length)]; if (!used.has(w) && !pick.includes(w)) pick.push(w);}
    st = {...st, phase: 'pick', round: st.round + 1, drawer: order[st.round % order.length], mask: '', left: 15, feed: [], word: ''};
    secret = ''; got.clear(); pick.forEach(w => used.add(w)); choices = pick; pad.clear(); share();
    if (st.drawer !== me) {sendTo(st.drawer, {choices: pick}); choices = [];} st.options = undefined;
    const offered = pick; timer = setTimeout(() => begin(offered[0]), 15_000); begin.offered = offered; paint();
  }
  function begin(w) {
    if (st.phase !== 'pick' || !begin.offered.includes(w)) return;
    clearTimeout(timer); secret = w; until = Date.now() + TIME * 1000; st = {...st, phase: 'draw', left: TIME, mask: mask(0)};
    if (st.drawer === me) word = w; else sendTo(st.drawer, {word: w});
    share(); tick();
  }
  const mask = n => {const at = [...secret].map((c, i) => /[a-z]/.test(c) ? i : -1).filter(i => i >= 0), open = new Set(at.filter((_, i) => i % 3 === 1).slice(0, n)); return [...secret].map((c, i) => /[a-z]/.test(c) && !open.has(i) ? '_' : c).join('');};
  function tick() {
    clearTimeout(timer); if (st.phase !== 'draw') return; const left = Math.ceil((until - Date.now()) / 1000);
    if (left <= 0) return reveal(); const hints = left < 20 ? 2 : left < 42 ? 1 : 0, m = mask(Math.min(hints, Math.floor(secret.length / 3)));
    if (m !== st.mask || left % 10 === 0) {st = {...st, mask: m, left}; share();} timer = setTimeout(tick, 1000);
  }
  function reveal() {clearTimeout(timer); st = {...st, phase: 'reveal', word: secret, left: 6}; share(); timer = setTimeout(next, 6000);}
  function guess(from, text) {
    if (st.phase !== 'draw' || from === st.drawer || got.has(from)) return; text = String(text).trim().slice(0, 40); if (!text) return;
    if (plain(text) === plain(secret)) {
      got.add(from); const left = Math.max(0, (until - Date.now()) / 1000), scores = {...st.scores}; scores[from] = (scores[from] || 0) + 50 + Math.round(left); scores[st.drawer] = (scores[st.drawer] || 0) + 40;
      st = {...st, scores, left: Math.ceil(left), feed: [...st.feed, {u: from, ok: 1}].slice(-6)}; share(); if (got.size >= order.length - 1) reveal();
    } else {const close = plain(text).length > 3 && plain(secret).includes(plain(text)); st = {...st, left: Math.ceil((until - Date.now()) / 1000), feed: [...st.feed, {u: from, s: text, near: close}].slice(-6)}; share();}
  }
  function share() {paint(); send({st});}
  // ----- everyone -----
  let counting = null;
  function paint() {
    const drawing = st.drawer === me, fresh = st.phase + st.round !== shown; shown = st.phase + st.round;
    if (st.phase !== 'draw' && st.phase !== 'pick' || !drawing) word = st.phase === 'draw' ? word : ''; pad.lock(!(drawing && st.phase === 'draw')); root.classList.toggle('drawing', drawing && st.phase === 'draw');
    counting = Date.now() + st.left * 1000;
    $('.sk-word').textContent = st.phase === 'draw' ? drawing ? 'Draw: ' + word : st.mask.split('').join(' ') : ''; $('.sk-score').innerHTML = Object.keys({...Object.fromEntries((order.length ? order : [...new Set([me, ...peers()])]).map(u => [u, 0])), ...st.scores}).map(u => `<span>${e(name(u))} <b>${st.scores[u] || 0}</b></span>`).join('');
    form.hidden = drawing || st.phase !== 'draw' || st.feed.some(f => f.ok && f.u === me);
    $('.sk-feed').innerHTML = st.feed.map(f => `<span class="${f.ok ? 'ok' : f.near ? 'near' : ''}">${f.ok ? e(f.u === me ? 'You got it!' : name(f.u) + ' got it!') : `<b>${e(name(f.u))}</b> ${e(f.s)}`}</span>`).join('');
    const top = Object.entries(st.scores).sort((a, b) => b[1] - a[1]);
    const show = {wait: '<strong>Sketch & guess</strong><p>Waiting for someone else to join.</p>', pick: drawing ? choices.length ? `<strong>Pick something to draw</strong><div class="sk-choices">${choices.map(c => `<button class="btn" data-w="${e(c)}">${e(c)}</button>`).join('')}</div>` : '<div class="spinner"></div>' : `<strong>${e(name(st.drawer))} is choosing a word</strong><p>Get ready to guess</p>`, reveal: `<p>The word was</p><strong>${e(st.word || '')}</strong>`, over: `<strong>${top[0] && top[0][1] !== top[1]?.[1] ? e(name(top[0][0])) + (top[0][0] === me ? ' win!' : ' wins!') : 'It’s a tie!'}</strong><button class="btn primary" data-again>Play again</button>`}[st.phase];
    cover.hidden = !show; if (cover._h !== show) {cover._h = show; cover.innerHTML = show || '';}
    cover.querySelectorAll('[data-w]').forEach(b => b.onclick = () => {word = b.dataset.w; choices = []; host ? begin(word) : send({pick: word});});
    cover.querySelector('[data-again]')?.addEventListener('click', () => host ? restart() : send({again: 1}));
    if (fresh) {if (st.phase === 'reveal') sound(st.feed.some(f => f.ok) ? 'good' : 'bad'); if (st.phase === 'over' && top[0]?.[0] === me) {sound('win'); confetti(root);} if (st.phase === 'draw' && !form.hidden && matchMedia('(hover: hover)').matches && !document.activeElement?.matches('textarea')) input.focus();}
  }
  function restart() {st = {...st, round: 0, scores: {}, feed: []}; next();}
  form.onsubmit = ev => {ev.preventDefault(); const text = input.value; input.value = ''; host ? guess(me, text) : send({g: text});};
  clock = setInterval(() => {const left = Math.max(0, Math.ceil((counting - Date.now()) / 1000)), t = $('.sk-time'); t.textContent = ['draw', 'pick'].includes(st.phase) ? left : ''; t.classList.toggle('low', st.phase === 'draw' && left <= 10);}, 250);
  if (host) setTimeout(() => {if (root.isConnected || host) next();}, 700); else paint();
  let gone = false;
  return {
    receive(from, d) {
      if (gone || !d) return;
      if (d.op) return void ((!host || from === st.drawer) && pad.apply(d.op, from));
      if (host) {if (typeof d.g === 'string') guess(from, d.g); else if (d.pick && from === st.drawer) begin(d.pick); else if (d.again && st.phase === 'over') restart(); return;}
      if (d.st && Array.isArray(d.st.feed) && d.st.scores) {st = d.st; paint();} else if (Array.isArray(d.choices)) {choices = d.choices.slice(0, 3).map(String); cover._h = ''; paint();} else if (d.word) {word = String(d.word); paint();}
    },
    snapshot: () => ({st, ops: pad.snapshot()}), restore(s) {if (!host && s?.st?.feed) {st = s.st; pad.restore(s.ops); paint();} },
    destroy() {gone = true; clearTimeout(timer); clearInterval(clock); pad.destroy(); st = {...st, phase: 'gone'}; next = () => {};}
  };
}

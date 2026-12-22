import {avatar, escape as e, renderEmoji} from '../util.js';
const PAIRS = [['🌙 Night owl', '🌅 Early bird'], ['🏖️ Beach', '🏔️ Mountains'], ['🐶 Dogs', '🐱 Cats'], ['☕ Coffee', '🍵 Tea'], ['🍕 Pizza', '🍔 Burgers'], ['🎬 Movie night', '🎮 Game night'], ['📞 Call', '💬 Text'], ['🍿 Sweet', '🥨 Salty'], ['🚗 Road trip', '✈️ Fly there'], ['🏠 Stay in', '🎉 Go out'], ['❄️ Winter', '☀️ Summer'], ['📚 Book', '🎧 Podcast'], ['🍳 Cook together', '🥡 Order in'], ['🛏️ Sleep in', '🥞 Big breakfast'], ['🎢 Theme park', '🖼️ Museum'], ['🦸 Fly', '👻 Turn invisible'], ['⏪ Visit the past', '⏩ See the future'], ['🌆 Big city', '🌲 Quiet cabin'], ['🎤 Karaoke', '💃 Dancing'], ['🍦 Ice cream', '🍰 Cake'], ['📸 Take photos', '🧘 Live the moment'], ['🎁 Surprises', '🗓️ Plans'], ['🧦 Socks to bed', '🦶 No socks'], ['🌶️ Spicy', '🧈 Mild'], ['😂 Comedy', '😱 Horror'], ['🏕️ Camping', '🏨 Hotel'], ['🛁 Bath', '🚿 Shower'], ['🎨 Make art', '🎵 Make music'], ['🧠 Read minds', '⏸️ Pause time'], ['🌧️ Rainy day', '🌤️ Sunny day'], ['🥐 Paris', '🍣 Tokyo'], ['🎄 Christmas', '🎃 Halloween'], ['🧩 Puzzles', '🃏 Card games'], ['🚲 Bike', '🛹 Skateboard'], ['🍝 Pasta', '🌮 Tacos'], ['💌 Handwritten letter', '🎙️ Voice message'], ['🐘 Forget nothing', '🕊️ Forgive anything'], ['🌊 Deep sea', '🚀 Outer space'], ['🍫 Chocolate', '🍓 Fruit'], ['🫂 Long hug', '🤝 Hand to hold']];

export function create({root, me, host, players, user, sound, send}) {
  let st = {order: [], i: 0, picks: {}, same: 0, total: 0}, timer = null;
  const them = players.find(p => p && p !== me), playing = players.includes(me);
  root.innerHTML = '<div class="choose"><div class="choose-top"></div><div class="choose-pair"></div><p class="choose-say" role="status"></p></div>';
  const $ = q => root.querySelector(q);
  if (host) {st.order = PAIRS.map((_, i) => i).sort(() => Math.random() - .5); share();}
  function share() {paint(); send({st});}
  function pick(uid, n) {
    if (!players.includes(uid) || ![0, 1].includes(n) || st.picks[uid] !== undefined) return;
    st.picks = {...st.picks, [uid]: n};
    if (players.every(p => st.picks[p] !== undefined)) {const same = st.picks[players[0]] === st.picks[players[1]]; st.total++; if (same) st.same++; timer = setTimeout(() => {st = {...st, i: st.i + 1, picks: {}}; share();}, 2800);}
    share();
  }
  let last = '';
  function paint() {
    const pair = PAIRS[st.order[st.i % (st.order.length || 1)]]; if (!pair) return;
    const both = players.every(p => st.picks[p] !== undefined), mine = st.picks[me], same = both && st.picks[players[0]] === st.picks[players[1]];
    $('.choose-top').innerHTML = `<span>Round ${st.i + 1}</span>${st.total ? `<b>${Math.round(st.same / st.total * 100)}% alike</b><i style="--v:${st.same / st.total}"></i>` : '<b>Pick the one you’d choose</b>'}`;
    const html = pair.map((label, n) => {const [em, ...t] = label.split(' '); return `<button data-n="${n}" class="${mine === n ? 'mine' : ''} ${both && !Object.values(st.picks).includes(n) ? 'out' : ''}" ${playing && mine === undefined ? '' : 'disabled'}><span>${em}</span><strong>${t.join(' ')}</strong><em>${both ? players.filter(p => st.picks[p] === n).map(p => avatar(user(p), 'sm', {presence: false})).join('') : ''}</em></button>`;}).join('<i>or</i>');
    if ($('.choose-pair')._h !== html) {$('.choose-pair')._h = html; $('.choose-pair').innerHTML = html; renderEmoji($('.choose-pair')); root.querySelectorAll('[data-n]').forEach(b => b.onclick = () => host ? pick(me, +b.dataset.n) : (b.classList.add('mine'), send({n: +b.dataset.n})));}
    $('.choose-say').textContent = both ? same ? 'Same! 🎉' : 'Opposites this time' : mine !== undefined ? `Waiting for ${e(user(them).name || 'them')}` : them && st.picks[them] !== undefined ? `${user(them).name} has picked` : '';
    const key = st.i + '|' + both; if (both && key !== last) sound(same ? 'good' : 'move'); last = key;
  }
  return {receive(from, d) {if (host) pick(from, d?.n); else if (from === players[0] && Array.isArray(d?.st?.order)) {st = d.st; paint();}}, snapshot: () => st, restore(s) {if (!host && Array.isArray(s?.order)) {st = s; paint();}}, destroy() {clearTimeout(timer);}};
}

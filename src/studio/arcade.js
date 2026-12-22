import {avatar, escape as e, renderEmoji} from '../util.js';
import {modal, toast, iconButton, confirmDialog} from '../ui/kit.js';
import {icon} from '../ui/icons.js';
import {socketURL} from '../config.js';
import {ACTIVITIES, activity, activityCard} from '../activities/catalog.js';
import {openSolo} from '../activities/index.js';
import {createBoard} from '../games/boards.js';

// The Play screen: start something in a call, play Vela, or play a friend in
// their own time. Matches with friends live on the server, so either can leave.
const validId = id => /^[a-f\d-]{36}$/.test(id);
let openDialog = null;

export function gameNotice(data, context) {
  const game = activity(data.game);
  if (!game || !validId(data.id)) return;
  if (data.type === 'arcade-invite' && context.S.prefs.notify !== false) toast(`${context.user(data.from)?.name || 'A friend'} invited you to ${game.name}`, {timeout: 18_000, action: {label: 'View', run: () => openArcade(context)}});
  openDialog?.dispatchEvent(new Event('vela-rooms'));
}

export function openArcade(context) {
  const {api, S, user, tones, savePrefs, friendId, inCall, startInCall} = context;
  if (openDialog?.open) return openDialog.dispatchEvent(new Event('vela-rooms'));
  const uid = S.user.uid;
  let generation = 0, ws = null, retry, heartbeat, poll, board = null, tries = 0, linked = false;
  const d = openDialog = modal('Play', '<div class="play"></div>', {wide: true, className: 'play-dialog', onclose: () => {stop(); clearInterval(poll); if (openDialog === d) openDialog = null;}});
  const pane = d.querySelector('.play');
  function stop() {generation++; clearTimeout(retry); clearInterval(heartbeat); if (ws) {ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); ws = null;} board = null; linked = false; tries = 0;}
  function heading(text, back) {
    d.querySelector('.modal-head h2').textContent = text; d.querySelector('[data-back]')?.remove();
    if (back) {d.querySelector('.modal-head').insertAdjacentHTML('afterbegin', iconButton('arrowLeft', 'All games', 'data-back', 18)); d.querySelector('[data-back]').onclick = back;}
  }
  function list() {
    stop(); heading('Play');
    const call = inCall(), group = (title, items) => `<h3 class="play-group">${title}</h3><div class="play-grid">${items.map(activityCard).join('')}</div>`;
    pane.innerHTML = '<div data-rooms></div>' + (call ? group('Together, in this call', ACTIVITIES) : group('Play now', ACTIVITIES.filter(a => a.solo)) + group('Only in a call', ACTIVITIES.filter(a => a.call)));
    renderEmoji(pane);
    pane.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
      const a = activity(b.dataset.play);
      if (call) {d.close(); return startInCall(a.id);}
      if (a.call) return toast(`Start a call with a friend, then open Activities to use ${a.name}.`);
      choose(a);
    });
    rooms(); clearInterval(poll); poll = setInterval(() => {if (!document.hidden) rooms();}, 20_000);
  }
  let seq = 0;
  async function rooms() {
    const target = d.querySelector('[data-rooms]'); if (!target || !d.open) return;
    const turn = ++seq;
    let items; try {({items} = await api('/arcade-rooms'));} catch {return;}
    if (!target.isConnected || turn !== seq) return;
    const mine = (items || []).filter(r => activity(r.game)?.board && validId(r.id) && [r.host, r.guest].includes(uid));
    target.innerHTML = mine.length ? '<h3 class="play-group">Your matches</h3>' + mine.map(r => {
      const guest = r.guest === uid, pending = r.invite_status === 'pending', name = (guest ? r.host_name : r.guest_name) || 'Friend';
      return `<div class="match-row">${avatar(user(guest ? r.host : r.guest), 'sm')}<span><strong>${e(activity(r.game).name)}</strong><small>${guest && pending ? `${e(name)} invited you` : `With ${e(name)}${pending ? ' · waiting for them' : ''}`}</small></span><button class="btn small ${guest && pending ? 'primary' : 'ghost'}" data-room="${r.id}">${guest && pending ? 'Accept' : 'Open'}</button>${iconButton('close', guest && pending ? 'Decline' : 'End match', `data-drop="${r.id}"`, 16)}</div>`;
    }).join('') : '';
    target.querySelectorAll('[data-room]').forEach(b => b.onclick = async () => {
      const r = mine.find(r => r.id === b.dataset.room), guest = r.guest === uid; b.disabled = true;
      try {if (guest && r.invite_status === 'pending') await api('/arcade-rooms/' + r.id, {method: 'POST', body: {action: 'accept'}}); if (d.open) match(activity(r.game), r.id, guest ? r.host : r.guest);} catch (error) {b.disabled = false; toast(error.message, {tone: 'error'});}
    });
    target.querySelectorAll('[data-drop]').forEach(b => b.onclick = async () => {
      if (b.getAttribute('aria-label') === 'End match' && !await confirmDialog('End this match?', 'It ends for both of you.', {confirm: 'End match', danger: true})) return;
      b.disabled = true; try {await api('/arcade-rooms/' + b.dataset.drop, {method: 'DELETE'}); rooms();} catch (error) {b.disabled = false; toast(error.message, {tone: 'error'});}
    });
  }
  d.addEventListener('vela-rooms', rooms);
  function solo(a) {d.close(); openSolo(a.id, {S, user, tones, level: S.prefs.botLevel ?? 1, onLevel: n => {S.prefs.botLevel = n; savePrefs();}, back: () => openArcade(context)});}
  function choose(a) {
    if (!a.board) return solo(a);
    stop(); heading(a.name, list);
    const friends = S.friends.filter(f => f.status === 'accepted' && !f.blocked && !f.blockedBy).sort((x, y) => (y.uid === friendId) - (x.uid === friendId));
    pane.innerHTML = `<div class="play-hero" style="--a:${a.a};--b:${a.b}"><span class="play-art">${a.emoji}</span><p>${a.sub}</p><button class="btn" data-solo>${icon('play', 17)} Play against Vela</button></div><h3 class="play-group">Challenge a friend</h3><div class="pick-list">${friends.map(f => `<button class="pick-row" data-invite="${e(f.uid)}">${avatar({...f, status: f.presence}, 'sm')}<span><strong>${e(f.name)}</strong><small>@${e(f.handle)}</small></span><span class="pick-send">Invite</span></button>`).join('') || '<p class="muted">Add a friend to play together.</p>'}</div>`;
    renderEmoji(pane);
    pane.querySelector('[data-solo]').onclick = () => solo(a);
    pane.querySelectorAll('[data-invite]').forEach(b => b.onclick = async () => {
      const at = generation; pane.querySelectorAll('[data-invite]').forEach(x => x.disabled = true);
      try {
        const room = await api('/arcade-rooms', {method: 'POST', body: {game: a.id, guest: b.dataset.invite, invitation: true}});
        if (!validId(room?.id)) throw Error('The invitation could not be sent.');
        if (d.open && at === generation) match(a, room.id, b.dataset.invite);
      } catch (error) {toast(error.message, {tone: 'error'}); pane.querySelectorAll('[data-invite]').forEach(x => x.disabled = false);}
    });
  }
  function match(a, room, rival) {
    stop(); heading(a.name, list);
    pane.innerHTML = `<div class="activity-body solo ${a.id}"></div>`;
    board = createBoard(pane.firstElementChild, {me: uid, person: user, sound: tones, play(action) {if (linked && ws?.readyState === 1) ws.send(JSON.stringify(action)); else board.say('Reconnecting…');}});
    board.say('Joining…'); void rival;
    connect(a, room, generation);
  }
  async function connect(a, room, stamp) {
    if (!d.open || generation !== stamp) return;
    try {
      const {ticket} = await api('/arcade-rooms/' + room);
      if (!ticket) throw Error('Could not open the match.');
      if (!d.open || generation !== stamp) return;
      const socket = ws = new WebSocket(socketURL('/arcade-rooms/' + room + '/socket', ticket)), current = () => socket === ws && generation === stamp;
      socket.onopen = () => {heartbeat = setInterval(() => {if (socket.readyState === 1) socket.send('{"type":"ping"}');}, 20_000);};
      socket.onmessage = ev => {
        let data; try {data = JSON.parse(ev.data);} catch {return;}
        if (!current()) return;
        if (data.type === 'error') return board.say(data.message);
        if (data.type !== 'state' || data.state?.game !== a.id || !data.state.players?.includes(uid)) return;
        linked = true; tries = 0; board.render(data.state);
      };
      socket.onclose = ev => {
        if (!current()) return;
        clearInterval(heartbeat); linked = false;
        if ([1000, 4001].includes(ev.code) || ++tries > 4) return board.say(ev.code === 4001 ? 'This match is open somewhere else.' : 'This match has closed.');
        board.say('Reconnecting…'); retry = setTimeout(() => connect(a, room, stamp), 2 ** tries * 500);
      };
    } catch (error) {if (d.open && generation === stamp) board?.say(error.message);}
  }
  list();
}

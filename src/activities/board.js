import {createBoard, botMove} from '../games/boards.js';
import {arcadeAction, createArcadeState, publicArcadeState} from '../games/arcade-model.mjs';

export function create({root, me, host, players, type, user, sound, send, sendTo, solo, level = 1}) {
  const box = document.createElement('div'); root.append(box);
  const playing = players.includes(me), view = createBoard(box, {me: playing ? me : players[0], person: user, sound, play});
  let state = null, timer = null, last = null;
  if (host) {
    state = createArcadeState(type, [players[0], players[1] || 'waiting']);
    if (players[1]) for (const p of players) arcadeAction(state, p, {type: 'ready'});
    share();
  } else view.say('Getting the board…');
  function share() {
    show(publicArcadeState(state, me));
    if (solo) return bot();
    // Hidden hands are only ever sent to their owner.
    if (type === 'rock-paper-scissors') {for (const p of players) if (p && p !== me) sendTo(p, {st: publicArcadeState(state, p)});} else send({st: state});
  }
  function show(next) {last = next; view.render(next, !players[1] && !solo ? 'Waiting for someone to play with' : '');  if (!playing) box.classList.add('watching');}
  function act(uid, action) {
    try {arcadeAction(state, uid, action);} catch (error) {if (uid === me) view.say(error.message); else sendTo(uid, {st: publicArcadeState(state, uid)}); return;}
    share();
  }
  function play(action) {if (!playing) return; if (host) act(me, action); else send({act: action});}
  function bot() {
    clearTimeout(timer);
    const it = players[1];
    if (state.mode !== 'playing') {if (state.ready.length && !state.ready.includes(it)) act(it, {type: 'ready'}); return;}
    if (type === 'rock-paper-scissors' ? state.choices[it] : state.turn !== it) return;
    timer = setTimeout(() => {if (state.mode === 'playing') act(it, botMove(state, it, level));}, type === 'rock-paper-scissors' ? 350 : 520);
  }
  return {
    receive(from, d) {
      if (host && d?.act && players.includes(from) && typeof d.act === 'object') act(from, d.act);
      else if (!host && from === players[0] && d?.st?.game === type) show(d.st);
    },
    snapshot: () => type === 'rock-paper-scissors' ? publicArcadeState(state, players[1]) : state,
    restore(s) {if (!host && s?.game === type) show(s);},
    destroy() {clearTimeout(timer); void last;}
  };
}

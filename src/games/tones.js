// Small synthesised game sounds, so nothing has to download mid-game.
const NOTES = {move: [[420, 0, .06]], 'your-turn': [[520, 0, .07], [700, .07, .09]], good: [[660, 0, .08], [880, .08, .12]], bad: [[220, 0, .12], [170, .1, .16]], tick: [[900, 0, .03]], hit: [[300, 0, .04]], wall: [[190, 0, .03]], win: [[523, 0, .12], [659, .11, .12], [784, .22, .14], [1047, .34, .28]], lose: [[392, 0, .16], [330, .15, .18], [262, .31, .3]]};
let ctx = null;
export function makeTones(prefs) {
  return name => {
    if (prefs().sounds === false || prefs().gameSounds === false || !NOTES[name]) return;
    try {
      ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      for (const [hz, at, len] of NOTES[name]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
        o.type = 'triangle'; o.frequency.value = hz;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.09, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len + .06);
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .1);
      }
    } catch {}
  };
}

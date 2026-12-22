// Private peer-to-peer channels that ride on the call's encrypted connection.
// "moments" carries reactions and capture notices and is shared with older
// versions of Vela; "activity" carries drawing, games and other shared fun.
const MOMENTS = 'vela-moments-1', ACTIVITY = 'vela-activity-1';
const LIMIT = {[MOMENTS]: 170, [ACTIVITY]: 60_000};
const slot = label => label === MOMENTS ? 'moments' : 'activity';

export function connectChannels(link) {
  const {pc, uid, engine} = link;
  const current = () => !engine.closed && engine.links.get(uid) === link;
  const attach = channel => {
    const name = slot(channel.label);
    if (!(channel.label in LIMIT) || link[name]) {channel.close(); return;}
    link[name] = channel;
    channel.onopen = channel.onclose = () => {if (current()) engine.dispatchEvent(new CustomEvent(name + '-link', {detail: {uid, open: channel.readyState === 'open'}}));};
    channel.onmessage = ev => {
      if (!current() || typeof ev.data !== 'string' || ev.data.length > LIMIT[channel.label]) return;
      let data; try {data = JSON.parse(ev.data);} catch {return;}
      if (data && typeof data === 'object') engine.dispatchEvent(new CustomEvent(name + '-message', {detail: {uid, data, link}}));
    };
  };
  try {
    if (engine.user.uid < uid) for (const label of [MOMENTS, ACTIVITY]) attach(pc.createDataChannel(label, {ordered: true}));
    else pc.ondatachannel = ev => attach(ev.channel);
  } catch {/* Voice and video still work where data channels are unavailable. */}
}
export function sendTo(link, name, data) {
  try {
    if (link?.[name]?.readyState !== 'open') return false;
    link[name].send(JSON.stringify(data));
    return true;
  } catch {return false;}
}
export const sendAll = (engine, name, data) => [...engine.links.values()].filter(link => sendTo(link, name, data)).length;

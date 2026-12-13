// Browser QA for the Vela UI against a mocked API (no real accounts needed).
// Usage: node scripts/qa-ui.mjs [outDir]   — writes screenshots and fails on console errors.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {chromium} from 'playwright';

const PORT = 4321, BASE = `http://127.0.0.1:${PORT}`;
const OUT = process.argv[2] || 'qa-shots';
fs.mkdirSync(OUT, {recursive: true});
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {stdio: 'ignore', env: {...process.env, VELA_QA: '1'}});
const pause = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 80; i++) {try {if ((await fetch(BASE)).ok) break;} catch {} await pause(250);}

const now = Date.now(), min = 60000, hr = 3600000;
const person = (uid, name, handle, presence = 'online', extra = {}) => ({uid, name, handle, avatar: '', status: presence, presence, last_seen: presence === 'offline' ? now - 864e5 : now, ...extra});
const me = person('me', 'Pixl', 'pixl');
const ava = person('ava', 'Ava Chen', 'ava'), ben = person('ben', 'Ben Ortiz', 'ben', 'idle'), cara = person('cara', 'Cara Singh', 'cara', 'dnd'), dev = person('dev', 'Dev Patel', 'dev', 'offline');
const pics = fs.readdirSync('public/media/library').map(f => 'public/media/library/' + f).concat(fs.readdirSync('public/media/youtube').filter(f => /\.(jpe?g|png|webp)$/.test(f)).slice(0, 6).map(f => 'public/media/youtube/' + f));
const img = n => `${BASE}/qa-img/${n % pics.length}`;
const icon = `${BASE}/icons/icon-512.png`;
const conversations = [
  {id: 'c1', kind: 'direct', name: '', updated: now - 2 * min, unread: 0, preview: 'Sounds perfect 🎉', members: [{...me, last_read: now}, {...ava, last_read: now - min}], call: null},
  {id: 'c2', kind: 'group', name: 'Weekend crew', owner: 'me', updated: now - 20 * min, unread: 3, preview: 'Ben: who is bringing snacks?', members: [{...me, last_read: now - hr}, {...ava, last_read: now}, {...ben, last_read: now}, {...cara, last_read: now - 2 * hr}], call: null},
  {id: 'c3', kind: 'direct', name: '', updated: now - 5 * hr, unread: 1, preview: 'Check this out', members: [{...me, last_read: now - 6 * hr}, {...ben, last_read: now}], call: null},
  {id: 'c4', kind: 'direct', name: '', updated: now - 3 * 864e5, unread: 0, preview: 'See you then!', members: [{...me, last_read: now}, {...dev, last_read: now}], call: null}
];
const file = (id, name, type, size, extra = {}) => ({id, name, type, size, ...extra});
const messages = {
  c1: [
    {id: 'm1', conversation: 'c1', sender: 'ava', text: 'Hey! Are we still on for the movie tonight?', created: now - 3 * hr},
    {id: 'm2', conversation: 'c1', sender: 'me', text: 'Yes!! I can host the call and we can **watch together** 🍿', created: now - 3 * hr + min},
    {id: 'm2b', conversation: 'c1', sender: 'ava', text: '', created: now - 3 * hr + 2 * min, attachment: file('f9', 'poster.jpg', 'image/jpeg', 90000)},
    {id: 'm3', conversation: 'c1', sender: 'ava', text: 'Perfect. Here are some photos from last weekend', created: now - 2 * hr, reactions: [{emoji: '❤️', uid: 'me'}]},
    {id: 'm4', conversation: 'c1', sender: 'ava', text: '', created: now - 2 * hr + 5000, attachment: {kind: 'files', files: [file('f1', 'beach.jpg', 'image/jpeg', 200000), file('f2', 'sunset.jpg', 'image/jpeg', 200000), file('f3', 'dinner.jpg', 'image/jpeg', 200000), file('f4', 'group.jpg', 'image/jpeg', 200000), file('f5', 'extra1.jpg', 'image/jpeg', 200000), file('f6', 'extra2.jpg', 'image/jpeg', 200000)]}, reactions: [{emoji: '🔥', uid: 'me'}, {emoji: '😂', uid: 'ava'}]},
    {id: 'm5', conversation: 'c1', sender: 'me', text: 'These are amazing 😍', created: now - 2 * hr + 2 * min, reply_to: 'm4'},
    {id: 'm6', conversation: 'c1', sender: 'me', text: 'I’ll send the itinerary too', created: now - 2 * hr + 3 * min},
    {id: 'm7', conversation: 'c1', sender: 'me', text: '', created: now - 2 * hr + 4 * min, attachment: file('f7', 'Trip itinerary.pdf', 'application/pdf', 482133)},
    {id: 'm8', conversation: 'c1', sender: 'ava', text: 'Pinned this so we don’t lose it — meet at `7:30pm`, link: https://example.com/tickets', created: now - 30 * min, pinned: 1, edited: 1},
    {id: 'm9', conversation: 'c1', sender: 'ava', text: '😂😂', created: now - 29 * min},
    {id: 'm10', conversation: 'c1', sender: 'me', text: 'Sounds perfect 🎉', created: now - 2 * min}
  ],
  c2: [
    {id: 'g1', conversation: 'c2', sender: 'cara', text: 'Ok who’s in for Saturday?', created: now - 2 * hr},
    {id: 'g2', conversation: 'c2', sender: 'ava', text: 'Me!', created: now - 2 * hr + min, reactions: [{emoji: '👍', uid: 'cara'}, {emoji: '👍', uid: 'ben'}]},
    {id: 'g3', conversation: 'c2', sender: 'ben', text: 'Count me in. I found this spot', created: now - 90 * min},
    {id: 'g4', conversation: 'c2', sender: 'ben', text: '', created: now - 90 * min + 4000, attachment: file('f8', 'spot.jpg', 'image/jpeg', 120000)},
    {id: 'g5', conversation: 'c2', sender: 'me', text: 'Looks great, let’s do it', created: now - 60 * min},
    {id: 'g6', conversation: 'c2', sender: 'ben', text: 'who is bringing snacks?', created: now - 20 * min}
  ],
  c3: [{id: 'b1', conversation: 'c3', sender: 'ben', text: 'Check this out', created: now - 5 * hr}],
  c4: [{id: 'd1', conversation: 'c4', sender: 'dev', text: 'See you then!', created: now - 3 * 864e5}]
};
const links = {f1: img(0), f2: img(1), f3: img(2), f4: img(3), f5: img(4), f6: img(5), f7: icon, f8: img(3), f9: img(4)};
const friends = [
  {...ava, id: 'fr1', status: 'accepted', requested_by: 'me', presence: 'online'},
  {...ben, id: 'fr2', status: 'accepted', requested_by: 'ben', presence: 'idle'},
  {...cara, id: 'fr3', status: 'accepted', requested_by: 'me', presence: 'dnd'},
  {...dev, id: 'fr4', status: 'accepted', requested_by: 'dev', presence: 'offline'},
  {...person('eli', 'Eli Brooks', 'eli'), id: 'fr5', status: 'pending', requested_by: 'eli', presence: 'online'}
];
let call = null;

const browser = await chromium.launch({args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen', '--autoplay-policy=no-user-gesture-required']});
const errors = [];
async function newPage(viewport, scheme = 'light') {
  const ctx = await browser.newContext({viewport, colorScheme: scheme, permissions: ['camera', 'microphone', 'notifications'], deviceScaleFactor: viewport.width < 500 ? 2 : 1});
  const page = await ctx.newPage();
  page.on('console', m => {if (m.type() === 'error' && !/WebSocket|Failed to load resource|ERR_|favicon/.test(m.text())) errors.push(m.text());});
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.route('**/qa-img/*', route => route.fulfill({path: pics[+route.request().url().split('/').pop()]}));
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()), p = url.pathname.replace(/^.*\/api/, ''), method = route.request().method();
    const json = (body, status = 200) => route.fulfill({status, contentType: 'application/json', headers: {Date: new Date().toUTCString()}, body: JSON.stringify(body)});
    let m;
    if (p === '/me' && method === 'GET') return json({user: me});
    if (p === '/me') return json({user: {...me, ...JSON.parse(route.request().postData() || '{}')}});
    if (p === '/state') return json({user: me, friends, conversations: conversations.map(c => ({...c, call: call && call.conversation === c.id ? call : null})), blocks: [], blockedBy: []});
    if (p === '/preferences') return json({preferences: {receipts: true}, conversations: {c1: {pinned: true}}, hidden: []});
    if (p === '/ticket') return json({ticket: 'qa'});
    if ((m = p.match(/^\/conversations\/(\w+)\/messages$/)) && method === 'GET') {
      if (url.searchParams.has('pins')) return json({messages: messages[m[1]].filter(x => x.pinned), more: false});
      return json({messages: structuredClone(messages[m[1]] || []), more: false});
    }
    if ((m = p.match(/^\/conversations\/(\w+)\/messages$/)) && method === 'POST') {const b = JSON.parse(route.request().postData()); const msg = {id: b.id, conversation: m[1], sender: 'me', text: b.text, created: Date.now(), reply_to: b.replyTo}; messages[m[1]].push(msg); return json({id: b.id, message: msg});}
    if ((m = p.match(/^\/conversations\/(\w+)\/calls$/))) {call = {id: 'v2-qa', conversation: m[1], caller: 'me', kind: JSON.parse(route.request().postData()).kind, status: 'ringing', created: Date.now(), participants: [{uid: 'me'}]}; return json({call, members: conversations.find(c => c.id === m[1]).members});}
    if (p.startsWith('/calls/') && p.endsWith('/join')) return json({call: {...call, status: 'active'}});
    if (p.startsWith('/calls/') && p.endsWith('/leave')) {call = null; return json({ok: true});}
    if (p === '/ice') return json({iceServers: [], relay: false, expiresAt: Date.now() + 3600000});
    if (p === '/file-links') {const ids = JSON.parse(route.request().postData()).ids; return json({links: Object.fromEntries(ids.map(id => [id, links[id] || icon]))});}
    if (p === '/expression-links') return json({links: {}});
    if (p.startsWith('/profiles/')) return json({profile: {bio: 'Coffee, film photography and late-night calls ☕️', pronouns: 'she/her', banner: '#5b6cff', mutualFriends: [ben, cara]}});
    if (p.startsWith('/groups/')) return json({owner: 'me', admins: ['ava'], canManage: true});
    if (p === '/search') {const q = (url.searchParams.get('q') || '').toLowerCase(), cid = url.searchParams.get('conversation'), f = url.searchParams.get('filter'); let list = Object.values(messages).flat().filter(x => (!cid || x.conversation === cid)); if (q) list = list.filter(x => x.text.toLowerCase().includes(q)); if (['media', 'photos'].includes(f)) list = list.filter(x => x.attachment); return json({messages: structuredClone(list), more: false});}
    if (p === '/gifs') return json({items: [0, 1, 2, 3, 4, 5].map(i => ({id: 'g' + i, name: 'GIF ' + i, url: img(i), preview: img(i)})), more: false});
    if (p === '/movies') return json({library: [{id: 'mv1', title: 'Big Buck Bunny', year: 2008, duration: 596, poster: img(0)}, {id: 'mv2', title: 'Sintel', year: 2010, duration: 888, poster: img(1)}], saved: [], progress: {}});
    if (p.startsWith('/movie-rooms/')) return json({state: null, serverNow: Date.now()});
    return json({ok: true});
  });
  await page.routeWebSocket(/\/api\//, ws => {
    if (ws.url().includes('/calls/')) setTimeout(() => {ws.send(JSON.stringify({type: 'peers', peers: [{uid: 'ava', device: 'd1'}], status: 'active'})); ws.send(JSON.stringify({type: 'state', uid: 'ava', state: {mic: true, camera: false, screen: false}}));}, 300);
    ws.onMessage(() => {});
  });
  return page;
}
const shot = async (page, name) => {await pause(350); await page.screenshot({path: `${OUT}/${name}.png`}); console.log('shot', name);};

try {
  // Desktop, light
  let page = await newPage({width: 1440, height: 900});
  await page.goto(BASE);
  await page.waitForSelector('.conv');
  await shot(page, '01-desktop-chat');
  await page.click('[data-conv="c2"]');
  await page.waitForSelector('#messages .msg');
  await shot(page, '02-group');
  await page.click('[data-a="panel"][data-panel="info"]');
  await shot(page, '03-group-info');
  await page.click('[data-conv="c1"]');
  await page.waitForSelector('#messages .msg');
  await page.hover('[data-id="m8"] .bubble');
  await shot(page, '04-hover-tools');
  await page.click('[data-id="m8"] [data-a="msg-menu"]');
  await shot(page, '05-message-menu');
  await page.keyboard.press('Escape');
  await page.click('.media-cell');
  await page.waitForSelector('.lightbox');
  await shot(page, '06-lightbox');
  await page.keyboard.press('Escape');
  await page.fill('#composer', 'Hello from QA 👋');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  await page.click('[data-a="emoji"]');
  await shot(page, '07-emoji-picker');
  await page.click('.picker [data-tab="gif"]');
  await shot(page, '08-gif-picker');
  await page.keyboard.press('Escape');
  await page.click('[data-a="panel"][data-panel="search"]');
  await page.fill('#panel input', 'movie');
  await page.waitForTimeout(500);
  await shot(page, '09-search-panel');
  await page.click('[data-a="panel"][data-panel="media"]');
  await page.waitForTimeout(400);
  await shot(page, '10-media-panel');
  await page.keyboard.press('Control+k');
  await page.fill('.palette input', 'a');
  await page.waitForTimeout(500);
  await shot(page, '11-palette');
  await page.keyboard.press('Escape');
  await page.click('[data-tab="friends"]');
  await shot(page, '12-friends');
  await page.click('[data-a="friend-tab"][data-tab="pending"]');
  await shot(page, '13-friends-pending');
  await page.click('[data-conv="c1"]');
  await page.waitForSelector('#messages .msg');
  await page.click('[data-a="video"]');
  await page.waitForSelector('.call-stage:not([hidden])');
  await page.waitForTimeout(2500);
  await shot(page, '14-call');
  await page.click('.call-top [data-act="fullscreen"]');
  await page.waitForTimeout(800);
  await shot(page, '14b-call-fullscreen');
  await page.evaluate(() => document.exitFullscreen().catch(() => {}));
  await page.waitForTimeout(500);
  await page.click('.call-controls [data-act="share"]');
  await page.waitForSelector('.share-dialog');
  await shot(page, '15-share-dialog');
  await page.click('.share-dialog [data-go]');
  await page.waitForTimeout(2500);
  await shot(page, '16-sharing');
  await page.click('.call-top [data-act="expand"]');
  await shot(page, '17-call-expanded');
  await page.click('.call-top [data-act="expand"]');
  await page.click('[data-conv="c2"]');
  await page.waitForTimeout(500);
  await shot(page, '18-call-float');
  await page.click('[data-a="settings"]');
  await page.waitForSelector('.settings');
  await shot(page, '19-settings');
  await page.click('[data-page="voice"]');
  await shot(page, '20-settings-voice');
  await page.click('[data-page="appearance"]');
  await page.click('[data-theme="dark"]');
  await page.keyboard.press('Escape');
  await page.click('[data-conv="c1"]');
  await page.waitForTimeout(800);
  await shot(page, '21-dark-call');
  await page.click('.call-controls [data-act="leave"]');
  await page.waitForTimeout(500);
  await shot(page, '22-dark-chat');
  await page.context().close();

  // Phone
  page = await newPage({width: 390, height: 844}, 'dark');
  await page.goto(BASE);
  await page.waitForSelector('.conv');
  await shot(page, '30-phone-list');
  await page.click('[data-conv="c1"]');
  await page.waitForSelector('#messages .msg');
  await page.waitForTimeout(500);
  await shot(page, '31-phone-chat');
  await page.click('[data-a="call"]');
  await page.waitForTimeout(2500);
  await shot(page, '32-phone-call');
  await page.context().close();
} catch (error) {
  errors.push('QA step failed: ' + error.message);
} finally {
  await browser.close();
  server.kill();
}
if (errors.length) {console.error('ERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1);}
console.log('PASS: UI QA completed without console errors');

// Renders every icon size from one drawing: two sails that make a V, under a star.
import {chromium} from 'playwright';
import fs from 'node:fs';
const art = scale => `<g transform="translate(256 262) scale(${scale}) translate(-256 -262)"><path d="M92 122h112c4 100 20 196 52 290C160 344 104 240 92 122z" fill="#fff"/><path d="M420 122H308c-4 100-20 196-52 290 96-68 152-172 164-290z" fill="#fff" fill-opacity=".72"/><path d="M256 92c5 34 14 43 46 48-32 5-41 14-46 48-5-34-14-43-46-48 32-5 41-14 46-48z" fill="#ffd98a"/></g>`;
const defs = '<defs><linearGradient id="g" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="#6f7bff"/><stop offset=".55" stop-color="#5a4bea"/><stop offset="1" stop-color="#8a3fe0"/></linearGradient></defs>';
const svg = (radius, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}<rect width="512" height="512" rx="${radius}" fill="url(#g)"/>${art(scale)}</svg>`;
fs.writeFileSync('public/vela-mark.svg', svg(120, .94) + '\n');
fs.writeFileSync('public/favicon.svg', svg(112, 1.08) + '\n');
const browser = await chromium.launch({channel: 'chrome'}), page = await browser.newPage();
async function png(file, size, source) {
  await page.setViewportSize({width: size, height: size});
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  const data = await page.screenshot({omitBackground: true}); if (file) fs.writeFileSync(file, data); return data;
}
await png('public/icons/icon-192.png', 192, svg(112, .94));
await png('public/icons/icon-512.png', 512, svg(112, .94));
await png('public/icons/apple-touch-icon.png', 180, svg(0, .86));
await png('public/icons/maskable-512.png', 512, svg(0, .7));
await png('public/favicon-32.png', 32, svg(112, 1.08));
const parts = []; for (const s of [16, 32, 48]) parts.push([s, await png('', s, svg(112, 1.08))]);
const head = Buffer.alloc(6 + parts.length * 16); head.writeUInt16LE(1, 2); head.writeUInt16LE(parts.length, 4);
let at = head.length; parts.forEach(([s, d], i) => {const o = 6 + i * 16; head[o] = head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(d.length, o + 8); head.writeUInt32LE(at, o + 12); at += d.length;});
fs.writeFileSync('public/favicon.ico', Buffer.concat([head, ...parts.map(p => p[1])]));
await browser.close();

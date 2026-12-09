import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {gifCandidates,renderRemoteGif} from '../src/gif-message.mjs';

const malformed='javascript:alert(1)';
assert.deepEqual(gifCandidates(malformed),[]);
assert.doesNotMatch(renderRemoteGif({url:malformed,name:'<test>'}),/src=/);
const original='https://media2.giphy.com/media/v1.fixture/abc123/200.gif?cid=expired';
const [,stable,alternate,last]=gifCandidates(original);
assert.equal(stable,'https://media.giphy.com/media/abc123/200.gif');
assert.equal(alternate,'https://i.giphy.com/media/abc123/giphy.gif');
assert.equal(last,'https://media.giphy.com/media/abc123/200w.webp');
assert.equal(gifCandidates('https://invalid.example/media/abc123/giphy.gif').length,1);

const module=await readFile(new URL('../src/gif-message.mjs',import.meta.url),'utf8');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 const tinyGif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
 let available=true;
 const requests=[];
 await page.route('https://**.giphy.com/**',route=>{
  const url=route.request().url();
  requests.push(url);
  assert.equal(route.request().headers().referer,undefined);
  return url===stable&&available?route.fulfill({contentType:'image/gif',body:tinyGif}):route.fulfill({status:404});
 });
 await page.route('https://vela-gif.test/gif-message.mjs',route=>route.fulfill({contentType:'text/javascript',body:module}));
 await page.route('https://vela-gif.test/',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><style>[hidden]{display:none !important}</style><main></main><script type="module">
 import{installGifRecovery,renderRemoteGif}from './gif-message.mjs';
 installGifRecovery();
 window.receiveGif=()=>document.querySelector('main').innerHTML=renderRemoteGif({name:'Patrick GIF',kind:'gif',url:${JSON.stringify(original)}});
 receiveGif();
 </script>`}));
 await page.goto('https://vela-gif.test/');
 const img=page.locator('.gif-message-image');
 await page.waitForFunction(()=>document.querySelector('.gif-message-image')?.naturalWidth===1);
 assert.equal(await img.getAttribute('src'),stable);
 assert.equal(await page.getByRole('button',{name:'View Patrick GIF'}).getAttribute('data-image'),stable);
 assert.deepEqual(requests,[original,stable]);
 available=false;
 await page.reload();
 const retry=page.getByRole('button',{name:/GIF couldn.t load\. Retry/});
 await retry.waitFor();
 assert.equal(await img.isVisible(),false);
 assert.ok(requests.includes(alternate)&&requests.includes(last));
 available=true;
 // Retry in a fresh network state; failed earlier renditions remain eligible.
 await retry.click();
 await page.waitForFunction(()=>document.querySelector('.gif-message-image')?.naturalWidth===1);
 assert.equal(await retry.isVisible(),false);
 console.log('PASS: failed incoming GIF falls back to the same animation, viewer follows recovered URL, and a total failure offers retry without broken alt text');
}finally{await browser.close();}


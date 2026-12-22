import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root='http://127.0.0.1:5442/vela-next/';
const server=await preview({base:'/vela-next/',mode:'github',build:{outDir:'dist-next'},preview:{host:'127.0.0.1',port:5442,strictPort:true},logLevel:'error'});
const b=await chromium.launch({channel:'chrome'});
try{
 for (const width of [1360,390]) {
  const p=await b.newPage({viewport:{width,height:820},isMobile:width<700,hasTouch:width<700});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7200);
  await p.route('https://**',r=>r.abort());
  await p.goto(root);await p.locator('#auth-form').waitFor();
  assert.equal(await p.evaluate(()=>innerWidth===document.documentElement.clientWidth),true);
  await p.screenshot({path:'qa-next/login-'+width+'.png',animations:'disabled'});
  const ensures=await p.evaluate(async()=>{
    const old=await caches.open('vela-shell-earlier');await old.put('sample',new Response('old'));
    // Authentication normally triggers SW setup; exercise the exact served worker here in a clean, signed-out context.
    await navigator.serviceWorker.register(new URL('sw.js',document.baseURI));
    const worker=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('worker not ready')),6000))]);
    return [worker.scope,(await caches.keys()).find(k=>k.startsWith('vela-next-shell-/vela-next/-')),!!(await old.match('sample'))];
  });
  assert.equal(ensures[0],root);assert.ok(ensures[1]);assert.ok(ensures[2]);assert.deepEqual(errors,[]);
  console.log('PASS production build login '+width+'px and service worker '+ensures[0]);
  await p.close();
 }
 const index=fs.readFileSync('dist-next/index.html','utf8');
 const sw=fs.readFileSync('dist-next/sw.js','utf8');
 const assets=JSON.parse(sw.match(/const PRECACHE=(\[.*?\]);/)[1]);
 for(const f of assets)assert.ok(fs.existsSync('dist-next/'+f),f);
 const entry=fs.readFileSync('dist-next/assets/'+index.match(/src="\/vela-next\/assets\/([^"]+\.js)"/)[1],'utf8');
 assert.ok(!entry.includes('VELA_QA'));assert.ok(!entry.includes('render_game_to_text'));
 console.log('PASS '+assets.length+' shell resources, no QA hooks.');
}finally{await b.close();await server.close();}

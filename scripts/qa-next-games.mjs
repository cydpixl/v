import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const source=path.join(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'skills','develop-web-game','scripts','web_game_playwright_client.js');
if(!fs.existsSync(source))throw Error('Install the web-game skill first.');
const out='qa-next/skill';fs.mkdirSync(out,{recursive:true});
const client=out+'/client.mjs';fs.copyFileSync(source,client);
fs.writeFileSync(out+'/chrome.mjs',"import {chromium} from 'playwright';const launch=chromium.launch.bind(chromium);chromium.launch=opts=>launch({...opts,channel:'chrome'});");
fs.writeFileSync(out+'/board.html',`<!doctype html><html data-theme="night"><head><meta charset="utf-8"><link rel="icon" href="data:,"></head><body><div id="layers"></div><div id="toasts"></div><script type="module">
import '@fontsource-variable/inter';
import '/src/styles/app.css';
import '/src/styles/studio.css';
import {openArcade} from '/src/studio/arcade.js';
openArcade({api:async()=>({items:[]}),S:{user:{uid:'tester'},friends:[]}});document.querySelector('[data-game="tic-tac-toe"]').click();
document.querySelector('[data-solo]').click();
</script></body></html>`);
const vite=await createServer({server:{host:'127.0.0.1',port:5443,strictPort:true,hmr:false},logLevel:'error'});
await vite.listen();
try{
 await new Promise((resolve,reject)=>{
 const p=spawn(process.execPath,['--import','./'+out+'/chrome.mjs',client,'--url','http://127.0.0.1:5443/'+out+'/board.html','--actions-json',JSON.stringify({steps:[{buttons:[],frames:6}]}),'--click-selector','[data-cell="4"]','--iterations','2','--pause-ms','550','--screenshot-dir',out],{stdio:'inherit',windowsHide:true});p.on('error',reject);p.on('exit',n=>n===0?resolve():reject(Error('client failure '+n)));
 });
 for(let i=0;i<2;i++){
  const info=JSON.parse(fs.readFileSync(out+'/state-'+i+'.json','utf8'));assert.equal(info.state.board[4],'X');assert.equal(info.state.board.filter(Boolean).length,2);assert.equal(info.state.turn,'you');assert.ok(!fs.existsSync(out+'/errors-'+i+'.json'));
 }
 console.log('PASS bundled web-game client, actual Vela board, practice reply, text state and screenshots.');
}finally{await vite.close();}

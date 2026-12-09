import assert from 'node:assert/strict';
import {chromium,webkit,devices} from 'playwright';
import fs from 'node:fs';
const base=process.env.QA_SITE||'http://127.0.0.1:5219';
const self={uid:'qa-self',name:'Taylor',handle:'taylor',status:'online'},peer={uid:'qa-peer',name:'Morgan',handle:'morgan',status:'online'};
const group={id:'qa-group',name:'Weekend Crew',kind:'group',members:[self,peer,{uid:'qa-third',name:'Riley',handle:'riley'}],preview:'See you Saturday'};
const direct={id:'qa-direct',kind:'direct',members:[self,peer],preview:'Are you free?',unread:1};
const msgs=[{id:'m1',sender:peer.uid,text:'Are you free tonight?',created:Date.now()-10000},{id:'m2',sender:self.uid,text:'Yep, call me whenever.',created:Date.now()-5000}];
const authStub="export const auth={currentUser:{uid:'qa-self',email:'fixture@example.invalid',getIdToken:async()=> 'fixture'}}; export function onAuthStateChanged(a,cb){queueMicrotask(()=>cb(a.currentUser));} export const persistAuthSession=async()=>{},signInWithEmailAndPassword=async()=>{},createUserWithEmailAndPassword=async()=>{},sendPasswordResetEmail=async()=>{},signOut=async()=>{};";
const makeCall=(kind='video',caller=self.uid,conversation=direct.id)=>({id:'qa-call-'+kind,conversation,kind,caller,created:Date.now(),status:'ringing',participants:[{uid:caller}]});
const output='output/playwright';fs.mkdirSync(output,{recursive:true});
const wait=(p,s)=>p.locator(s).waitFor({timeout:15000});
async function setup(browser,options,desktop=false){
 const p=await browser.newPage(options);p.setDefaultTimeout(8000);
 let current=null, messages=[...msgs];const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/src/auth.js*',r=>r.fulfill({contentType:'application/javascript',body:authStub}));
 await p.routeWebSocket('**/api/live?*',ws=>ws.onMessage(m=>{if(m==='ping')ws.send('pong');}));
 await p.route('**/api/**',async r=>{
  const url=new URL(r.request().url()),route=url.pathname.slice(4),method=r.request().method();
  let data={};
  if(route==='/me')data={user:self};
  if(route==='/preferences')data={preferences:{},conversations:{}};
  if(route==='/state')data={user:self,friends:[],conversations:[{...direct,call:current?.conversation===direct.id?current:null},group]};
  if(route.endsWith('/messages')){data={messages,more:false};if(method==='POST'){const m={...r.request().postDataJSON(),sender:self.uid,created:Date.now()};messages.push(m);data={message:m};}}
  if(route.endsWith('/calls')&&method==='POST'){current=makeCall(r.request().postDataJSON().kind);data={call:current,members:direct.members};}
  if(route==='/live-ticket')return r.fulfill({status:401,json:{}});
  await r.fulfill({json:data});
 });
 await p.addInitScript(d=>{
  localStorage.setItem('vela.startup-mode',d?'chat':'desktop');
  localStorage.setItem('vela.auto-fullscreen','off');
  localStorage.setItem('vela.desktop.reset.qa-self','1');
  localStorage.setItem('vela.theme',d?'graphite':'paper');
 },desktop);
 await p.goto(base);
 try{await wait(p,'.dm-row[data-open=qa-direct]');}catch(err){console.error(p.url(),errors,await p.locator('body').innerText());throw err;}
 return {p,errors,setCurrent:value=>{current=value}};
}
async function fixtureEngine(p){
 await p.evaluate(()=>{
  const engine=window.__pixl.call,local=document.createElement('canvas'),remote=document.createElement('canvas');
  const stream=(canvas,color)=>{canvas.width=390;canvas.height=740;const ctx=canvas.getContext('2d');const paint=()=>{ctx.fillStyle=color;ctx.fillRect(0,0,390,740);ctx.fillStyle='#fff';ctx.font='30px system-ui';ctx.fillText(color,35,370);};paint();const id=setInterval(paint,100);window.addEventListener('pagehide',()=>clearInterval(id));try{if(canvas.captureStream)return canvas.captureStream(8);if(typeof MediaStream==='function')return new MediaStream();}catch{} if(!window.fixtureStreamFallback){window.fixtureStreamFallback=true;Object.defineProperty(HTMLVideoElement.prototype,'srcObject',{configurable:true,get(){return this.__fixtureStream},set(value){this.__fixtureStream=value}});}return {getVideoTracks:()=>[],getTracks:()=>[]};};
  engine.testTracks=0;
  engine.join=async call=>{try{engine.info=call;engine.status='Connected';engine.camera=call.kind==='video'?stream(local,'#473960'):null;engine.remote.clear();engine.remote.set('qa-peer',{uid:'qa-peer',state:{camera:call.kind==='video',mic:true},streams:{camera:call.kind==='video'?stream(remote,'#24384c'):null,mic:null,screenAudio:null}});engine.dispatchEvent(new Event('change'));}catch(e){window.fixtureError=String(e);throw e;}};
  engine.leave=async()=>{engine.info=null;engine.camera=null;engine.remote.clear();engine.dispatchEvent(new Event('change'));};
  engine.toggleMute=()=>{engine.muted=!engine.muted;engine.dispatchEvent(new Event('change'));};
  engine.enableCamera=async()=>{engine.camera=engine.camera?null:stream(local,'#473960');engine.dispatchEvent(new Event('change'));};
  engine.selectCamera=async choice=>{window.selectedFixtureCamera=choice.label;return true;};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>stream(local,'#473960'),enumerateDevices:async()=>[{kind:'videoinput',deviceId:'wide',label:'Back Ultra Wide Camera'}]}});
 });
}
for(const [name,launch] of [['webkit',()=>webkit.launch()],['chrome',()=>chromium.launch({channel:'chrome'})]]){
 const browser=await launch();
 try{
  const {p,errors,setCurrent}=await setup(browser,{...devices['iPhone 14'],deviceScaleFactor:1});
  assert.equal(await p.locator('body').evaluate(e=>e.classList.contains('simple-chat')),true,'Phone uses Messages even with stored desktop preference');
  assert.equal(await p.getByRole('heading',{name:'Messages',exact:true}).isVisible(),true);
  assert.equal(await p.getByRole('button',{name:'New Message',exact:true}).isVisible(),true);
  await p.screenshot({path:output+'/'+name+'-ios-list.png'});
  const row=await p.locator('.dm-row[data-open=qa-direct]').boundingBox(); await p.touchscreen.tap(row.x+row.width/2,row.y+row.height/2);
  await wait(p,'.message.mine .message-text');
  const bubble=await p.locator('.message.mine .message-text').evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(bubble,'rgb(0, 120, 255)');
  await p.screenshot({path:output+'/'+name+'-ios-thread.png'});
  await fixtureEngine(p);
  await p.getByRole('button',{name:'Start Video Call',exact:true}).click();
  try{await wait(p,'#ios-call-header');}catch(err){console.error(errors,await p.locator('#toasts').innerText(),await p.evaluate(()=>({call:window.__pixl?.call?.info,mobile:matchMedia('(pointer: coarse)').matches,fixtureError:window.fixtureError,media:!!navigator.mediaDevices,open:document.querySelector('dialog[open]')?.textContent,header:document.querySelector('#ios-call-header')?.outerHTML})));await p.screenshot({path:output+'/call-debug.png'});throw err;}
  for(const [width,height] of [[320,568],[390,844],[440,956],[844,390],[1024,768]]){
   await p.setViewportSize({width,height});
   await p.waitForFunction(h=>Math.abs(parseFloat(document.documentElement.style.getPropertyValue('--vela-app-height'))-h)<2,height);
   const r=await p.evaluate(()=>{
    const box=e=>e.getBoundingClientRect().toJSON(),stage=document.querySelector('#call-stage'),tiles=[...stage.querySelectorAll('.call-tile')];
    const self=tiles.find(t=>t.dataset.self==='true'),remote=tiles.find(t=>t.dataset.self==='false');
    const controls=[...stage.querySelectorAll('#call-controls button')].filter(b=>b.getBoundingClientRect().width>0).map(box);
    return {stage:box(stage),local:box(self),remote:box(remote),controls,overflow:document.documentElement.scrollWidth>innerWidth};
   });
   assert.equal(r.overflow,false);assert.ok(r.stage.height>=height-2,JSON.stringify(r));
   assert.ok(r.remote.width>=width-2&&r.local.width<width/2,JSON.stringify({width,height,r}));
   assert.equal(r.controls.length,5);assert.ok(r.controls.every(b=>b.width>=44&&b.bottom<=height+1&&b.left>=0&&b.right<=width+1),JSON.stringify(r.controls));
  }
  await p.setViewportSize({width:440,height:956});
  await p.waitForFunction(()=>Math.abs(parseFloat(document.documentElement.style.getPropertyValue('--vela-app-height'))-956)<2);
  await p.screenshot({path:output+'/'+name+'-ios-video.png'});
  await p.locator('#call-controls [data-action=mute]').click();await p.locator('#call-controls [aria-label=Unmute]').waitFor();
  await p.getByRole('button',{name:'Choose Camera',exact:true}).click();
  await p.getByRole('button',{name:'Back Ultra Wide Camera',exact:true}).click();
  assert.equal(await p.evaluate(()=>window.selectedFixtureCamera),'Back Ultra Wide Camera');
  await p.getByRole('button',{name:'More Call Options',exact:true}).click();
  await p.getByRole('menuitem',{name:'Microphone Options',exact:true}).waitFor();await p.keyboard.press('Escape');
  await p.getByRole('button',{name:'Back to messages without hanging up'}).click();
  assert.equal(await p.locator('#call-stage').isVisible(),false);
  assert.equal(await p.locator('#composer').isVisible(),true);
  assert.equal(await p.evaluate(()=>!!window.__pixl.call.info),true);
  await p.getByRole('button',{name:'Back to messages',exact:true}).click();
  await p.getByRole('button',{name:/Return to call/}).click();await wait(p,'#ios-call-header');
  setCurrent(null);await p.locator('#call-controls [data-action=leave-call]').click();
  await p.locator('#call-stage').waitFor({state:'hidden'});
  const incoming=makeCall('voice',peer.uid);setCurrent(incoming);await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await p.locator('#incoming-call').getByRole('button',{name:'Join Call',exact:true}).waitFor();
  await p.screenshot({path:output+'/'+name+'-ios-incoming.png'});
  await p.locator('#incoming-call').getByRole('button',{name:'Join Call',exact:true}).click();
  await wait(p,'#call-stage.voice-only');assert.ok(await p.locator('#ios-call-header').isVisible());
  await p.screenshot({path:output+'/'+name+'-ios-voice.png'});
  assert.deepEqual(errors,[]);
  console.log(name+' list, thread, incoming, voice/video, compact controls, iOS breakpoints, camera picker, minimize/restore passed');
 } finally { await browser.close(); }
}
const browser=await chromium.launch({channel:'chrome'});
try{
 const {p,errors}=await setup(browser,{viewport:{width:1366,height:900}},true);
 await p.locator('.dm-row[data-open=qa-direct]').click();await wait(p,'.message.mine .message-text');
 assert.equal(await p.locator('.simple-chat-shell>.sidebar').isVisible(),true);assert.equal(await p.locator('.ios-new-message').isVisible(),false);
 assert.equal(await p.locator('.message.mine .message-text').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(25, 99, 216)');
 await fixtureEngine(p);await p.getByRole('button',{name:'Start Video Call',exact:true}).click();await wait(p,'#call-stage:not([hidden])');
 assert.equal(await p.locator('#ios-call-header').isVisible(),false);assert.equal(await p.locator('#composer').isVisible(),true);assert.deepEqual(errors,[]);
 console.log('Desktop split layout, original bubbles, embedded call, and composer unchanged');
}finally{await browser.close();}

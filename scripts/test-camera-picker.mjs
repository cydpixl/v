import assert from 'node:assert/strict';
import {chromium,webkit,devices} from 'playwright';
import {cameraChoices,openCameraStream} from '../src/camera-devices.mjs';

const phone=[
 {kind:'videoinput',deviceId:'front',label:'Front Camera'},
 {kind:'videoinput',deviceId:'front-wide',label:'Front Ultra Wide Camera'},
 {kind:'videoinput',deviceId:'back',label:'Back Camera'},
 {kind:'videoinput',deviceId:'ultra',label:'Back Ultra Wide Camera'},
 {kind:'videoinput',deviceId:'tele',label:'Back Telephoto Camera'},
 {kind:'audioinput',deviceId:'mic',label:'Microphone'}
];
assert.equal(cameraChoices([...phone,phone[0]],null,{mobile:true}).length,5);
assert.deepEqual(cameraChoices([],null,{mobile:true}).map(c=>c.facingMode),['user','environment']);
assert.deepEqual(cameraChoices([],null,{mobile:false}),[]);
let count=0;
await assert.rejects(openCameraStream({getUserMedia:async()=>{count++;throw new DOMException('Unavailable','OverconstrainedError');}},{deviceId:'ultra',strict:true}),{name:'OverconstrainedError'});
assert.equal(count,1,'Never silently grab a different camera after a deliberate choice');
let stopped=0;const wrong={getSettings:()=>({deviceId:'front'}),stop:()=>stopped++};
await assert.rejects(openCameraStream({getUserMedia:async()=>({getTracks:()=>[wrong],getVideoTracks:()=>[wrong]})},{deviceId:'ultra',strict:true}),/unavailable/);
assert.equal(stopped,1);

const base=process.env.QA_SITE||'http://127.0.0.1:5219';
for(const [name,launch] of [['Chrome',()=>chromium.launch({channel:'chrome'})],['WebKit',()=>webkit.launch()]]){
 const b=await launch();
 try{
  const p=await b.newPage({...devices['iPhone 14']});
  await p.route('**/camera-qa',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><button id="open">Choose Camera</button>'}));
  await p.goto(base+'/camera-qa');
  await p.evaluate(async catalog=>{
   const {CallEngine}=await import('/src/call.js');
   const {openCameraPicker}=await import('/src/camera-picker.mjs');
   window.cameraQA={requests:[],replacements:[],stops:[],exclusive:false,fail:false};const q=window.cameraQA;
   const track=(id,kind='video')=>({label:catalog.find(d=>d.deviceId===id)?.label,readyState:'live',getSettings:()=>({deviceId:id,facingMode:id.startsWith('front')?'user':'environment'}),stop(){this.readyState='ended';q.stops.push(id);},kind});
   const stream=t=>({getTracks:()=>[t],getVideoTracks:()=>[t]});
   q.engine=new CallEngine({user:{uid:'qa'},settings:{camera:'front',facing:'user'},api:async()=>{}});const e=q.engine;
   Object.assign(e,{info:{id:'fixture'},closed:false,generation:1,cameraWanted:true,camera:stream(track('front')),mic:stream(track('mic','audio'))});
   e.publish=()=>{};
   e.links.set('peer',{replace:async(slot,t)=>q.replacements.push([slot,t?.getSettings().deviceId])});
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{enumerateDevices:async()=>catalog,getUserMedia:async c=>{
    q.requests.push(c);const id=c.video.deviceId?.exact;
    if(q.exclusive&&e.camera?.getVideoTracks()[0].readyState==='live')throw new DOMException('Busy','NotReadableError');
    if(q.fail&&id==='tele')throw new DOMException('Unavailable','NotReadableError');
    return stream(track(id));
   }}});
   const modal=(title,html)=>{const d=document.createElement('dialog');d.setAttribute('aria-label',title);d.innerHTML=html;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d};
   document.querySelector('#open').onclick=()=>openCameraPicker({modal,track:e.camera?.getVideoTracks()[0],onChoose:c=>e.selectCamera(c)});
  },phone);
  const open=p.getByRole('button',{name:'Choose Camera',exact:true});
  await open.click();
  await p.getByRole('button',{name:'Front Ultra Wide Camera',exact:true}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Front Camera',exact:true}).getAttribute('aria-pressed'),'true');
  await p.getByRole('button',{name:'Back Ultra Wide Camera',exact:true}).click();
  await p.getByRole('dialog',{name:'Choose camera'}).waitFor({state:'hidden'});
  const initial=await p.evaluate(()=>({req:cameraQA.requests[0],replacement:cameraQA.replacements[0],stops:cameraQA.stops,mic:cameraQA.engine.mic.getTracks()[0].readyState}));
  assert.deepEqual(initial.replacement,['camera','ultra']);
  assert.deepEqual(initial.req.video.deviceId,{exact:'ultra'});assert.equal(initial.req.audio,false);assert.deepEqual(initial.stops,['front']);assert.equal(initial.mic,'live');
  // On single-capture hardware, retry once after releasing the old camera.
  await p.evaluate(()=>{cameraQA.exclusive=true});
  await open.click();await p.getByRole('button',{name:'Front Ultra Wide Camera',exact:true}).click();
  await p.getByRole('dialog',{name:'Choose camera'}).waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>cameraQA.engine.settings.camera),'front-wide');
  // After a failed switch, restore the previous camera and keep speaking.
  await p.evaluate(()=>{cameraQA.fail=true});
  await open.click();await p.getByRole('button',{name:'Back Telephoto Camera',exact:true}).click();
  await p.getByText('Could not switch cameras. Try another option.').waitFor();
  assert.equal(await p.evaluate(()=>cameraQA.engine.camera.getVideoTracks()[0].getSettings().deviceId),'front-wide');
  assert.equal(await p.evaluate(()=>cameraQA.engine.mic.getTracks()[0].readyState),'live');
  assert.ok(await p.evaluate(()=>cameraQA.replacements.every(([slot])=>slot==='camera')));
  console.log(name+': picker, exact physical-device selection, camera-only replacement, single-camera retry, and restoring the prior camera pass');
 }finally{await b.close();}
}


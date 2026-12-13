import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const BASE='http://127.0.0.1:4333';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4333','--strictPort'],{env:{...process.env,VELA_QA:'1'},stdio:'inherit',windowsHide:true});
let b;
try {
 for(let i=0;i<80;i++){try{if((await fetch(BASE)).ok)break}catch{} await new Promise(r=>setTimeout(r,250))}
 b=await chromium.launch({channel:'chrome'});
 const me={uid:'me',name:'Pixl',handle:'pixl',status:'online'},other={uid:'friend',name:'Friend',handle:'friend',status:'online'};
 const conv={id:'qa',kind:'direct',updated:Date.now(),members:[me,other]};
 for(const width of [1440,390,320]){
  const p=await b.newPage({viewport:{width,height:880},hasTouch:width<500,isMobile:width<500,serviceWorkers:'block'});
  const calls=[];let posts=0;
  await p.addInitScript(()=>{
   window.camRequests=[];window.camTracks=[];window.micTracks=[];
   const inputs=[{kind:'videoinput',deviceId:'front',label:'Front camera'},{kind:'videoinput',deviceId:'rear',label:'Back camera'}];
   Object.defineProperty(navigator.mediaDevices,'enumerateDevices',{value:async()=>inputs});
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async ({video,audio})=>{
    if(audio){
     if(window.denyMic)throw new DOMException('Denied','NotAllowedError');
     const context=new AudioContext(), stream=context.createMediaStreamDestination().stream;
     window.micTracks.push(stream.getAudioTracks()[0]);
     return stream;
    }
    const id=video.deviceId?.exact||'front';window.camRequests.push(id);
    if(window.denyCamera)throw new DOMException('Denied','NotAllowedError');
    const c=document.createElement('canvas');c.width=320;c.height=240;
    const ctx=c.getContext('2d');const draw=()=>{ctx.fillStyle=id==='rear'?'#4695f9':'#f75463';ctx.fillRect(0,0,320,240);ctx.fillStyle='#fff';ctx.fillText(id,12,18);};
    draw();const s=c.captureStream(20), t=s.getVideoTracks()[0],timer=setInterval(draw,75),stop=t.stop.bind(t);
    t.getSettings=()=>({deviceId:id,facingMode:id==='rear'?'environment':'user'});
    t.stop=()=>{clearInterval(timer);stop()};window.camTracks.push(t);return s;
   }});
  });
  await p.route('**/api/**',async r=>{
   const u=new URL(r.request().url()), path=u.pathname.replace(/^.*\/api/,'');
   const res=data=>r.fulfill({json:data});
   if(path==='/me')return res({user:me});
   if(path==='/state')return res({user:me,conversations:[conv],friends:[],blocks:[],blockedBy:[]});
   if(path==='/conversations/qa/messages'&&r.request().method()==='POST'){posts++;const j=r.request().postDataJSON();return res({message:{id:j.id,conversation:'qa',sender:'me',text:j.text,created:Date.now(),attachment:{id:'photo',name:'Vela photo.jpg',type:'image/jpeg'}}});}
   if(path==='/conversations/qa/messages')return res({messages:[],more:false});
   if(path==='/preferences')return res({preferences:{},conversations:{},hidden:[]});
   if(path==='/ticket')return res({ticket:'fixture'});
   if(path==='/chat-uploads'){const next=r.request().postDataJSON();assert.equal(next.conversation,'qa');assert.match(next.type,/^(image\/jpeg|video\/(mp4|webm))$/);assert(next.size>500);calls.push(next);return res({id:'mock'});}
   if(path==='/chat-uploads/mock')return res({upload:{id:'fixture-upload',...calls.at(-1)}});
   return res({});
  });
  await p.routeWebSocket(/\/api\//,ws=>ws.onMessage(()=>{}));
  await p.goto(BASE);
  p.setDefaultTimeout(9500); await p.locator('[data-conv="qa"]').click();
  const button=p.getByRole('button',{name:'Open camera',exact:true});
  await button.waitFor(); assert.deepEqual(await p.evaluate(()=>window.camRequests),[]);
  await button.click();
  const d=p.getByRole('dialog',{name:'Camera',exact:true});
  const shutter=d.getByRole('button',{name:'Take photo',exact:true});
  await p.waitForFunction(()=>document.querySelector('[data-capture]')?.disabled===false);
  await d.getByRole('combobox',{name:'Choose camera'}).selectOption({label:'Back camera'});
  await p.waitForFunction(()=>window.camRequests.at(-1)==='rear'&&document.querySelector('[data-capture]')?.disabled===false);
  assert.equal(await p.evaluate(()=>window.camTracks[0].readyState),'ended');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  await shutter.click();
  await d.getByRole('img',{name:'Captured photo'}).waitFor();
  assert.equal(await p.evaluate(()=>window.camTracks.at(-1).readyState),'ended');
  assert.equal(calls.length,0);
  await d.getByRole('button',{name:'Retake'}).click();
  await p.waitForFunction(()=>document.querySelector('[data-capture]')?.disabled===false);
  await shutter.click();
  await d.getByRole('button',{name:'Use photo'}).click();
  await p.locator('.tray-item:not(.busy)').waitFor();
  assert.equal(calls.length,1);assert.equal(posts,0);
  await p.getByRole('button',{name:'Send',exact:true}).click();
  await p.waitForSelector('#messages [data-message], #messages .msg');
  assert.equal(posts,1);
  await button.click();
  const record=d.getByRole('button',{name:'Record video'});
  const finish=d.getByRole('button',{name:'Stop recording'});
  await record.click();
  await finish.waitFor();
  assert.equal(await d.getByRole('combobox').isDisabled(),true);
  await p.waitForTimeout(550);
  await finish.click();
  await p.waitForFunction(()=>document.querySelector('[data-review]')?.readyState>=2);
  assert.equal(await p.evaluate(()=>window.micTracks.at(-1).readyState),'ended');
  assert.equal(await p.evaluate(()=>window.camTracks.at(-1).readyState),'ended');
  assert.equal(calls.length,1);
  await d.getByRole('button',{name:'Retake'}).click();
  await p.evaluate(()=>window.denyMic=true);
  await record.click();
  await d.getByRole('status').getByText(/without sound/).waitFor();
  await p.waitForTimeout(550);
  await finish.click();
  await p.waitForFunction(()=>document.querySelector('[data-review]')?.readyState>=2);
  await d.getByRole('button',{name:'Use video'}).click();
  await p.locator('.tray-item:not(.busy)').waitFor();
  assert.equal(calls.length,2);assert.match(calls[1].type,/^video\//);assert.equal(posts,1);
  await p.getByRole('button',{name:'Send',exact:true}).click();
  await p.waitForFunction(()=>!document.querySelector('.tray-item'));
  assert.equal(posts,2);
  await button.click();
  await p.evaluate(()=>window.denyMic=false);
  await record.click();
  await finish.waitFor();
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>[window.micTracks.at(-1),window.camTracks.at(-1)].every(t=>t.readyState==='ended'));
  await p.evaluate(()=>window.denyCamera=true);
  await button.click();await d.getByRole('status').getByText(/allow camera access/i).waitFor();
  await p.keyboard.press('Escape');await d.waitFor({state:'hidden'});
  console.log(width+'px: named camera switch, cleanup, preview, retake, photo and video preview, draft, explicit send and permission handling.');
  await p.close();
 }
}finally{await b?.close();server.kill()}

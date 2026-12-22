import {chromium,webkit} from 'playwright';
import {createServer} from 'vite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createArcadeState,arcadeAction,publicArcadeState} from '../src/games/arcade-model.mjs';
process.env.VELA_QA='1';
const dev=await createServer({server:{host:'127.0.0.1',port:5441,strictPort:true,hmr:false},logLevel:'error'});
await dev.listen();
const BASE='http://127.0.0.1:5441/',flags=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'];
const apple=process.argv.includes('webkit');
const b=apple?await webkit.launch():await chromium.launch({channel:'chrome',args:flags});
const users=[{uid:'alice',name:'Aurora',handle:'aurora'},{uid:'bea',name:'Mika',handle:'mika'}].map((p,i)=>({...p,status:'online',last_seen:Date.now()}));
const peers=new Map(), errors=[],shots=apple?'qa-next/webkit':'qa-next';
fs.mkdirSync(shots,{recursive:true});
// Two valid frames cycling between violet and blue, with a GIF89a animation loop.
const gif=Buffer.from('47494638396101000100800000794dfc149bf5'+'21ff0b4e45545343415045322e300301000000'+'21f904000c0000002c0000000001000100000202440100'+'21f904000c0000002c00000000010001000002024c0100'+'3b','hex');
const call={id:'sample-call',kind:'video',conversation:'test',status:'active',caller:'alice'};
const room='f5837883-1528-4556-9f20-7eb4ad847555';
const otherWs=new Map();let match=null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wait=async(fn,msg)=>{for(let i=0;i<80;i++){if(await fn())return;await sleep(100);}throw Error(msg);};
const shot=(p,tag)=>p.screenshot({path:shots+'/'+tag+'.png',animations:'disabled'});
async function pageFor(i,width,height){
  const mobile=width<700,me=structuredClone(users[i]),other=users[1-i],bio={banner:'#7c60e5',bio:'I love small adventures.',pronouns:'they/them'};
  const p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,permissions:apple?[]:['camera','microphone'],serviceWorkers:'block'});
  p.setDefaultTimeout(5500);p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message);});p.on('console',m=>{if(m.type()==='error')console.log('browser',m.text().slice(0,110));});
  const messages=[{id:'1',sender:'alice',conversation:'test',text:'Hey! Are we still on for tonight?',created:Date.now()-90000},{id:'2',sender:'bea',conversation:'test',text:'Yeah. One more round?',created:Date.now()-20000}];
  const conv={id:'test',kind:'direct',updated:Date.now(),members:[me,other],preview:'Yeah. One more round?'};
  const uploads=[],sent=[];
  await p.route('https://**',r=>r.abort());
  await p.route('**/api/**',r=>{
    const req=r.request(),path=new URL(req.url()).pathname.slice(4),reply=data=>r.fulfill({json:data}),method=req.method();
    if(path==='/me'){if(method==='PUT')Object.assign(me,req.postDataJSON());return reply({user:me});}
    if(path==='/profiles/'+me.uid){if(method==='PUT')Object.assign(bio,req.postDataJSON());return reply({profile:{...me,...bio}});}
    if(path==='/state')return reply({user:me,conversations:[conv],friends:[{...other,status:'accepted',id:'sample'}],blocks:[],blockedBy:[]});
    if(path==='/conversations/test/messages'){
      if(method==='POST'){const item=req.postDataJSON();sent.push(item);
        const msg={...item,conversation:'test',sender:me.uid,created:Date.now(),attachment:item.gif?{kind:'gif',name:'Wave',url:'data:image/gif;base64,'+gif.toString('base64')}:item.upload?uploads.at(-1):null};
        messages.push(msg);return reply({message:msg});}
      return reply({messages,more:false});
    }
    if(path==='/gifs'){const more=new URL(req.url()).searchParams.get('offset')==='0';return reply({items:[{name:'Wave',id:more?'Wave1':'Wave2',url:'https://media.giphy.com/synthetic-wave.gif'}],nextOffset:more?1:2,more});}
    if(path==='/preferences')return reply({preferences:{},conversations:{}});
    if(path==='/ticket')return reply({ticket:'fixture'});
    if(path==='/chat-uploads'){const f=req.postDataJSON();f.id='sample'+uploads.length;uploads.push(f);return reply({id:f.id});}
    if(path.startsWith('/chat-uploads/'))return reply({upload:uploads.at(-1)});
    if(path==='/conversations/test/calls'||path.includes('/calls/'))return reply({call,members:users});
    if(path==='/ice')return reply({iceServers:[],relay:false});
    if(path==='/arcade-rooms'){
      if(method==='POST'){match=createArcadeState(req.postDataJSON().game,['alice','bea']);return reply({id:room});}
      return reply({items:match?[{id:room,host:'alice',guest:'bea',guest_name:'Mika',host_name:'Aurora',game:match.game,invite_status:'pending'}]:[]});
    }
    if(path.startsWith('/arcade-rooms/'))return reply({ticket:'fixture',id:room});
    return reply({});
  });
  await p.route('https://media.giphy.com/**',r=>r.fulfill({contentType:'image/gif',body:gif}));
  await p.routeWebSocket(/\/api\//,ws=>{
    const url=new URL(ws.url());
    if(url.pathname.includes('/arcade-rooms/')){
      otherWs.set(me.uid,ws);
      const update=()=>{for(const [uid,w]of otherWs)w.send(JSON.stringify({type:'state',state:publicArcadeState(match,uid)}));};
      ws.onMessage(raw=>{const m=JSON.parse(raw);if(m.type==='ping')return;arcadeAction(match,me.uid,m);update();});
      ws.onClose(()=>otherWs.delete(me.uid));update();return;
    }
    if(!url.pathname.includes('/calls/'))return ws.onMessage(()=>{});
    const peer={uid:me.uid,device:url.searchParams.get('device'),state:{camera:true,mic:true},ws};
    peers.set(me.uid,peer);
    const data=({ws,...rest})=>rest;
    ws.onMessage(raw=>{
      const m=JSON.parse(raw);
      if(m.type==='ping'){ws.send(JSON.stringify({type:'pong'}));return;}
      if(m.type==='state')peer.state=m.state;
      for(const [uid,t] of peers)if(uid!==me.uid&&(!m.to||m.to===uid))t.ws.send(JSON.stringify({...m,from:me.uid,uid:me.uid,device:peer.device}));
    });
    ws.send(JSON.stringify({type:'peers',peers:[...peers.values()].map(data),status:'active'}));
    for(const [uid,t]of peers)if(uid!==me.uid)t.ws.send(JSON.stringify({type:'peer-joined',...data(peer)}));
    ws.onClose(()=>{peers.delete(me.uid);for(const t of peers.values())t.ws.send(JSON.stringify({type:'peer-left',...data(peer)}));});
  });
  await p.goto(BASE);await p.locator('[data-conv="test"]').click();
  await p.locator('#composer').waitFor();
  return {p,me,bio,uploads,sent};
}

async function callQA(){
  const A=await pageFor(0,1280,810),B=await pageFor(1,390,844),a=A.p,z=B.p;
  const open=async p=>{await p.locator('[data-act=moments]').click();await p.locator('.moment-dialog video').waitFor();};
  const ready=async p=>p.waitForFunction(()=>[...document.querySelectorAll('.call-tile.video-on video')].filter(v=>v.videoWidth&&v.readyState>=2).length===2,null,{timeout:11000});
  for(const p of [a,z]){
    await p.locator('button[data-a=video]').click();
    await p.locator('[data-act=moments]').waitFor();
    await p.evaluate(()=>{
      window.draws=[];
      const paint=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(...args){
        if(this.canvas.closest('.moment-preview'))draws.push(args[0].closest('.call-tile')?._t?.uid);
        return paint.apply(this,args);
      };
    });
  }
  await ready(a);await ready(z);
  await shot(z,'phone-call');await shot(a,'desktop-call');
  await open(z);await z.locator('[data-burst="2"]').click();
  await a.locator('.moment-burst').first().waitFor();await shot(a,'desktop-reaction');assert.equal(await a.locator('.moment-burst').first().textContent(),'🔥');
  await a.locator('.moment-burst').first().waitFor({state:'detached'});
  await open(z);await z.locator('[data-toggle-camera]').click();await z.waitForFunction(()=>document.querySelector('.moment-dialog [data-photo]')?.disabled);
  assert.equal(await z.locator('.moment-dialog [data-clip]').isDisabled(),true);
  await z.locator('[data-toggle-camera]').click();await ready(z);await ready(a);
  await z.locator('.moment-dialog [data-close]').click();
  console.log('PASS live remote reaction, expiry, camera toggle and disabled capture while off.');
  await open(a);await a.locator('[data-fit]').click();await a.locator('[data-mirror]').click();
  await a.locator('[data-bursts]').waitFor();await shot(a,'desktop-controls');
  await a.locator('[data-photo]').click();await a.locator('.moment-result img').waitFor();
  assert.deepEqual(await a.evaluate(()=>draws),['alice']);assert.equal(A.uploads.length,0);
  await a.locator('.moment-result [data-attach]').click();await a.locator('.tray-item:not(.busy)').waitFor();assert.equal(A.uploads[0].type,'image/png');assert.equal(A.sent.length,0);
  console.log('PASS self-only camera screenshot rendered only local stream, draft requires explicit click and no send.');
  await a.evaluate(()=>draws.length=0);
  await open(a);await a.locator('[data-scope=all]').click();await a.locator('[data-photo]').click();
  await z.locator('[data-decline]').click();await a.locator('.moment-ask').waitFor({state:'detached'});
  assert.deepEqual(await a.evaluate(()=>draws),[]);assert.equal(await a.locator('.moment-result').count(),0);
  console.log('PASS declined capture produced no frame.');
  await open(z);await z.locator('[data-scope=all]').click();await shot(z,'phone-controls');await z.locator('[data-photo]').click();
  await a.locator('[data-allow]').click();await z.locator('.moment-result img').waitFor();
  assert.deepEqual((await z.evaluate(()=>draws)).sort(),['alice','bea']);
  await shot(z,'phone-result');await z.locator('.moment-result [data-close]').click();
  console.log('PASS approved entire-call screenshot includes both cameras over genuine RTC peer links.');
  await open(a);await a.locator('[data-clip]').click();await a.locator('[data-finish]').waitFor();await sleep(1250);
  await a.locator('[data-finish]').click();await a.waitForFunction(()=>document.querySelector('.moment-result video')?.readyState>=1);
  assert.deepEqual(await a.evaluate(()=>[...new Set(draws)]),['alice']);await a.locator('.moment-result [data-close]').click();
  console.log('PASS local clip playable and isolated from other participants.');
  await open(z);await z.locator('[data-clip]').click();await z.locator('[data-finish]').waitFor();
  const started=Date.now();await z.locator('.moment-result video').waitFor({timeout:20000});const elapsed=Date.now()-started;
  assert.ok(elapsed>=13900&&elapsed<20000);await z.locator('.moment-result [data-close]').click();
  console.log('PASS 15-second auto-stop in '+elapsed+'ms.');
  await sleep(200);
  await open(a);await a.locator('[data-scope=all]').click();await a.locator('[data-clip]').click();await z.locator('[data-allow]').click();
  await a.locator('[data-finish]').waitFor();await sleep(1400);await shot(z,'phone-active-consent');
  await a.locator('[data-finish]').click();await a.waitForFunction(()=>document.querySelector('.moment-result video')?.readyState>=1);
  assert.deepEqual((await a.evaluate(()=>[...new Set(draws)])).sort(),['alice','bea']);
  await a.locator('.moment-result [data-close]').click();console.log('PASS approved shared clip decodes in Chrome.');
  await open(z);await z.locator('[data-scope=all]').click();await z.locator('[data-clip]').click();await a.locator('[data-allow]').click();
  await z.locator('[data-finish]').waitFor();await a.locator('[data-revoke]').click();await z.locator('.moment-ask').waitFor({state:'detached'});
  assert.equal(await z.locator('.moment-result').count(),0);console.log('PASS consent withdrawal discards recording.');
  await sleep(8400);
  await open(a);await a.locator('[data-scope=all]').click();await a.locator('[data-clip]').click();await z.locator('[data-allow]').click();
  await a.locator('[data-finish]').waitFor();
  peers.get('alice').ws.send(JSON.stringify({type:'peer-left',uid:'bea',device:peers.get('bea').device}));
  await a.locator('.moment-ask').waitFor({state:'detached'});await sleep(500);
  assert.equal(await a.locator('.moment-result').count(),0);console.log('PASS roster change aborts recording.');
  for(const p of [a,z])await p.close();
}
try{
 if(process.argv.includes('calls'))await callQA();
 else await uiQA();
 assert.deepEqual(errors,[]);
} catch(error){
 for(const [i,p]of b.contexts().flatMap(c=>c.pages()).entries())await shot(p,'failure-'+i).catch(()=>{});
 throw error;
} finally {await b.close();await dev.close();}
async function uiQA() {
 const A=await pageFor(0,1360,810),B=await pageFor(1,390,844),a=A.p,z=B.p;
 const click=(p,s)=>p.locator(s).first().click();
 const over=async p=>{assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);};
 const menu=async(p,label)=>{await click(p,'button[data-a=attach]');await p.getByText(label,{exact:true}).last().click();};
 const game=async(p,id)=>{await click(p,'[data-game="'+id+'"]');await click(p,'[data-solo]');await p.locator('.game-board').waitFor();};
 const close=(p,d)=>click(p,'.'+d+' [data-close]');
 const status=async(p,label)=>wait(async()=>(await p.locator('[data-game-status]').innerText()).includes(label),label);
 const draw=async p=>{
   const canvas=p.locator('.paper-desk canvas');
   await canvas.waitFor();await sleep(260);
   const rect=await canvas.boundingBox();
   await p.mouse.move(rect.x+rect.width*.15,rect.y+rect.height*.4);await p.mouse.down();
   for(let i=1;i<=60;i++)await p.mouse.move(rect.x+rect.width*(.15+i/86),rect.y+rect.height*(.5+.2*Math.sin(i*.22)));
   await p.mouse.up();
   assert.equal(await p.locator('.paper-dialog [data-undo]').isEnabled(),true);
   await click(p,'.paper-dialog [data-undo]');assert.equal(await p.locator('.paper-dialog [data-attach]').isDisabled(),true);
   await click(p,'.paper-dialog [data-redo]');assert.equal(await p.locator('.paper-dialog [data-attach]').isEnabled(),true);
 };
 if(!process.argv.includes('mobile')) {
 await shot(a,'desktop-chat');await shot(z,'phone-chat');
 if(!process.argv.includes('games')){
 await click(a,'button[data-a=emoji]');await a.locator('.picker .emo').first().waitFor();await shot(a,'desktop-emoji');
 await click(a,'.picker [data-tone="4"]');await a.locator('.picker input').fill('wave');await sleep(300);await click(a,'.picker [title=":wave:"]');
 assert.equal(await a.locator('#composer').inputValue(),'👋🏾');await a.locator('#composer').fill('');
 await click(z,'button[data-a=emoji]');await click(z,'.picker button[data-tab=gif]');await z.locator('.picker input').fill('friends');
 await sleep(460);await shot(z,'phone-gif');await click(z,'.picker [data-more]');await z.locator('.picker [data-gif]').nth(1).click();await wait(()=>B.sent.some(x=>x.gif==='Wave2'),'No GIF posted');
 console.log('PASS desktop emoji insertion, mobile GIF search and send by ID.');
 await click(a,'button[data-a=draw]');await draw(a);await shot(a,'desktop-drawing');
 await click(a,'.paper-dialog [data-attach]');await a.locator('.tray-item:not(.busy)').waitFor();
 assert.equal(A.uploads[0].type,'image/png');assert.equal(A.sent.length,0);
 await a.locator('#composer').press('Enter');await wait(()=>A.sent.length>0,'No drawing posted');
 await menu(z,'Draw');await draw(z);await shot(z,'phone-drawing');await over(z);
 await click(z,'.paper-dialog [data-attach]');await z.locator('.tray-item:not(.busy)').waitFor();
 assert.equal(B.uploads[0].type,'image/png');assert.equal(B.sent.length,1);
 console.log('PASS desktop/mobile drawing, undo, redo, PNG draft and send.');
 await click(a,'button[data-a=settings]');await a.locator('form[data-profile]').waitFor();await sleep(180);await shot(a,'desktop-profile');
 const photo=Buffer.from(await a.evaluate(()=>{const c=document.createElement('canvas');c.width=500;c.height=280;const g=c.getContext('2d');const grad=g.createLinearGradient(0,0,500,150);grad.addColorStop(0,'#653bea');grad.addColorStop(1,'#04c6ee');g.fillStyle=grad;g.fillRect(0,0,500,280);g.fillStyle='#fff';g.font='bold 80px Arial';g.fillText('A',200,155);return c.toDataURL().split(',')[1]}),'base64');
 const setPhoto=(name,mimeType,buffer)=>a.locator('.avatar-upload input').setInputFiles({name,mimeType,buffer});
 await setPhoto('art.png','image/png',photo);await click(a,'[data-rotate]');await a.locator('.pf-crop canvas').press('ArrowLeft');await a.locator('[aria-label="Zoom photo"]').fill('1.1');await shot(a,'desktop-crop');await click(a,'[data-use]');
 await a.locator('form[data-profile] [name=bio]').fill('New status');await click(a,'button[data-banner]');
 await click(a,'form[data-profile] button.primary');await wait(()=>A.me.avatar?.startsWith('data:image/webp')&&A.bio.bio==='New status','Profile not saved');
 await setPhoto('wave.gif','image/gif',gif);await a.locator('.pf-gif img').waitFor();
 if(!apple)assert.equal(await a.evaluate(async()=>{const body=await (await fetch(document.querySelector('.pf-gif img').src)).arrayBuffer();const dec=new ImageDecoder({data:body,type:'image/gif'});await dec.tracks.ready;const n=dec.tracks.selectedTrack.frameCount;dec.close();return n;}),2);
 await click(a,'[data-use]');await click(a,'form[data-profile] button.primary');
 await wait(()=>A.me.avatar==='data:image/gif;base64,'+gif.toString('base64'),'Raw GIF bytes changed');
 console.log('PASS static avatar crop, rotate, zoom, profile edit and byte-preserving GIF avatar.');
 await click(a,'button[data-page=appearance]');assert.equal(await a.locator('button.theme-card').count(),9);
 for(const [t,hex] of [['night','#0a0d19'],['black','#000'],['ember','#190e0d'],['violet','#130e1e'],['spruce','#081714'],['light','#f6f7f9'],['dark','#0e0f13'],['ocean','#04151e']]){await click(a,'button[data-theme='+t+']');assert.equal(await a.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()),hex);}
 await shot(a,'desktop-themes');assert.equal(await a.locator('html').getAttribute('data-theme'),'ocean');
 await a.reload();await a.locator('[data-conv=test]').waitFor();assert.equal(await a.locator('html').getAttribute('data-theme'),'ocean');await click(a,'[data-conv=test]');
 console.log('PASS 9 themes and saved selection after reload.');
 }
 await click(a,'.side-actions button[data-a=games]');await menu(z,'Play a game');await z.locator('.game-picks').waitFor();await shot(z,'phone-games');await shot(a,'desktop-games');
 for(const [id,sel] of [['connect-four','[data-cell="3"]'],['tic-tac-toe','[data-cell="4"]'],['rock-paper-scissors','[data-hand=rock]'],['reversi','.game-board .legal'],['chess','[data-square=e2]']]){
   await game(z,id);await click(z,sel);
   if(id==='chess'){await shot(z,'phone-chess');await click(z,'[data-square=e4]');}
   await sleep(780);await shot(z,'phone-'+id);await over(z);
   const info=await z.evaluate(()=>JSON.parse(window.render_game_to_text()));
   if(id==='rock-paper-scissors')assert.equal(info.state.mode,'round-over');else assert.equal(info.state.turn,'you');
   if(id==='connect-four'||id==='tic-tac-toe')assert.equal(info.state.board.filter(Boolean).length,2);
   if(id==='reversi')assert.equal(info.state.board.filter(Boolean).length,6);
   if(id==='chess')assert.ok(info.state.fen.endsWith(' 2'));
   console.log('PASS practice '+id);
   await click(z,'[data-games-back]');
 }
 await click(a,'[data-game=tic-tac-toe]');await click(a,'[data-invite=bea]');await a.locator('[data-ready]').waitFor();
 await close(z,'games-dialog');await menu(z,'Play a game');await click(z,'[data-room]');
 await click(a,'[data-ready]');await click(z,'[data-ready]');
 for(const [p,i]of [[a,0],[z,3],[a,1],[z,4],[a,2]])await click(p,'[data-cell="'+i+'"]');
 await status(a,'You won');await status(z,'Aurora won');await shot(a,'desktop-win');await shot(z,'phone-loss');
 console.log('PASS two-party invite, ready, alternating moves, both clients see result.');
 await close(z,'games-dialog');}
 await click(z,'button[data-a=back]');await click(z,'button[data-a=settings]');await sleep(420);
 assert.equal(await z.evaluate(()=>innerWidth===document.documentElement.clientWidth),true);
 await click(z,'button[data-page=profile]');
 await z.locator('form[data-profile]').waitFor();await sleep(280);await shot(z,'phone-profile');await over(z);
 assert.ok((await z.locator('.avatar-upload').boundingBox()).x<320);
 await click(z,'.settings-back');await click(z,'button[data-page=appearance]');await sleep(300);await shot(z,'phone-themes');
 assert.ok((await z.locator('.theme-card.t-spruce').boundingBox()).x<342);
 await click(z,'button[data-theme=violet]');await close(z,'settings-modal');
 const small=await pageFor(0,320,590);await menu(small.p,'Play a game');await game(small.p,'chess');await shot(small.p,'small-chess');await over(small.p);
 console.log('PASS mobile profile and narrow phone layouts.');
}

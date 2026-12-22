import {modal,toast,iconButton} from '../ui/kit.js';
import {icon} from '../ui/icons.js';
import {escape as e,mediaError} from '../util.js';
import {cameraChoices} from '../camera-devices.mjs';

const channelName = 'vela-moments-1', maxSeconds = 15;
const active = track=>track?.readyState==='live'&&track.enabled&&!track.muted;
const reactions = ['💜','👏','🔥','😂','🎉','👍'];
const send=(link,data)=>{try{if(link?.moments?.readyState!=='open')return false;link.moments.send(JSON.stringify(data));return true;}catch{return false;}};

// Consent travels over the existing authenticated WebRTC links, never as a
// replayable chat message. A missing channel or a legacy client fails closed.
export function connectMoments(link){
  const {pc,uid,engine}=link;
  const current=()=>!engine.closed&&engine.links.get(uid)===link;
  const attach=channel=>{
    if(channel.label!==channelName||link.moments){channel.close();return;}
    link.moments=channel;
    channel.onclose=channel.onopen=()=>{if(current())engine.dispatchEvent(new Event('moment-link'));};
    channel.onmessage=ev=>{
      if(!current()||typeof ev.data!=='string'||ev.data.length>170)return;
      let data;try{data=JSON.parse(ev.data);}catch{return;}
      if(!data||typeof data!=='object')return;
      engine.dispatchEvent(new CustomEvent('moment-message',{detail:{uid,data,link}}));
    };
  };
  try{
    if(engine.user.uid<uid)attach(pc.createDataChannel(channelName,{ordered:true}));
    else pc.ondatachannel=ev=>attach(ev.channel);
  }catch{/* Voice/video still works where data channels are unavailable. */}
}

function preview(file,attach) {
  const clip=file.type.startsWith('video/'), url=URL.createObjectURL(file);
  const d=modal(clip?'Your clip':'Your screenshot',`
    <div class="moment-preview">${clip?'<video controls playsinline></video>':'<img alt="Screenshot preview">'}</div>
    <div class="moment-buttons"><a class="btn ghost" download="${e(file.name)}" href="${e(url)}">${icon('download',17)} Save</a>
    <button class="btn primary" data-attach>${icon('plus',17)} Add to chat</button></div>`,{className:'moment-result',wide:true,onclose:()=>URL.revokeObjectURL(url)});
  d.querySelector(clip?'video':'img').src=url;
  d.querySelector('[data-attach]').onclick=()=>{if(attach(file)!==false)d.close();};
}

export function createMoments(ctx,stage) {
  const {engine,S,user,savePrefs,attachCapture}=ctx;
  let panel, job, epoch=0;
  const cooldown=new Map(),lastBurst=new Map();
  function roster(){return [...engine.remote.keys()].sort().map(uid=>({uid,link:engine.links.get(uid)}));}
  function stable(op){
    if(!op||engine.closed||engine.info?.id!==op.call||document.hidden)return false;
    if(!op.all)return true;
    const now=roster();
    return now.length===op.peers.length&&now.every(({uid,link},i)=>uid===op.peers[i].uid&&link===op.peers[i].link&&link?.moments?.readyState==='open'&&link.pc.connectionState==='connected');
  }
  function finish(op,msg='',discard=true){
    if(job!==op)return;
    job=null;
    clearTimeout(op.timer);clearInterval(op.ticker);cancelAnimationFrame(op.frame);
    op.discard=discard;
    if(op.host)op.peers.forEach(({link})=>send(link,{t:'end',id:op.id}));
    else if(discard)send(op.requester,{t:'deny',id:op.id});
    if(op.recorder?.state==='recording')try{op.recorder.stop();}catch{}
    // These tracks are produced by our canvas and mixer, never the call tracks.
    op.output?.getTracks().forEach(t=>t.stop());op.audio?.close().catch(()=>{});
    op.dialog?.close();
    if(msg)toast(msg);
  }
  function reaction(uid,n){
    if(!Number.isInteger(n)||!reactions[n]||Date.now()-(lastBurst.get(uid)||0)<650)return;
    lastBurst.set(uid,Date.now());
    const target=[...stage.querySelectorAll('.call-tile')].find(t=>t._t?.uid===uid&&t._t?.kind==='camera')||stage;
    const burst=document.createElement('span');burst.className='moment-burst';burst.textContent=reactions[n];
    burst.setAttribute('role','status');burst.setAttribute('aria-label',(uid===S.user.uid?'You':user(uid).name)+' reacted '+reactions[n]);
    target.append(burst);setTimeout(()=>burst.remove(),1600);
  }
  function check(){
    if(job&&!stable(job))finish(job,'Capture cancelled. The call changed.');
    if(panel?.open){
      if(!engine.info||engine.closed)panel.close();
      else sync();
    }
  }
  engine.addEventListener('change',check);
  engine.addEventListener('moment-link',check);
  document.addEventListener('visibilitychange',check);
  addEventListener('pagehide',()=>{if(job)finish(job);});
  engine.addEventListener('moment-message',({detail:{uid,data,link}})=>{
    const {t,id,kind}=data;
    if(t==='react'){reaction(uid,data.n);return;}
    if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return;
    if(t==='ask'){
      if(!['photo','clip'].includes(kind)||job||document.hidden||Date.now()-(cooldown.get(uid)||0)<8000){send(link,{t:'deny',id});return;}
      cooldown.set(uid,Date.now());
      const op={id,kind,host:false,all:true,call:engine.info?.id,peers:roster(),requester:link};
      if(!stable(op)){send(link,{t:'deny',id});return;}
      job=op;
      const name=e(user(uid).name);
      const d=op.dialog=modal(kind==='clip'?'Allow a call clip?':'Allow a screenshot?',`
        <p><b>${name}</b> wants to save ${kind==='clip'?'up to '+maxSeconds+' seconds of everyone’s cameras and microphones':'one image of everyone’s cameras'}. No shared screens.</p>
        <div class="moment-buttons"><button class="btn ghost" data-decline>Decline</button><button class="btn primary" data-allow>Allow once</button></div>`,
        {className:'moment-ask',onclose:()=>finish(op)});
      d.querySelector('[data-decline]').focus();
      d.querySelector('[data-decline]').onclick=()=>finish(op);
      d.querySelector('[data-allow]').onclick=()=>{
        if(job!==op||!stable(op)||!send(link,{t:'yes',id})){finish(op);return;}
        op.allowed=true;
        d.querySelector('.modal-body').innerHTML='<p class="moment-status" role="status">Waiting for everyone to agree…</p><button class="btn ghost" data-revoke>Withdraw permission</button>';
        d.querySelector('[data-revoke]').onclick=()=>finish(op,'Capture cancelled.');
      };
      op.timer=setTimeout(()=>finish(op),24500);return;
    }
    const op=job;if(!op||op.id!==id||!stable(op))return;
    if(op.host){
      if(!op.peers.some(p=>p.link===link))return;
      if(t==='deny'){finish(op,'Capture cancelled. Everyone must agree.');return;}
      if(t==='yes'&&!op.started){
        op.approved.add(uid);
        if(op.approved.size===op.peers.length)begin(op);
        else op.dialog.querySelector('[data-count]').textContent=op.approved.size+' / '+op.peers.length;
      }
    }else if(op.requester===link){
      if(t==='end'){finish(op,'',false);return;}
      if(t==='start'&&op.allowed&&!op.started){
        op.started=true;clearTimeout(op.timer);
        op.timer=setTimeout(()=>finish(op),maxSeconds*1000+3500);
        op.dialog.querySelector('.moment-status').innerHTML='<i></i> '+(op.kind==='clip'?'Recording a call clip…':'Taking one screenshot…');
        op.dialog.querySelector('[data-revoke]').textContent='Stop and discard';
      }
    }
  });
  function request(kind,all){
    if(job||engine.closed||!engine.info)return;
    const op=job={id:crypto.randomUUID(),kind,host:true,all,call:engine.info.id,cid:engine.info.conversation,peers:all?roster():[],approved:new Set()};
    if(!stable(op)||(all&&op.peers.length===0)){finish(op,'Everyone must join with a compatible Vela app.');return;}
    panel?.close();
    if(all){
      op.dialog=modal('Asking everyone',`<p class="muted">Waiting for one-time permission. <b data-count>0 / ${op.peers.length}</b></p><button class="btn ghost" data-cancel>Cancel</button>`,{className:'moment-ask',onclose:()=>finish(op)});
      op.dialog.querySelector('[data-cancel]').onclick=()=>finish(op);
      op.timer=setTimeout(()=>finish(op,'No capture saved. Not everyone agreed.'),22000);
      for(const {link} of op.peers)if(!send(link,{t:'ask',id:op.id,kind})){finish(op,'Could not reach everyone.');return;}
    }else begin(op);
  }
  async function begin(op){
    if(job!==op||op.started||!stable(op)||op.approved.size!==op.peers.length){finish(op);return;}
    op.started=true;clearTimeout(op.timer);
    const clip=op.kind==='clip';
    const allowed=new Set([S.user.uid,...op.peers.map(p=>p.uid)]);
    const elements=[...stage.querySelectorAll('.call-tile')].filter(tile=>tile._t?.kind==='camera'&&allowed.has(tile._t.uid)&&tile._t.cam&&!tile._t.ringing)
      .map(tile=>({video:tile.querySelector('video'),uid:tile._t.uid,original:tile._t.stream,mirror:tile._t.self&&S.prefs.mirror!==false}))
      .filter(({video})=>video.readyState>=2&&video.videoWidth&&active(video.srcObject?.getVideoTracks()[0]));
    if(!elements.length){finish(op,'Wait for a camera to start and try again.');return;}
    const c=document.createElement('canvas'),g=c.getContext('2d',{alpha:false});
    const cols=Math.ceil(Math.sqrt(elements.length)),rows=Math.ceil(elements.length/cols);
    const ratio=elements.length===1?elements[0].video.videoWidth/elements[0].video.videoHeight:16/9;
    const max=clip?1280:1920;
    c.width=Math.round(max*Math.min(ratio,1)/2)*2;c.height=Math.round(max*Math.min(1/ratio,1)/2)*2;
    const w=c.width/cols,h=c.height/rows;
    function draw(){
      if(job!==op||!op.dialog?.open||!stable(op)){finish(op);return false;}
      g.fillStyle='#0c0e1b';g.fillRect(0,0,c.width,c.height);
      let live=0;
      elements.forEach(({video,uid,original,mirror},i)=>{
        if(video.srcObject!==original||video.readyState<2||!active(original?.getVideoTracks()[0]))return;
        if(uid!==S.user.uid&&!engine.remote.get(uid)?.state.camera)return;
        const scale=Math.min(w/video.videoWidth,h/video.videoHeight);
        const dw=video.videoWidth*scale,dh=video.videoHeight*scale;
        g.save();g.translate(i%cols*w+w/2,Math.floor(i/cols)*h+h/2);
        if(mirror)g.scale(-1,1);
        g.drawImage(video,-dw/2,-dh/2,dw,dh);g.restore();live++;
      });
      if(!live){finish(op,'Capture cancelled. No camera is active.');return false;}
      return true;
    }
    try{
      if(!op.dialog)op.dialog=modal(clip?'Recording':'Screenshot','',{className:'moment-ask',onclose:()=>finish(op)});
      op.dialog.querySelector('h2').textContent=clip?'Recording':'Screenshot';
      op.dialog.querySelector('.modal-body').innerHTML='<div class="moment-preview"></div><div class="moment-status" role="status"><i></i><b></b></div>'+(clip?'<div class="moment-buttons"><button class="btn ghost" data-discard>Discard</button><button class="btn primary" data-finish>Finish clip</button></div>':'');
      op.dialog.querySelector('.moment-preview').append(c);
      if(!op.dialog.open||op.peers.some(({link})=>!send(link,{t:'start',id:op.id}))){finish(op);return;}
      if(!draw())return;
      if(!clip){
        c.toBlob(blob=>{
          if(job!==op||!stable(op)||!op.dialog.open){finish(op);return;}
          finish(op,'',false);
          if(blob)preview(new File([blob],'Vela screenshot.png',{type:'image/png'}),file=>attachCapture(op.cid,file));
          else toast('Could not create this image.');
        },'image/png');return;
      }
      op.output=c.captureStream(24);
      const streams=[engine.mic,...op.peers.map(({uid})=>engine.remote.get(uid)?.streams.mic)].filter(s=>s?.getAudioTracks().some(t=>t.readyState==='live'));
      if(streams.length){
        const ac=op.audio=new AudioContext(),destination=ac.createMediaStreamDestination();
        for(const stream of streams)ac.createMediaStreamSource(stream).connect(destination);
        op.output.addTrack(destination.stream.getAudioTracks()[0]);
        if(ac.state==='suspended')void ac.resume().catch(()=>{});
      }
      const mimeType=['video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
      const r=op.recorder=new MediaRecorder(op.output,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:2500000});
      const bits=[];r.ondataavailable=ev=>{if(ev.data?.size)bits.push(ev.data);};
      r.onstop=()=>{
        if(job===op)finish(op,'Recording interrupted.');
        if(op.discard)return;
        if(!bits.length){toast('Clip was too short. Try a longer one.');return;}
        const type=r.mimeType.split(';')[0]||'video/webm',ext=type.includes('mp4')?'mp4':'webm';
        preview(new File(bits,'Vela clip.'+ext,{type}),file=>attachCapture(op.cid,file));
      };
      r.onerror=()=>finish(op,'Clip could not be saved.');
      const end=()=>{if(job===op&&stable(op)&&op.dialog.open)finish(op,'',false);else finish(op);};
      op.dialog.querySelector('[data-discard]').onclick=()=>finish(op);
      op.dialog.querySelector('[data-finish]').onclick=end;
      r.start(500);const started=performance.now();
      const tick=()=>{op.dialog.querySelector('.moment-status b').textContent='Recording · '+Math.max(0,Math.ceil(maxSeconds-(performance.now()-started)/1000))+'s left';};
      tick();op.ticker=setInterval(tick,200);
      op.timer=setTimeout(end,maxSeconds*1000);
      let last=0;
      const frame=now=>{
        if(job!==op)return;
        if(now-last>=1000/24){if(!draw())return;last=now;}
        op.frame=requestAnimationFrame(frame);
      };
      op.frame=requestAnimationFrame(frame);
    }catch(err){finish(op,'Could not capture this call. '+mediaError(err));}
  }
async function populateDevices(d){
    const stamp=++epoch;
    const devices=await navigator.mediaDevices?.enumerateDevices?.().catch(()=>[])||[];
    if(panel!==d||!d.open||stamp!==epoch)return;
    const choices=cameraChoices(devices,engine.camera?.getVideoTracks()[0],{mobile:matchMedia('(pointer:coarse)').matches});
    const select=d.querySelector('select');
    select.innerHTML=choices.map((c,i)=>`<option value="${i}" ${c.active?'selected':''}>${e(c.label)}</option>`).join('');
    select.closest('label').hidden=!choices.length;
    if(!engine.camera&&S.prefs.camera){const selected=choices.findIndex(c=>c.deviceId===S.prefs.camera);if(selected>=0)select.value=String(selected);}
    select.onchange=async()=>{
      const c=choices[+select.value];if(!c)return;
      if(!engine.camera){S.prefs.camera=c.deviceId||'';S.prefs.facing=c.facingMode||'';savePrefs();return;}
      select.disabled=true;
      try{await engine.selectCamera(c);savePrefs();}catch(err){toast(mediaError(err));}
      finally{select.disabled=false;sync();populateDevices(d);}
    };
  }
  function sync(){
    const d=panel;if(!d?.open)return;
    const $=q=>d.querySelector(q);
    const self=!!engine.camera, all=$('[data-scope="all"]').getAttribute('aria-pressed')==='true';
    const people=roster(),canAsk=people.length>0&&stable({all:true,call:engine.info?.id,peers:people});
    const enabled=all?(canAsk&&(self||[...engine.remote.values()].some(p=>p.state.camera))):self;
    const clipOK=!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream);
    const v=$('video');
    if(v.srcObject!==engine.camera){v.srcObject=engine.camera;if(engine.camera)v.play().catch(()=>{});}
    v.classList.toggle('mirror',S.prefs.mirror!==false);v.hidden=!self;
    $('.self-no-video').hidden=self;
    $('[data-toggle-camera]').innerHTML=icon(self?'videoOff':'video',16)+(self?'Camera off':'Camera on');
    $('[data-fit]').setAttribute('aria-pressed',!!S.prefs.fitCamera);
    $('[data-mirror]').setAttribute('aria-pressed',S.prefs.mirror!==false);
    $('[data-photo]').disabled=!enabled;
    $('[data-clip]').disabled=!enabled||!clipOK;
    $('[data-note]').textContent=all&&!canAsk?'Everyone must be connected in the new Vela.':!enabled?'Turn a camera on to capture video.':!clipOK?'This browser supports screenshots only.':all?'Asks everyone first. Clips include mics. Screens are excluded.':'Only your camera and mic. Nothing sends automatically.';
    const online=people.some(({link})=>link?.moments?.readyState==='open');
    $('[data-bursts]').hidden=!online;
  }
  function open(){
    if(engine.closed||!engine.info||panel?.open||job)return;
    const d=panel=modal('Camera & captures',`
      <div class="moment-monitor"><video autoplay muted playsinline></video><div class="self-no-video">${icon('noCamera',30)}</div>
        <div class="moment-monitor-tools"><button data-toggle-camera></button>${iconButton('mirror','Mirror my preview','data-mirror',18)}${iconButton('expandAll','Fit videos in call','data-fit',18)}</div>
      </div>
      <label class="moment-device" hidden>${icon('flipCamera',18)}<select aria-label="Camera"></select></label>
      <div class="moment-scope"><button data-scope="me" aria-pressed="true">Just me</button><button data-scope="all" aria-pressed="false">Entire call</button></div>
      <div class="moment-buttons"><button class="btn ghost" data-photo>${icon('camera',18)} Screenshot</button><button class="btn primary" data-clip>${icon('movie',18)} ${maxSeconds}s clip</button></div>
      <small class="muted" data-note></small>
      <div data-bursts hidden>${reactions.map((r,n)=>`<button data-burst="${n}" aria-label="React ${r}">${r}</button>`).join('')}</div>`,
      {className:'moment-dialog',onclose:()=>{d.querySelector('video').srcObject=null;if(panel===d)panel=null;}});
    const $=q=>d.querySelector(q);
    for(const b of d.querySelectorAll('[data-scope]'))b.onclick=()=>{
      d.querySelectorAll('[data-scope]').forEach(t=>t.setAttribute('aria-pressed',t===b));sync();
    };
    for(const b of d.querySelectorAll('[data-burst]'))b.onclick=()=>{
      const n=+b.dataset.burst;roster().forEach(({link})=>send(link,{t:'react',n}));reaction(S.user.uid,n);d.close();
    };
    $('[data-mirror]').onclick=()=>{S.prefs.mirror=S.prefs.mirror===false;savePrefs();sync();};
    $('[data-fit]').onclick=()=>{S.prefs.fitCamera=!S.prefs.fitCamera;savePrefs();sync();};
    $('[data-toggle-camera]').onclick=async()=>{
      const b=$('[data-toggle-camera]');b.disabled=true;
      try{await engine.enableCamera(!engine.camera);savePrefs();}catch(err){toast(mediaError(err));}
      finally{b.disabled=false;sync();populateDevices(d);}
    };
    for(const [selector,kind] of [['[data-photo]','photo'],['[data-clip]','clip']])$(selector).onclick=()=>request(kind,$('[data-scope="all"]').getAttribute('aria-pressed')==='true');
    sync();populateDevices(d);
  }
  return {open};
}

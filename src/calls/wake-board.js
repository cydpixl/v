// VELA call soundboard. Uses existing four reserved call sound IDs; no media or mic is uploaded.
const levels=[
 {wire:"message1",label:"Try and wake up",gain:.28,bass:0,hint:"Gentle"},
 {wire:"camera_on",label:"Wake up",gain:.48,bass:0,hint:"Normal"},
 {wire:"stream_started",label:"Super wake up",gain:.70,bass:1.5,hint:"Strong"},
 {wire:"user_join",label:"Wake Up Now",gain:.88,bass:3,hint:"Bass enhanced"}
];
import {assetURL} from '../config.js';
const clamp=(n)=>Math.max(0,Math.min(1,Number.isFinite(n)?n:1));
export function makeWakeBoard(engine,getPrefs,toast){
 let playing=null,context=null,buffer=null,loading=null,callId=null,revision=0,preparing=false;
 let muted=false;
 try{muted=localStorage.getItem("vela.wake.muted")==="1"}catch{}
 const allowed=(uid)=>!!engine.info&&!engine.closed&&!engine.deafened&&getPrefs().sounds!==false&&!muted&&clamp((getPrefs().volume??100)/100)*clamp((getPrefs().userVolumes?.[uid]??100)/100)>0;
 function stop(){revision++;if(playing){try{playing.source.stop()}catch{};try{playing.source.disconnect();playing.eq.disconnect();playing.gain.disconnect()}catch{};playing=null;}}
 function sync(){
  const id=engine.info?.id??null;
  if(id!==callId){stop();callId=id;}
  if(!engine.info||engine.deafened||getPrefs().sounds===false||muted){stop();return}
  if(playing){let value=clamp((getPrefs().volume??100)/100)*clamp((getPrefs().userVolumes?.[playing.uid]??100)/100);if(!value)stop();else playing.gain.gain.setTargetAtTime(value*playing.level.gain,playing.ctx.currentTime,.06);}
 }
 async function prepare(){
  const C=window.AudioContext||window.webkitAudioContext;
  const next=engine.audioContext?.state!=="closed"&&engine.audioContext?engine.audioContext:context?.state!=="closed"&&context?context:C?new C():null;
  if(!next)throw Error("Audio unavailable");
  if(context!==next){context=next;buffer=null;loading=null;}
  if(next.state!=="running")await next.resume();
  if(next.state!=="running")throw Error("Audio suspended");
  if(!buffer){loading??=fetch(assetURL('sounds/wake.mp3')).then(r=>{if(!r.ok)throw Error('Sound unavailable');return r.arrayBuffer();}).then(b=>next.decodeAudioData(b)).catch(err=>{loading=null;throw err});buffer=await loading;}
  return {ctx:next,data:buffer};
 }
 async function play(level,uid){
  sync();if(!allowed(uid))return;
  const token=++revision,started=performance.now();
  try {
   const {ctx,data}=await prepare();
   if(token!==revision||!allowed(uid)||performance.now()-started>3000)return;
   if(playing){try{playing.source.stop()}catch{};playing.source.disconnect();playing.eq.disconnect();playing.gain.disconnect();}
   const source=ctx.createBufferSource(),eq=ctx.createBiquadFilter(),gain=ctx.createGain(),limiter=ctx.createDynamicsCompressor();
   source.buffer=data;eq.type="lowshelf";eq.frequency.value=150;eq.gain.value=level.bass;
   limiter.threshold.value=-8;limiter.knee.value=4;limiter.ratio.value=16;limiter.attack.value=.003;limiter.release.value=.15;
   source.connect(eq).connect(limiter).connect(gain).connect(ctx.destination);
   const volume=clamp((getPrefs().volume??100)/100)*clamp((getPrefs().userVolumes?.[uid]??100)/100)*level.gain;
   gain.gain.setValueAtTime(0,ctx.currentTime);gain.gain.linearRampToValueAtTime(volume,ctx.currentTime+.25);
   playing={source,eq,gain,ctx,uid,level};source.onended=()=>{source.disconnect();eq.disconnect();limiter.disconnect();gain.disconnect();if(playing?.source===source)playing=null;};
   source.start();
  }catch{if(token===revision&&engine.info)toast("Wake Up sound unavailable. Interact with VELA and try again.");}
 }
 function send(level){
  sync();if(!engine.info||engine.closed)return;
  if(!engine.playSound(level.wire)){toast("Call is reconnecting. Try again.");return;}
  void play(level,engine.user.uid);toast(level.label+" sent");
 }
 engine.addEventListener("soundboard",event=>{
  const {uid,sound}=event.detail||{},level=levels.find(p=>p.wire===sound);
  if(!level||!engine.remote.has(uid)||uid===engine.user.uid)return;
  sync();if(!allowed(uid))return;void play(level,uid);
 });
 engine.addEventListener("change",sync);
 // Existing call interaction unlocks audio; no additional browser permission is requested.
 document.addEventListener("pointerdown",()=>{if(engine.info&&!engine.closed&&!preparing&&context?.state!=="running"&&allowed(engine.user.uid)){preparing=true;prepare().catch(()=>{}).finally(()=>{preparing=false});}}, {passive:true});
 return {items:()=>[{header:"Wake Up · Soundboard"},...levels.map(level=>({label:level.label,icon:"bell",hint:level.hint,run:()=>send(level)})),"sep",{label:"Stop sound",icon:"stopShare",run:stop},{label:muted?"Enable Wake Up sounds":"Mute Wake Up sounds",icon:muted?"volume":"muted",run:()=>{muted=!muted;try{localStorage.setItem("vela.wake.muted",muted?"1":"0")}catch{};sync();toast(muted?"Wake Up sounds muted":"Wake Up sounds enabled");}}]};
}

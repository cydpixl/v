// Original Vela sounds. No recordings or device sound files are bundled.
const cues={
 message1:[[0,784,.15,.7],[.085,1047,.24,.5]],
 send:[[0,520,.115,.55],[.04,780,.15,.34]],
 call_calling:[[0,430,.28,.45],[.42,480,.29,.45]],
 call_ringing:[[0,523,.28,.55],[.18,659,.3,.45],[.37,784,.39,.44],[.83,659,.27,.43],[1.02,784,.38,.45]],
 user_join:[[0,494,.17,.52],[.10,740,.27,.44]],
 disconnect:[[0,660,.135,.49],[.12,440,.22,.37]],
 camera_on:[[0,550,.11,.45],[.05,710,.12,.28]],
 camera_off:[[0,710,.10,.45],[.065,550,.12,.28]],
 mute:[[0,600,.08,.4],[.06,375,.13,.22]],
 unmute:[[0,375,.08,.41],[.06,600,.13,.24]]
};
let context;
export function unlockMobileSounds(){
 const SoundContext=window.AudioContext||window.webkitAudioContext;
 if(!SoundContext)return;
 try{context??=new SoundContext();if(context.state!=='running')context.resume()?.catch(()=>{});}catch{}
}
export function mobileCue(name,{repeat=false,volume=()=>1}={}){
 if(!cues[name]||context?.state!=='running')return null;
 let timer,stopped=false,current=[];
 function play(){
  if(stopped)return;
  const v=volume(),start=context.currentTime+.012;
  current=[];
  for(const [offset,hz,duration,level] of cues[name]){
   if(v<=0)break;
   const tone=context.createOscillator(),amp=context.createGain(),t=start+offset;
   tone.type='sine';tone.frequency.value=hz;
   amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(Math.max(.0002,level*v*.19),t+.018);amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
   tone.connect(amp);amp.connect(context.destination);
   tone.onended=()=>{tone.disconnect();amp.disconnect();};
   tone.start(t);tone.stop(t+duration+.012);current.push(tone);
  }
  if(repeat)timer=setTimeout(play,name==='call_ringing'?2750:3100);
 }
 play();
 return {pause(){stopped=true;clearTimeout(timer);for(const tone of current)try{tone.stop();}catch{}}};
}

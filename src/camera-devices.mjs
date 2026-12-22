export function cameraChoices(devices=[],track=null,{mobile=false}={}){
 const current=track?.getSettings?.()||{}, seen=new Set();
 const match=(label,facing)=>facing==='user'?/\bfront\b|facetime/i.test(label):/\bback\b|\brear\b|\benvironment\b/i.test(label);
 const cameras=devices.filter(d=>d.kind==='videoinput'&&d.deviceId&&d.deviceId!=='default'&&!seen.has(d.deviceId)&&seen.add(d.deviceId))
  .map((d,i)=>({deviceId:d.deviceId,label:d.label?.trim()||(d.deviceId===current.deviceId&&track?.label)||`Camera ${i+1}`,active:d.deviceId===current.deviceId}));
 if(mobile)for(const [facingMode,label] of [['user','Front camera'],['environment','Back camera']]){
  if(!cameras.some(d=>match(d.label,facingMode)))cameras.push({facingMode,label,active:!cameras.some(d=>d.active)&&current.facingMode===facingMode});
 }
 return cameras;
}

// Browser prompts cannot be cancelled. Stop waiting eventually, and release a grant that arrives late.
export function requestMedia(media,constraints,timeout=20000){
 if(!media?.getUserMedia)return Promise.reject(Error('Camera and microphone access need a supported browser and HTTPS.'));
 return new Promise((resolve,reject)=>{
  let expired=false;
  const timer=setTimeout(()=>{expired=true;reject(new DOMException('No response from the camera or microphone. Check browser permissions, then retry.','TimeoutError'));},timeout);
  Promise.resolve().then(()=>media.getUserMedia(constraints)).then(
   stream=>{clearTimeout(timer);if(expired)stream.getTracks().forEach(t=>t.stop());else resolve(stream);},
   error=>{clearTimeout(timer);if(!expired)reject(error);});
 });
}
export async function requestMic(media,audio){
 try{return await requestMedia(media,{audio,video:false});}
 catch(error){
  // A remembered microphone may have been unplugged. Fall back to the default one.
  if(!audio?.deviceId?.exact||!['OverconstrainedError','NotFoundError'].includes(error.name))throw error;
  const {deviceId:_,...fallback}=audio;return requestMedia(media,{audio:fallback,video:false});
 }
}
const RETRYABLE=['NotReadableError','AbortError','OverconstrainedError','NotFoundError','TrackStartError'];
export async function openCameraStream(media,{deviceId='',facingMode='',strict=false}={}){
 const pick=deviceId?{deviceId:{exact:deviceId}}:facingMode?{facingMode:strict?{exact:facingMode}:{ideal:facingMode}}:{};
 // Size hints are never exact, so the browser keeps the camera's own aspect ratio.
 const attempts=[{...pick,width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},{...pick,width:{ideal:640},height:{ideal:480}},Object.keys(pick).length?pick:true];
 if(!strict&&deviceId)attempts.push(true);
 let last;
 for(let i=0;i<attempts.length;i++)try{
  const stream=await requestMedia(media,{audio:false,video:attempts[i]}),track=stream.getVideoTracks()[0],actual=track?.getSettings?.()||{};
  if(!track||strict&&(deviceId&&actual.deviceId&&deviceId!==actual.deviceId||!deviceId&&facingMode&&actual.facingMode&&facingMode!==actual.facingMode)){
   stream.getTracks().forEach(t=>t.stop());throw Error('That camera is unavailable. Pick another camera.');
  }
  return stream;
 }catch(error){
  last=error;
  if(!RETRYABLE.includes(error.name)&&!/timeout starting video source/i.test(error.message||''))throw error;
  if(i+1<attempts.length)await new Promise(r=>setTimeout(r,350));
 }
 throw last;
}

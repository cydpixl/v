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

export async function openCameraStream(media,{deviceId='',facingMode='',strict=false}={}){
 const video={width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30,max:30}};
 if(deviceId)video.deviceId={exact:deviceId};
 else if(facingMode)video.facingMode=strict?{exact:facingMode}:{ideal:facingMode};
 let stream;
 try{stream=await media.getUserMedia({audio:false,video});}
 catch(error){
  if(strict||!deviceId||!['NotFoundError','OverconstrainedError'].includes(error.name))throw error;
  const {deviceId:_,...fallback}=video;
  if(facingMode)fallback.facingMode={ideal:facingMode};
  stream=await media.getUserMedia({audio:false,video:fallback});
 }
 const track=stream.getVideoTracks()[0],actual=track?.getSettings?.()||{};
 if(!track||strict&&(deviceId&&actual.deviceId&&deviceId!==actual.deviceId
   ||!deviceId&&facingMode&&actual.facingMode&&facingMode!==actual.facingMode)){
  stream.getTracks().forEach(t=>t.stop());throw Error('That camera is unavailable. Pick another camera.');
 }
 return stream;
}

import {cameraChoices} from './camera-devices.mjs';

export async function openCameraPicker({modal,track,onChoose,media=navigator.mediaDevices,platform=navigator}){
 const dialog=modal('Choose camera','<p class="muted camera-picker-hint">Only cameras your browser makes available are listed.</p><div class="camera-picker-list"></div><p class="form-error" role="status">Looking for cameras…</p>');
 dialog.classList.add('camera-picker-dialog');
 const list=dialog.querySelector('.camera-picker-list'),status=dialog.querySelector('[role=status]');
 const mobile=/iPhone|iPad|iPod|Android/i.test(platform.userAgent)||platform.platform==='MacIntel'&&platform.maxTouchPoints>1;
 const devices=await media?.enumerateDevices?.().catch(()=>[])||[];
 if(!dialog.open)return dialog;
 const options=media?.getUserMedia?cameraChoices(devices,track,{mobile}):[];
 status.textContent=options.length?'':'Turn your camera on and allow access, then open this picker again.';
 for(const option of options){
  const button=document.createElement('button');button.type='button';button.className='search-result camera-picker-choice';button.setAttribute('aria-pressed',String(option.active));button.setAttribute('aria-label',option.label);
  const label=document.createElement('span');label.textContent=option.label;button.append(label);
  if(option.active){const current=document.createElement('small');current.textContent='In use';button.append(current);}
  button.onclick=async()=>{
   if(option.active){dialog.close();return;}
   for(const b of list.children)b.disabled=true;
   status.textContent='Switching camera…';
   try{await onChoose(option);if(dialog.open)dialog.close();}
   catch(error){if(dialog.open){status.textContent=error?.name==='NotAllowedError'?'Camera access was denied. Check your browser permissions.':'Could not switch cameras. Try another option.';for(const b of list.children)b.disabled=false;}}
  };
  list.append(button);
 }
 return dialog;
}

import {modal,iconButton} from '../ui/kit.js';
import {icon} from '../ui/icons.js';
import {escape as e} from '../util.js';

const maxGif=500*1024;
const dataUrl=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
const decode=async src=>{const img=new Image();img.src=src;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid image');return img;};

export async function editAvatar(file,onApply,isActive=()=>true) {
  if(file.size>18*1024*1024)throw Error('Choose a photo under 18 MB.');
  if(!/^image\/(gif|jpe?g|png|webp|avif|heic|heif)$/i.test(file.type))throw Error('Choose a photo or a GIF.');
  const sig=await file.slice(0,6).text(),gif=sig==='GIF89a'||sig==='GIF87a';
  if(file.type==='image/gif'&&!gif)throw Error('This file is not a GIF.');
  if(gif&&file.size>maxGif)throw Error('Animated avatars need a GIF under 500 KB.');
  const src=URL.createObjectURL(file);
  let photo;
  try {photo=await decode(src);}catch{URL.revokeObjectURL(src);throw Error('That image could not be opened.');}
  if(!isActive()){URL.revokeObjectURL(src);return;}
  if(gif){
    const d=modal('Animated photo',`
      <div class="pf-gif"><img alt="Animated avatar preview" src="${e(src)}"></div>
      <button type="button" class="btn primary" data-use>Use GIF</button>`,{size:'small',onclose:()=>URL.revokeObjectURL(src)});
    d.querySelector('[data-use]').onclick=async()=>{
      const value=await dataUrl(new Blob([file],{type:'image/gif'}));if(d.open){onApply(value);d.close();}
    };
    return;
  }
  const d=modal('Adjust photo',`
    <div class="pf-crop"><canvas width="448" height="448" tabindex="0" aria-label="Drag or use arrow keys to move photo"></canvas></div>
    <div class="pf-sliders">${icon('zoomOut',18)}<input type="range" min="1" max="4" step=".01" value="1" aria-label="Zoom photo">${icon('zoomIn',18)}${iconButton('rotate','Rotate','data-rotate',18)}</div>
    <div class="moment-buttons"><button class="btn ghost" data-reset>Reset</button><button class="btn primary" data-use>Use photo</button></div>`,{size:'small',onclose:()=>URL.revokeObjectURL(src)});
  const c=d.querySelector('canvas'),g=c.getContext('2d'),slider=d.querySelector('[type=range]'),size=c.width;
  let dx=0,dy=0,q=0,drag;
  const clamp=(value,span)=>Math.max(-span,Math.min(span,value));
  function paint(){
    const scale=Number(slider.value)*size/Math.min(photo.naturalWidth,photo.naturalHeight);
    const w=photo.naturalWidth*scale,h=photo.naturalHeight*scale;
    dx=clamp(dx,((q%2?h:w)-size)/2);dy=clamp(dy,((q%2?w:h)-size)/2);
    g.clearRect(0,0,size,size);g.save();g.translate(size/2+dx,size/2+dy);g.rotate(q*Math.PI/2);
    g.imageSmoothingQuality='high';g.drawImage(photo,-w/2,-h/2,w,h);g.restore();
  }
  c.onpointerdown=ev=>{c.setPointerCapture(ev.pointerId);drag={x:ev.clientX,y:ev.clientY,dx,dy,p:ev.pointerId};};
  c.onpointermove=ev=>{if(!drag||drag.p!==ev.pointerId)return;const r=size/c.getBoundingClientRect().width;dx=drag.dx+(ev.clientX-drag.x)*r;dy=drag.dy+(ev.clientY-drag.y)*r;paint();};
  c.onlostpointercapture=c.onpointercancel=c.onpointerup=()=>drag=null;
  c.onkeydown=ev=>{if(!ev.key.startsWith('Arrow'))return;
    ev.preventDefault();dx+=ev.key==='ArrowLeft'?-6:ev.key==='ArrowRight'?6:0;dy+=ev.key==='ArrowUp'?-6:ev.key==='ArrowDown'?6:0;paint();
  };
  slider.oninput=paint;
  d.querySelector('[data-rotate]').onclick=()=>{q=(q+1)%4;[dx,dy]=[-dy,dx];paint();};
  d.querySelector('[data-reset]').onclick=()=>{q=dx=dy=0;slider.value=1;paint();};
  d.querySelector('[data-use]').onclick=()=>{
    const url=c.toDataURL('image/webp',.89);
    if(url.length>690000){const small=document.createElement('canvas');small.width=small.height=256;small.getContext('2d').drawImage(c,0,0,256,256);onApply(small.toDataURL('image/png'));}
    else onApply(url);
    d.close();
  };
  paint();
}

// Keep uploaded bytes intact. Only the on-screen avatar is frozen while the
// viewer has asked for reduced motion; a still frame is never saved to profile.
export function syncAvatarMotion(root=document){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='reduced';
  root.querySelectorAll('.avatar img[src^="data:image/gif"]').forEach(img=>{
    const previous=img.parentElement.querySelector('canvas');
    if(!reduced){if(previous)previous.remove();img.hidden=false;return;}
    if(previous||!img.naturalWidth)return;
    const c=document.createElement('canvas');c.width=c.height=200;
    const n=Math.min(img.naturalWidth,img.naturalHeight);
    c.getContext('2d').drawImage(img,(img.naturalWidth-n)/2,(img.naturalHeight-n)/2,n,n,0,0,200,200);
    img.hidden=true;img.after(c);
  });
}
document.addEventListener('load',event=>{
  if(event.target?.matches?.('.avatar img[src^="data:image/gif"]'))syncAvatarMotion(event.target.parentElement);
},true);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>syncAvatarMotion());

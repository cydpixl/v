const followDistance=30;
export const isNearLatest=scroll=>scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<=followDistance;
export const goLatest=scroll=>{if(scroll)scroll.scrollTop=scroll.scrollHeight;};

// Keep the same visible row at the same pixel offset, rather than guessing from total height.
export function captureThread(scroll,{latest=false}={}){
 if(!scroll)return null;
 const top=scroll.getBoundingClientRect().top;
 const row=[...scroll.querySelectorAll('[data-message]')].find(el=>el.getBoundingClientRect().bottom>top);
 return {latest,top:scroll.scrollTop,id:row?.dataset.message,offset:row?row.getBoundingClientRect().top-top:0};
}
export function restoreThread(scroll,state){
 if(!scroll?.isConnected||!state)return;
 if(state.latest){goLatest(scroll);return;}
 const row=state.id&&scroll.querySelector('[data-message="'+CSS.escape(state.id)+'"]');
 scroll.scrollTop=row?scroll.scrollTop+row.getBoundingClientRect().top-scroll.getBoundingClientRect().top-state.offset:state.top;
}
export function syncLatestButton(scroll){
 const button=scroll?.parentElement.querySelector('[data-action="latest-message"]');
 if(button)button.hidden=!scroll.querySelector('[data-message]')||isNearLatest(scroll);
}
export function bindMobileThread(scroll){
 const thread=scroll.parentElement;
 let swipe;
 const reset=()=>{swipe=null;thread.style.removeProperty('--timestamp-reveal');thread.classList.remove('ios-drag-time');};
 scroll.addEventListener('scroll',()=>syncLatestButton(scroll),{passive:true});
 scroll.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='touch'||!event.isPrimary||event.clientX<22||event.target.closest('a,button,audio,video,[contenteditable]')||!event.target.closest('[data-message]'))return;
  swipe={id:event.pointerId,x:event.clientX,y:event.clientY,accepted:false};
 },{passive:true});
 scroll.addEventListener('pointermove',event=>{
  if(!swipe||event.pointerId!==swipe.id)return;
  const dx=swipe.x-event.clientX,dy=Math.abs(swipe.y-event.clientY);
  if(!swipe.accepted&&dy>8&&dy>=dx){reset();return;}
  if(!swipe.accepted&&dx<10)return;
  if(!swipe.accepted){swipe.accepted=true;try{scroll.setPointerCapture?.(event.pointerId);}catch{}thread.classList.add('ios-drag-time');}
  thread.style.setProperty('--timestamp-reveal',Math.max(0,Math.min(70,dx))+'px');
 },{passive:true});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])scroll.addEventListener(type,reset,{passive:true});
}

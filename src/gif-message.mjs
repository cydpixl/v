const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Retry alternate renditions of the same public GIF, including old stored GIPHY delivery URLs. */
export function gifCandidates(value){
 let url;
 try{url=new URL(value);}catch{return [];}
 if(url.protocol!=='https:'||url.username||url.password)return [];
 const matched=/^(?:media\d*|i)\.giphy\.com$/i.test(url.hostname)
  &&url.pathname.match(/^\/media\/(?:v1\.[a-z\d_-]+\/)?([a-z\d]{1,80})\/[a-z\d_.-]+\.(?:gif|webp)$/i);
 if(!matched)return [url.href];
 const id=matched[1];
 return [...new Set([url.href,`https://media.giphy.com/media/${id}/200.gif`,`https://i.giphy.com/media/${id}/giphy.gif`,`https://media.giphy.com/media/${id}/200w.webp`])];
}

export function renderRemoteGif(attachment){
 const src=gifCandidates(attachment.url)[0],name=escapeHTML(attachment.name||'GIF');
 if(!src)return '<p class="gif-load-status" role="status">GIF unavailable</p>';
 return `<div class="gif-message"><button type="button" class="image-attachment" data-image="${escapeHTML(src)}" aria-label="View ${name}"><img class="gif-message-image" src="${escapeHTML(src)}" alt="${name}" loading="lazy" referrerpolicy="no-referrer"></button><button type="button" class="text-button gif-load-status" data-gif-retry hidden>GIF couldn’t load. Retry</button></div>`;
}

export function installGifRecovery(root=document){
 const info=new WeakMap();
 function retry(image,choices,index){
  info.set(image,{choices,index});
  const src=choices[index],preview=image.closest('[data-image]'),message=image.closest('.gif-message');
  const notice=message?.querySelector('[data-gif-retry]');
  if(src){preview.hidden=false;if(notice)notice.hidden=true;preview.dataset.image=src;image.src=src;}
  else{preview.hidden=true;if(notice)notice.hidden=false;}
 }
 function fail(event){
  const image=event.target;
  if(!image.matches?.('img.gif-message-image'))return;
  const state=info.get(image)||{choices:gifCandidates(image.getAttribute('src')),index:0};
  retry(image,state.choices,state.index+1);
 }
 function click(event){
  const trigger=event.target.closest?.('[data-gif-retry]');
  if(!trigger)return;
  const image=trigger.closest('.gif-message')?.querySelector('img.gif-message-image'),state=image&&info.get(image);
  if(state)retry(image,state.choices,0);
 }
 root.addEventListener('error',fail,true);
 root.addEventListener('click',click);
 return ()=>{root.removeEventListener('error',fail,true);root.removeEventListener('click',click);};
}

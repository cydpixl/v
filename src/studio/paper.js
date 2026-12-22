import {modal, iconButton, toast} from '../ui/kit.js';
import {icon} from '../ui/icons.js';

const inks = ['#171b30','#ffffff','#7561ff','#0088fe','#02b995','#ffbe32','#ff7845','#ef406d'];
const tools = [['pen','Pen'],['marker','Highlighter'],['line','Line'],['box','Rectangle'],['dot','Circle'],['eraser','Eraser']];
const papers = [['#ffffff','White'],['#121526','Night'],['#fff1d3','Sand'],['transparent','Transparent']];

export function openPaper(attach) {
  const d = modal('Drawing', `
    <div class="paper-workspace">
      <div class="paper-tools" role="toolbar" aria-label="Drawing tools">
        <div>${tools.map(([id,label])=>iconButton(id,label,'data-tool="'+id+'"',19)).join('')}</div>
        <div>${iconButton('undo','Undo','data-undo',18)}${iconButton('redo','Redo','data-redo',18)}${iconButton('trash','Clear drawing','data-clear',17)}</div>
      </div>
      <div class="paper-desk"><canvas width="1280" height="880" aria-label="Drawing canvas"></canvas></div>
      <div class="paper-colors">
         ${inks.map(c=>`<button class="paper-chip" data-ink="${c}" style="--ink:${c}" aria-label="Ink ${c}"></button>`).join('')}
         <label class="paper-chip custom" title="Custom ink"><input type="color" aria-label="Custom ink" value="#7561ff"></label>
         <label class="paper-width"><i></i><input aria-label="Brush size" type="range" min="2" max="68" value="8"></label>
      </div>
    </div>
    <div class="paper-footer">
      <div class="paper-options" role="group" aria-label="Paper color">${papers.map(([c,l])=>`<button class="paper-chip" data-paper="${c}" style="--ink:${c}" aria-label="${l} paper" title="${l}"></button>`).join('')}</div>
      <div>${iconButton('download','Save PNG','data-save',19)}<button class="btn primary" data-attach>${icon('plus',17)} Add to chat</button></div>
    </div>`, {wide:true, className:'paper-dialog'});
  const $ = selector => d.querySelector(selector), all = selector => [...d.querySelectorAll(selector)];
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  // The backdrop is separate from the ink so erasing and transparent export are exact.
  const base = document.createElement('canvas');
  base.width = canvas.width; base.height = canvas.height;
  const baseCtx = base.getContext('2d');
  const history = [], later = [];
  let mode = 'pen', color = inks[0], background = papers[0][0], width = 8, stroke, pointer;
  function draw(g, op) {
    if(op.mode === 'clear') {g.clearRect(0,0,canvas.width,canvas.height);return;}
    const [x,y] = op.points[0], [u,v] = op.points.at(-1);
    g.save();
    g.globalCompositeOperation = op.mode === 'eraser' ? 'destination-out' : 'source-over';
    g.strokeStyle = g.fillStyle = op.color;
    g.globalAlpha = op.mode === 'marker' ? .37 : 1;
    g.lineWidth = op.width * (op.mode === 'marker' ? 3.8 : op.mode === 'eraser' ? 3 : 1);
    g.lineCap = g.lineJoin = 'round'; g.beginPath();
    if(op.mode === 'box') g.rect(x,y,u-x,v-y);
    else if(op.mode === 'dot') g.ellipse((x+u)/2,(y+v)/2,Math.abs(u-x)/2,Math.abs(v-y)/2,0,0,Math.PI*2);
    else if(op.mode === 'line') {g.moveTo(x,y);g.lineTo(u,v);}
    else if(op.points.length===1) {g.arc(x,y,g.lineWidth/2,0,Math.PI*2);g.fill();g.restore();return;}
    else {
      g.moveTo(x,y);
      for(let i=1;i<op.points.length-1;i++) {
        const [a,b]=op.points[i], [c,f]=op.points[i+1];
        g.quadraticCurveTo(a,b,(a+c)/2,(b+f)/2);
      }
      g.lineTo(u,v);
    }
    g.stroke();g.restore();
  }
  function replay() {
    baseCtx.clearRect(0,0,base.width,base.height);
    for(const op of history) draw(baseCtx,op);
    paint();
  }
  function paint() {
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(base,0,0);
    if(stroke)draw(ctx,stroke);
  }
  function sync() {
    for(const b of all('[data-tool]')) b.setAttribute('aria-pressed',b.dataset.tool===mode);
    for(const b of all('[data-ink]')) b.setAttribute('aria-pressed',b.dataset.ink===color);
    for(const b of all('[data-paper]')) b.setAttribute('aria-pressed',b.dataset.paper===background);
    $('.paper-width i').style.cssText='background:'+color+';width:'+Math.min(22,4+width/3)+'px';
    canvas.style.background = background;
    $('[data-undo]').disabled = !history.length;
    $('[data-redo]').disabled = !later.length;
    const blank = !history.length || history.at(-1)?.mode==='clear';
    for(const el of all('[data-attach],[data-save],[data-clear]'))el.disabled=blank;
  }
  function remember(op) {
    history.push(op);later.length=0;draw(baseCtx,op);paint();sync();
  }
  function undo(){if(history.length){later.push(history.pop());replay();sync();}}
  function redo(){if(later.length){history.push(later.pop());replay();sync();}}
  function xy(ev) {
    const rect=canvas.getBoundingClientRect();
    return [(ev.clientX-rect.left)*canvas.width/rect.width,(ev.clientY-rect.top)*canvas.height/rect.height];
  }
  canvas.onpointerdown=ev=>{
    if(pointer!=null || ev.button!==0)return;
    ev.preventDefault();pointer=ev.pointerId;canvas.setPointerCapture(pointer);
    stroke={mode,color,width,points:[xy(ev)]};paint();
  };
  canvas.onpointermove=ev=>{
    if(ev.pointerId!==pointer||!stroke)return;
    const p=xy(ev), q=stroke.points.at(-1);
    if(Math.hypot(p[0]-q[0],p[1]-q[1])<1)return;
    if(['line','box','dot'].includes(stroke.mode))stroke.points[1]=p;
    else stroke.points.push(p);
    paint();
  };
  canvas.onpointerup=ev=>{
    if(ev.pointerId!==pointer||!stroke)return;
    canvas.onpointermove(ev);const op=stroke;pointer=null;stroke=null;remember(op);
  };
  canvas.onpointercancel=canvas.onlostpointercapture=ev=>{if(ev.pointerId===pointer){pointer=null;stroke=null;paint();}};
  d.onkeydown=ev=>{if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='z'){ev.preventDefault();ev.shiftKey?redo():undo();}};
  $('[data-undo]').onclick=undo;$('[data-redo]').onclick=redo;$('[data-clear]').onclick=()=>remember({mode:'clear'});
  for(const b of all('[data-tool]'))b.onclick=()=>{mode=b.dataset.tool;sync();};
  const selectInk=c=>{color=c;if(mode==='eraser')mode='pen';sync();};
  for(const b of all('[data-ink]'))b.onclick=()=>selectInk(b.dataset.ink);
  for(const b of all('[data-paper]'))b.onclick=()=>{background=b.dataset.paper;sync();};
  $('[type=color]').oninput=ev=>selectInk(ev.target.value);
  $('[type=range]').oninput=ev=>{width=+ev.target.value;sync();};
  function finish(send) {
    const flat=document.createElement('canvas');flat.width=canvas.width;flat.height=canvas.height;
    const g=flat.getContext('2d');g.fillStyle=background;g.fillRect(0,0,flat.width,flat.height);g.drawImage(base,0,0);
    if(send)$('[data-attach]').disabled=true;
    flat.toBlob(blob=>{
      if(!d.open)return;
      if(!blob){sync();toast('Could not save this drawing.');return;}
      const file=new File([blob],'Vela drawing.png',{type:'image/png'});
      if(send){d.close();attach(file);}
      else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);}
    },'image/png');
  }
  $('[data-save]').onclick=()=>finish(false); $('[data-attach]').onclick=()=>finish(true);sync();
}

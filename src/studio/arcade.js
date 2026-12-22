import {Chess} from 'chess.js';
import {arcadeAction,createArcadeState,reversiMoves,reversiFlips} from '../games/arcade-model.mjs';
import {avatar,escape as e} from '../util.js';
import {modal,toast,iconButton} from '../ui/kit.js';
import {icon} from '../ui/icons.js';
import {socketURL} from '../config.js';

// Both modes use the rules from the existing Vela Arcade worker. Network
// matches are rendered from server state; the local opponent never joins them.
const games = [
  ['connect-four','Four in a row','Drop discs and connect four.', '#735ae9', '#241752'],
  ['tic-tac-toe','Tic-tac-toe','Make a line of three.', '#267bde', '#112c6e'],
  ['rock-paper-scissors','Rock, paper, scissors','First to three wins.', '#c25683', '#541e48'],
  ['reversi','Reversi','Flip tiles to control the board.', '#178566', '#053e39'],
  ['chess','Chess','Checkmate your opponent.', '#ad733d', '#482e22']
];
const lookup = key => games.find(g=>g[0]===key);
const validId = id => /^[a-f\d-]{36}$/.test(id);
const buttons={rock:['Rock','disc'],paper:['Paper','hand'],scissors:['Scissors','clip']};
const chessGlyphs = {k:'♚',q:'♛',b:'♝',n:'♞',p:'♟',r:'♜'};
const chessNames = {k:'King',q:'Queen',b:'Bishop',n:'Knight',p:'Pawn',r:'Rook'};
const pick = options => options[Math.floor(Math.random()*options.length)];
const endLabel = (s,uid,friend) => s.winner==='draw'?'Draw':s.winner===uid?'You won!':s.winner?friend+' won':'';
const friendLabel = (name,game) => `${name} invited you to ${lookup(game)?.[1]||'play'}`;
function cover(game) {
  const discs = game==='connect-four' ? [0,1,2,3,4,5,6,7,8,9,10,11].map(i=>`<circle cx="${24+i%4*24}" cy="${15+Math.floor(i/4)*24}" r="9.8" fill="${[4,9,10,7].includes(i)?'#ffd16b':[5,6,8,11].includes(i)?'#ff7286':'#17143f'}"/>`).join('') :
    game==='tic-tac-toe' ? '<path d="M21 28h78M21 54h78M47 2v78M73 2v78" stroke="white" stroke-opacity=".35" stroke-width="3"/><path d="M27 9l14 14m0-14L27 23m51 34l14 14m0-14L78 71" stroke="#87f4fa" stroke-width="5" stroke-linecap="round"/><g fill="none" stroke="#fff" stroke-width="4"><circle cx="60" cy="41" r="8.5"/><circle cx="35" cy="67" r="8.5"/></g>' :
    game==='reversi'?'<g stroke="#102e2b" stroke-width="2"><circle cx="56" cy="23" r="20" fill="#21232f"/><circle cx="80" cy="42" r="20" fill="#fff7e7"/><circle cx="38" cy="49" r="20" fill="#fff7e7"/><circle cx="62" cy="60" r="20" fill="#121528"/></g>':
    game==='chess'?'<path d="M39 67h48v8H39zm5-6c7-8 10-16 10-22l-8 7-16-9 14-16 8-3 1-10c18 5 29 19 26 32l-2 9 6 12z" fill="#fff6dc"/><circle cx="53" cy="25" r="2.8" fill="#51311b"/><path d="M63 20q12 9 6 29" stroke="#ceaa6b" fill="none" stroke-width="3"/>':
    '<path d="M25 32L43 5l25 29m0 9L49 74l-24-5 19-31" fill="#fbc9fc"/><path d="M63 53Q52 19 70 9q21-6 20 13v18l-9 23-14 9z" fill="#f3ac63"/><path d="M41 21L72 44M49 13l28 25" stroke="#563548" stroke-width="4" stroke-linecap="round"/>';
  return `<svg viewBox="0 0 120 82" aria-hidden="true"><g transform="rotate(-10 60 41)">${discs}</g></svg>`;
}

function practiceMove(state,bot) {
  const action={type:'move',revision:state.revision};
  const scoreOptions=(moves,score)=>{
    const scored=moves.map(move=>({move,score:score(move)})), best=Math.max(...scored.map(a=>a.score));
    return pick(scored.filter(a=>a.score===best)).move;
  };
  if(state.game==='rock-paper-scissors')return {type:'choose',choice:pick(Object.keys(buttons))};
  if(state.game==='reversi')return {...action,cell:scoreOptions(reversiMoves(state.board,'O'),n=>reversiFlips(state.board,n,'O').length+([0,7,56,63].includes(n)?20:0))};
  if(state.game==='chess') {
    const chess=new Chess(state.fen),moves=chess.moves({verbose:true});
    const m=scoreOptions(moves,move=>{
      chess.move(move);
      let weight=(chess.isCheckmate()?100:0)+(chess.isCheck()?1:0)+({p:1,r:5,n:3,b:3,q:9}[move.captured]||0)+(move.promotion==='q'?8:0);
      if(chess.isAttacked(move.to,'w'))weight-=({p:1,r:5,n:3,b:3,q:9}[move.piece]||0)*.8;
      chess.undo();return weight;
    });
    return {...action,from:m.from,to:m.to,promotion:m.promotion};
  }
  const four=state.game==='connect-four',human=state.players[0];
  const moves = s => four ? Array.from({length:7},(_,i)=>i).filter(i=>!s.board[i]).map(column=>({type:'move',revision:s.revision,column})) :
    s.board.flatMap((x,i)=>x?[]:[{type:'move',revision:s.revision,cell:i}]);
  const after = (s,uid,move)=>{const v=structuredClone(s);arcadeAction(v,uid,move);return v;};
  return scoreOptions(moves(state),move=>{
    const v=after(state,bot,move);
    if(v.winner===bot)return 100;
    if(v.winner)return 0;
    if(moves(v).some(a=>after(v,human,a).winner===human))return -40;
    return four?3-Math.abs(move.column-3):move.cell===4?3:move.cell%2===0?1:0;
  });
}

let openDialog;
export function gameNotice(data,context){
  if(!lookup(data.game)||!validId(data.id))return;
  if(data.type==='arcade-invite' && context.S.prefs.notify !== false){
    toast(friendLabel(context.user(data.from)?.name||'A friend',data.game),{timeout:18000,action:{label:'View',run:()=>openArcade(context)}});
  }
  openDialog?.dispatchEvent(new Event('vela-rooms'));
}

export function openArcade({api,S,friendId}) {
  if(openDialog?.open){openDialog.dispatchEvent(new Event('vela-rooms'));return;}
  const uid=S.user.uid, bot=uid==='local-opponent'?'practice-opponent':'local-opponent';
  let generation=0,ws=null,retry,due,heartbeat,refresh,selected='',current=null,opponent='',game='',roomId='',tries=0,linked=false,hooks;
  const d = openDialog = modal('Games', '<div class="v-games"></div>', {className:'games-dialog',onclose:()=>{
    stop();if(openDialog===d)openDialog=null;
    if(import.meta.env.DEV && hooks && window.render_game_to_text===hooks)delete window.render_game_to_text;
  }});
  const $ = q=>d.querySelector(q);
  const pane = $('.v-games');
  const busy = () => pane.innerHTML='<div class="v-load"><div class="spinner"></div></div>';
  const showStatus = msg=>{if($('[data-game-status]'))$('[data-game-status]').textContent=msg;};
  const friends=()=>S.friends.filter(f=>f.status==='accepted'&&!f.blocked&&!f.blockedBy).sort((a,b)=>Number(b.uid===friendId)-Number(a.uid===friendId));
  if(import.meta.env.DEV)window.render_game_to_text=hooks=()=>JSON.stringify({game:game||null,modal:d.open,screen:current?'board':'menu',state:current&&{board:current.board,fen:current.fen,mode:current.mode,turn:current.turn===uid?'you':'opponent',round:current.round,scores:current.scores,winner:endLabel(current,uid,opponent)},coordinates:'row-major from top left'});
  function stop(){
    generation++;clearTimeout(retry);clearTimeout(due);clearInterval(heartbeat);clearInterval(refresh);
    if(ws){ws.onclose=ws.onmessage=ws.onopen=ws.onerror=null;ws.close();ws=null;}
    current=null;selected='';linked=false;tries=0;
  }
  function heading(name='Games',back){
    $('.modal-head h2').textContent=name;
    $('.modal-head [data-games-back]')?.remove();
    if(back){
      $('.modal-head').insertAdjacentHTML('afterbegin',iconButton('arrowLeft','Back to games','data-games-back',18));
      $('[data-games-back]').onclick=back;
    }
  }
  function list(){
    stop();heading();roomId=game='';
    pane.innerHTML=`<div data-rooms></div><div class="game-picks">${games.map(([key,name,sub,a,b])=>`<button data-game="${key}" style="--card-a:${a};--card-b:${b}">${cover(key)}<div><strong>${name}</strong><small>${sub}</small></div>${icon('next',17)}</button>`).join('')}</div>`;
    for(const b of d.querySelectorAll('[data-game]'))b.onclick=()=>modes(b.dataset.game);
    refreshRooms();refresh=setInterval(()=>{if(!document.hidden)refreshRooms();},20000);
  }
  let roomSeq=0;
  async function refreshRooms(){
    const target=$('[data-rooms]');if(!target||!d.open)return;
    const seq=++roomSeq;
    try{
      const {items} = await api('/arcade-rooms');
      if(!target.isConnected||seq!==roomSeq)return;
      const entries=(items||[]).filter(r=>lookup(r.game)&&validId(r.id)&&[r.host,r.guest].includes(uid));
      target.innerHTML=entries.length?'<h4>With friends</h4>'+entries.map(r=>{
        const guest=uid===r.guest, pending=guest&&r.invite_status==='pending', name=(guest?r.host_name:r.guest_name)||'Friend';
        return `<div class="v-room"><button data-room="${r.id}">${icon('games',19)}<span>${e(lookup(r.game)[1])}<small>${e(name)}${!guest&&r.invite_status==='pending'?' · Invited':''}</small></span><b>${pending?'Accept':'Open'}</b></button>${iconButton('close',pending?'Decline invitation':'End game','data-drop="'+r.id+'"',16)}</div>`;
      }).join(''):'';
      for(const b of target.querySelectorAll('[data-room]'))b.onclick=async()=>{
        const r=entries.find(r=>r.id===b.dataset.room),guest=r.guest===uid;b.disabled=true;
        try{
          if(guest&&r.invite_status==='pending')await api('/arcade-rooms/'+r.id,{method:'POST',body:{action:'accept'}});
          if(target.isConnected&&d.open)start(r.game,r.id,(guest?r.host_name:r.guest_name)||'Friend');
        }catch(err){b.disabled=false;toast(err.message);}
      };
      for(const b of target.querySelectorAll('[data-drop]'))b.onclick=async()=>{
        if(b.getAttribute('aria-label')==='End game'&&!confirm('End this game for both players?'))return;
        b.disabled=true;
        try{await api('/arcade-rooms/'+b.dataset.drop,{method:'DELETE'});refreshRooms();}catch(err){b.disabled=false;toast(err.message);}
      };
    }catch{if(target.isConnected)target.innerHTML='<small>Online rooms unavailable. Practice still works.</small>';}
  }
  d.addEventListener('vela-rooms',refreshRooms);
  function modes(id){
    stop();game=id;
    const [,name,sub,a,b]=lookup(game);heading(name,list);
    const people=friends();
    pane.innerHTML=`<div class="game-feature" style="--card-a:${a};--card-b:${b}">${cover(game)}<strong>${sub}</strong></div>
      <button class="btn primary" data-solo>${icon('play',17)} Play against Vela</button>
      <div class="v-invites"><h4>Invite a friend</h4>${people.length?people.map(p=>`<button data-invite="${e(p.uid)}">${avatar(p,'sm')}<span>${e(p.name)}</span>${icon('plus',17)}</button>`).join(''):'<p class="muted">Add a friend to play together.</p>'}</div><small role="status" data-game-status></small>`;
    $('[data-solo]').onclick=()=>start(id,'','Vela');
    for(const b of d.querySelectorAll('[data-invite]'))b.onclick=async()=>{
      const generationAtClick=generation;
      for(const button of d.querySelectorAll('[data-invite]'))button.disabled=true;
      try{
        const guest=b.dataset.invite;
        const result=await api('/arcade-rooms',{method:'POST',body:{game:id,guest,invitation:true}});
        if(!validId(result?.id))throw Error('The game invitation could not be sent.');
        if(d.open&&generationAtClick===generation)start(id,result.id,people.find(p=>p.uid===guest)?.name||'Friend');
      }catch(err){if(d.open&&generationAtClick===generation){showStatus(err.message);for(const btn of d.querySelectorAll('[data-invite]'))btn.disabled=false;}}
    };
  }
  function start(id,room,name){
    stop();game=id;roomId=room;opponent=name;
    heading(lookup(game)[1],list);
    pane.innerHTML='<div class="game-vs"></div><div class="game-board"></div><div class="game-actions"><strong role="status" data-game-status></strong><button class="btn primary small" data-ready hidden></button></div>';
    if(room){showStatus('Joining…');connect(generation);}
    else{
      current=createArcadeState(id,[uid,bot]);
      arcadeAction(current,uid,{type:'ready'});arcadeAction(current,bot,{type:'ready'});paint();
    }
  }
  async function connect(stamp){
    if(!d.open||generation!==stamp)return;
    try{
      const {ticket}=await api('/arcade-rooms/'+roomId);
      if(!ticket)throw Error('Could not open the game.');
      if(!d.open||generation!==stamp)return;
      const channel=ws=new WebSocket(socketURL('/arcade-rooms/'+roomId+'/socket',ticket));
      channel.onopen=()=>{heartbeat=setInterval(()=>{if(channel.readyState===1)channel.send('{"type":"ping"}');},20000);};
      channel.onmessage=ev=>{
        let data;try{data=JSON.parse(ev.data);}catch{return;}
        if(channel!==ws||generation!==stamp)return;
        if(data.type==='error'){showStatus(data.message);return;}
        if(data.type!=='state'||data.state?.game!==game||!data.state?.players?.includes(uid))return;
        linked=true;tries=0;current=data.state;selected='';paint();
      };
      channel.onclose=ev=>{
        if(channel!==ws||generation!==stamp)return;
        clearInterval(heartbeat);linked=false;
        if([1000,4001].includes(ev.code)||++tries>3){showStatus(ev.code===4001?'Game opened elsewhere.':'Game closed. Return to Games.');return;}
        showStatus('Reconnecting…');retry=setTimeout(()=>connect(stamp),Math.pow(2,tries)*500);
      };
    }catch(err){if(d.open&&generation===stamp)showStatus(err.message);}
  }
  function play(action){
    if(!current)return;
    if(roomId){
      if(linked&&ws?.readyState===1)ws.send(JSON.stringify(action));
      else showStatus('Waiting for a connection.');
      return;
    }
    try{
      arcadeAction(current,uid,action);
      if(action.type==='ready')arcadeAction(current,bot,action);
      paint();
      const respond=()=>{if(!current||current.mode!=='playing')return;
        if(game!=='rock-paper-scissors'&&current.turn!==bot)return;
        arcadeAction(current,bot,practiceMove(current,bot));paint();
        if(game==='reversi'&&current.turn===bot&&current.mode==='playing')due=setTimeout(respond,450);
      };
      if(action.type!=='ready')due=setTimeout(respond,480);
    }catch(err){showStatus(err.message);}
  }
function paint(){
    const s=current;
    const me=s.players.indexOf(uid),myTurn=s.mode==='playing'&&s.turn===uid;
    const view=$('.game-board');
    view.className='game-board '+game;
    $('.game-vs').innerHTML=s.players.map((p,i)=>`<span class="side-${i} ${i===me?'human':''}">${i===me?'You':e(opponent)} <b>${s.scores[i]}</b></span>`).join('<i>vs</i>');
    const ready=$('[data-ready]'),canReady=s.mode!=='playing'&&!s.ready.includes(uid);
    ready.hidden=!canReady;
    ready.textContent=s.mode==='waiting'?'Ready':s.mode==='round-over'?'Next round':'Play again';
    ready.onclick=()=>play({type:'ready'});
    showStatus(s.mode==='waiting'?canReady?'Ready to play?':'Waiting for '+opponent:endLabel(s,uid,opponent)|| (myTurn?'Your move':opponent+'’s move'));
    if(game==='rock-paper-scissors'){
      const canChoose=s.mode==='playing'&&!s.choices[uid];
      if(s.mode==='playing')showStatus(canChoose?'Choose your hand':'Waiting for '+opponent);
      if(s.mode==='round-over')showStatus(s.revealed.winner==='draw'?'Round tied':s.revealed.winner===uid?'You won this round':opponent+' won this round');
      const choices=s.revealed||s.choices;
      view.innerHTML='<div class="rps-choices">'+[uid,s.players[1-me]].map((p,i)=>`<div><small>${i?e(opponent):'You'}</small>${icon(buttons[choices[p]]?.[1]||'lock',44)}<strong>${buttons[choices[p]]?.[0]||'Hidden'}</strong></div>`).join('')+'</div><div class="rps-hands">'+Object.entries(buttons).map(([k,[name,ic]])=>`<button data-hand="${k}" ${canChoose?'':'disabled'}>${icon(ic,24)}${name}</button>`).join('')+'</div>';
      for(const b of d.querySelectorAll('[data-hand]'))b.onclick=()=>play({type:'choose',choice:b.dataset.hand});return;
    }
    if(game==='chess'){
      const chess=new Chess(s.fen);
      const legal=selected?chess.moves({square:selected,verbose:true}):[];
      if(s.check&&s.mode==='playing')showStatus(myTurn?'Your king is in check':'Check!');
      const pieces=chess.board().flat();if(me===1)pieces.reverse();
      view.innerHTML=pieces.map((p,i)=>{
        const n=me===1?63-i:i,square=String.fromCharCode(97+n%8)+(8-Math.floor(n/8));
        const target=legal.some(a=>a.to===square), ours=p?.color===(me===1?'b':'w');
        return `<button data-square="${square}" aria-label="${square}${p?' '+chessNames[p.type]:''}" ${myTurn&&(ours||target)?'':'disabled'} class="${(n%8+Math.floor(n/8))%2?'shade':''} ${square===selected?'selected':''} ${target?'legal':''} ${s.lastMove&&[s.lastMove.from,s.lastMove.to].includes(square)?'recent':''}">${p?`<span class="piece-${p.color}">${chessGlyphs[p.type]}</span>`:''}</button>`;
      }).join('');
      for(const b of d.querySelectorAll('[data-square]'))b.onclick=()=>{
        const square=b.dataset.square;
        if(legal.some(a=>a.to===square)){
          const from=selected;selected='';
          if(legal.some(a=>a.to===square&&a.promotion)){
            const choose=modal('Promote your pawn',`<div class="v-promote">${['q','r','b','n'].map(k=>`<button data-piece="${k}" aria-label="${chessNames[k]}">${chessGlyphs[k]}</button>`).join('')}</div>`,{size:'small'});
            for(const p of choose.querySelectorAll('[data-piece]'))p.onclick=()=>{choose.close();if(d.open&&current===s)play({type:'move',from,to:square,promotion:p.dataset.piece,revision:s.revision});};
          }else play({type:'move',from,to:square,revision:s.revision});
        }else {selected=selected===square?'':square;paint();}
      };
      return;
    }
    const four=game==='connect-four',rev=game==='reversi',cols=four?7:rev?8:3;
    const available=rev?reversiMoves(s.board,me===0?'X':'O'):[];
    view.innerHTML=s.board.map((mark,i)=>{
      const playable=myTurn&&(rev?available.includes(i):four?!s.board[i%7]:!mark);
      const recent=s.lastMove===i,won=s.winningLine?.includes(i);
      const label=four?'Drop in column '+(i%7+1):'Row '+(Math.floor(i/cols)+1)+', column '+(i%cols+1)+(mark?' '+mark:'');
      return `<button data-cell="${i}" aria-label="${label}" ${four&&i>6?'tabindex="-1"':''} class="${recent?'last':''} ${won?'win':''} ${playable&&rev?'legal':''}" ${playable?'':'disabled'} style="--drop:${-Math.floor(i/cols)*100-95}%">${mark?`<i class="mark-${mark}">${four||rev?'':icon(mark==='X'?'close':'dot',40,2.6)}</i>`:''}</button>`;
    }).join('');
    for(const b of d.querySelectorAll('[data-cell]'))b.onclick=()=>{
      const cell=Number(b.dataset.cell);
      play({type:'move',revision:s.revision,...(four?{column:cell%7}:{cell})});
    };
  }
  list();
}

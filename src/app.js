import {openCameraPicker} from './camera-picker.mjs';
import {appDefinition} from './desktop-catalog.js';
import {installSettingsWindow,settingsHome} from './settings-window.mjs';
import {configureMusicPresence,desktopMusicPlaying} from './music-presence.js';
import {installChatFullscreen} from './window-fullscreen.mjs';
import {beforeAccountSetup,completeDesktopSetup} from './desktop-setup.mjs';
import {messageWindow,measureMessageWindow,rememberMessageViewport} from './message-window.mjs';
import {mergeMessagePage} from './message-page.mjs';
import {loadAppBranding} from './app-branding.mjs';
import {listeningLabel,paintChatListening} from './chat-listening.mjs';
import {soundData} from './sound-data.mjs';
import {enterDesktop,finishBoot} from './desktop-boot.mjs';
import {mountTaskbarLayout} from './desktop-layout.mjs';
import {setMediaBase,registerAppMedia,mixerSnapshot} from './audio-mixer.mjs';
import {bindMobileThread,isNearLatest,captureThread,restoreThread,syncLatestButton,goLatest} from './mobile-thread.mjs';
import {mobileCue,unlockMobileSounds} from './mobile-sounds.mjs';
import {mountPersonalization} from './settings-personalization.mjs';
import {mountWallpaperSettings} from './wallpaper-settings.js';
import {isAppInstalled,listDesktopFiles,putDesktopFile} from './desktop-storage.mjs';
import {createHub} from './hub.js';
import {showWelcome} from './welcome.js';
import {openAppDock,openShareDock,mountFeatureSettings,featureEnabled,captureScreenshot,choosePresetAvatar} from './desktop-ui.js';
import {conversationRestriction,renderRestriction} from './relationship-ui.js';
import {createShop} from './shop.js';
import {createMusicPage} from './music-page.js';
import {createListeningTracker} from './listening-tracker.js';
import {createMusicSharing,enhanceSongCards} from './music-sharing.js';
import {createSongMessage,parseSongMessage} from './song-model.mjs';
import {openRewriteRules} from './rewrite-rules-ui.js';
import {kindMessage} from './kind-message.mjs';
import {createLiveMusicDock} from './live-music-dock.js';
import {createSocial} from './social.js';
import {enhanceAudioMessages,retainAudioMessages} from './audio-message.js';
import {renderConnections} from './lanyard.js';
import {createConnections} from './connections.js';
import {createProfileExtras} from './profile-extras.js';
import {createExpressionPicker} from './expression-picker.js';
import {installGifRecovery,renderRemoteGif} from './gif-message.mjs';
import {customEmojiIds,plainEmojis} from './emoji-size.js';
import {createCreativeStudio} from './creative-studio.js';
import {renderSavedMessages} from './saved-messages.js';
import {createOutboxPump} from './outbox.js';
import {messagePreview} from './message-preview.js';
import {createLiveMusicMessage,parseLiveMusicMessage,liveMusicMarkup,startLiveMusicWidgets,refreshOwnLiveMusic,stopLiveMusicWidgets} from './live-music.js';
import {bindRichComposer} from './rich-composer.js';
import {VELA_BOT_UID,parseCommand,COMMANDS} from './commands.mjs';
import {bindSlashCommands,renderBotAttachment} from './slash-commands.js';
import {bindImagePaste} from './clipboard-images.js';
import {capturePhoto} from './camera-capture.js';
import {bindCallResizer} from './call-resizer.js';
import './call-workspace.css';
import './call-presence.css';
import {needsMovieConversion,prepareChatVideo,releaseConvertedFile} from './movie-conversion.mjs';
import {createProfiles} from './profiles.js';
import {editAvatar} from './avatar-editor.js';
import {accountPopover} from './account-popover.js';
import {rememberAccount,savedAccounts,switchAccount,addAccount,forgetAccount} from './accounts.js';
import {apiURL,assetURL,socketURL,API_ORIGIN,API_DIRECT_ORIGIN} from './config.js';
import {requestApiWithRecovery} from './api-transport.mjs';
import './style.css';
import './repairs.css';
import './vela-cinejoy.css';
import './movie-experience.js';
import './call-presentation.css';
import './expression-upload.css';
import './library.css';
import './expression-picker.css';
import {fullscreenCall,pictureInPicture,closeCallPip} from './call-presentation.js';
import {setCallView} from './call-view.js';
import {configureImmersiveCall,closeImmersiveCall} from './immersive-call.js';
import {auth,persistAuthSession,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,signOut} from './auth.js';
import {icon,button} from './icons.js';
import {escape as e,avatar,time,date,bytes,online,messageHTML,mediaError,renderEmoji,setExpressionLinks,expressionURL} from './util.js';
import {CallEngine,QUALITY} from './call.js';
import {stableCallMarkup,updateSpeaking} from './call-ui.mjs';
import {THEMES,normalizeTheme} from './themes.mjs';
import {themeChooser,applyTheme} from './themes.js';
import {applyChatBackground,chooseChatBackground} from './chat-backgrounds.mjs';
import './ux.css';
import './pwa.css';
import './chat-polish.css';
import './shell-cleanup.css';
import './controls-repair.css';
import './desktop.css';
import './hub.css';
import './mobile-messages.css';
import './desktop-apps.css';
import './camera-capture.css';
import {uploadRequest as sendUploadRequest} from './upload-transport.js';
import {validateChatSelection} from './media-policy.mjs';
import {makeChatVideoPoster,renderChatVideo,installChatVideoViewer} from './chat-video.mjs';
import './chat-video.css';
import {registerPWA} from './pwa.js';
import {chooseOpeningMode, openingControls, autoFullscreenEnabled, setAutoFullscreen, saveOpeningPreferences, installDesktopAutoFullscreen} from './opening-mode.mjs';
installGifRecovery();
const simpleChat=()=>document.body.classList.contains('simple-chat');
const phoneUI=()=>matchMedia('(max-width: 1400px) and (pointer: coarse)').matches;
const mobileMessages=()=>simpleChat()&&phoneUI();
let mobileCallCollapsed=false, renderedCallId, callConnectedAt, callClock;
let mobileDraftPulse=null, queuedLatest=false;
const remoteTyping=new Map();
document.addEventListener('click',()=>{if(mobileMessages()&&S.prefs.sounds)unlockMobileSounds();},{capture:true,passive:true});
function mobileVolume(){const m=mixerSnapshot();return !S.prefs.sounds||m.muted?0:m.master*(m.apps.system??1);}
function paintCallClock(){const t=$('#ios-call-time');if(!t||!callConnectedAt)return;const n=Math.floor((Date.now()-callConnectedAt)/1000);t.textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
function collapseCall(compose=false){const scroll=$('#message-scroll'),position=captureThread(scroll,{latest:!!scroll&&isNearLatest(scroll)});mobileCallCollapsed=true;updateCall();restoreThread(scroll,position);syncLatestButton(scroll);if(compose){$('#composer')?.focus({preventScroll:true});}else $('#voice-dock [data-action="go-call"]')?.focus({preventScroll:true});}
const $=s=>document.querySelector(s),root=$('#app'),layers=$('#layers');

const S={session:0,user:null,friends:[],conversations:[],blocks:[],blockedBy:[],active:null,view:'friends',tab:'online',messages:[],more:false,query:'',reply:null,upload:null,outbox:[],prefs:{},incoming:null};
let hub;
let disposeCallResizer,disposeComposer,disposeSlash;let initialThemePromptShown=false;
function showOpeningTheme(){}
let uploadRequest=0,uploading=false,uploadName='',uploadPercent=0,uploadFailure=null,uploadStage='Uploading',uploadPreparation=null,uploadActivePoster='';
function invalidateUpload(){uploadPreparation?.abort();uploadPreparation=null;uploadRequest++;uploading=false;uploadName='';uploadFailure=null;uploadActivePoster='';}
let engine,live,liveRetry,liveGeneration=0,liveFailures=0,refreshTimer,refreshing=false,dirty=false,typingTimer,lastTyping=0,authMode='login',refreshId=0,callLayout='grid',focusTile=null;
const messageCache=new Map(),messageRequests=new Map(),messagePrefetching=new Set();
const callEvents=new Map();
let serverClockOffset=0;const serverNow=()=>Date.now()+serverClockOffset;
const callNames=call=>(call?.participants||[]).map(p=>p.uid===S.user?.uid?'You':user(p.uid).name).join(', ');
function renderCallPresence(){
 const target=$('#conversation-call-presence');if(!target)return;
 const call=active()?.call,participants=call?.participants||[],local=!!call&&engine?.info?.id===call.id,joined=local&&participants.some(p=>p.uid===S.user.uid);
 target.hidden=!participants.length;if(!participants.length){target.innerHTML='';target.dataset.signature='';return;}
 const signature=JSON.stringify([call.id,participants.map(p=>p.uid),local,joined]);if(target.dataset.signature===signature)return;target.dataset.signature=signature;
 target.innerHTML=`<div class="call-presence-avatars">${participants.map(p=>`<span title="${e(user(p.uid).name)}">${avatar(user(p.uid),'small')}</span>`).join('')}</div><div class="call-presence-copy"><strong>${joined?'You are in this call':local?'Joining call…':'Call in progress'}</strong><span>In call: ${e(callNames(call))}</span></div>${local?'':'<button class="success-button call-presence-join" data-action="join-existing-call">Join Call</button>'}`;
}
function syncIncoming(){
 const incoming=S.conversations.map(c=>c.call).filter(Boolean).find(c=>c.status==='ringing'&&serverNow()<c.created+30000&&c.caller!==S.user.uid&&c.participants?.some(p=>p.uid===c.caller)&&!c.participants.some(p=>p.uid===S.user.uid)&&engine?.info?.id!==c.id&&!sessionStorage.getItem('pixl.dismiss.'+c.id));
 if(incoming)showIncoming(incoming);else hideIncoming();
}
function applyCallPresence(data){
 const conversation=S.conversations.find(c=>c.id===data.conversation);if(!conversation||conversation.communicationBlocked)return;
 const prior=callEvents.get(data.conversation);if(prior?.id===data.id&&prior.revision>data.revision)return;
 if(conversation.call&&conversation.call.id!==data.id&&(!data.call||conversation.call.created>data.call.created))return;
 callEvents.set(data.conversation,{id:data.id,revision:data.revision||0,call:data.call,receivedAt:Date.now()});conversation.call=data.call;
 if(data.call?.status==='active'&&engine?.info?.id===data.id)engine.info.status='active';
 renderSidebar();if(S.view==='chat'){renderHeader();renderCallPresence();}else if(S.view==='friends')renderContent();syncIncoming();updateCall();
}
function syncMobileViewport(){const viewport=window.visualViewport;if(viewport&&Math.abs(viewport.scale-1)>.05)return;const scroll=$('#message-scroll'),mobile=mobileMessages(),position=mobile&&scroll?.clientHeight?captureThread(scroll,{latest:isNearLatest(scroll)}):null;const height=Math.round(viewport?.height||window.innerHeight),top=Math.round(viewport?.offsetTop||0);document.documentElement.style.setProperty('--vela-app-height',height+'px');document.documentElement.style.setProperty('--vela-viewport-top',top+'px');document.documentElement.classList.toggle('keyboard-open',!!viewport&&window.innerHeight-height>120);if(mobile){if(position){restoreThread(scroll,position);rememberMessageViewport($('#messages'),scroll);syncLatestButton(scroll);}}else if(document.activeElement?.id==='composer')requestAnimationFrame(()=>goLatest(scroll));}
syncMobileViewport();window.visualViewport?.addEventListener('resize',syncMobileViewport);window.visualViewport?.addEventListener('scroll',syncMobileViewport);window.addEventListener('resize',syncMobileViewport);
const profiles=createProfiles({sharedMedia:uid=>{const c=S.conversations.find(c=>c.kind==='direct'&&c.members.some(p=>p.uid===uid));if(c)act(()=>connections.gallery(c.id));else toast('No shared conversation yet.');},api,modal,toast,self:()=>S.user,chatWith,editSelf:()=>profile(S.user.uid),popup,setBlocked,relationship:uid=>({blocked:S.blocks.some(b=>b.target===uid),blockedBy:S.blockedBy.some(b=>b.target===uid),person:user(uid)})});
configureImmersiveCall({
 conversation:()=>{const c=S.conversations.find(c=>c.id===(engine?.info?.conversation||S.active));return c?{id:c.id,name:title(c)}:null;},
 messages:async cid=>{const data=await api('/conversations/'+encodeURIComponent(cid)+'/messages');return data.messages.map(m=>({...m,name:user(m.sender).name,text:m.deleted?'Message deleted':m.text}));},
 send:async(cid,text,id)=>{const data=await api('/conversations/'+encodeURIComponent(cid)+'/messages',{method:'POST',body:{id,text}});if(data.message&&S.active===cid)await acceptLiveMessage({conversation:cid,message:data.message});}
});
const creative=createCreativeStudio({self:()=>S.user,conversation:()=>active(),send:sendDrawing,toast});
async function sendDrawing(file,{uid,conversation:cid,sourceId,id,onProgress}){
 if(S.user?.uid!==uid)throw Error('Your account changed. Reopen your sketchbook to send this drawing.');
 const result=await uploadWithProgress(file,onProgress);
 if(S.user?.uid!==uid)throw Error('Your account changed. Your drawing remains saved in your sketchbook.');
 await hydrateFiles([{attachment:result.upload}]);
 if(S.user?.uid!==uid)throw Error('Your account changed. Your drawing remains saved in your sketchbook.');
 const message={id,conversation:cid,sender:uid,text:sourceId?'A new version of your sketch':'',upload:result.upload.id,attachment:result.upload,...(sourceId?{reply_to:sourceId}:{}),created:Date.now(),pending:true};
 S.outbox.push(message);persistOutbox();if(S.active===cid&&S.view==='chat')renderMessages();
 await flushOutbox();return {queued:S.outbox.some(m=>m.id===id)};
}
const profileAvatar=(p,size='')=>p.uid===VELA_BOT_UID?'<span class="avatar vela-bot-avatar"><img src="'+assetURL('vela-mark.svg')+'" alt=""></span>':'<button class="avatar-profile-button" data-profile="'+e(p.uid)+'" aria-label="View '+e(p.name||p.handle)+' profile">'+avatar(p,size)+'</button>';
const defaults={muted:false,volume:100,input:'',output:'',camera:'',noise:true,echo:true,gain:true,mirror:true,theme:'graphite',density:'default',reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,sounds:true,textSize:16,inputVolume:100,inputProfile:'custom',gridView:false,showNonVideo:true,pushToTalk:false,userVolumes:{}};
function openThemes(){themeChooser({current:S.user?S.prefs.theme:localStorage.getItem('vela.theme'),onChoose:theme=>{if(S.user){S.prefs.theme=theme;savePrefs();}}});}
function toast(text){const el=document.createElement('div');el.className='toast';el.textContent=text;$('#toasts').append(el);setTimeout(()=>el.remove(),5500);}
function sound(name,loop=false){if(!S.prefs.sounds)return;if(mobileMessages()){const cue=mobileCue(name,{repeat:loop,volume:mobileVolume});if(cue)return cue;if(name==='send')return;}const audio=new Audio();audio.preload='none';audio.loop=loop;let stopped=false;const pause=audio.pause.bind(audio);audio.pause=()=>{stopped=true;pause()};registerAppMedia(audio,'system',.35);soundData(name).then(source=>{if(stopped||!S.prefs.sounds)return;audio.src=source;audio.play().catch(()=>{})}).catch(()=>{});return audio;}
async function api(path,{method='GET',...options}={}){const token=await auth.currentUser?.getIdToken();const headers={...options.headers,...(token?{Authorization:'Bearer '+token}:{})};let body=options.body;if(body&&typeof body==='object'&&typeof body.text==='string'&&(/^\/conversations\/[^/]+\/messages$/.test(path)||/^\/messages\//.test(path)||path==='/scheduled-messages'))body={...body,text:kindMessage(body.text)};if(body&&!(body instanceof Blob)&&typeof body!=='string'){headers['Content-Type']='application/json';body=JSON.stringify(body)}const requestStarted=Date.now(),res=await (body instanceof Blob&&options.onUploadProgress?sendUploadRequest(apiURL(path),{...options,method,body,headers}):requestApiWithRecovery(path,{...options,method,body,headers},{primaryOrigin:API_ORIGIN,fallbackOrigin:API_DIRECT_ORIGIN}));const responseTime=Date.parse(res.headers.get('Date'));if(Number.isFinite(responseTime))serverClockOffset=responseTime+500-(requestStarted+Date.now())/2;const data=await res.json().catch(()=>({}));if(data.code==='DATABASE_QUOTA_EXCEEDED'&&Number.isFinite(data.resetAt))data.error='VELA reached its daily database allowance. Try again after '+new Date(data.resetAt).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',timeZoneName:'short'})+'. Your account and messages have not been deleted.';if(!res.ok)throw Object.assign(new Error(data.error||'Request failed. Retry shortly.'),{status:res.status});return data;}
const act=fn=>Promise.resolve().then(fn).catch(error=>toast(error.message));
const active=()=>S.conversations.find(c=>c.id===S.active);
const user=uid=>uid===VELA_BOT_UID?{uid:VELA_BOT_UID,name:'VELA',handle:'vela',status:'bot'}:S.user?.uid===uid?S.user:S.conversations.flatMap(c=>c.members).find(m=>m.uid===uid)||S.friends.find(f=>f.uid===uid)||S.blocks.find(b=>b.target===uid)||{uid,name:'User',handle:''};
const title=c=>c?.name||(c?.kind==='direct'?c.members.find(m=>m.uid!==S.user.uid)?.name:c?.members.filter(m=>m.uid!==S.user.uid).map(m=>m.name).join(', '))||'Conversation';
const other=c=>c?.members.find(m=>m.uid!==S.user.uid)||S.user;
const musicDock=createLiveMusicDock({api,user:uid=>user(uid)});
function readStored(key,fallback){try{const value=JSON.parse(localStorage.getItem(key));return value&&typeof value===typeof fallback&&Array.isArray(value)===Array.isArray(fallback)?value:fallback}catch{return fallback}}
function prefs(){const version='vela.desktop.reset.'+S.user.uid;if(!localStorage.getItem(version)){localStorage.removeItem('pixl.settings.'+S.user.uid);localStorage.removeItem('vela.sidebar.width');localStorage.removeItem('vela.features.'+S.user.uid);localStorage.removeItem('vela.theme');localStorage.removeItem('vela.theme.chosen');localStorage.setItem(version,'1');}S.prefs={...defaults,...readStored('pixl.settings.'+S.user.uid,{})};S.prefs.theme=normalizeTheme(localStorage.getItem('vela.theme')||S.prefs.theme);applyPrefs();}
function applyPrefs(){applyTheme(S.prefs.theme);document.documentElement.dataset.density=S.prefs.density;document.documentElement.dataset.motion=S.prefs.reduced?'reduced':'full';document.documentElement.style.setProperty('--chat-font',S.prefs.textSize+'px');}
function savePrefs(){S.prefs.theme=normalizeTheme(S.prefs.theme);localStorage.setItem('vela.theme',S.prefs.theme);localStorage.setItem('pixl.settings.'+S.user.uid,JSON.stringify(S.prefs));applyPrefs();if(engine){engine.settings=S.prefs;engine.muted=S.prefs.pushToTalk?true:S.prefs.muted;engine.mic?.getAudioTracks().forEach(t=>t.enabled=!engine.muted);}updateDock();updateCall();}
let pendingSignup;
function authScreen(){delete root.dataset.startupFailed;if(!simpleChat()&&beforeAccountSetup(root,authScreen))return;
 root.innerHTML=`<main class="auth-screen"><a class="wordmark" href="${assetURL('')}">${icon('chat',30)}<strong>Messages</strong></a><form class="auth-card" id="auth-form"><h1>${authMode==='signup'?'Create your account':simpleChat()?'Sign in to VELA':'Sign in to your desktop'}</h1><p>${authMode==='signup'?'Choose your username to get started.':'Sign in with your existing account.'}</p>${authMode==='signup'?'<label>DISPLAY NAME<input name="name" autocomplete="name" maxlength="48" required></label>':''}<label>${authMode==='signup'?'USERNAME':'USERNAME OR EMAIL'}<input id="login-handle" name="handle" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="100" required></label><label>PASSWORD<input name="password" type="password" autocomplete="${authMode==='signup'?'new-password':'current-password'}" minlength="6" required></label><p class="form-error" role="alert"></p><button class="primary wide" type="submit">${authMode==='signup'?'Create Account':'Log In'}</button><p class="auth-switch">${authMode==='signup'?'Already have an account?':'Need an account?'} <button type="button" data-action="auth-toggle">${authMode==='signup'?'Log in':'Register'}</button></p><button class="text-button" type="button" data-action="password-reset">Forgot your password?</button></form></main>`;
 $('#auth-form').onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget,fields=new FormData(form),handle=String(fields.get('handle')).trim().toLowerCase();
  const signup=authMode==='signup',email=handle.includes('@')?handle:handle+'@users.connections.invalid';
  const name=String(fields.get('name')||'').trim(),errorText=form.querySelector('.form-error');
  if(signup&&(!name||!/^[a-z0-9_]{3,20}$/.test(handle))){errorText.textContent='Enter a display name and a username with 3–20 letters, numbers or underscores.';return;}
  const buttons=form.querySelectorAll('button');
  buttons.forEach(button=>button.disabled=true);
  errorText.textContent='';
  pendingSignup=signup?{email,name,handle}:undefined;
  try{await persistAuthSession();await (signup?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,email,String(fields.get('password')));}
  catch(error){
   pendingSignup=undefined;
   errorText.textContent=({'auth/invalid-credential':'That username or password is incorrect.','auth/email-already-in-use':'That username already exists. Sign in instead.','auth/too-many-requests':'Too many attempts. Please try again later.','auth/network-request-failed':'Cannot reach sign-in. Check your connection.'})[error.code]||error.message;
   buttons.forEach(button=>button.disabled=false);
  }
 };
}
function profileSetup(firebaseUser,{name='',handle=''}={},error=''){
 root.innerHTML=`<main class="auth-screen"><form class="auth-card" id="profile-setup-form"><h1>Finish setting up your account</h1><p>Choose a display name and username for your Vela profile.</p><label>DISPLAY NAME<input name="name" value="${e(name)}" autocomplete="name" maxlength="48" required></label><label>USERNAME<input name="handle" value="${e(handle)}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></label><p class="form-error" role="alert">${e(error)}</p><button class="primary wide" type="submit">Save profile</button><p class="auth-switch"><button type="button" data-action="profile-setup-signout">Use another account</button></p></form></main>`;
 $('#profile-setup-form').onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget,submit=form.querySelector('[type=submit]');
  if(submit.disabled||auth.currentUser?.uid!==firebaseUser.uid)return;
  const fields=new FormData(form),name=String(fields.get('name')).trim(),handle=String(fields.get('handle')).trim().toLowerCase();
  if(!name||!/^[a-z0-9_]{3,20}$/.test(handle)){form.querySelector('.form-error').textContent='Enter a display name and a username with 3–20 letters, numbers or underscores.';return;}
  form.querySelectorAll('input,button').forEach(control=>control.disabled=true);
  form.setAttribute('aria-busy','true');
  await startup(firebaseUser,{name,handle});
 };
 if(error)$('#profile-setup-form [name=handle]').focus();
}
async function startup(firebaseUser,profile){
 delete root.dataset.startupFailed;
 const isCurrent=()=>auth.currentUser?.uid===firebaseUser.uid;
 try{
  if(!navigator.onLine)throw Error('Reconnect to load your conversations.');
  const data=await api('/me');
  if(!isCurrent())return;
  S.user=data.user;
  if(!S.user){
   if(!profile){profileSetup(firebaseUser);return;}
   try{
    const result=await api('/me',{method:'PUT',body:profile});
    if(!isCurrent())return;
    S.user=result.user;
   }catch(error){
    if(isCurrent())profileSetup(firebaseUser,profile,error.message);
    return;
   }
  }
  await loadAppBranding(api).catch(()=>{});rememberAccount(S.user).catch(()=>{});recoverLiveMusicShares().catch(()=>{});prefs();S.outbox=readStored('pixl.outbox.'+S.user.uid,[]);shell();if(!simpleChat())mountDesktopHub();showOpeningTheme();engine=new CallEngine({api,user:S.user,settings:S.prefs});engine.addEventListener('change',updateCall);engine.addEventListener('speaking',()=>updateSpeaking($('#call-stage'),engine));engine.addEventListener('stats',()=>{if($('#diagnostics-content'))renderDiagnostics();});engine.addEventListener('error',ev=>toast(ev.detail));engine.addEventListener('soundboard',ev=>{sound(ev.detail.sound);toast(user(ev.detail.uid).name+' played a sound.')});await api('/session',{method:'POST'});await refresh();if(!simpleChat()){const first=S.conversations.find(c=>c.kind==='direct');if(first)await openChat(first.id);}
  await connections.load();if(!isCurrent())return;
  if(!simpleChat()){await completeDesktopSetup(S.user);if(!isCurrent())return;await enterDesktop({user:S.user,onDone:()=>hub.home()});if(new URLSearchParams(location.search).has('welcome'))showWelcome({uid:S.user.uid,force:true,theme:openThemes,onDone:()=>hub.home()});}social.ready();connectLive();refreshTimer=setInterval(()=>{
   if(!document.hidden&&navigator.onLine)refresh().catch(()=>{});
  },30000);flushOutbox();}catch(error){if(!isCurrent())return;if(profile&&!S.user){profileSetup(firebaseUser,profile,error.message);return;}root.dataset.startupFailed='true';root.innerHTML=`<main class="auth-screen"><div class="auth-card"><h1>${navigator.onLine?'Connection interrupted':'You’re offline'}</h1><p>${navigator.onLine?e(error.message):'Reconnect to load your conversations. Your drafts and paused uploads stay on this device.'}</p><button class="primary" data-action="reload">Try again</button><p class="auth-switch"><button type="button" data-action="profile-setup-signout">Use another account</button></p></div></main>`;}
}
function mountDesktopHub(){
 hub??=createHub({api,mountCinema:async (target,appId='cinema')=>{const {createCinemaApp}=await import('./cinema/cinema-app.js');return createCinemaApp({api,appId,self:()=>S.user,conversations:()=>S.conversations.map(c=>({...c,name:title(c)})),toast,openDesktop:()=>hub.home()}).mount(target)},onWindowChange:updateCall,mountMusic:target=>{const page=createMusicPage({api,self:()=>S.user?.uid,destinations:()=>S.conversations.map(c=>({id:c.id,name:title(c)})),activeConversation:()=>S.active,send:sendSongToConversation,toast,tracker:listeningTracker});page.render(target);return ()=>page.dispose()},mountFortnite:target=>{shop.mount(target);return ()=>shop.unmount()},owner:()=>S.user?.uid||'device',modal,toast,openFeature:id=>{if(id==='fortnite')shop.show();else if(id==='music')hub.open('music')},openChat:()=>{if(S.active)act(()=>openChat(S.active));updateCall()},settings:page=>settings(page)});
 hub.refresh();
}
function unmountDesktopHub(){
 if(!hub)return;
 hub.dispose();hub=null;
 document.body.classList.remove('hub-ready','chat-expanded','chat-app-hidden');
 root.removeAttribute('style');
}
function applyOpeningMode(mode){
 document.body.classList.toggle('simple-chat',mode==='chat');
 document.title=mode==='chat'?'Messages · VELA':'Desktop';
}
function syncChatShellMode(){
 const appShell=root.firstElementChild;
 if(!appShell?.classList.contains('app-shell'))return;
 const simple=simpleChat();
 appShell.className=simple?'app-shell simple-chat-shell':'app-shell mac-shell duo-shell single-chat-window';
 appShell.querySelector('.sidebar').hidden=!simple;
 appShell.querySelector('#dm-list').hidden=!simple;
 syncNavigation();
}
function syncSimpleWorkspace(){
 root.classList.toggle('simple-workspace-open',simpleChat()&&S.view!=='friends'&&(S.view!=='chat'||!!active()));
}
async function switchOpeningMode(mode){
 closeMenu();
 if(mode==='chat')unmountDesktopHub();
 applyOpeningMode(mode);
 syncChatShellMode();
 if(mode==='desktop')mountDesktopHub();
 if(S.view==='chat'&&$('#composer')){
  syncSimpleWorkspace();
  renderSidebar();renderHeader();renderMessages();updateDock();updateCall();connections.enhance();syncRelationshipUI();
 }else{
  render();
  if(mode==='desktop'&&S.view==='chat'&&S.active)act(()=>openChat(S.active));
 }
 if(mode==='desktop'){
  const desktop=hub;
  await completeDesktopSetup(S.user);
  if(hub===desktop&&!engine?.info&&!uploading&&!S.upload)desktop.home();
 }
}
function syncNavigation(){
 const compact=false,open=document.body.classList.contains('nav-open');
 const sidebar=$('.sidebar');if(sidebar){sidebar.inert=compact&&!open;sidebar.setAttribute('aria-label','Navigation');}
 const toggle=$('[data-action="mobile-nav"]');if(toggle)toggle.setAttribute('aria-expanded',String(open));
}
new MutationObserver(syncNavigation).observe(document.body,{attributes:true,attributeFilter:['class']});
window.addEventListener('resize',syncNavigation);
function shell(){disposeCallResizer?.();root.innerHTML=`<div class="app-shell"><aside class="sidebar" hidden><div class="simple-chat-list-header"><div><img src="${assetURL('vela-mark.svg')}" alt="VELA"><h1>Messages</h1></div><div class="simple-chat-list-actions">${button('search','Search messages','simple-search')}${friendsButton()}${button('settings','Opening preferences','opening-preferences')}${button('edit','New Message','new-group','ios-new-message ios-only')}</div></div><div id="ios-list-call" class="ios-only"></div><nav class="home-navigation" hidden><b id="pending-count"></b><b id="request-count"></b></nav><div id="dm-list" hidden></div><div id="account-dock" hidden></div></aside><main class="workspace"><header id="workspace-header"></header><div class="connection-banner" id="connection-banner" hidden></div><section id="call-stage" aria-label="Call" hidden><div class="call-statusline"><span id="call-status"></span><div>${button('arrow','Return to call','go-call')}</div></div><div id="ios-call-header" class="ios-only"></div><div id="call-tiles" class="call-tiles"></div><div class="call-controls" id="call-controls"></div><div class="call-resizer" role="separator" aria-label="Resize call area" aria-orientation="horizontal" aria-valuenow="280" tabindex="0"><span></span></div></section><div id="main-content"></div><div id="voice-dock" class="call-presence-pill"></div></main><div id="incoming-call"></div><div id="remote-audios" hidden></div></div>`;syncChatShellMode();disposeCallResizer=bindCallResizer($('#call-stage'),()=>{callLayout='grid';$('#call-stage').classList.remove('expanded')});render();}

function render(){if(!S.user||!$('#dm-list'))return;syncSimpleWorkspace();if(!simpleChat()&&S.view==='friends'&&S.conversations.some(c=>c.kind==='direct')){S.active=S.conversations.find(c=>c.kind==='direct').id;S.view='chat';}renderSidebar();renderHeader();renderContent();updateDock();updateCall();connections.enhance();if(S.view==='chat')syncRelationshipUI();}
function renderSidebar(){
 for(const [action,id]of [['shop','fortnite'],['music','music']]){const button=document.querySelector('.rail-app[data-action='+action+']');if(button)button.hidden=!featureEnabled(S.user.uid,id);}
 const pending=S.friends.filter(f=>f.status==='pending'&&f.requested_by!==S.user.uid).length;const listFriends=$('.simple-chat-list-actions .header-friends');if(listFriends){const label='Friends'+(pending?', '+pending+' incoming '+(pending===1?'request':'requests'):'');if(listFriends.getAttribute('aria-label')!==label)listFriends.outerHTML=friendsButton();}$('#pending-count').textContent=pending||'';$('#request-count').textContent=pending||'';
 document.querySelectorAll('.home-navigation>button').forEach(b=>b.classList.toggle('selected',b.dataset.action===S.view||S.view==='friends'&&b.dataset.action==='friends'));
 const sorted=connections.sort(S.conversations);
 stableCallMarkup($('#dm-list'),(simpleChat()?sorted:sorted.filter(c=>c.kind==='direct').slice(0,1)).map(c=>`<button aria-label="Open ${e(title(c))}" title="${e(title(c))}" class="dm-row ${S.active===c.id&&S.view==='chat'?'selected':''} ${c.unread?'unread':''}" data-open="${e(c.id)}">${c.kind==='group'?`<span class="avatar group">${icon('users')}</span>`:avatar(other(c))}<span class="dm-identity"><strong>${e(title(c))}</strong><small>${c.call?.participants?.length?'<span class="call-presence-label">In call: '+e(callNames(c.call))+'</span>':c.blocked?'You blocked this account':c.blockedBy?'This account blocked you':e(simpleChat()?(messagePreview(c.preview,c.preview_attachment)||'No messages yet'):other(c).custom_status||messagePreview(c.preview,c.preview_attachment))}</small>${listeningLabel(other(c)?.uid)}</span>${c.unread?'<b class="badge">'+c.unread+'</b>':''}${c.call?icon('phone',15):''}</button>`).join('')||'<p class="sidebar-empty">Your conversations appear here.</p>');
 paintChatListening({avatar,toast});
}
function renderHeader(){const c=active(),chat=S.view==='chat'&&c,label=S.view==='shop'?'Fortnite':S.view==='music'?'Music':S.view==='bookmarks'?'Saved messages':'Messages';stableCallMarkup($('#workspace-header'),`${simpleChat()?(S.view!=='friends'?button('back','Back to messages','simple-list'):''):`<div class="app-window-controls traffic-lights" aria-label="Messages window controls"><button data-action="window-close" aria-label="Close Messages" title="Close Messages and return to desktop"></button><button data-action="window-minimize" aria-label="Minimize Messages" title="Minimize Messages to desktop"></button><button data-action="window-maximize" aria-label="Maximize Messages" title="Expand Chat. Right-click for browser fullscreen."></button></div>`}<div class="header-identity">${chat?profileAvatar(other(c),'small')+`<span class="header-listening-person"><button class="header-profile-name" data-profile="${e(other(c).uid)}" title="View profile, friendship dates, and shared media">${e(title(c))}</button>${listeningLabel(other(c)?.uid)}</span>`:`<strong>${label}</strong>`}</div><div class="header-actions">${simpleChat()?'':friendsButton()}${chat?`<span class="header-call-buttons">${button('phone','Start Voice Call','voice-call')}${button('video','Start Video Call','video-call')}</span>${button('more','Conversation Options','conversation-more')}`:button('chat','Back to Chat','back-chat')}</div>`);paintChatListening({avatar,toast});}

function renderContent(){if(S.view!=='chat')musicDock.reset();disposeSlash?.();disposeSlash=null;disposeComposer?.();disposeComposer=null;
 const content=$('#main-content');if(S.view==='shop'){shop.mount(content);return;}if(S.view==='music'){musicPage.render(content);return;}content.className=S.view==='chat'?'chat-content':'friends-content';content.dataset.conversationKind=S.view==='chat'?active()?.kind||'':'';
 if(S.view==='chat'){const c=active();if(!c){S.view='friends';return render();}content.innerHTML=`<div id="conversation-call-presence" class="call-presence-banner" role="status" hidden></div><section id="live-music-dock" aria-label="Shared live music" hidden></section><div id="message-scroll" class="message-scroll"><button class="load-older" id="load-older" data-action="older" hidden>Load earlier messages</button><div class="conversation-start">${c.kind==='group'?'<div class="large-group">'+icon('users',42)+'</div>':avatar(other(c),'large')}<h1>${e(title(c))}</h1><p>This is the beginning of your conversation with ${e(title(c))}.</p></div><div id="messages"></div></div><button type="button" class="ios-only ios-latest" data-action="latest-message" hidden aria-label="Jump to latest message">${icon('down',19)}</button><div id="typing-label" class="typing-label" role="status" aria-live="polite"></div><div id="relationship-banner" class="relationship-banner" role="status" aria-live="polite" hidden></div><form id="composer-form"><div id="reply-preview"></div><div id="upload-preview"></div><div class="composer">${button('plus','Add to message','attach')}<div id="composer" class="rich-composer" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Message ${e(title(c))}" aria-label="Message ${e(title(c))}"></div>${button('emoji','Add Emoji','emoji')}<button class="icon-button send-button" aria-label="Send Message" type="submit">${icon('send')}</button><input id="file-input" type="file" multiple hidden></div><div class="composer-hint"><span id="outbox-status"></span></div></form>`;
 if(mobileMessages()){const scroll=$('#message-scroll');scroll.dataset.opening='true';bindMobileThread(scroll);$('#composer').setAttribute('enterkeyhint','enter');}
 applyChatBackground(S.user.uid,S.active);
  // Scheduling is available from the share dock.
 disposeComposer=bindRichComposer($('#composer'),{resolve:async ids=>{for(let offset=0;offset<ids.length;offset+=100){const data=await api('/expression-links',{method:'POST',body:{ids:ids.slice(offset,offset+100)}});setExpressionLinks(data.links);}},onLimit:()=>toast('Messages can be up to 4,000 characters.')});
 disposeSlash=null;
 $('#composer').value=localStorage.getItem('pixl.draft.'+S.user.uid+'.'+S.active)||'';$('#composer').oninput=ev=>{localStorage.setItem('pixl.draft.'+S.user.uid+'.'+S.active,ev.target.value);ev.target.style.height='auto';ev.target.style.height=Math.min(160,ev.target.scrollHeight)+'px';if(mobileMessages()){updateDraftTyping(ev.target.value);if(ev.target.value.trim())unlockMobileSounds();}else if(Date.now()-lastTyping>3000){lastTyping=Date.now();api('/conversations/'+encodeURIComponent(S.active)+'/typing',{method:'POST',body:{typing:true}}).catch(()=>{});}};$('#composer').onblur=()=>{if(mobileMessages())stopDraftTyping();};
 $('#composer').onkeydown=ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing&&(!mobileMessages()||ev.metaKey||ev.ctrlKey)){ev.preventDefault();$('#composer-form').requestSubmit();}if(ev.key==='Escape'&&S.reply){S.reply=null;renderReply();}};bindImagePaste($('#composer'),{onImage:uploadFile,onImages:uploadFiles,onError:error=>toast(error.message)});$('#composer-form').onsubmit=sendMessage;$('#file-input').onchange=ev=>{if(ev.target.files.length)uploadFiles([...ev.target.files]);};content.ondragover=ev=>{ev.preventDefault();content.classList.add('dragging')};content.ondragleave=()=>content.classList.remove('dragging');content.ondrop=ev=>{ev.preventDefault();content.classList.remove('dragging');if(ev.dataTransfer.files.length)uploadFiles([...ev.dataTransfer.files]);};musicDock.mount($('#live-music-dock'),S.active);renderMessages();renderReply();renderUpload();renderCallPresence();syncRelationshipUI();
 }else if(S.view==='bookmarks'){act(()=>renderSavedMessages(content,{api,user,conversationTitle:cid=>title(S.conversations.find(c=>c.id===cid)),openMessage:id=>connections.jump(id),toast}));return;
 }else if(S.view==='requests'){renderRequests(content);}else if(simpleChat())content.innerHTML=empty('chat',S.conversations.length?'Select a conversation':'No conversations yet',S.conversations.length?'Choose a conversation to start messaging.':'Open Friends to start a conversation.');else renderFriends(content);
}
function empty(sym,title,description){return `<div class="empty-state"><div class="empty-symbol">${icon(sym,64)}</div><h2>${e(title)}</h2><p>${e(description)}</p></div>`;}
function renderFriends(content){
 const list=S.friends.filter(f=>S.tab==='pending'?f.status==='pending':f.status==='accepted'&&(S.tab!=='online'||online({...f,status:f.presence})));content.innerHTML=`<section class="friends-list"><div class="list-search">${icon('search',20)}<input id="friends-search" placeholder="Search" aria-label="Search friends"></div><h2 class="eyebrow">${S.tab==='pending'?'Pending':S.tab==='all'?'All friends':'Online'} — ${list.length}</h2><div id="friends-rows">${list.map(f=>friendRow(f)).join('')||empty('users',S.tab==='online'?'No one’s online right now':S.tab==='pending'?'No pending requests':'Your friends belong here',S.tab==='online'?'You can still message friends from the All tab.':'Add someone by their username to get started.')}</div></section><aside class="active-now"><h2>Active Now</h2>${S.conversations.filter(c=>c.call).map(c=>`<button class="activity-card" data-open="${e(c.id)}"><span class="activity-icon">${icon('phone')}</span><strong>${e(title(c))}</strong><span>In call: ${e(callNames(c.call))}</span></button>`).join('')||'<div class="quiet-state"><strong>It’s quiet for now…</strong><p>When a call starts, it will appear here.</p></div>'}</aside>`;$('#friends-search').oninput=ev=>{const value=ev.target.value.toLowerCase();document.querySelectorAll('.friend-row').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(value));};
 paintChatListening({avatar,toast});
}
function friendRow(f){const pending=f.status==='pending',incoming=f.requested_by!==S.user.uid;return `<div class="friend-row" data-friend="${e(f.uid)}">${profileAvatar({...f,status:f.presence})}<button class="friend-name" data-chat="${e(f.uid)}"><strong>${e(f.name)}</strong><span>${f.blocked?'You blocked this account':f.blockedBy?'This account blocked you':pending?(incoming?'Incoming Friend Request':'Outgoing Friend Request'):(online({...f,status:f.presence})?f.presence==='dnd'?'Do Not Disturb':f.presence==='idle'?'Idle':'Online':'Offline')}</span>${listeningLabel(f.uid)}</button><div class="row-actions">${pending?`${incoming?button('check','Accept Friend Request','accept:'+f.id):''}${button('close',incoming?'Ignore Friend Request':'Cancel Friend Request',(incoming?'decline:':'cancel:')+f.id)}`:`<button class="round-action" data-chat="${e(f.uid)}" aria-label="Message ${e(f.name)}" data-tip="Message">${icon('chat')}</button><button class="round-action" data-friend-menu="${e(f.uid)}" aria-label="More options for ${e(f.name)}" data-tip="More">${icon('more')}</button>`}</div></div>`;}
function renderRequests(content){const incoming=S.friends.filter(f=>f.status==='pending'&&f.requested_by!==S.user.uid);content.innerHTML=`<section class="request-page"><h2>Pending Requests — ${incoming.length}</h2><p>Accept a friend request to start messaging and calling.</p>${incoming.map(friendRow).join('')||empty('inbox','You’re all caught up','New requests will appear here.')}</section>`;}
function friendsButton(){
 const count=S.friends.filter(f=>f.status==='pending'&&f.requested_by!==S.user.uid).length;
 return `<button type="button" class="header-friends" data-action="friends-panel" aria-haspopup="dialog" aria-label="Friends${count?`, ${count} incoming ${count===1?'request':'requests'}`:''}">${icon('users',16)}<span>Friends</span>${count?`<b class="badge" aria-hidden="true">${count}</b>`:''}</button>`;
}
function updateFriendsPanel(){
 const dialog=$('.friends-panel[open]');if(!dialog)return;
 const rows=(friends,emptyText)=>friends.map(f=>{
  const pending=f.status==='pending',incoming=f.requested_by!==S.user.uid;
  const details=`<strong>${e(f.name)}</strong><span>@${e(f.handle)}</span>`;
  return `<div class="friend-row">${avatar({...f,status:f.presence})}${pending?`<div class="friend-name">${details}<span>${incoming?'Incoming request':'Request sent'}</span></div>`:`<button type="button" class="friend-name" data-chat="${e(f.uid)}" aria-label="Message ${e(f.name)}">${details}</button>`}${pending?`<div class="row-actions">${incoming?button('check','Accept Friend Request','accept:'+f.id):''}${button('close',incoming?'Ignore Friend Request':'Cancel Friend Request',(incoming?'decline:':'cancel:')+f.id)}</div>`:''}</div>`;
 }).join('')||`<p class="muted">${emptyText}</p>`;
 const lists={requests:rows(S.friends.filter(f=>f.status==='pending'),'No pending requests.'),friends:rows(S.friends.filter(f=>f.status==='accepted'),'No friends yet.')};
 for(const [section,markup] of Object.entries(lists)){
  const target=dialog.querySelector(`[data-friends-list="${section}"]`);
  if(target.dataset.markup===markup)continue;
  target.dataset.markup=markup;
  target.innerHTML=markup;
 }
}
function openFriendsPanel(){
 const dialog=modal('Friends',`<form class="friend-request-form"><label>Vela username<input name="handle" placeholder="@username" autocomplete="off" autocapitalize="none" spellcheck="false" required autofocus></label><button type="submit" class="primary">Send Friend Request</button><p class="friend-request-result" role="status"></p></form><section><h3>Requests</h3><p class="friend-request-result" data-request-result role="status"></p><div data-friends-list="requests"></div></section><section><h3>Friends</h3><div data-friends-list="friends"></div></section>`);
 dialog.classList.add('friends-panel');
 updateFriendsPanel();
 const form=dialog.querySelector('form'),submit=form.querySelector('button'),result=form.querySelector('[role=status]');
 form.onsubmit=async event=>{
  event.preventDefault();if(submit.disabled)return;
  const handle=form.elements.handle.value.trim().replace(/^@/,'').toLowerCase();
  if(!/^[a-z0-9_]{3,20}$/.test(handle)){result.textContent='Enter a Vela username with 3–20 letters, numbers or underscores.';return;}
  submit.disabled=true;result.textContent='';
  try{await api('/friends',{method:'POST',body:{handle}});form.reset();result.textContent=`Friend request sent to @${handle}.`;await refresh().catch(()=>{});}
  catch(error){result.textContent=error.message;}
  finally{submit.disabled=false;}
 };
}
async function refresh(){
 if(refreshing){dirty=true;return refreshing;}
 const uid=S.user?.uid;
 const task=(async()=>{do{dirty=false;const requestedAt=Date.now();
  const data=await api('/state');if(!S.user||S.user.uid!==uid)return;
  S.user=data.user;S.friends=data.friends;S.conversations=data.conversations;S.blocks=data.blocks||[];S.blockedBy=data.blockedBy||[];document.querySelectorAll('[data-profile] .presence').forEach(dot=>{const person=user(dot.closest('[data-profile]').dataset.profile);dot.className='presence '+(online(person)?person.presence||person.status||'online':'offline');});
  for(const c of S.conversations){const event=callEvents.get(c.id);if(!c.communicationBlocked&&event&&(event.receivedAt>=requestedAt||c.call?.id===event.id&&event.revision>(c.call.revision||0)))c.call=event.call;}
  if(simpleChat()&&S.view==='chat'&&!active()){S.active=null;S.view='friends';S.messages=[];S.more=false;S.query='';S.reply=null;S.upload=null;invalidateUpload();root.classList.remove('simple-workspace-open');}
  if(!simpleChat())prefetchConversations(S.conversations);renderSidebar();updateDock();
  if(!['chat','movies','library','bookmarks','music','shop'].includes(S.view))renderContent();
  updateFriendsPanel();
  renderHeader();
  if(S.view==='chat'){renderReadReceipts();renderCallPresence();syncRelationshipUI();}
  syncIncoming();connections.enhance();if(S.view==='chat')syncRelationshipUI();

 }while(dirty&&S.user?.uid===uid);})();
 refreshing=task;try{await task;}finally{if(refreshing===task)refreshing=false;}
}
function prefetchConversations(conversations){let index=0;const worker=async()=>{while(index<Math.min(12,conversations.length)){const conversation=conversations[index++],cid=conversation.id;if(messageCache.has(cid)||messagePrefetching.has(cid))continue;messagePrefetching.add(cid);try{const result=await api('/conversations/'+encodeURIComponent(cid)+'/messages');if(!messageCache.has(cid))messageCache.set(cid,{messages:result.messages,more:result.more});}catch{}finally{messagePrefetching.delete(cid);}}};for(let i=0;i<3;i++)worker();}
async function openChat(cid){if(!S.conversations.some(c=>c.id===cid))return;if(mobileMessages()&&S.active!==cid){stopDraftTyping();clearRemoteTyping();}if(simpleChat()&&S.active&&S.active!==cid&&(uploading||S.upload)){toast('Send or remove your attachment before switching conversations.');return;}const desktopFocus=matchMedia('(hover:hover) and (pointer:fine) and (min-width:1100px)').matches;if(S.active===cid&&S.view==='chat'){document.body.classList.remove('nav-open');syncNavigation();if(desktopFocus)$('#composer')?.focus({preventScroll:true});renderMessages();await loadMessages();return}document.querySelectorAll("dialog[open]").forEach(d=>d.close());invalidateUpload();S.active=cid;S.view='chat';S.query='';S.reply=null;S.upload=null;const cached=messageCache.get(cid);S.messages=cached?.messages||[];S.more=!!cached?.more;render();if(cached)renderMessages();document.body.classList.remove('nav-open');syncNavigation();if(desktopFocus)$('#composer')?.focus({preventScroll:true});const loading=loadMessages();api('/conversations/'+encodeURIComponent(cid)+'/read',{method:'POST'}).catch(()=>{});await loading;}
async function chatWith(uid){const existing=S.conversations.find(c=>c.kind==='direct'&&c.members.some(p=>p.uid===uid));if(existing){await openChat(existing.id);return existing;}const result=await api('/conversations',{method:'POST',body:{members:[uid]}});await refresh();await openChat(result.id);return active();}
async function loadMessages(older=false){if(!S.active)return;const startedAt=Date.now(),cid=S.active,request=(messageRequests.get(cid)||0)+1;messageRequests.set(cid,request);try{const result=await api('/conversations/'+encodeURIComponent(cid)+'/messages'+(older?'?'+new URLSearchParams({before:String(S.messages[0]?.created||Date.now()),beforeId:S.messages[0]?.id||'\uffff',limit:'80'}):S.query?'?q='+encodeURIComponent(S.query)+'&limit=80':'?limit=80'));if(cid!==S.active||messageRequests.get(cid)!==request)return;await hydrateFiles(result.messages);if(cid!==S.active||messageRequests.get(cid)!==request)return;S.messages=mergeMessagePage(S.messages,result.messages,{query:older?'':S.query,startedAt});S.more=!mobileMessages()||older?result.more:(S.messages.length>result.messages.length?S.more:result.more);renderMessages({keep:older});}catch(error){if(cid===S.active&&messageRequests.get(cid)===request)toast('Messages could not refresh: '+error.message);}}
let chatRenderPending=false;
 function renderMessages({keep=false}={}){if(S.active&&!S.query)messageCache.set(S.active,{messages:S.messages,more:S.more});if(document.body.classList.contains('chat-app-hidden')){chatRenderPending=true;return;}chatRenderPending=false;const target=$('#messages');if(!target)return;const introduction=$('.conversation-start');const restoreAudio=retainAudioMessages(target);if(S.active&&!S.query)messageCache.set(S.active,{messages:S.messages,more:S.more});const scroll=$('#message-scroll'),mobile=mobileMessages(),following=mobile&&!keep&&(queuedLatest||scroll.dataset.opening==='true'||isNearLatest(scroll)),position=mobile?captureThread(scroll,{latest:following}):null;if(introduction)introduction.hidden=S.messages.length>0;if(mobile)queuedLatest=false;const bottom=mobile?following:scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<180,anchor=[...target.querySelectorAll('[data-message]')].find(node=>{const rect=node.getBoundingClientRect(),bounds=scroll.getBoundingClientRect();return rect.bottom>bounds.top&&rect.top<bounds.bottom}),anchorId=anchor?.dataset.message,anchorOffset=anchor?anchor.getBoundingClientRect().top-scroll.getBoundingClientRect().top:0;const pending=S.outbox.filter(m=>m.conversation===S.active&&!S.messages.some(x=>x.id===m.id));const allMessages=[...S.messages,...pending].filter(m=>!connections.isHidden(m.id)),messageById=new Map(allMessages.map(message=>[message.id,message])),windowed=messageWindow(allMessages,{target,scroll,bottom,focusId:S.highlightMessage,onChange:renderMessages,anchoredMedia:mobile});let day='';social.render(target,`<div data-message-spacer="before" aria-hidden="true" style="height:${windowed.before}px"></div>`+windowed.items.map((m,index,all)=>{const sender=user(m.sender),label=date(m.created),prior=all[index-1],grouped=m.sender!==S.user.uid&&prior&&prior.sender===m.sender&&m.created-prior.created<300000&&date(prior.created)===label;let separator=day!==label?`<div class="date-divider"><span>${label}</span></div>`:'';day=label;const reply=m.reply_to?messageById.get(m.reply_to):null;const reactions=new Map();for(const r of m.reactions||[]){if(!reactions.has(r.emoji))reactions.set(r.emoji,[]);reactions.get(r.emoji).push(r.uid);}return `${separator}<article class="message ${m.sender===S.user.uid?'mine':'incoming'} ${grouped?'grouped':''} ${m.failed?'failed':''} ${m.pending?'pending':''} ${S.highlightMessage===m.id?'message-flash':''}" data-message="${e(m.id)}" tabindex="0">${grouped?`<span class="mini-time" title="${e(new Date(m.created).toLocaleString())}">${time(m.created)}</span>`:profileAvatar(sender)}<div class="message-body">${!grouped?`<div class="message-heading">${m.sender===VELA_BOT_UID?'<span class="vela-bot-name">VELA<span class="vela-bot-badge">BOT</span></span>':`<button data-profile="${e(sender.uid)}">${e(sender.name)}</button>`}<time title="${e(new Date(m.created).toLocaleString())}">${time(m.created)}</time>${m.pinned?icon('pin',12):''}</div>`:''}${m.reply_to?`<div class="reply-context">${icon('reply',14)}<span>${e(reply?user(reply.sender).name+': '+messagePreview(reply.text,reply.attachment):'Original message')}</span></div>`:''}<div class="message-text">${m.deleted?'<em class="muted">Message deleted</em>':m.sender===VELA_BOT_UID?'':(liveMusicMarkup(m.text,m.sender,{id:m.id,pinned:m.pinned})||messageHTML(m.text))}</div>${m.edited&&!liveMusicMarkup(m.text,m.sender)?'<small class="edited">(edited)</small>':''}${m.attachment?attachment(m.attachment):''}<div class="reactions">${[...reactions].map(([emoji,uids])=>`<button class="${uids.includes(S.user.uid)?'own':''}" data-reaction="${e(m.id)}" data-emoji="${emoji}" title="${uids.map(uid=>user(uid).name).join(', ')}">${emoji} <span>${uids.length}</span></button>`).join('')}</div>${m.failed?`<button class="retry" data-action="retry:${e(m.id)}">Failed to send · Retry</button>`:''}</div>${mobile?`<time class="ios-bubble-time" datetime="${new Date(m.created).toISOString()}">${e(time(m.created))}</time>`:''}${!m.deleted?`<div class="message-toolbar">${button('emoji','Add Reaction','react:'+m.id)}${button(m.sender===S.user.uid||S.user.site_admin?'edit':'reply',m.sender===S.user.uid||S.user.site_admin?'Edit Message':'Reply',(m.sender===S.user.uid||S.user.site_admin?'edit:':'reply:')+m.id)}${button('copy','Copy message','copy:'+m.id)}${button('more','More Message Actions','message-menu:'+m.id)}</div>`:''}</article>`;}).join('')+`<div data-message-spacer="after" aria-hidden="true" style="height:${windowed.after}px"></div>`);renderEmoji(target);musicDock.refresh();startLiveMusicWidgets(target,api,S.active);social.enhance(target);restoreAudio();enhanceAudioMessages(target);enhanceSongCards(target);renderReadReceipts();measureMessageWindow(target,scroll);$('#load-older').hidden=!S.more;if(mobile){if(allMessages.length)delete scroll.dataset.opening;restoreThread(scroll,position);rememberMessageViewport(target,scroll);syncLatestButton(scroll);}else if(bottom||!S.messages.length)scroll.scrollTop=scroll.scrollHeight;else if(anchorId){const restored=[...target.querySelectorAll('[data-message]')].find(node=>node.dataset.message===anchorId);if(restored)scroll.scrollTop+=restored.getBoundingClientRect().top-scroll.getBoundingClientRect().top-anchorOffset}}
function renderReadReceipts(){document.querySelectorAll('.message-receipt').forEach(el=>el.remove());if(S.view!=='chat')return;const mine=[...S.messages,...S.outbox.filter(m=>m.conversation===S.active)].reverse().find(m=>m.sender===S.user.uid&&!m.deleted);if(!mine)return;const article=[...document.querySelectorAll('[data-message]')].find(el=>el.dataset.message===mine.id);if(!article)return;const people=active()?.members.filter(p=>p.uid!==S.user.uid)||[],readers=people.filter(p=>p.last_read>=mine.created);const receipt=document.createElement('span');receipt.className='message-receipt'+(readers.length?' is-read':'');receipt.textContent=mine.failed?'Failed':mine.pending?(navigator.onLine?'Sending…':'Queued'):readers.length?(active().kind==='direct'?'Read':'Read by '+readers.map(p=>p.name).join(', ')):'Sent';receipt.title=receipt.textContent;article.querySelector('.message-body').append(receipt);}
async function hydrateFiles(messages){
 const ids=[...new Set(messages.flatMap(m=>customEmojiIds(m.text||'').concat(m.attachment?.expressionId?[m.attachment.expressionId]:[])))].filter(id=>!expressionURL(id));
 for(let offset=0;offset<ids.length;offset+=100)setExpressionLinks((await api('/expression-links',{method:'POST',body:{ids:ids.slice(offset,offset+100)}})).links);
 for(const m of messages)if(m.attachment?.expressionId)m.attachment.url=expressionURL(m.attachment.expressionId)||m.attachment.url;
 const attachments=messages.flatMap(m=>m.attachment?.kind==='files'?m.attachment.files:[m.attachment]).filter(a=>a&&!a.kind&&!a.url);if(!attachments.length)return;
 for(let offset=0;offset<attachments.length;offset+=50){const batch=attachments.slice(offset,offset+50),data=await api('/file-links',{method:'POST',body:{ids:batch.map(a=>a.id)}});for(const a of batch)a.url=data.links[a.id];}
}
function preserveVideoPosters(target,source){if(!target||!source)return;const originals=source.kind==='files'?source.files:[source],received=target.kind==='files'?target.files:[target];for(const file of received){const original=originals.find(item=>item.id===file.id);if(original?.poster&&!file.poster)file.poster=original.poster;}}
async function acceptLiveMessage(data){if(data.conversation!==S.active)return;if(!data.message)return loadMessages();const message=data.message,index=S.messages.findIndex(item=>item.id===message.id),local=S.outbox.find(item=>item.id===message.id);if(message.attachment&&!message.attachment.url){message.attachment.url=local?.attachment?.url||S.messages[index]?.attachment?.url;}preserveVideoPosters(message.attachment,local?.attachment||S.messages[index]?.attachment);if(index<0)S.messages.push(message);else S.messages[index]=message;S.messages.sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));S.outbox=S.outbox.filter(item=>item.id!==message.id);persistOutbox();await hydrateFiles([message]);if(data.conversation===S.active)renderMessages();}
function attachment(a){if(a.kind==='files')return '<div class="message-attachments">'+a.files.map(attachment).join('')+'</div>';if(['bodycam-library','daily-dose-library','command-help'].includes(a.kind))return renderBotAttachment(a);if(a.kind==='gif'&&a.expressionId)return '<img class="gif-attachment" src="'+e(a.url||'')+'" alt="'+e(a.name)+'">';if(a.kind==='gif')return renderRemoteGif(a);if(a.kind==='sticker'||a.kind==='emoji')return '<img class="'+(a.kind==='sticker'?'sticker-attachment':'custom-emoji-attachment')+'" src="'+e(a.url||'')+'" alt="'+e(a.name)+'">';const src=a.url||apiURL('/files/'+encodeURIComponent(a.id));if(a.type.startsWith('image/'))return `<button class="image-attachment" data-image="${e(src)}" aria-label="View ${e(a.name)}"><img src="${src}" alt="${e(a.name)}" loading="lazy"></button>`;if(a.type.startsWith('video/'))return renderChatVideo(a,src);if(a.type.startsWith('audio/'))return `<audio data-user-media-src="${e(src)}" controls preload="none"></audio>`;return `<a class="file-attachment" href="${src}" download="${e(a.name)}">${icon('file',28)}<span><strong>${e(a.name)}</strong><small>${bytes(a.size)}</small></span></a>`;}
function persistOutbox(){localStorage.setItem('pixl.outbox.'+S.user.uid,JSON.stringify(S.outbox));}
async function sendMessage(event){event.preventDefault();if(conversationRestriction(active()))return toast(conversationRestriction(active()));if(uploading)return toast('Wait for the attachment to finish uploading.');const input=$('#composer');let text=input.value.trim();const command=parseCommand(text);if(command?.name==='rewrites'){if(!S.user.site_admin)return toast('Site administrator access required.');input.value='';localStorage.removeItem('pixl.draft.'+S.user.uid+'.'+S.active);await openRewriteRules({api,modal,toast});return;}if(command&&S.upload)return toast('Send or remove your attachment before using a command.');if(command?.name==='saved'){input.value='';localStorage.removeItem('pixl.draft.'+S.user.uid+'.'+S.active);S.view='bookmarks';render();return;}if(command?.name==='shrug')text=(command.args?command.args+' ':'')+'¯\\_(ツ)_/¯';if(!text&&!S.upload)return;if(mobileMessages()){stopDraftTyping();queuedLatest=true;sound('send');}const cleanText=kindMessage(text);if(cleanText!==text)toast('Rewritten with kinder words.');text=cleanText;const botCommand=command&&['bodycam','dailydose','help'].includes(command.name);const videoFiles=S.upload?.kind==='files'?S.upload.files:S.upload?[S.upload]:[];const posters=Object.fromEntries(videoFiles.filter(f=>f.type?.startsWith('video/')&&f.poster).map(f=>[f.id,f.poster]));const message={id:crypto.randomUUID(),conversation:S.active,sender:S.user.uid,text,...(botCommand?{command:command.name,commandArgs:command.args}:{}),upload:S.upload?.id,uploads:S.upload?.kind==='files'?S.upload.files.map(f=>f.id):undefined,posters,attachment:S.upload,reply_to:S.reply?.id,created:Date.now(),pending:true};S.outbox.push(message);persistOutbox();input.value='';input.style.height='auto';localStorage.removeItem('pixl.draft.'+S.user.uid+'.'+S.active);S.reply=null;S.upload=null;renderReply();renderUpload();renderMessages();if(!mobileMessages())goLatest($('#message-scroll'));await flushOutbox();}
function acceptedMessage(local,result){
 const message=result.message||{...local,pending:false,failed:false};
 // Keep the preview URL while the server's private media link resolves.
 if(message.attachment&&local.attachment?.url&&!message.attachment.url)message.attachment.url=local.attachment.url;preserveVideoPosters(message.attachment,local.attachment);
 const cached=messageCache.get(local.conversation),list=local.conversation===S.active?S.messages:cached?.messages;
 if(list){const index=list.findIndex(x=>x.id===message.id);if(index<0)list.push(message);else list[index]=message;list.sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));}
 const c=S.conversations.find(x=>x.id===local.conversation);if(c){c.preview=message.text;c.preview_attachment=message.attachment;c.updated=message.created;renderSidebar();}
 if(local.conversation===S.active){renderMessages();hydrateFiles([message]).then(()=>{if(local.conversation===S.active)renderMessages();}).catch(()=>{});}
}
const outboxPump=createOutboxPump({state:()=>S,send:m=>api('/conversations/'+encodeURIComponent(m.conversation)+(m.command?'/commands':'/messages'),{method:'POST',signal:AbortSignal.timeout(15000),body:m.command?{id:m.id,command:m.command,args:m.commandArgs||''}:{id:m.id,text:m.text,upload:m.upload,uploads:m.uploads,posters:m.posters,asset:m.asset,gif:m.gif,replyTo:m.reply_to}}),accept:acceptedMessage,changed:()=>{persistOutbox();renderMessages();}});
const flushOutbox=()=>outboxPump.flush();

// Live music cards use Vela's existing message update/broadcast endpoint.
// No new Worker route is required: the original message ID is updated in place.
const liveMusicStore=()=>S.user?'vela.music.live-messages.'+S.user.uid:'';
function liveMusicRecords(){
 try{
  const records=JSON.parse(localStorage.getItem(liveMusicStore())||'[]');
  return Array.isArray(records)?records.filter(x=>x&&/^[\da-f-]{36}$/i.test(x.id)&&typeof x.conversation==='string'):[];
 }catch{return []}
}
function saveLiveMusicRecords(records){if(S.user)localStorage.setItem(liveMusicStore(),JSON.stringify(records));}
let liveMusicUpdating=false,liveMusicLastUpdate=0,liveMusicLastSignature='',liveMusicSyncPending=false,liveMusicLatestTrack=null;
let musicRecoveryOwner='',musicRecovery=null,musicRecoveryAt=0;
async function recoverLiveMusicShares(){
 const owner=S.user?.uid;if(!owner)return;
 if(musicRecoveryOwner===owner&&musicRecovery&&Date.now()-musicRecoveryAt<30000)return musicRecovery;
 if(musicRecoveryOwner!==owner){liveMusicLastUpdate=0;liveMusicLastSignature='';}
 musicRecoveryOwner=owner;musicRecoveryAt=Date.now();
 musicRecovery=api('/live-music-shares').then(data=>{
  if(S.user?.uid!==owner)return;
  const recovered=data.messages.filter(m=>parseLiveMusicMessage(m.text)).map(m=>({id:m.id,conversation:m.conversation,created:m.created}));
  const queued=S.outbox.filter(m=>parseLiveMusicMessage(m.text)).map(m=>({id:m.id,conversation:m.conversation,created:m.created}));
  saveLiveMusicRecords([...new Map([...recovered,...queued].map(m=>[m.id,m])).values()]);
 }).catch(error=>{if(musicRecoveryOwner===owner){musicRecoveryOwner='';musicRecovery=null;}throw error;});
 return musicRecovery;
}
async function synchronizeLiveMusic(track,force=false){
 if(!S.user||!track?.title)return false;
 const owner=S.user.uid;liveMusicLatestTrack=track;await recoverLiveMusicShares();if(S.user?.uid!==owner)return false;
 const records=liveMusicRecords();if(!records.length)return false;
 const signature=[track.title,track.artist,track.playing,track.duration].join('\0');
 if(liveMusicUpdating){if(force||signature!==liveMusicLastSignature)liveMusicSyncPending=true;return false}
 if(!force&&signature===liveMusicLastSignature&&Date.now()-liveMusicLastUpdate<12000)return true;
 liveMusicUpdating=true;
 try{
  const token=createLiveMusicMessage(track),kept=[];
  for(const item of records){
   if(S.user?.uid!==owner)return false;
   try{await api('/messages/'+encodeURIComponent(item.id),{method:'PATCH',body:{text:token}});kept.push(item);}
   catch(error){
    if(![403,404].includes(error.status))kept.push(item);
   }
  }
  if(S.user?.uid!==owner)return false;
  const attempted=new Set(records.map(item=>item.id));
  saveLiveMusicRecords([...kept,...liveMusicRecords().filter(item=>!attempted.has(item.id))]);
  liveMusicLastSignature=signature;liveMusicLastUpdate=Date.now();
  return kept.length>0;
 }finally{
  liveMusicUpdating=false;
  if(liveMusicSyncPending){liveMusicSyncPending=false;setTimeout(()=>{if(S.user?.uid===owner)synchronizeLiveMusic(liveMusicLatestTrack,true).catch(()=>{});},0);}
 }
}
window.velaMusic={
 desktopPlaying:desktopMusicPlaying,
 api:(path,options)=>api(path,options),
 observeListening:(track,shared)=>listeningTracker.observe(track,shared),
 setListeningSharing:value=>listeningTracker.setSharing(value),
 selfUid:()=>S.user?.uid||null,
 hasLiveShares:()=>liveMusicRecords().length>0,
 conversationPeer:()=>{const c=active();return S.view==='chat'&&c?.kind!=='group'?other(c)?.uid||null:null;},
 sendSong:track=>musicSharing.sendCurrent(track),
 publishLocal:music=>{if(S.user?.uid)refreshOwnLiveMusic(S.user.uid,music);},
 syncLive:track=>synchronizeLiveMusic(track).catch(()=>false),
 sendLive:async track=>{
  const c=active();
  if(!S.user||S.view!=='chat'||!c)throw Error('Open a conversation to send your live music.');
  const owner=S.user.uid;
  await recoverLiveMusicShares();
  if(S.user?.uid!==owner||S.active!==c.id||S.view!=='chat')throw Error('Your conversation changed. Send your music again in the current chat.');
  const text=createLiveMusicMessage(track),existing=liveMusicRecords().filter(m=>m.conversation===c.id).sort((a,b)=>b.created-a.created)[0];
  if(existing){try{await api('/messages/'+existing.id,{method:'PATCH',body:{text}});await synchronizeLiveMusic(track,true);if(S.active===c.id)await loadMessages();return true;}catch(error){if(![403,404].includes(error.status))throw error;saveLiveMusicRecords(liveMusicRecords().filter(m=>m.id!==existing.id));}}
  const message={id:crypto.randomUUID(),conversation:c.id,sender:S.user.uid,text,created:Date.now(),pending:true};
  S.outbox.push(message);persistOutbox();renderMessages();
  const scroll=$('#message-scroll');if(scroll)scroll.scrollTop=scroll.scrollHeight;
  await flushOutbox();
  if(S.user?.uid!==owner)return true;
  const records=liveMusicRecords();
  records.push({id:message.id,conversation:c.id,created:Date.now()});
  saveLiveMusicRecords(records);musicDock.refresh(true);
  liveMusicLastUpdate=Date.now();liveMusicLastSignature=[track.title,track.artist,track.playing,track.duration].join('\0');
  return true;
 }
};

function sendExpression(media,preview,cid){
 if(!cid||!S.user)return;
 const attachment={kind:preview.kind,name:preview.name,type:preview.type||'image/gif',size:preview.size,url:preview.url,...(media.asset?{expressionId:media.asset}:{})};
 S.outbox.push({id:crypto.randomUUID(),conversation:cid,sender:S.user.uid,text:'',...media,attachment,created:Date.now(),pending:true});persistOutbox();renderMessages();flushOutbox();
}
function scheduleMessage(){const input=$('#composer'),text=kindMessage(input?.value.trim());if(!text)return toast('Write a message before scheduling it.');const minimum=new Date(Date.now()+60000),local=new Date(minimum.getTime()-minimum.getTimezoneOffset()*60000).toISOString().slice(0,16);const dialog=modal('Schedule message',`<p class="schedule-preview">${messageHTML(text)}</p><label>SEND DATE AND TIME<input id="schedule-time" type="datetime-local" min="${local}" value="${local}"></label><p class="muted">Vela will send this from the server even when your devices are offline.</p><footer><button class="text-button" data-cancel>Cancel</button><button class="primary" data-confirm-schedule>Schedule message</button></footer>`);dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.querySelector('[data-confirm-schedule]').onclick=()=>act(async()=>{const deliverAt=new Date(dialog.querySelector('#schedule-time').value).getTime();await api('/scheduled-messages',{method:'POST',body:{id:crypto.randomUUID(),conversation:S.active,text,replyTo:S.reply?.id,deliverAt}});input.value='';input.style.height='auto';localStorage.removeItem('pixl.draft.'+S.user.uid+'.'+S.active);S.reply=null;renderReply();dialog.close();toast('Message scheduled for '+new Date(deliverAt).toLocaleString()+'.');});}
async function scheduledMessages(){const {items}=await api('/scheduled-messages');const dialog=modal('Scheduled messages',items.length?`<div class="scheduled-list">${items.map(item=>`<article><div><strong>${e(title(S.conversations.find(c=>c.id===item.conversation)))}</strong><p>${messageHTML(item.text)}</p><time>${e(new Date(item.deliver_at).toLocaleString())}</time></div><button class="icon-button" data-cancel-scheduled="${e(item.id)}" aria-label="Cancel scheduled message">${icon('trash')}</button></article>`).join('')}</div>`:empty('schedule','Nothing scheduled','Use the clock beside Send to choose a delivery time.'));dialog.querySelectorAll('[data-cancel-scheduled]').forEach(button=>button.onclick=()=>act(async()=>{await api('/scheduled-messages/'+encodeURIComponent(button.dataset.cancelScheduled),{method:'DELETE'});button.closest('article').remove();toast('Scheduled message canceled.');}));}
async function takeChatPhoto(){
 const cid=S.active,uid=S.user?.uid,session=S.session;if(!cid||!uid)return;
 await capturePhoto({modal,stream:engine?.camera,settings:S.prefs,onDeviceChange:()=>savePrefs(),onSend:async original=>{
  const checkSession=()=>{if(S.session!==session||S.user?.uid!==uid)throw Error('Your account changed. Reopen the camera before sending.');};
  checkSession();
  const video=original.type.startsWith('video/');
  const prepared=video?await prepareChatVideo(original,{onFallback:warnVideoCompatibility}):original;
  try{
   checkSession();
   const file=prepared.size<=95*1024**2?prepared:original;
   const preview=video?makeChatVideoPoster(file):Promise.resolve('');
   const {upload}=await api('/uploads',{method:'POST',headers:{'Content-Type':file.type,'X-File-Name':encodeURIComponent(file.name)},body:file});
   checkSession();
   const poster=await preview;
   if(poster)upload.poster=poster;
   await hydrateFiles([{attachment:upload}]);checkSession();
   const message={id:crypto.randomUUID(),conversation:cid,sender:uid,text:'',upload:upload.id,posters:poster?{[upload.id]:poster}:undefined,attachment:upload,created:Date.now(),pending:true};
   S.outbox.push(message);persistOutbox();if(S.active===cid)renderMessages();await flushOutbox();
   if(S.outbox.some(m=>m.id===message.id))toast((video?'Video':'Photo')+' queued. It will retry when the connection returns.');
  }finally{await releaseConvertedFile(prepared);}
 }});
}
function warnVideoCompatibility(){toast('This video may need to be opened in a browser that supports its format.');}
const selectedUploads=()=>S.upload?.kind==='files'?S.upload.files:S.upload?[S.upload]:[];
function setUploads(files){S.upload=files.length>1?{kind:'files',files,name:files.length+' files',type:'application/octet-stream',size:files.reduce((n,f)=>n+f.size,0)}:files[0]||null;}
async function uploadFile(file){return uploadFiles([file]);}
async function uploadWithProgress(file,onProgress=()=>{}){const cid=active()?.id||engine?.info?.conversation;if(!cid)throw Error('Open a conversation first.');return connections.queue.add(file,cid,{onProgress});}
async function uploadFiles(files){
 if(uploading)return toast('An upload is already running. You can manage it in Uploads.');
 if(!files.length||!S.active||!S.user)return;
 const cid=S.active,uid=S.user.uid,request=++uploadRequest,results=[...selectedUploads()];
 const current=()=>request===uploadRequest&&S.active===cid&&S.user?.uid===uid&&S.view==='chat';
 uploading=true;uploadStage='Uploading';uploadFailure=null;uploadName=files.length===1?files[0].name:files.length+' files';uploadPercent=0;renderUpload();
 try{
  if(results.length+files.length>10)throw Error('Send up to 10 attachments per message. Remove an attachment or send this batch first.');
  files=await validateChatSelection(files);
  for(const [index,selected]of files.entries()){
   if(!current())break;
   let file=selected;
   try{
    if(file.type.startsWith('video/')||needsMovieConversion(file)){
     const controller=uploadPreparation=new AbortController();uploadStage='Preparing video';uploadName=file.name;uploadPercent=0;renderUpload();
     file=await prepareChatVideo(file,{signal:controller.signal,onFallback:warnVideoCompatibility,onProgress:p=>{if(!current()){controller.abort();return;}uploadPercent=Math.round(p*100);renderUpload();}});
     if(uploadPreparation===controller)uploadPreparation=null;
    }
    if(!current())break;
    uploadStage='Uploading';uploadName=files.length===1?file.name:files.length+' files';uploadPercent=Math.round(index/files.length*100);uploadActivePoster='';renderUpload();
    const posterTask=file.type.startsWith('video/')?makeChatVideoPoster(file):Promise.resolve('');
    posterTask.then(poster=>{if(current()&&poster){uploadActivePoster=poster;renderUpload();}}).catch(()=>{});
    const {upload}=await connections.queue.add(file,cid,{onProgress:p=>{if(current()){uploadPercent=Math.round((index+p/100)/files.length*100);renderUpload();}}});
    const poster=await posterTask;if(poster)upload.poster=poster;
    results.push(upload);
    if(!current())break;
    setUploads(results);await hydrateFiles([{attachment:S.upload}]);
   }finally{await releaseConvertedFile(file);}
  }
 }catch(error){if(current()){if(error.uploadJob&&error.code!=='UPLOAD_CANCELLED')uploadFailure={name:uploadName,job:error.uploadJob};toast(error.message);}}
 finally{if(request===uploadRequest){uploadPreparation=null;uploading=false;uploadName='';uploadActivePoster='';renderUpload();}}
}
function renderUpload(){
 const preview=$('#upload-preview'),files=selectedUploads();if(uploadFailure&&connections.queue.list().find(j=>j.id===uploadFailure.job)?.status==='done')uploadFailure=null;
 if(preview)preview.innerHTML=(uploading?`<div class="upload-progress" role="status">${uploadActivePoster?`<img class="upload-stage-preview" src="${e(uploadActivePoster)}" alt="">`:''}<span>${e(uploadStage)} ${e(uploadName)} · ${uploadPercent}%</span><button type="button" class="text-button" data-action="upload-manager">Manage</button><progress value="${uploadPercent}" max="100" aria-label="Upload progress"></progress></div>`:uploadFailure?`<div class="upload-progress" role="status"><span>${e(uploadFailure.name)} · Saved in Uploads</span><button type="button" class="text-button" data-action="upload-manager">Resume / Retry</button>${button('close','Dismiss upload status','dismiss-upload-error')}</div>`:'')+files.map(file=>`<div class="upload-progress attachment-preview">${file.type.startsWith('video/')&&file.poster?`<img class="upload-thumbnail" src="${e(file.poster)}" alt="${e(file.name)} preview">`:file.type.startsWith('image/')&&file.url?`<img class="upload-thumbnail" src="${e(file.url)}" alt="${e(file.name)} preview">`:icon(file.type.startsWith('video/')?'film':'file')}<span><strong>${e(file.name)}</strong><small>${bytes(file.size)}</small></span><button type="button" class="icon-button" data-remove-attachment="${e(file.id)}" aria-label="Remove ${e(file.name)}">${icon('close')}</button></div>`).join('');
 preview?.querySelectorAll('[data-remove-attachment]').forEach(b=>b.onclick=()=>{setUploads(selectedUploads().filter(f=>f.id!==b.dataset.removeAttachment));renderUpload();});
 const send=$('#composer-form .send-button');if(send)send.disabled=uploading;
}
function renderReply(){if($('#reply-preview'))$('#reply-preview').innerHTML=S.reply?`<div class="reply-preview">Replying to <strong>${e(user(S.reply.sender).name)}</strong><span>${e(messagePreview(S.reply.text,S.reply.attachment).slice(0,100))}</span>${button('close','Cancel Reply','cancel-reply')}</div>`:'';}
  function updateDock(){if(!$('#account-dock')||!S.user)return;$('#account-dock').dataset.accountHandle=S.user.handle;stableCallMarkup($('#account-dock'),`<button class="self-profile" data-action="self-profile" aria-label="Manage profile and status" aria-haspopup="dialog" aria-expanded="${!!accountCard}">${avatar(S.user)}</button><div class="dock-controls"><div class="dock-split">${button(S.prefs.muted?'micOff':'mic',S.prefs.muted?'Unmute':'Mute','mute',S.prefs.muted?'muted-control':'')}${button('down','Input Options','input-options','device-chevron')}</div><div class="dock-split">${button(engine?.deafened?'deaf':'headphones',engine?.deafened?'Undeafen':'Deafen','deafen')}${button('down','Output Options','output-options','device-chevron')}</div>${button('settings','User Settings','settings')}</div>`);}
function scheduleLiveRetry(generation,reopenSession=false){
 if(!S.user||generation!==liveGeneration)return;
 S.live=false;
 const delay=Math.min(120000,1000*2**Math.min(liveFailures++,7));
 connectionStatus();
 liveRetry=setTimeout(async()=>{
  if(!S.user||generation!==liveGeneration||!navigator.onLine)return;
  if(reopenSession){
   try{await api('/session',{method:'POST'});}
   catch{scheduleLiveRetry(generation);return;}
  }
  if(S.user&&generation===liveGeneration)connectLive();
 },delay*(0.8+Math.random()*0.2));
}
async function connectLive(){clearTimeout(liveRetry);if(!S.user||!navigator.onLine)return connectionStatus();const generation=++liveGeneration,prior=live;if(prior){prior.onclose=null;prior.close()}try{const uid=S.user.uid,{ticket}=await api('/ticket',{method:'POST',body:{scope:'live'}});if(S.user?.uid!==uid||generation!==liveGeneration)return;const socket=live=new WebSocket(socketURL('/live',ticket));socket.onopen=()=>{if(generation!==liveGeneration)return socket.close();liveFailures=0;S.live=true;connectionStatus();refresh().catch(()=>{});if(S.active)loadMessages().catch(()=>{});};socket.onmessage=ev=>{if(generation!==liveGeneration||!S.user||ev.data==='pong')return;let data;try{data=JSON.parse(ev.data)}catch{return}window.dispatchEvent(new CustomEvent('vela-cinema-event',{detail:data}));if(['message','message-updated'].includes(data.type)&&(parseLiveMusicMessage(data.message?.text)||musicDock.has(data.id)))musicDock.refresh(true);if(data.type==='music-playlist-updated')window.dispatchEvent(new CustomEvent('vela-playlists-updated',{detail:data.id}));if(data.type==='typing'&&data.uid!==S.user.uid&&data.conversation===S.active&&!conversationRestriction(active()))trackRemoteTyping(data.uid,data.typing);if(mobileMessages()&&data.type==='message'&&data.conversation===S.active&&data.sender!==S.user.uid)trackRemoteTyping(data.sender||data.message?.sender,false);if(data.type==='call-presence'){applyCallPresence(data);return;}if(['message','message-updated'].includes(data.type)){if(data.conversation===S.active){if(data.type==='message')acceptLiveMessage(data).catch(()=>loadMessages());else loadMessages();if(document.visibilityState==='visible')api('/conversations/'+encodeURIComponent(S.active)+'/read',{method:'POST'}).catch(()=>{});}if(data.type==='message'&&data.sender!==S.user.uid&&S.user.status!=='dnd'&&!connections.isMuted(data.conversation)){sound('message1');connections.notify(data);}refresh();}if(['refresh','read','call','call-ended','call-updated'].includes(data.type)){refresh();if(data.type==='call-ended'&&engine?.info?.id===data.id&&(!data.legacyOnly||!engine.device)){const joinedEngine=engine,device=engine.device;api('/calls/'+data.id).then(result=>{if(!result.call&&engine===joinedEngine&&engine.device===device&&engine.info?.id===data.id)engine.leave();}).catch(()=>{});}}};socket.onclose=()=>scheduleLiveRetry(generation,true);socket.onerror=()=>socket.close();}catch{scheduleLiveRetry(generation);}}
setInterval(()=>{if(live?.readyState===1)live.send('ping');},30000);
function stopDraftTyping(){const p=mobileDraftPulse;if(!p)return;mobileDraftPulse=null;clearTimeout(p.timer);if(S.user?.uid===p.uid)api('/conversations/'+encodeURIComponent(p.cid)+'/typing',{method:'POST',body:{typing:false}}).catch(()=>{});}
function updateDraftTyping(value){
 if(!value.trim()||!S.active||conversationRestriction(active())){stopDraftTyping();return;}
 let pulse=mobileDraftPulse;
 if(pulse?.cid!==S.active){stopDraftTyping();mobileDraftPulse=pulse={cid:S.active,uid:S.user.uid,sent:0};}
 if(Date.now()-pulse.sent>=1700){pulse.sent=Date.now();api('/conversations/'+encodeURIComponent(pulse.cid)+'/typing',{method:'POST',body:{typing:true}}).catch(()=>{});}
 clearTimeout(pulse.timer);pulse.timer=setTimeout(stopDraftTyping,3200);
}
function clearRemoteTyping(){for(const timer of remoteTyping.values())clearTimeout(timer);remoteTyping.clear();paintTyping('');}
function trackRemoteTyping(uid,active){
 if(!uid)return;
 if(!mobileMessages()){paintTyping(active?user(uid).name:'');return;}
 clearTimeout(remoteTyping.get(uid));remoteTyping.delete(uid);
 if(active)remoteTyping.set(uid,setTimeout(()=>trackRemoteTyping(uid,false),4500));
 paintTyping(remoteTyping.size?'Typing':'');
}
function paintTyping(name){const el=$('#typing-label');if(!el)return;clearTimeout(typingTimer);if(!name){el.replaceChildren();return;}
 if(mobileMessages()){if(el.querySelector('.ios-typing-dots'))return;const wrap=document.createElement('span');wrap.className='ios-typing-dots';wrap.setAttribute('aria-hidden','true');wrap.append(document.createElement('i'),document.createElement('i'),document.createElement('i'));const label=document.createElement('span');label.className='sr-only';label.textContent='Typing';el.replaceChildren(wrap,label);return;}
 el.textContent=name+' is typing…';
 typingTimer=setTimeout(()=>paintTyping(''),4500);
}
function connectionStatus(){const el=$('#connection-banner');if(!el)return;const offline=!navigator.onLine,retrying=!offline&&liveFailures>0&&live?.readyState!==1;el.hidden=!offline&&!retrying;el.textContent=offline?'You’re offline. Messages will send when you reconnect.':'Reconnecting to live updates…';}
function modal(title,html,{wide=false,onclose,windowed=false}={}){closeMenu();const dialog=document.createElement('dialog');dialog.setAttribute('aria-label',title);dialog.className='modal '+(wide?'wide-modal':'');dialog.innerHTML=`<header><h2>${e(title)}</h2><button class="icon-button" aria-label="Close">${icon('close')}</button></header><div class="modal-content">${html}</div>`;layers.append(dialog);dialog.querySelector('header button').onclick=()=>dialog.close();dialog.addEventListener('click',ev=>{if(ev.target===dialog){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close();}});dialog.addEventListener('close',()=>{onclose?.();dialog.remove();});if(windowed)dialog.show();else dialog.showModal();return dialog;}
let menu,accountCard;

let expressionRequest=0;
function closeMenu(){expressionRequest++;menu?.dispose?.();menu?.remove();menu=null;accountCard?.remove();accountCard=null;}
function popup(anchor,items){closeMenu();menu=document.createElement('div');menu.className='popover-menu';menu.setAttribute('role','menu');menu.innerHTML=items.map(item=>item==='-'?'<hr>':`<button role="${typeof item.checked==='boolean'?'menuitemcheckbox':'menuitem'}" ${typeof item.checked==='boolean'?'aria-checked="'+item.checked+'"':''} ${item.disabled?'disabled':''} data-menu="${e(item.id)}" class="${item.danger?'danger':''}">${item.icon?icon(item.icon,18):''}<span>${e(item.label)}</span>${typeof item.checked==='boolean'?'<i class="menu-checkbox '+(item.checked?'checked':'')+'">'+(item.checked?icon('check',14):'')+'</i>':''}</button>`).join('');layers.append(menu);const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+'px';menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,r.bottom+6))+'px';menu.querySelectorAll('button').forEach(b=>b.onclick=()=>{const item=items.find(i=>i.id===b.dataset.menu);closeMenu();act(()=>item.run?.());});menu.querySelector('button:not(:disabled)')?.focus();menu.onkeydown=ev=>{const buttons=[...menu.querySelectorAll('button:not(:disabled)')],i=buttons.indexOf(document.activeElement);if(ev.key==='ArrowDown'){ev.preventDefault();buttons[(i+1)%buttons.length].focus();}if(ev.key==='ArrowUp'){ev.preventDefault();buttons[(i-1+buttons.length)%buttons.length].focus();}};}
document.addEventListener('pointerdown',ev=>{if(menu&&!menu.contains(ev.target))closeMenu();});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'){closeMenu();document.body.classList.remove('nav-open');syncNavigation();}if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){if(!S.user||document.querySelector('dialog[open]'))return;ev.preventDefault();quickSearch();}});
function legacyQuickSearch(){const dialog=modal('Find a conversation',`<div class="modal-search">${icon('search')}<input id="quick-query" placeholder="Search people or groups" autofocus aria-label="Search people or groups"></div><div id="quick-results"></div>`);const draw=()=>{const q=dialog.querySelector('input').value.toLowerCase();const cs=S.conversations.filter(c=>title(c).toLowerCase().includes(q));dialog.querySelector('#quick-results').innerHTML=cs.map(c=>`<button class="search-result" data-result="${e(c.id)}">${c.kind==='group'?icon('users'):avatar(other(c))}<span>${e(title(c))}</span>${icon('arrow',16)}</button>`).join('')||'<p class="muted">No conversations found.</p>';dialog.querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>{dialog.close();openChat(b.dataset.result);});};dialog.querySelector('input').oninput=draw;draw();}
function quickSearch(){connections.search();}
function newGroup(){const friends=S.friends.filter(f=>f.status==='accepted'&&!f.blocked&&!f.blockedBy);const dialog=modal('New Message',`<p>Group messages can have up to 20 members.</p><input class="full-input" id="group-name" maxlength="60" placeholder="Group name (optional)"><div class="member-picker">${friends.map(f=>`<label>${avatar(f)}<span>${e(f.name)}<small>${e(f.handle)}</small></span><input type="checkbox" value="${e(f.uid)}"></label>`).join('')||'<p>Add a friend first.</p>'}</div><footer><button class="text-button" data-cancel>Cancel</button><button class="primary" data-create disabled>Create Message</button></footer>`);dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.onchange=()=>{dialog.querySelector('[data-create]').disabled=!dialog.querySelector('input[type=checkbox]:checked')};dialog.querySelector('[data-create]').onclick=()=>act(async()=>{const selected=[...dialog.querySelectorAll('input:checked')].map(el=>el.value);const result=await api('/conversations',{method:'POST',body:{members:selected,name:dialog.querySelector('#group-name').value,group:selected.length>1}});dialog.close();await refresh();await openChat(result.id);});}
function openAccountPopover(){if(accountCard){closeMenu();return}closeMenu();const anchor=$('#account-dock');accountCard=accountPopover({anchor,profile:S.user,accounts:savedAccounts(S.user),edit:()=>profile(S.user.uid),customStatus:()=>act(()=>profileExtras.show(S.user.uid)),setStatus:async status=>{S.user=(await api('/me',{method:'PUT',body:{status}})).user;rememberAccount(S.user).catch(()=>{});updateDock();await refresh();toast('Status set to '+({online:'Online',idle:'Idle',dnd:'Do Not Disturb',invisible:'Invisible'}[status]||status)+'.');},manage:manageAccounts,switchAccount:uid=>act(()=>activateAccount(uid)),copy:async(value,message)=>{try{if(value!==null)await navigator.clipboard.writeText(value);toast(message)}catch{toast('Clipboard access was denied.')}},onclose:()=>{accountCard=null;$('.self-profile')?.setAttribute('aria-expanded','false')}});$('.self-profile').setAttribute('aria-expanded','true');const element=accountCard.element;profiles.get(S.user.uid).then(p=>{if(!element.isConnected)return;element.querySelector('.account-popover-banner').style.background=p.banner;const info=document.createElement('div');info.className='account-profile-extra';info.innerHTML=(p.pronouns?'<p>'+e(p.pronouns)+'</p>':'')+(p.bio?'<div class="profile-bio">'+messageHTML(p.bio)+'</div>':'')+profiles.compact(p);element.querySelector('.account-popover-identity').append(info);info.querySelector('.profile-game-collection').onclick=()=>{closeMenu();profiles.full(p)};const anchorRect=$('#account-dock').getBoundingClientRect();element.style.top=Math.max(8,Math.min(innerHeight-element.offsetHeight-8,anchorRect.bottom+8))+'px';renderEmoji(info)}).catch(()=>{});}
async function activateAccount(uid){if(uid===S.user.uid)return;await engine?.leave();clearInterval(refreshTimer);++liveGeneration;clearTimeout(liveRetry);if(live){live.onclose=null;live.close();live=null}closeMenu();S.active=null;S.messages=[];S.view='friends';S.tab='online';layers.querySelectorAll('dialog').forEach(d=>d.close());await switchAccount(uid);}
function manageAccounts(){const accounts=savedAccounts(S.user);const dialog=modal('Manage Accounts',`<p class="manage-accounts-intro">Switch accounts, sign in, sign out.</p><div class="managed-accounts">${accounts.map(a=>`<div class="managed-account">${avatar({...a,last_seen:Date.now()})}<span><strong>${e(a.name)}</strong><small>${e(a.handle)}</small></span>${a.uid===S.user.uid?'<span class="current-account">'+icon('check',18)+'</span>':'<button class="secondary" data-switch-account="'+e(a.uid)+'">Switch</button>'}<button class="icon-button" data-account-options="${e(a.uid)}" aria-label="More options for ${e(a.handle)}">${icon('more')}</button></div>`).join('')}</div><button class="secondary wide" data-add-account>Add an account</button>`);dialog.querySelectorAll('[data-switch-account]').forEach(b=>b.onclick=()=>act(()=>activateAccount(b.dataset.switchAccount)));dialog.querySelectorAll('[data-account-options]').forEach(b=>b.onclick=()=>{const row=b.closest('.managed-account'),existing=row.querySelector('.account-options-menu');dialog.querySelectorAll('.account-options-menu').forEach(x=>x.remove());if(existing)return;const menu=document.createElement('div');menu.className='account-options-menu';menu.setAttribute('role','menu');menu.innerHTML='<button role="menuitem">Log Out</button>';row.append(menu);menu.querySelector('button').onclick=()=>act(async()=>{const uid=b.dataset.accountOptions;if(uid===S.user.uid){await engine?.leave();await api('/session',{method:'DELETE'});await forgetAccount(uid);await signOut(auth)}else{await forgetAccount(uid);dialog.close();manageAccounts()}});menu.querySelector('button').focus();});dialog.querySelector('[data-add-account]').onclick=()=>{dialog.close();addAccountDialog()};}
function addAccountDialog(){const dialog=modal('Add an account',`<form id="add-account-form"><label>USERNAME OR EMAIL<input name="handle" autocomplete="username" required></label><label>PASSWORD<input name="password" type="password" autocomplete="current-password" required></label><p class="form-error" role="alert"></p><button class="primary wide" type="submit">Log In</button></form>`);const form=dialog.querySelector('form');form.onsubmit=async ev=>{ev.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;try{const uid=await addAccount(form.elements.handle.value.trim(),form.elements.password.value);dialog.close();await activateAccount(uid)}catch(error){form.querySelector('.form-error').textContent=error.code==='auth/invalid-credential'?'Incorrect username or password.':error.message;submit.disabled=false}};form.elements.handle.focus();}
function profile(uid){if(uid!==S.user.uid)return profiles.full(uid);const p=user(uid),self=uid===S.user.uid;const dialog=modal(self?'Your account':p.name,`<div class="profile-banner"></div><div class="profile-details">${avatar({...p,status:self?p.status:p.presence||p.status},'large')}<h1>${e(p.name)}</h1><p>@${e(p.handle)}</p>${self?`<label>DISPLAY NAME<input id="profile-name" maxlength="48" value="${e(p.name)}"></label><label>USERNAME<input id="profile-handle" maxlength="20" value="${e(p.handle)}"></label><label>PRONOUNS<input id="profile-pronouns" maxlength="40"></label><label>BIO<textarea id="profile-bio" maxlength="190"></textarea></label><label>BANNER COLOR<input id="profile-banner" type="color" value="#232428"></label><label>PROFILE PHOTO<input type="file" id="avatar-input" accept="image/png,image/jpeg,image/webp"></label><button type="button" class="secondary" id="preset-avatar">Choose a preset</button><button type="button" class="secondary" id="adjust-avatar" ${p.avatar?'':'hidden'}>Adjust Image</button><p class="muted">JPG, PNG or WebP. Drag and zoom to position your photo.</p><button class="primary wide" id="save-profile">Save Changes</button>`:`<button class="primary wide" id="profile-message">Message</button>`}</div>`);if(!self){dialog.querySelector('#profile-message').onclick=()=>{dialog.close();act(()=>chatWith(uid));};return;}dialog.querySelector('#save-profile').disabled=true;for(const id of ['profile-bio','profile-pronouns','profile-banner'])dialog.querySelector('#'+id).disabled=true;profiles.get(uid).then(extra=>{if(!dialog.isConnected)return;dialog.querySelector('#profile-bio').value=extra.bio;dialog.querySelector('#profile-pronouns').value=extra.pronouns;dialog.querySelector('#profile-banner').value=extra.banner;dialog.querySelector('.profile-banner').style.background=extra.banner;dialog.querySelector('#save-profile').disabled=false;for(const id of ['profile-bio','profile-pronouns','profile-banner'])dialog.querySelector('#'+id).disabled=false;}).catch(error=>toast(error.message));dialog.querySelector('#profile-banner').oninput=ev=>dialog.querySelector('.profile-banner').style.background=ev.target.value;let changedAvatar,avatarSource=p.avatar;const previewAvatar=async source=>{try{const result=await editAvatar({source,modal});if(result){avatarSource=source;changedAvatar=result;dialog.querySelector('.profile-details>.avatar').innerHTML=`<img src="${result}" alt="Profile preview">`;dialog.querySelector('#adjust-avatar').hidden=false;}}catch(error){toast(error.message)}};dialog.querySelector('#preset-avatar').onclick=()=>choosePresetAvatar({modal,onChoose:source=>previewAvatar(source)});dialog.querySelector('#adjust-avatar').onclick=()=>previewAvatar(avatarSource);dialog.querySelector('#avatar-input').onchange=async event=>{const f=event.target.files[0];if(!f)return;if(f.size>10*1024*1024||!['image/png','image/jpeg','image/webp'].includes(f.type)){toast('Use a JPG, PNG or WebP under 10 MB.');return}const reader=new FileReader();reader.onload=async()=>{await previewAvatar(reader.result);event.target.value=''};reader.readAsDataURL(f);};dialog.querySelector('#save-profile').onclick=()=>act(async()=>{S.user=(await api('/me',{method:'PUT',body:{name:dialog.querySelector('#profile-name').value,handle:dialog.querySelector('#profile-handle').value,status:S.user.status,...(changedAvatar?{avatar:changedAvatar}:{})}})).user;await api('/profiles/'+encodeURIComponent(S.user.uid),{method:'PUT',body:{bio:dialog.querySelector('#profile-bio').value,pronouns:dialog.querySelector('#profile-pronouns').value,banner:dialog.querySelector('#profile-banner').value}});dialog.close();await refresh();toast('Account updated.');});}

async function setBlocked(uid,blocked){
 await api('/blocks',{method:'POST',body:{target:uid,blocked}});
 // Update locally immediately, even when a background state request is in flight.
 S.blocks=S.blocks.filter(b=>b.target!==uid);if(blocked)S.blocks.push({...user(uid),target:uid});
 for(const c of S.conversations)if(c.kind==='direct'&&c.members.some(p=>p.uid===uid)){c.blocked=blocked;c.communicationBlocked=blocked||c.blockedBy;}
 syncRelationshipUI();await refresh();toast(blocked?'Account blocked. Messages and calls are disabled.':'Account unblocked.');
}
function syncRelationshipUI(){
 const c=active(),form=$('#composer-form'),banner=$('#relationship-banner');if(!c||!form||!banner)return;
 const restricted=renderRestriction({conversation:c,form,banner,onUnblock:()=>act(()=>setBlocked(other(c).uid,false))});
 document.querySelectorAll('.header-call-buttons button,.join-active-call').forEach(button=>{button.disabled=restricted;button.title=restricted?conversationRestriction(c):'';});
 if(restricted){const typing=$('#typing-label');if(typing)typing.textContent='';if(uploading)invalidateUpload();}
 if(engine?.info){const call=S.conversations.find(x=>x.id===engine.info.conversation);if(call?.kind==='direct'&&conversationRestriction(call))act(()=>engine.leave());}
}
function friendMenu(uid,anchor){const f=user(uid),rel=S.friends.find(x=>x.uid===uid);popup(anchor,[{id:'message',icon:'chat',label:'Message',run:()=>chatWith(uid)},{id:'voice',icon:'phone',label:'Start Voice Call',run:async()=>{await chatWith(uid);await startCall('voice');}},{id:'video',icon:'video',label:'Start Video Call',run:async()=>{await chatWith(uid);await startCall('video');}},'-',{id:'block',icon:'shield',label:S.blocks.some(x=>x.target===uid)?'Unblock':'Block',danger:true,run:async()=>{await setBlocked(uid,!S.blocks.some(x=>x.target===uid));}},{id:'remove',icon:'trash',label:'Remove Friend',danger:true,run:()=>confirmAction('Remove '+f.name+'?','You can add them again by username.',async()=>{await api('/friends/'+encodeURIComponent(rel.id),{method:'PATCH',body:{action:'remove'}});await refresh();})}]);}
function confirmAction(title,description,fn){const dialog=modal(title,`<p>${e(description)}</p><footer><button class="text-button" data-no>Cancel</button><button class="danger-button" data-yes>Confirm</button></footer>`);dialog.querySelector('[data-no]').onclick=()=>dialog.close();dialog.querySelector('[data-yes]').onclick=()=>act(async()=>{await fn();dialog.close();});}
async function copyMessage(m){if(!m)return;const music=parseLiveMusicMessage(m.text);await navigator.clipboard.writeText(music?[music.title,music.artist].filter(Boolean).join(' — '):plainEmojis(m.text)||m.attachment?.name||'');toast('Message copied.');}
function messageMenu(id,anchor){const m=S.messages.find(x=>x.id===id);if(!m)return;popup(anchor,[...(m.attachment?[{id:'save-to-files',icon:'folder',label:'Save attachment to Files',run:()=>saveAttachmentToDesktop(m)}]:[]),...connections.messageItems(m),...(S.user.site_admin&&m.sender!==S.user.uid?[{id:'admin-edit',icon:'edit',label:'Edit Message (Admin)',run:()=>editMessage(m)}]:[]),{id:'reply',icon:'reply',label:'Reply',run:()=>{S.reply=m;renderReply();$('#composer').focus();}},{id:'copy',icon:'copy',label:'Copy message',run:()=>copyMessage(m)},...(m.attachment?.type?.startsWith('image/')?[{id:'draw-image',icon:'edit',label:'Draw on Image',run:async()=>{const a=m.attachment;if(a.id&&!a.kind){const {links}=await api('/file-links',{method:'POST',body:{ids:[a.id]}});a.url=links[a.id];}else await hydrateFiles([m]);if(!a.url)throw Error('This image is no longer available.');await creative.open('image',a.url,m.id);}}]:[]),{id:'pin',icon:'pin',label:m.pinned?'Unpin Message':'Pin Message',run:()=>updateMessage(id,{pinned:!m.pinned})},...((m.sender===S.user.uid||m.sender===VELA_BOT_UID&&m.attachment?.requestedBy===S.user.uid)?['-',...(m.sender===S.user.uid?[{id:'edit',icon:'edit',label:'Edit Message',run:()=>editMessage(m)}]:[]),{id:'delete',icon:'trash',label:'Delete Message',danger:true,run:()=>confirmAction('Delete message?','This message will be removed for everyone.',()=>api('/messages/'+id,{method:'DELETE'}).then(()=>loadMessages()))}]:[])]);}
async function updateMessage(id,body){await api('/messages/'+id,{method:'PATCH',body});if('pinned'in body){musicRecoveryAt=0;recoverLiveMusicShares().catch(()=>{});}await loadMessages();}
function editMessage(message){if(parseSongMessage(message?.text)){S.view='music';render();return;}if(!message||message.sender!==S.user.uid&&!S.user.site_admin||message.deleted)return;const article=[...document.querySelectorAll('[data-message]')].find(el=>el.dataset.message===message.id);if(!article)return;const target=article.querySelector('.message-text');const original=message.text;article.classList.add('editing-message');target.innerHTML=`<form class="inline-edit"><div class="rich-composer" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Edit message"></div><p>escape to <button type="button" data-edit-cancel>cancel</button> • enter to <button type="submit">save</button></p><span class="edit-error" role="alert"></span></form>`;const form=target.querySelector('form'),input=form.querySelector('.rich-composer');const disposeEdit=bindRichComposer(input,{onLimit:()=>toast('Messages can be up to 4,000 characters.')});input.value=original;const cancel=()=>{disposeEdit();article.classList.remove('editing-message');target.innerHTML=messageHTML(original);renderEmoji(article)};form.querySelector('[data-edit-cancel]').onclick=cancel;input.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel()}if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();form.requestSubmit()}};form.onsubmit=async event=>{event.preventDefault();const text=input.value.trim();if(!text)return;if(text===original)return cancel();form.querySelector('[type=submit]').disabled=true;try{await updateMessage(message.id,{text});disposeEdit()}catch(error){form.querySelector('.edit-error').textContent=error.message;form.querySelector('[type=submit]').disabled=false}};input.focus();input.setSelectionRange(input.value.length,input.value.length);}
function reactions(id,anchor){popup(anchor,['👍','❤️','😂','😮','😢','🔥','🎉'].map(emoji=>({id:emoji,label:emoji,icon:'emoji',run:()=>updateMessage(id,{emoji})})));}
function forwardMessage(m){const dialog=modal('Forward To',`<p>Select a conversation.</p><div class="member-picker">${S.conversations.filter(c=>c.id!==S.active).map(c=>`<button class="search-result" data-destination="${e(c.id)}">${icon('chat')}<span>${e(title(c))}</span></button>`).join('')||'<p class="muted">Start another conversation first.</p>'}</div><blockquote>${e(messagePreview(m.text,m.attachment))}</blockquote>`);dialog.querySelectorAll('[data-destination]').forEach(b=>b.onclick=()=>act(async()=>{await api('/conversations/'+encodeURIComponent(b.dataset.destination)+'/messages',{method:'POST',body:{id:crypto.randomUUID(),text:parseSongMessage(m.text)?m.text:'Forwarded message\n'+m.text}});dialog.close();toast('Message forwarded.');}));}
async function pins(){const cid=S.active,data=await api('/conversations/'+encodeURIComponent(cid)+'/messages?pins');modal('Pinned Messages',data.messages.length?data.messages.map(m=>`<article class="pin-row"><strong>${e(user(m.sender).name)}</strong><div>${liveMusicMarkup(m.text,m.sender,{id:m.id,pinned:m.pinned})||messageHTML(m.text)}</div><small>${date(m.created)}</small></article>`).join(''):empty('pin','No pinned messages yet','Pin a message from its menu to keep it here.'));startLiveMusicWidgets(document,api,cid);}
async function emojiPicker(anchor,tab='emoji'){
 const input=$('#composer');if(!input)return;let start=input.selectionStart,end=input.selectionEnd;const cid=S.active,uid=S.user.uid;closeMenu();const request=expressionRequest;
 const picker=await createExpressionPicker({tab,anchor,uid,conversation:active()?{id:active().id,name:title(active())}:null,api,modal,toast,onSwitch:next=>act(()=>emojiPicker(anchor,next)),onSelect:emoji=>{if(!input.isConnected||S.active!==cid)return;input.setRangeText(emoji,start,end,'end');start=end=input.selectionEnd;input.dispatchEvent(new Event('input'));},onSend:(media,preview)=>{if(S.active!==cid||!input.isConnected)throw Error('This chat has changed. Open the picker again.');return sendExpression(media,preview,cid);},onClose:()=>{closeMenu();if(input.isConnected)input.focus();}});
 if(!input.isConnected||S.active!==cid||S.user?.uid!==uid||request!==expressionRequest){picker.dispose?.();return;}menu=picker;layers.append(picker);const r=anchor.getBoundingClientRect();picker.style.left=Math.max(8,Math.min(innerWidth-picker.offsetWidth-8,r.right-picker.offsetWidth+24))+'px';picker.style.top=Math.max(8,r.top-picker.offsetHeight-12)+'px';
}

let ringing,outgoingSound,incomingTimer,outgoingTimer;
function showIncoming(call){if(serverNow()>=call.created+30000||engine?.info?.id===call.id||sessionStorage.getItem('pixl.dismiss.'+call.id)||!call.participants?.some(p=>p.uid===call.caller)||call.participants.some(p=>p.uid===S.user.uid))return;if(S.incoming?.id===call.id)return;S.incoming=call;connections.notify({...call,type:'call'});const c=S.conversations.find(x=>x.id===call.conversation);$('#incoming-call').innerHTML=`<div class="incoming-card"${mobileMessages()?' role="alertdialog" aria-modal="true" aria-labelledby="vela-incoming-name"':''}>${avatar(user(call.caller),'large')}<h2 id="vela-incoming-name">${e(user(call.caller).name)}</h2><p>Incoming ${call.kind==='video'?'video':'voice'} call${c?.kind==='group'?' · '+e(title(c)):''}</p><div><button class="danger-button" data-action="decline-call"><span class="ios-ring-icon ios-only">${icon('hangup',29)}</span><span>Decline</span></button><button class="success-button" data-action="accept-call"><span class="ios-ring-icon ios-only">${icon(call.kind==='video'?'video':'phone',26)}</span><span>Join Call</span></button></div></div>`;if(mobileMessages())$('#incoming-call [data-action="accept-call"]')?.focus({preventScroll:true});ringing?.pause();ringing=sound('call_ringing',true);clearTimeout(incomingTimer);incomingTimer=setTimeout(()=>{if(S.incoming?.id===call.id){sessionStorage.setItem('pixl.dismiss.'+call.id,'1');hideIncoming();}},Math.max(0,call.created+30000-serverNow()));}
function hideIncoming(){clearTimeout(incomingTimer);S.incoming=null;ringing?.pause();ringing=null;if($('#incoming-call'))$('#incoming-call').innerHTML='';}
async function startCall(kind){if(conversationRestriction(active()))return toast(conversationRestriction(active()));if(!navigator.mediaDevices?.getUserMedia)throw Error('Calling requires a secure browser with microphone support.');const cid=S.active,result=await api('/conversations/'+encodeURIComponent(cid)+'/calls',{method:'POST',body:{kind}});sessionStorage.setItem('pixl.dismiss.'+result.call.id,'1');hideIncoming();await engine.join(result.call,result.members);sound('user_join');await refresh();}
async function acceptCall(){const call=S.incoming;if(!call)return;sessionStorage.setItem('pixl.dismiss.'+call.id,'1');hideIncoming();await openChat(call.conversation);const c=active();await engine.join(call,c.members);sound('user_join');await refresh();}
let tileSignature='';
function updateCall(){
 const stage=$('#call-stage');if(!stage||!engine)return;renderCallPresence();const current=engine.info,visible=!!current;if(renderedCallId!==current?.id){renderedCallId=current?.id;mobileCallCollapsed=false;callConnectedAt=0;clearInterval(callClock);callClock=null;}stage.hidden=!visible;stage.classList.toggle('ios-call-collapsed',mobileCallCollapsed);stage.classList.toggle('expanded',callLayout==='expanded');const docked=visible&&(current.conversation!==S.active||S.view!=='chat'||document.body.classList.contains('chat-app-hidden'));stage.classList.toggle('call-docked',docked);stage.classList.toggle('other-conversation',docked);$('#main-content')?.classList.toggle('in-call',visible&&!docked);$('.workspace')?.classList.toggle('is-calling',visible&&!docked);
 if(!visible){closeImmersiveCall();closeCallPip();clearTimeout(outgoingTimer);stage.classList.remove('outgoing-ringing');outgoingSound?.pause();outgoingSound=null;stableCallMarkup($('#voice-dock'),'');stableCallMarkup($('#ios-list-call'),'');stableCallMarkup($('#ios-call-header'),'');$('#call-tiles').innerHTML='';$('#remote-audios').innerHTML='';tileSignature='';focusTile=null;stage.classList.remove('participant-focus');updateDock();return;}
 const c=S.conversations.find(x=>x.id===current.conversation),peers=[...engine.remote.values()],hasScreen=!!engine.screen||peers.some(p=>p.state.screen);stage.classList.toggle('has-screen',hasScreen);const hasVideo=!!engine.camera||peers.some(p=>p.state.camera)||hasScreen;stage.classList.toggle('voice-only',!hasVideo&&!S.prefs.gridView);stage.classList.toggle('grid-view',!!S.prefs.gridView);const outgoing=current.caller===S.user.uid&&current.status==='ringing'&&serverNow()<current.created+30000&&!peers.length;if(mobileMessages()&&!outgoing&&engine.status==='Connected'&&!callConnectedAt){callConnectedAt=Date.now();callClock=setInterval(paintCallClock,1000);}stage.classList.toggle('with-video',hasVideo);stage.classList.toggle('ios-direct-call',c?.kind==='direct'&&!hasScreen&&!S.prefs.gridView);
 stableCallMarkup($('#ios-list-call'),`<button type="button" class="ios-resume-call" data-action="go-call">${icon('phone',16)}<strong>Return to call</strong><span>${e(title(c))}</span>${icon('arrow',15)}</button>`);
 stableCallMarkup($('#ios-call-header'),`<button type="button" class="ios-messages-back" data-action="ios-minimize-call" aria-label="Back to messages without hanging up">${icon('back',19)}<span>Messages</span></button><div class="ios-call-identity">${c?.kind==='direct'?avatar(other(c),'small'):`<span class="avatar group">${icon('users',19)}</span>`}<div><strong>${e(title(c))}</strong><span>${e(outgoing?'Ringing…':engine.status==='Connected'?(current.kind==='video'?'Video call':'Voice call'):engine.status)}</span>${callConnectedAt?'<time id="ios-call-time" aria-label="Call duration"></time>':''}</div></div><button class="ios-call-compose" data-action="ios-call-compose" aria-label="Type a message while staying in the call">${icon('chat',19)}</button>`);paintCallClock();
 stableCallMarkup($('#call-status'),`<span class="connection-dot ${engine.status==='Connected'?'connected':''}"></span>${e(engine.status)}<small>${e(title(c))}</small>`);
 stableCallMarkup($('#voice-dock'),`<div class="voice-dock-info"><button data-action="go-call">${icon('wifi',19)}<span><strong>${engine.status==='Connected'?'You are in this call':e(engine.status)}</strong><small>${e(peers.length?callNames({participants:[{uid:S.user.uid},...peers.map(p=>({uid:p.uid}))]}):'You · '+title(c))}</small></span></button>${button('hangup','Disconnect','leave-call')}</div><div class="voice-dock-actions">${button(engine.camera?'videoOff':'video',engine.camera?'Turn Off Camera':'Turn On Camera','camera')}${button(engine.screen?'stopShare':'share',engine.screen?'Stop Sharing':'Share Your Screen',engine.screen?'stop-share':'share')}${button('settings','Voice Settings','voice-settings')}</div>`);
 stableCallMarkup($('#call-controls'),`<div class="call-device-group"><div class="split-control ${engine.muted?'is-off':''}">${button(engine.muted?'micOff':'mic',engine.muted?'Unmute':'Mute','mute')}${button('down','Microphone Options','audio-menu')}</div><div class="split-control">${button(engine.camera?'video':'videoOff',engine.camera?'Turn Off Camera':'Turn On Camera','camera')}${button('flipCamera','Choose Camera','choose-camera')}${button('down','Camera Options','camera-menu')}</div></div><div class="call-action-group">${button(engine.screen?'stopShare':'share',engine.screen?'Stop Sharing':'Share Your Screen',engine.screen?'stop-share':'share',engine.screen?'active':'')}${button('camera','Camera photos and replay clips','capture-call')}${button('image','Take a screenshot','screenshot')}${button('minimize','Picture in Picture','call-pip')}${button('maximize','Fullscreen','call-fullscreen')}${button('more','More Call Options','call-more')}</div><button class="end-call" data-action="leave-call" aria-label="Disconnect" data-tip="Disconnect">${icon('hangup',24)}</button>`);
 clearTimeout(outgoingTimer);if(current.created+30000>serverNow())outgoingTimer=setTimeout(updateCall,current.created+30000-serverNow()+10);stage.classList.toggle('outgoing-ringing',outgoing);if(outgoing&&!outgoingSound)outgoingSound=sound('call_calling',true);if(!outgoing&&outgoingSound){outgoingSound.pause();outgoingSound=null}const tiles=[{key:S.user.uid+'-camera',uid:S.user.uid,kind:'camera',self:true,stream:engine.camera,state:{camera:!!engine.camera,mic:!engine.muted}}];if(engine.screen)tiles.push({key:S.user.uid+'-screen',uid:S.user.uid,kind:'screen',self:true,stream:engine.screen,state:{screen:true}});for(const p of peers){tiles.push({key:p.uid+'-camera',uid:p.uid,kind:'camera',stream:p.streams.camera,state:p.state});if(p.state.screen)tiles.push({key:p.uid+'-screen',uid:p.uid,kind:'screen',stream:p.streams.screen,state:p.state});}
 if(outgoing&&c?.kind==='direct'&&!hasVideo)tiles.splice(0,tiles.length,{key:'ringing-'+other(c).uid,uid:other(c).uid,kind:'camera',stream:null,state:{camera:false,mic:false},ringing:true});const visibleTiles=tiles.filter(t=>t.kind==='screen'||t.state.camera||S.prefs.showNonVideo!==false);stage.classList.toggle('ios-has-remote',visibleTiles.some(t=>!t.self));
 const box=$('#call-tiles');if(!visibleTiles.some(t=>t.key===focusTile&&(t.kind==='screen'||t.state.camera)))focusTile=null;box.classList.toggle('participant-focused',!!focusTile);stage.classList.toggle('participant-focus',!!focusTile);box.style.setProperty('--tile-rows',Math.max(1,visibleTiles.length-1));box.style.setProperty('--participant-count',Math.max(1,visibleTiles.length));for(const old of [...box.children])if(!visibleTiles.some(t=>t.key===old.dataset.tile))old.remove();for(const t of visibleTiles){let tile=[...box.children].find(el=>el.dataset.tile===t.key);if(!tile){tile=document.createElement('div');tile.className='call-tile';tile.dataset.tile=t.key;tile.innerHTML=`<video autoplay playsinline muted></video><div class="tile-avatar">${avatar(user(t.uid),'call-avatar')}</div><div class="tile-label"><span></span><i></i></div><div class="tile-actions"><button type="button" class="icon-button" data-tile-fullscreen aria-label="Fullscreen this camera" title="Fullscreen this camera">${icon('maximize',17)}</button><button type="button" class="icon-button" data-tile-pip aria-label="Picture in Picture">${icon('minimize',17)}</button></div>`;tile.tabIndex=0;box.append(tile);tile.dataset.participant=t.uid;}tile.dataset.self=String(!!t.self);
 tile.onclick=event=>{if(event.target.closest('button')||!t.stream||(t.kind==='camera'&&!t.state.camera))return;focusTile=focusTile===t.key?null:t.key;updateCall();};tile.oncontextmenu=event=>{event.preventDefault();tileMenu(t,tile);};tile.ondblclick=event=>{if(!event.target.closest('button'))act(()=>tileFullscreen(tile));};tile.onkeydown=event=>{if(event.target===tile&&event.key==='Enter'){event.preventDefault();act(()=>tileFullscreen(tile));}};tile.querySelector('[data-tile-fullscreen]').onclick=()=>act(()=>tileFullscreen(tile));tile.querySelector('[data-tile-pip]').onclick=()=>act(()=>pictureInPicture(stage,tile));tile.querySelector('.tile-actions').hidden=!t.stream;
 tile.classList.toggle('ringing-tile',!!t.ringing);tile.classList.toggle('screen-tile',t.kind==='screen');tile.classList.toggle('video-enabled',!!t.stream&&(t.kind==='screen'||t.state.camera));tile.classList.toggle('focused',focusTile===t.key);tile.classList.toggle('dimmed',focusTile&&focusTile!==t.key);tile.classList.toggle('speaking',!!(engine.speaking.get(t.uid)&&t.state.mic));const video=tile.querySelector('video');if(video.srcObject!==t.stream)video.srcObject=t.stream||null;video.style.transform=t.self&&t.kind==='camera'&&S.prefs.mirror?'scaleX(-1)':'';if(t.stream&&video.paused)video.play().catch(()=>{});tile.querySelector('.tile-label span').textContent=user(t.uid).name+(t.kind==='screen'?' · Screen':t.self?' (You)':'');tile.querySelector('.tile-label i').innerHTML=t.kind==='camera'&&!t.state.mic?icon('micOff',14):'';
 }
 const audios=$('#remote-audios');for(const p of peers)for(const kind of ['mic','screenAudio']){const id=p.uid+'-'+kind;let audio=[...audios.children].find(el=>el.dataset.audio===id);if(!audio){audio=document.createElement('audio');audio.dataset.audio=id;audio.autoplay=true;audios.append(audio);}if(audio.srcObject!==p.streams[kind])audio.srcObject=p.streams[kind]||null;audio.muted=engine.deafened;setMediaBase(audio,S.prefs.volume/100*((S.prefs.userVolumes?.[p.uid]??100)/100),'chat');if(audio.setSinkId&&audio.sinkId!==S.prefs.output)audio.setSinkId(S.prefs.output).catch(()=>{});if(audio.srcObject&&audio.paused)audio.play().catch(()=>{});}for(const audio of [...audios.children])if(!peers.some(p=>audio.dataset.audio.startsWith(p.uid+'-')))audio.remove();
 updateDock();if($('#diagnostics-content'))renderDiagnostics();
}
document.addEventListener('vela-focus-call',event=>{focusTile=event.detail;updateCall();});
document.addEventListener('vela-popout-fullscreen',event=>{focusTile=event.detail.key;updateCall();setCallView($('#call-stage'),event.detail);});
async function tileFullscreen(tile){const key=tile?.dataset.tile;if(!key||!tile.querySelector('video')?.srcObject)return;focusTile=key;updateCall();const selected=[...$('#call-tiles').children].find(node=>node.dataset.tile===key);if(selected)await fullscreenCall(selected);}
function participantVolume(uid){const value=S.prefs.userVolumes?.[uid]??100,dialog=modal(user(uid).name+' Volume',`<label>USER VOLUME <output>${value}%</output><input type="range" min="0" max="200" value="${value}" aria-label="${e(user(uid).name)} volume"></label><p class="muted">This changes how loud this person is for you.</p>`),input=dialog.querySelector('input'),output=dialog.querySelector('output');input.oninput=()=>{S.prefs.userVolumes={...(S.prefs.userVolumes||{}),[uid]:Number(input.value)};output.textContent=input.value+'%';savePrefs();updateCall()};}
function tileMenu(t,tile){popup(tile,[{id:'fullscreen',icon:'maximize',label:'Fullscreen this camera',disabled:!t.stream,run:()=>act(()=>tileFullscreen(tile))},{id:'focus',icon:'maximize',label:focusTile===t.key?'Show All Participants':'Focus',run:()=>{focusTile=focusTile===t.key?null:t.key;updateCall();}},{id:'pip',icon:'minimize',label:'Picture in Picture',disabled:!t.stream||(!window.documentPictureInPicture&&!document.pictureInPictureEnabled),run:()=>pictureInPicture($('#call-stage'),tile)},...(t.self?[]:[{id:'volume',icon:'volume',label:'User Volume · '+(S.prefs.userVolumes?.[t.uid]??100)+'%',run:()=>participantVolume(t.uid)}]),...(t.self&&t.kind==='camera'?[{id:'mirror',icon:'refresh',label:S.prefs.mirror?'Disable Mirror':'Mirror Preview',run:()=>{S.prefs.mirror=!S.prefs.mirror;savePrefs();}}]:[])]);}
function shareDialog(){if(!engine?.info)return toast('Join a call first.');const dialog=modal(engine.screen?'Change Screen Share':'Share Your Screen',`<div class="share-illustration">${icon('share',60)}</div><p>Your browser will ask which tab, window, or screen to share.</p><label>STREAM QUALITY<select name="quality"><option value="auto">Source · Up to 4K / 60 FPS</option><option value="1080">1080p / 60 FPS</option><option value="720">720p / 30 FPS</option></select></label><label>OPTIMIZE FOR<select name="mode"><option value="motion">Smoother Video</option><option value="text">Sharper Text</option></select></label><label class="check-row"><input type="checkbox" name="audio" checked>Share audio when supported</label><p class="muted">Choose “Share tab audio” in Chrome’s picker for sound. Available quality depends on your display, device, and connection.</p><p class="form-error" role="alert"></p><footer><button class="primary" data-share>Go Live</button></footer>`);dialog.querySelector('[data-share]').onclick=async()=>{const b=dialog.querySelector('[data-share]');b.disabled=true;try{await engine.startShare({quality:dialog.querySelector('[name=quality]').value,mode:dialog.querySelector('[name=mode]').value,audio:dialog.querySelector('[name=audio]').checked});sound('stream_started');dialog.close();}catch(error){dialog.querySelector('.form-error').textContent=mediaError(error);b.disabled=false;}};}
function callMore(anchor){const compact=mobileMessages();popup(anchor,[
 ...(compact?[
  {id:'camera-picker',icon:'flipCamera',label:'Choose Camera',run:chooseCallCamera},
  {id:'mirror-self',label:'Mirror Self View',checked:!!S.prefs.mirror,run:()=>{S.prefs.mirror=!S.prefs.mirror;savePrefs();}},
  {id:'audio-input',icon:'mic',label:'Microphone Options',run:()=>deviceMenu(anchor,'input')},
  {id:'audio-output',icon:'volume',label:'Audio Output',run:()=>deviceMenu(anchor,'output')},
  ...(navigator.mediaDevices?.getDisplayMedia?[engine.screen?{id:'stop-share',icon:'stopShare',label:'Stop Sharing',run:async()=>{await engine.stopShare();sound('stream_ended')}}:{id:'start-share',icon:'share',label:'Share Your Screen',run:shareDialog}]:[]),
  {id:'screenshot',icon:'image',label:'Take a screenshot',run:()=>captureScreenshot({modal,upload:uploadFile,toast})},
  {id:'full',icon:'maximize',label:'Fullscreen',run:()=>fullscreenCall($('#call-stage'))},
  {id:'pip',icon:'minimize',label:'Picture in Picture',run:()=>pictureInPicture($('#call-stage'))},'-'
 ]:[]),
 ...(!compact?[{id:'call-area',label:callLayout==='expanded'?'Restore Call Area':'Expand Call Area',run:()=>{callLayout=callLayout==='expanded'?'grid':'expanded';updateCall();}}]:[]),
 {id:'grid-view',label:'Grid View',checked:!!S.prefs.gridView,run:()=>{S.prefs.gridView=!S.prefs.gridView;savePrefs();}},
 {id:'non-video',label:'Show Non-Video Participants',checked:S.prefs.showNonVideo!==false,run:()=>{S.prefs.showNonVideo=S.prefs.showNonVideo===false;savePrefs();}},
 '-',{id:'soundboard',icon:'volume',label:'Soundboard',run:soundboard},{id:'verify',icon:'shield',label:'Verify Call Encryption',run:verifyCall},{id:'settings',icon:'settings',label:'Voice & Video Settings',run:()=>settings('voice')},
 {id:'stats',icon:'wifi',label:'Connection Information',run:diagnostics},{id:'captures',icon:'camera',label:'Camera Photos & Replay Clips',run:connections.callCapture},
 ...(engine.screen?[{id:'share',icon:'share',label:'Change Screen Share',run:shareDialog}]:[])
 ]);}
function soundboard(){if(!engine?.info)return;const sounds=[['message1','Chime'],['camera_on','Camera'],['stream_started','Stream'],['user_join','Join']];const dialog=modal('Soundboard',`<p>Play an original Vela sound for everyone in this call.</p><div class="soundboard-grid">${sounds.map(([id,label])=>`<button class="secondary" data-soundboard="${id}">${e(label)}</button>`).join('')}</div>`);dialog.querySelectorAll('[data-soundboard]').forEach(button=>button.onclick=()=>{if(engine.playSound(button.dataset.soundboard)){sound(button.dataset.soundboard);toast('Played '+button.textContent+'.')}})}
async function verifyCall(){if(!engine?.info)return;const dialog=modal('Verify Call Encryption','<p>Calculating this call’s WebRTC verification codes…</p>');const codes=await engine.verificationCodes();if(!dialog.open)return;dialog.querySelector('.modal-content').innerHTML=codes.length?`<p>Compare each code with the same person through another trusted channel. Matching codes confirm that the encrypted peer connection was not replaced in transit.</p>${codes.map(({uid,code})=>`<div class="stats-card"><h3>${e(user(uid).name)}</h3><code>${e(code)}</code></div>`).join('')}`:'<p>A verification code appears after another participant connects.</p>'}
function diagnostics(){modal('Connection Information','<div id="diagnostics-content"></div>');renderDiagnostics();}
function renderDiagnostics(){const out=$('#diagnostics-content');if(!out)return;out.innerHTML=`<p>${engine.relayAvailable?'Relay fallback available':'Direct connections only · Relay not configured'}</p>${engine.stats.map(s=>`<div class="stats-card"><h3>${e(user(s.uid).name)}</h3><dl><dt>Connection</dt><dd>${e(s.state)}</dd><dt>Route</dt><dd>${s.relay?'Relayed':'Direct peer-to-peer'}</dd><dt>Round-trip time</dt><dd>${s.rtt||'—'} ms</dd><dt>Audio packet loss</dt><dd>${(s.loss*100).toFixed(1)}%</dd><dt>Available outgoing bitrate</dt><dd>${(s.outgoing/1000000).toFixed(1)} Mbps</dd></dl>${s.video.map(v=>`<p>${v.width||0} × ${v.height||0} · ${v.fps||0} FPS · ${e(v.quality||'Auto')}</p>`).join('')}</div>`).join('')||'<p class="muted">Join with another person to see connection statistics.</p>'}`;}
function mountOpeningPreferences(target,{account=false}={}){
 const mode=simpleChat()?'chat':'desktop';
 target.innerHTML=`<form class="opening-preferences" data-opening-controls>
  ${account?'':'<h2>Opening preferences</h2>'}
  ${openingControls(mode,autoFullscreenEnabled())}
  <div class="opening-pref-actions"><button class="opening-primary" type="submit">Save preferences</button>${account?'<button class="secondary" type="button" data-chat-account>Account settings</button>':''}</div>
  <p role="status"></p>
 </form>`;
 const form=target.querySelector('form');
 const fullscreenSwitch=form.elements.fullscreen,status=form.querySelector('[role="status"]');
 function leaveFullscreen(all=false){
  if(document.fullscreenElement&&(all||document.fullscreenElement===document.documentElement)){
   document.exitFullscreen().catch(()=>{});
  }
 }
 fullscreenSwitch.onchange=()=>{
  setAutoFullscreen(fullscreenSwitch.checked);
  if(!fullscreenSwitch.checked)leaveFullscreen();
  status.textContent=fullscreenSwitch.checked?'Automatic fullscreen is on.':'Automatic fullscreen is off.';
 };
 form.onsubmit=event=>{
  event.preventDefault();
  const next=form.elements.mode.value,fullscreen=fullscreenSwitch.checked;
  saveOpeningPreferences(next,fullscreen);
  if(!fullscreen||next==='chat')leaveFullscreen(next==='chat'&&next!==mode);
  if(mode===next){status.textContent='Preferences saved.';return;}
  target.closest('dialog')?.close();
  act(()=>switchOpeningMode(next));
 };
 form.querySelector('[data-chat-account]')?.addEventListener('click',()=>{
  target.closest('dialog')?.close();settings('account');
 });
}
function openOpeningPreferences(){
 const dialog=modal('Opening preferences','');
 mountOpeningPreferences(dialog.querySelector('.modal-content'),{account:true});
}
function settings(page=simpleChat()?'account':'desktop'){
 const existing=document.querySelector('dialog.desktop-settings');if(existing?.open){existing.hidden=false;drawSettings(page,existing);if(!simpleChat())document.dispatchEvent(new CustomEvent('vela-hub-register-window',{detail:{id:'settings',node:existing,dispose:()=>existing.close()}}));return existing;}
 const groups=[['Settings',[['desktop','Home','home'],['opening','Opening preferences','screen'],['voice','System','screen'],['appearance','Personalization','palette'],['features','Apps','library'],['account','Accounts','users'],['connections','Connections','wifi'],['notifications','Notifications','bell'],['accessibility','Accessibility','users'],['privacy','Privacy & security','shield'],['blocked','Blocked accounts','shield']]]];
 const dialog=modal('Settings',`<div class="settings-layout"><nav aria-label="Settings pages"><button class="settings-profile" data-edit-profile>${avatar(S.user)}<span><strong>${e(S.user.name)}</strong><small>Edit profile ${icon('edit',12)}</small></span></button><input class="settings-search" type="search" placeholder="Find a setting" aria-label="Search settings">${groups.map(([group,items])=>`<div class="settings-nav-group"><h3>${group}</h3>${items.map(([id,label,ico])=>`<button data-settings="${id}" aria-label="${label}" title="${label}">${icon(ico,20)}<span>${label}</span></button>`).join('')}</div>`).join('')}<hr><button class="danger" data-logout aria-label="Log out" title="Log out">${icon('logout',20)}<span>Log Out</span></button><small class="settings-version">Vela 2.0</small></nav><div class="settings-scroll"><section id="settings-page"></section></div></div>`,{wide:true,windowed:!simpleChat(),onclose:()=>{previewStop?.();previewStop=null;connectionSettingsStop?.();connectionSettingsStop=null;settingsEpoch++;}});
 dialog.classList.add('desktop-settings');if(!simpleChat())installSettingsWindow(dialog);dialog.querySelector('[data-edit-profile]').onclick=()=>profile(S.user.uid);dialog.querySelector('.settings-search').oninput=ev=>{for(const btn of dialog.querySelectorAll('[data-settings]'))btn.hidden=!(btn.textContent+' '+({appearance:'themes colors density wallpaper background',voice:'microphone speaker camera sound audio',desktop:'taskbar desktop',features:'messages chat features'}[btn.dataset.settings]||'')).toLowerCase().includes(ev.target.value.toLowerCase());};
 dialog.querySelectorAll('[data-settings]').forEach(btn=>btn.onclick=()=>{previewStop?.();previewStop=null;drawSettings(btn.dataset.settings,dialog);});dialog.querySelector('[data-logout]').onclick=()=>confirmAction('Log out?','You can sign back in with the same account.',async()=>{dialog.close();await engine?.leave();await api('/session',{method:'DELETE'});await forgetAccount(S.user.uid);await signOut(auth);});drawSettings(page,dialog);return dialog;
}
function chooseCallCamera(){
 const call=engine,callId=call?.info?.id;if(!callId)return;
 return openCameraPicker({modal,track:call.camera?.getVideoTracks()[0],onChoose:async choice=>{
  if(engine!==call||call.info?.id!==callId)throw Error('The call ended.');
  const track=await call.selectCamera(choice);
  if(!track||engine!==call||call.info?.id!==callId)return;
  localStorage.setItem('pixl.settings.'+S.user.uid,JSON.stringify(S.prefs));toast(choice.label+' active.');
 }});
}
async function deviceMenu(anchor,kind){
 closeMenu();const devices=await navigator.mediaDevices?.enumerateDevices().catch(()=>[])||[];menu=document.createElement('div');menu.className='popover-menu audio-device-menu';const menuEl=menu;
 const selector=(key,label,deviceKind)=>`<label>${label}<select name="${key}"><option value="">System Default</option>${devices.filter(d=>d.kind===deviceKind&&d.deviceId&&d.deviceId!=='default').map((d,i)=>`<option value="${e(d.deviceId)}" ${S.prefs[key]===d.deviceId?'selected':''}>${e(d.label||label+' '+(i+1))}</option>`).join('')}</select></label>`;
 menu.innerHTML=`${kind==='input'?selector('input','Input Device','audioinput')+`<label>Input Profile<select name="inputProfile"><option value="custom">Custom</option><option value="isolation">Voice Isolation</option><option value="studio">Studio</option></select></label><label>Input Volume <output>${S.prefs.inputVolume}%</output><input name="inputVolume" aria-label="Input Volume" type="range" min="0" max="200" value="${S.prefs.inputVolume}"></label>`:''}${selector('output','Output Device','audiooutput')}<label>Output Volume <output>${S.prefs.volume}%</output><input aria-label="Output Volume" name="volume" type="range" min="0" max="100" value="${S.prefs.volume}"></label><hr><button data-device-deafen>${icon('headphones')}<span>${engine?.deafened?'Undeafen':'Deafen'}</span></button><button data-device-settings>${icon('settings')}<span>Voice Settings</span></button>`;
 layers.append(menu);const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-332,r.left-30))+'px';menu.style.top=Math.max(8,r.top-menu.offsetHeight-12)+'px';if(menu.querySelector('[name=inputProfile]'))menu.querySelector('[name=inputProfile]').value=S.prefs.inputProfile;
 menu.oninput=ev=>{const el=ev.target;if(el.type==='range'){S.prefs[el.name]=Number(el.value);el.previousElementSibling.textContent=el.value+'%';savePrefs();engine?.setInputVolume?.(S.prefs.inputVolume);}};
 menu.onchange=async ev=>{const el=ev.target;if(!el.name||el.type==='range')return;S.prefs[el.name]=el.value;if(el.name==='inputProfile'){const raw=el.value==='studio';S.prefs.noise=!raw;S.prefs.echo=!raw;S.prefs.gain=!raw;}savePrefs();if(engine?.info&&['input','inputProfile'].includes(el.name))try{await engine.switchInput()}catch(err){toast(mediaError(err))}};
 menu.querySelector('[data-device-settings]').onclick=()=>{closeMenu();settings('voice')};menu.querySelector('[data-device-deafen]').onclick=()=>{if(engine?.info)engine.toggleDeafen();else toast('Join a call to deafen audio.');closeMenu()};
}
let previewStop,connectionSettingsStop,settingsEpoch=0;
async function drawSettings(page,dialog){const revision=++settingsEpoch;connectionSettingsStop?.();connectionSettingsStop=null;const target=dialog.querySelector('#settings-page');target.classList.remove('wallpaper-browser');target.onchange=null;target.ondragover=target.ondrop=null;const labels={desktop:'Desktop',wallpaper:'Desktop wallpaper',features:'Your app',connections:'Connections',account:'Account',voice:'Voice & Video',appearance:'Appearance',accessibility:'Accessibility',notifications:'Notifications',blocked:'Blocked Accounts',privacy:'Data & Privacy'};dialog.querySelector('header h2').textContent='Settings';dialog.dataset.settingsPage=page;dialog.querySelectorAll('[data-settings]').forEach(b=>b.classList.toggle('selected',b.dataset.settings===page||(page==='wallpaper'&&b.dataset.settings==='appearance')));
 if(page==='opening'){mountOpeningPreferences(target);return;}
 if(page==='desktop'){settingsHome(target,{user:S.user,open:page=>drawSettings(page,dialog),theme:S.prefs.theme,onTheme:theme=>{S.prefs.theme=theme;savePrefs()}});return;}
 if(page==='wallpaper'){mountWallpaperSettings(target,{owner:S.user.uid,toast});return;}
 if(page==='features'){mountFeatureSettings(target,S.user.uid);return;}
 if(page==='connections'){target.innerHTML='<p role="status">Loading connections…</p>';try{const stop=await renderConnections(target,{api,uid:S.user.uid,isCurrent:()=>revision===settingsEpoch&&dialog.open});if(revision===settingsEpoch&&dialog.open)connectionSettingsStop=stop;else stop?.();}catch(error){if(revision===settingsEpoch)target.innerHTML='<h2>Connections</h2><p role="alert">'+e(error.message)+'</p>';}return;}
 if(page==='privacy')target.innerHTML='<h2>Data & Privacy</h2><div class="settings-section"><h3>Messages and attachments</h3><p>Messages are visible to conversation members. Attachments require sign-in. Delete a message from its message menu.</p></div><div class="settings-section"><h3>Voice and video</h3><p>Calls use encrypted WebRTC media. Your camera, microphone, and screen are not recorded by this site.</p></div>';
 if(page==='account'){target.innerHTML=`<h2>Account Info</h2><div class="account-setting-row"><span>Display Name</span><strong>${e(S.user.name)}</strong><button class="secondary" data-edit-account>Edit</button></div><div class="account-setting-row"><span>Username</span><strong>${e(S.user.handle)}</strong><button class="secondary" data-edit-account>Edit</button></div><div class="settings-section"><h2>Sign-in</h2><p>Your existing username and password remain the same.</p></div>`;target.querySelectorAll('[data-edit-account]').forEach(btn=>btn.onclick=()=>profile(S.user.uid));}
 if(page==='voice'){target.innerHTML=`<h2>System <span class="win-breadcrumb-separator">›</span> Sound</h2><div class="device-grid"><label>Microphone<select name="input"><option value="">System Default</option></select></label><label>Speaker<select name="output"><option value="">System Default</option></select></label></div><div class="device-grid"><label>Microphone Volume <span>${S.prefs.inputVolume}%</span><input aria-label="Microphone Volume" type="range" name="inputVolume" min="0" max="200" value="${S.prefs.inputVolume}"></label><label>Speaker Volume <span id="volume-label">${S.prefs.volume}%</span><input type="range" name="volume" min="0" max="100" value="${S.prefs.volume}"></label></div><div class="mic-test"><button class="primary" id="mic-test">Mic Test</button><meter min="0" max="1" value="0" id="mic-meter"></meter></div><p class="muted">The test shows your input level. It does not broadcast or record audio.</p><div class="settings-section"><h3>Input Profile</h3><div class="input-profiles">${[["isolation","Voice Isolation","Reduce background noise"],["studio","Studio","Open mic without processing"],["custom","Custom","Choose your own settings"]].map(([id,title,desc])=>`<label class="profile-choice"><input type="radio" name="inputProfile" value="${id}" ${S.prefs.inputProfile===id?"checked":""}><span><strong>${title}</strong><small>${desc}</small></span></label>`).join("")}</div></div><div class="settings-section"><h3>Voice Processing</h3>${[['noise','Noise Suppression'],['echo','Echo Cancellation'],['gain','Automatic Gain Control']].map(([key,label])=>toggle(key,label,S.prefs[key])).join('')}</div><div class="settings-section"><h3>Camera</h3><label>CAMERA<select name="camera"><option value="">System Default</option></select></label><video id="camera-preview" muted autoplay playsinline></video><button class="secondary" id="preview-camera">Test Video</button>${toggle('mirror','Mirror Preview',S.prefs.mirror)}</div><p class="settings-feedback" role="status"></p>`;
   const processing=target.querySelector('[name=noise]')?.closest('.settings-section');processing?.insertAdjacentHTML('afterend',`<div class="settings-section"><h3>Input Mode</h3>${toggle('pushToTalk','Push to Talk · hold V',S.prefs.pushToTalk)}<p class="muted">Hold V while this tab is focused to transmit. Release it to mute.</p></div>`);const devices=await navigator.mediaDevices?.enumerateDevices().catch(()=>[])||[];for(const [name,kind]of [['input','audioinput'],['output','audiooutput'],['camera','videoinput']]){const select=target.querySelector('[name='+name+']');if(!select)return;devices.filter(d=>d.kind===kind&&d.deviceId&&d.deviceId!=='default').forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||`${kind==='videoinput'?'Camera':kind==='audioinput'?'Microphone':'Speaker'} ${i+1}`;select.append(o);});select.value=S.prefs[name];}
  target.querySelector('#preview-camera').onclick=()=>act(async()=>{previewStop?.();const stream=await navigator.mediaDevices.getUserMedia({video:{deviceId:S.prefs.camera?{exact:S.prefs.camera}:undefined},audio:false});target.querySelector('video').srcObject=stream;target.querySelector('video').style.transform=S.prefs.mirror?'scaleX(-1)':'';previewStop=()=>stream.getTracks().forEach(t=>t.stop());});
  target.querySelector('#mic-test').onclick=()=>act(async()=>{if(previewStop){previewStop();previewStop=null;target.querySelector('#mic-test').textContent='Mic Test';return;}const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:S.prefs.echo,noiseSuppression:S.prefs.noise},video:false});const context=new AudioContext(),source=context.createMediaStreamSource(stream),analyser=context.createAnalyser();source.connect(analyser);const data=new Uint8Array(analyser.fftSize);let frame;const tick=()=>{analyser.getByteTimeDomainData(data);const rms=Math.sqrt(data.reduce((sum,n)=>sum+((n-128)/128)**2,0)/data.length);const meter=target.querySelector('meter');if(meter)meter.value=Math.min(1,rms*5);frame=requestAnimationFrame(tick);};tick();target.querySelector('#mic-test').textContent='Stop Test';previewStop=()=>{cancelAnimationFrame(frame);stream.getTracks().forEach(t=>t.stop());source.disconnect();context.close();};});
 }
 if(page==='appearance'){mountPersonalization(target,{current:S.prefs.theme,onTheme:theme=>{S.prefs.theme=theme;savePrefs()},density:S.prefs.density,onDensity:density=>{S.prefs.density=density;savePrefs()},open:page=>drawSettings(page,dialog)});return;}
 if(page==='accessibility')target.innerHTML=`<h2>Accessibility</h2><label>CHAT TEXT SIZE<select name="textSize">${[12,14,15,16,18,20,24].map(n=>`<option value="${n}" ${S.prefs.textSize===n?'selected':''}>${n}px</option>`).join('')}</select></label>${toggle('reduced','Reduced Motion',S.prefs.reduced)}<div class="settings-section"><h3>Keyboard Shortcuts</h3><dl><dt>Find conversation</dt><dd>Ctrl / ⌘ + K</dd><dt>Send message</dt><dd>Enter</dd><dt>New line</dt><dd>Shift + Enter</dd><dt>Close dialog</dt><dd>Escape</dd><dt>Toggle microphone</dt><dd>Ctrl + Shift + M</dd></dl></div>`;
 if(page==='notifications')target.innerHTML=`<h2>Notifications</h2>${toggle('sounds','Message & Call Sounds',S.prefs.sounds)}<p>Uses original audio files. No generated audio.</p><button class="secondary" id="preview-sound">Preview Message Sound</button>`;
 if(page==='blocked')target.innerHTML=`<h2>Blocked Accounts</h2><p>Blocked people cannot send you messages or call you.</p>${S.blocks.map(b=>`<div class="blocked-row"><span><strong>${e(b.name||user(b.target).name)}</strong><small>@${e(b.handle||user(b.target).handle)}</small></span><button class="secondary" data-unblock="${e(b.target)}">Unblock</button></div>`).join('')||'<p class="muted">No blocked accounts.</p>'}`;
 if(['privacy','notifications'].includes(page)){const extra=document.createElement('button');extra.className='secondary';extra.textContent='Read receipts & browser notifications';extra.onclick=connections.options;target.append(extra)}if(page==='account'){const extra=document.createElement('button');extra.className='secondary';extra.textContent='Status, profile drawing, games & favorites';extra.onclick=()=>profileExtras.show(S.user.uid);target.append(extra)}
 target.querySelector('#preview-sound')?.addEventListener('click',()=>sound('message1'));target.querySelectorAll('[data-unblock]').forEach(b=>b.onclick=()=>act(async()=>{await setBlocked(b.dataset.unblock,false);drawSettings('blocked',dialog);}));
 target.onchange=async ev=>{const input=ev.target,key=input.name;if(!key)return;S.prefs[key]=input.type==='checkbox'?input.checked:['volume','textSize','inputVolume'].includes(key)?Number(input.value):input.value;if(key==='inputProfile'){const raw=input.value==='studio';S.prefs.noise=!raw;S.prefs.echo=!raw;S.prefs.gain=!raw;}savePrefs();if(key==='pushToTalk'&&engine?.info)engine.setPushToTalk(false);engine?.setInputVolume?.(S.prefs.inputVolume);try{if(engine?.info&&['input','inputProfile','noise','echo','gain'].includes(key))await engine.switchInput();if(engine?.camera&&key==='camera')await engine.enableCamera(true);if(target.querySelector('.settings-feedback'))target.querySelector('.settings-feedback').textContent='Settings updated.';}catch(error){toast(mediaError(error));}};target.querySelector('[name=volume]')?.addEventListener('input',ev=>{S.prefs.volume=Number(ev.target.value);target.querySelector('#volume-label').textContent=S.prefs.volume+'%';updateCall();});
}
function toggle(name,label,value){return `<label class="toggle-row"><span>${e(label)}</span><input type="checkbox" role="switch" name="${name}" ${value?'checked':''}><i></i></label>`;}
document.addEventListener('click',event=>{
 if(document.body.classList.contains('nav-open')&&event.target.closest('.workspace')&&!event.target.closest('[data-action=mobile-nav]')){document.body.classList.remove('nav-open');return;}
 const open=event.target.closest('[data-open]');if(open){act(()=>openChat(open.dataset.open));return;}
 const chat=event.target.closest('[data-chat]');if(chat){act(async()=>{const panel=chat.closest('.friends-panel');await chatWith(chat.dataset.chat);if(panel?.open)panel.close();});return;}
 const tab=event.target.closest('[data-tab]');if(tab){S.tab=tab.dataset.tab;S.view='friends';render();return;}
 const prof=event.target.closest('[data-profile]');if(prof){profiles.show(prof.dataset.profile,prof);return;}
 const fm=event.target.closest('[data-friend-menu]');if(fm){friendMenu(fm.dataset.friendMenu,fm);return;}
 const musicPin=event.target.closest('[data-live-pin]');if(musicPin){event.preventDefault();act(async()=>{musicPin.disabled=true;try{await updateMessage(musicPin.dataset.livePin,{pinned:musicPin.dataset.livePinned!=='true'});await musicDock.refresh(true);}finally{if(musicPin.isConnected)musicPin.disabled=false;}});return;}
 const musicJump=event.target.closest('[data-live-jump]');if(musicJump){event.preventDefault();act(async()=>{const data=await api('/message-context/'+encodeURIComponent(musicJump.dataset.liveJump));if(S.active!==data.conversation)await openChat(data.conversation);await hydrateFiles(data.messages);S.messages=data.messages;S.more=true;S.highlightMessage=data.target;renderMessages();document.querySelector('[data-message="'+CSS.escape(data.target)+'"]')?.scrollIntoView({block:'center'});});return;}
 const reaction=event.target.closest('[data-reaction]');if(reaction){act(()=>updateMessage(reaction.dataset.reaction,{emoji:reaction.dataset.emoji}));return;}
 const image=event.target.closest('[data-image]');if(image){modal('Image',`<img class="lightbox-image" src="${e(image.dataset.image)}" alt="Shared image" referrerpolicy="no-referrer">`,{wide:true});return;}
 const trigger=event.target.closest('[data-action]');if(!trigger)return;const [action,...rest]=trigger.dataset.action.split(':'),id=rest.join(':');if(action!=='mobile-nav')document.body.classList.remove('nav-open');
 if(action==='ios-call-compose'&&mobileMessages()){collapseCall(true);return;}
 act(async()=>{switch(action){
  case'auth-toggle':authMode=authMode==='login'?'signup':'login';authScreen();break;
  case'password-reset':{const value=$('#login-handle').value.trim();if(!value.includes('@'))return toast('This username account has no recovery email. Email accounts can request a reset by entering their email address.');await sendPasswordResetEmail(auth,value);toast('Password reset email sent.');break;}
  case'simple-search':quickSearch();break;
  case'simple-list':{
   const cid=S.active;
   if(uploading||S.upload){toast('Send or remove your attachment before leaving this conversation.');break;}
   if(mobileMessages()){stopDraftTyping();clearRemoteTyping();}invalidateUpload();S.active=null;S.view='friends';S.messages=[];S.more=false;S.reply=null;S.upload=null;S.query='';render();
   document.querySelector('[data-open="'+CSS.escape(cid||'')+'"]')?.focus();
   break;
  }
  case'opening-preferences':openOpeningPreferences();break;
  case'choose-theme':openThemes();break;
  case'reload':location.reload();break;
  case'profile-setup-signout':authMode='login';await signOut(auth);break;
  case'retry-upload':case'upload-manager':connections.queue.open();break;
  case'dismiss-upload-error':uploadFailure=null;renderUpload();break;
  case'app-dock':openAppDock(trigger,{uid:S.user.uid,open:id=>{if(id==='fortnite')shop.show();else if(id==='music'){S.view='music';render()}else settings('features')},settings:()=>settings('features')});break;
  case'add-friend':case'friends-panel':openFriendsPanel();break;
  case'window-close':hub.closeChat();updateCall();break;
  case'window-minimize':hub.minimizeChat();updateCall();break;
  case'window-maximize':document.body.classList.toggle('chat-expanded');for(const name of ['left','top','right','bottom','width','height','transform'])root.style.removeProperty(name);break;
  case'desktop-home':hub.home();updateCall();break;
  case'capture-call':connections.callCapture();break;
  case'screenshot':await captureScreenshot({modal,upload:uploadFile,toast});break;
  case'friends':S.view='friends';S.tab='online';render();break;
  case'back-chat':S.view=S.active?'chat':'friends';render();break;
  case'requests':S.view='requests';render();break;
  case'shop':shop.show();break;
  case'chat-tools-toggle':{const tools=document.querySelector('.chat-tools');tools.classList.toggle('collapsed');localStorage.setItem('vela.chat-tools.closed',tools.classList.contains('collapsed')?'1':'0');trigger.setAttribute('aria-expanded',String(!tools.classList.contains('collapsed')));break;}
  case'shared-media':await connections.gallery();break;

  case'music':await hub?.open('music');break;
  case'bookmarks':S.view='bookmarks';render();break;
  case'new-group':newGroup();break;
  case'quick-search':quickSearch();break;
  case'self-profile':openAccountPopover();break;
  case'settings':settings();break;

  case'voice-settings':settings('voice');break;
  case'accept':case'decline':case'cancel':{
   if(trigger.disabled)break;
   const status=trigger.closest('.friends-panel')?.querySelector('[data-request-result]');
   trigger.disabled=true;
   if(status)status.textContent='';
   try{await api('/friends/'+encodeURIComponent(id),{method:'PATCH',body:{action}});await refresh();}
   catch(error){if(!status)throw error;status.textContent=error.message;}
   finally{trigger.disabled=false;}
   break;
  }
  case'music-share':await hub?.open('music');break;
  case'attach':openShareDock(trigger,{enabled:id=>featureEnabled(S.user.uid,id),file:()=>{$('#file-input').accept='';$('#file-input').value='';$('#file-input').click()},video:()=>{$('#file-input').accept='video/*';$('#file-input').value='';$('#file-input').click()},music:()=>musicSharing.open(),photo:takeChatPhoto,screenshot:()=>captureScreenshot({modal,upload:uploadFile,toast}),gif:()=>emojiPicker(trigger,'gif'),sticker:()=>emojiPicker(trigger,'sticker'),voice:()=>connections.voiceNote(),draw:()=>creative.open('draw'),schedule:scheduleMessage});break;
  case'take-photo':await takeChatPhoto();break;
  case'schedule-message':scheduleMessage();break;
  case'scheduled-messages':await scheduledMessages();break;
  case'emoji':await emojiPicker(trigger);break;case'gif':await emojiPicker(trigger,'gif');break;case'sticker':await emojiPicker(trigger,'sticker');break;
  case'remove-upload':invalidateUpload();S.upload=null;renderUpload();break;
  case'cancel-reply':S.reply=null;renderReply();break;
  case'older':await loadMessages(true);break;
  case'slash-menu':popup(trigger,COMMANDS.filter(c=>!c.admin||S.user.site_admin).map(c=>({id:c.name,label:'/'+c.name+' — '+c.description,run:()=>{if(c.name==='rewrites')return openRewriteRules({api,modal,toast});const input=$('#composer');input.value='/'+c.name+' ';input.focus();input.dispatchEvent(new Event('input',{bubbles:true}));}})));break;
  case'retry':{const m=S.outbox.find(x=>x.id===id);if(m){m.failed=false;m.pending=true;m.retryAt=0;m.attempts=0;persistOutbox();renderMessages();await flushOutbox();}break;}
  case'react':reactions(id,trigger);break;
  case'reply':S.reply=S.messages.find(x=>x.id===id);renderReply();$('#composer').focus();break;
  case'edit':editMessage(S.messages.find(x=>x.id===id));break;
  case'copy':await copyMessage(S.messages.find(x=>x.id===id));break;
  case'forward':forwardMessage(S.messages.find(x=>x.id===id));break;
  case'message-menu':messageMenu(id,trigger);break;
  case'pins':await pins();break;
  case'members':{const c=active();modal('Conversation Members',c.members.map(p=>`<div class="search-result">${avatar(p)}<span><strong>${e(p.name)}</strong><small>@${e(p.handle)}</small></span></div>`).join(''));break;}
  case'conversation-more':{const c=active();popup(trigger,[...(mobileMessages()?[{id:'timestamps',icon:'schedule',label:$('#main-content')?.classList.contains('ios-show-times')?'Hide message times':'Show message times',run:()=>$('#main-content')?.classList.toggle('ios-show-times')}]:[]),...(!simpleChat()&&isAppInstalled(S.user.uid,'fortnite')?[{id:'fortnite',icon:'shop',label:'Fortnite',run:()=>shop.show()}]:[]),...(!simpleChat()&&isAppInstalled(S.user.uid,'music')?[{id:'music',icon:'music',label:'Music',run:()=>hub.open('music')}]:[]),{id:'settings',icon:'settings',label:'Settings',run:()=>settings()},'-',{id:'background',icon:'image',label:'Chat background',run:()=>chooseChatBackground({owner:S.user.uid,cid:S.active,modal,toast})},{id:'gallery',icon:'image',label:'Shared media',run:()=>connections.gallery()},{id:'pins',icon:'pin',label:'Pinned Messages',run:()=>document.querySelector('[data-action=pins]')?.click()},...(c.kind==='group'?[{id:'manage',icon:'users',label:'Manage group',run:()=>connections.manageGroup()}]:[]),{id:'profile',icon:'users',label:'View profile',run:()=>profiles.show(other(c).uid)},...(c.kind==='group'?[{id:'leave',icon:'logout',label:'Leave Group',danger:true,run:()=>confirmAction('Leave group?','You will no longer receive messages from this group.',async()=>{await api('/conversations/'+encodeURIComponent(c.id)+'/leave',{method:'POST'});S.active=null;S.view='friends';await refresh();render();})}]:[{id:'block',icon:'shield',label:c.blocked?'Unblock Account':'Block Account',danger:!c.blocked,run:()=>setBlocked(other(c).uid,!c.blocked)}])]);break;}
  case'voice-call':await startCall('voice');break;
  case'video-call':await startCall('video');break;
  case'accept-call':await acceptCall();break;
  case'decline-call':if(S.incoming){sessionStorage.setItem('pixl.dismiss.'+S.incoming.id,'1');hideIncoming();}break;
  case'join-existing-call':{const c=active();if(!c?.call)return;sessionStorage.setItem('pixl.dismiss.'+c.call.id,'1');hideIncoming();await engine.join(c.call,c.members);await refresh();break;}
  case'leave-call':await engine.leave();sound('disconnect');await refresh();break;
  case'ios-minimize-call':collapseCall();break;
  case'latest-message':queuedLatest=true;renderMessages();goLatest($('#message-scroll'));break;
  case'go-call':hub?.open('chat');if(engine.info){if(mobileMessages()){mobileCallCollapsed=false;document.activeElement?.blur();}await openChat(engine.info.conversation);if(mobileMessages())$('#ios-call-header button')?.focus({preventScroll:true});}break;
  case'mute':S.prefs.muted=!S.prefs.muted;if(engine?.info){engine.muted=!S.prefs.muted;engine.toggleMute();}savePrefs();sound(S.prefs.muted?'mute':'unmute');break;
  case'deafen':if(engine?.info){engine.toggleDeafen();S.prefs.muted=engine.muted;savePrefs();sound(engine.deafened?'deafen':'undeafen');}else toast('Join a call to deafen audio.');break;
  case'camera':await engine.enableCamera();sound(engine.camera?'camera_on':'camera_off');break;
  case'choose-camera':await chooseCallCamera();break;
  case'share':shareDialog();break;
  case'stop-share':await engine.stopShare();sound('stream_ended');break;
  case'call-pip':await pictureInPicture($('#call-stage'));break;
  case'call-fullscreen':{if(!focusTile&&!document.fullscreenElement){const main=$('#call-tiles .screen-tile.video-enabled[data-self="false"],#call-tiles .call-tile.video-enabled[data-self="false"],#call-tiles .screen-tile.video-enabled,#call-tiles .call-tile.video-enabled');if(main)focusTile=main.dataset.tile;}updateCall();await fullscreenCall($('#call-stage'));break;}
  case'expand-call':callLayout=callLayout==='expanded'?'grid':'expanded';updateCall();break;
  case'call-more':callMore(trigger);break;
  case'audio-menu':case'input-options':await deviceMenu(trigger,'input');break;case'output-options':await deviceMenu(trigger,'output');break;
  case'camera-menu':popup(trigger,[{id:'choose',icon:'camera',label:'Choose Camera',run:chooseCallCamera},{id:'settings',icon:'camera',label:'Camera Settings',run:()=>settings('voice')},{id:'mirror',icon:'refresh',label:S.prefs.mirror?'Disable Mirror':'Mirror Preview',run:()=>{S.prefs.mirror=!S.prefs.mirror;savePrefs();}}]);break;
  case'mobile-nav':document.body.classList.toggle('nav-open');syncNavigation();break;
  case'inbox':modal('Inbox',S.conversations.some(c=>c.unread)?S.conversations.filter(c=>c.unread).map(c=>`<button class="search-result" data-open="${e(c.id)}">${icon('chat')}<span>${e(title(c))}</span><b class="badge">${c.unread}</b></button>`).join(''):empty('inbox','You’re all caught up','No unread messages.'));break;
  case'help':modal('Help',`<h3>Messages and calls</h3><p>Add a friend by username, open their conversation, and use the phone or camera buttons to call.</p><h3>Screen sharing</h3><p>Join a call, choose Share Your Screen, pick quality, and select a surface in your browser. Share tab audio for sound.</p><h3>Keyboard</h3><p>Ctrl/⌘ + K finds conversations. Enter sends. Shift + Enter adds a line. Escape closes dialogs.</p>`);break;
 }});
});
async function sendFilmToConversation(item,cid){const id=crypto.randomUUID(),text='[[vela-film:'+encodeURIComponent(JSON.stringify(item))+']]';await api('/conversations/'+encodeURIComponent(cid)+'/messages',{method:'POST',body:{id,text}});toast('Sent '+(item.title||'film')+'.');if(cid===S.active)await loadMessages();}
document.addEventListener('vela-share-film',event=>act(async()=>{const item=event.detail;if(!item)return;const current=active();if(current&&S.view==='chat')return sendFilmToConversation(item,current.id);const dialog=modal('Send film to a friend',`<p>Choose a conversation.</p><div class="member-picker">${S.conversations.map(c=>`<button class="search-result" data-film-destination="${e(c.id)}">${c.kind==='group'?icon('users'):avatar(other(c))}<span>${e(title(c))}</span></button>`).join('')||'<p class="muted">Start a conversation first.</p>'}</div>`);dialog.querySelectorAll('[data-film-destination]').forEach(button=>button.onclick=()=>act(async()=>{await sendFilmToConversation(item,button.dataset.filmDestination);dialog.close();}));}));
document.addEventListener('contextmenu',event=>{const message=event.target.closest('[data-message]');if(message){event.preventDefault();messageMenu(message.dataset.message,event.target);}});
document.addEventListener('keydown',ev=>{if(ev.ctrlKey&&ev.shiftKey&&ev.key.toLowerCase()==='m'){ev.preventDefault();document.querySelector('[data-action=mute]')?.click();}});
document.addEventListener('keydown',ev=>{if(ev.repeat||ev.key.toLowerCase()!=='v'||!S.prefs.pushToTalk||document.activeElement?.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))return;ev.preventDefault();engine?.setPushToTalk(true)});document.addEventListener('keyup',ev=>{if(ev.key.toLowerCase()==='v'&&S.prefs.pushToTalk)engine?.setPushToTalk(false)});window.addEventListener('blur',()=>{if(S.prefs.pushToTalk)engine?.setPushToTalk(false)});
window.addEventListener('online',()=>{if(root.dataset.startupFailed){location.reload();return;}if(!S.user)return;connectLive();flushOutbox();refresh().catch(()=>{});});window.addEventListener('offline',connectionStatus);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.user){flushOutbox();refresh().catch(()=>{});if(!live||live.readyState>1)connectLive();if(S.active){loadMessages().catch(()=>{});api('/conversations/'+encodeURIComponent(S.active)+'/read',{method:'POST'}).catch(()=>{});}}});
window.addEventListener('pagehide',()=>{live?.close();engine?.leave({keepalive:true}).catch(()=>{});});
let observedAuthUid;
if(!phoneUI())installDesktopAutoFullscreen();
const selectedOpeningMode=(phoneUI()?Promise.resolve('chat'):chooseOpeningMode()).then(applyOpeningMode);
onAuthStateChanged(auth,async firebaseUser=>{const nextUid=firebaseUser?.uid||null;if(observedAuthUid===nextUid)return;observedAuthUid=nextUid;await selectedOpeningMode;if(observedAuthUid!==nextUid)return;shop.unmount();S.session++;musicSharing.reset();listeningTracker.reset();creative.resetSession();if(firebaseUser){root.querySelector('#auth-form')?.setAttribute('aria-busy','true');const signup=pendingSignup;
 pendingSignup=undefined;
 await startup(firebaseUser,signup?.email===firebaseUser.email?{name:signup.name,handle:signup.handle}:undefined);
 }else{musicDock.reset();musicRecoveryOwner='';musicRecovery=null;liveMusicLatestTrack=null;stopLiveMusicWidgets();invalidateUpload();S.upload=null;disposeCallResizer?.();disposeCallResizer=null;engine?.leave();closeMenu();clearInterval(refreshTimer);++liveGeneration;liveFailures=0;clearTimeout(liveRetry);outboxPump.reset();S.user=null;callEvents.clear();messageCache.clear();messageRequests.clear();live?.close();live=null;S.conversations=[];S.friends=[];S.active=null;S.view='friends';S.messages=[];S.more=false;S.query='';S.reply=null;root.classList.remove('simple-workspace-open');unmountDesktopHub();layers.innerHTML='';if(auth.currentUser)return;finishBoot();authScreen();showOpeningTheme();}});
// Runtime is intentionally small and useful for local end-to-end verification.
if(import.meta.env.DEV)window.__pixl={get state(){return S},get call(){return engine},api};

if(!import.meta.env.DEV)registerPWA({busy:()=>uploading||!!engine?.info,toast});

document.addEventListener('error',event=>{const image=event.target;if(image instanceof HTMLImageElement&&image.classList.contains('emoji'))image.replaceWith(document.createTextNode(image.alt));},true);

document.addEventListener('input',event=>{if(!event.target.matches('[data-bot-filter]'))return;const card=event.target.closest('[data-bot-library]'),words=event.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean);let count=0;for(const video of card.querySelectorAll('[data-bot-search]')){video.hidden=!words.every(word=>video.dataset.botSearch.includes(word));if(!video.hidden)count++;}card.querySelector('.bot-no-results').hidden=count>0;});

applyTheme(localStorage.getItem('vela.theme'));

const profileExtras=createProfileExtras({api,modal,toast,self:()=>S.user});
const connections=createConnections({saveAttachment:saveAttachmentToDesktop,S,api,invalidateMessageRequests:cid=>messageRequests.set(cid,(messageRequests.get(cid)||0)+1),onReady:()=>{if(!simpleChat())return render();if(!S.user)return;renderSidebar();connections.enhance();},modal,toast,isUploading:()=>uploading,render,renderMessages,renderUpload,openChat,user,title,active,popup,updateMessage,getEngine:()=>engine,hydrateFiles,attachment,settings,messageMenu,refresh,connectLive,profileExtras:uid=>profileExtras.show(uid),retry:async()=>{for(const m of S.outbox)m.failed=false;await flushOutbox()},sendFile:async(file,cid)=>{const uid=S.user.uid,{upload}=await connections.queue.add(file,cid);if(S.user?.uid!==uid)throw Error('Your account changed.');const message={id:crypto.randomUUID(),conversation:cid,sender:uid,text:'',upload:upload.id,attachment:upload,created:Date.now(),pending:true};S.outbox.push(message);persistOutbox();renderMessages();await flushOutbox()}});

window.addEventListener('vela-profile-extras',ev=>act(()=>profileExtras.show(ev.detail)));

window.addEventListener('vela-open-connections',()=>settings('connections'));

const shop=createShop({S,api,modal,title,toast,render,send:async(cid,text,owner)=>{
 if(S.user?.uid!==owner||!S.conversations.some(c=>c.id===cid))throw Error('This conversation is no longer available.');
 const message={id:crypto.randomUUID(),conversation:cid,sender:owner,text,created:Date.now(),pending:true};S.outbox.push(message);persistOutbox();if(S.active===cid&&S.view==='chat')renderMessages();await flushOutbox();return S.outbox.some(m=>m.id===message.id);
}});
const social=createSocial({sharing:false,S,api,modal,toast,title,user,openChat,chatWith,send:async(cid,text,owner)=>{
 if(S.user?.uid!==owner)throw Error('Your account changed. Reopen Share Post.');
 const message={id:crypto.randomUUID(),conversation:cid,sender:owner,text,created:Date.now(),pending:true};
 S.outbox.push(message);persistOutbox();if(S.active===cid)renderMessages();await flushOutbox();
 toast(S.outbox.some(m=>m.id===message.id)?'Post queued. It will retry when your connection returns.':'Post sent.');
}});

async function sendSongToConversation(song,cid,owner){
 if(S.user?.uid!==owner||!S.conversations.some(c=>c.id===cid))throw Error('Choose an available conversation.');
 const message={id:crypto.randomUUID(),conversation:cid,sender:owner,text:createSongMessage(song),created:Date.now(),pending:true};
 S.outbox.push(message);persistOutbox();if(S.active===cid&&S.view==='chat')renderMessages();
 const scroll=$('#message-scroll');if(scroll)scroll.scrollTop=scroll.scrollHeight;
 await flushOutbox();
}
const listeningTracker=createListeningTracker({api,self:()=>S.user?.uid});
configureMusicPresence({api,self:()=>S.user?.uid,tracker:listeningTracker,toast,publishLocal:music=>{if(S.user?.uid)refreshOwnLiveMusic(S.user.uid,music)}});
window.addEventListener('vela-listening-updated',()=>paintChatListening({avatar,toast}));
const musicSharing=createMusicSharing({modal,toast,self:()=>S.user?.uid,conversation:()=>S.view==='chat'?S.active:null,sendLive:track=>window.velaMusic.sendLive(track),send:sendSongToConversation});
const musicPage=createMusicPage({api,self:()=>S.user?.uid,destinations:()=>S.conversations.map(c=>({id:c.id,name:title(c)})),activeConversation:()=>S.active,send:sendSongToConversation,toast,tracker:listeningTracker});

window.addEventListener('vela-status-updated',()=>act(refresh));

window.addEventListener('vela-ui-error',event=>toast(event.detail));

window.addEventListener('vela-features-changed',()=>{if(S.user)renderSidebar()});

document.addEventListener('contextmenu',event=>{if(event.target.closest('[data-action=window-maximize]')){event.preventDefault();act(async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()})}});

async function saveAttachmentToDesktop(message){
 const owner=S.user.uid,files=message.attachment?.kind==='files'?message.attachment.files:[message.attachment];if(!files[0])throw Error('This message has no file to save.');
 const folders=(await listDesktopFiles(owner)).filter(file=>file.type==='folder'&&!file.deleted),panel=modal('Save to Files',`<p>Keep this attachment in your VELA desktop.</p><label>Folder<select data-save-folder><option value="root">My files</option>${folders.map(folder=>`<option value="${e(folder.id)}">${e(folder.name)}</option>`).join('')}</select></label><div class="files-to-save">${files.map((file,i)=>`<label><input type="checkbox" data-save-file="${i}" checked><span>${e(file.name||'Attachment')}</span><small>${bytes(file.size||0)}</small></label>`).join('')}</div><p role="status"></p><button class="primary wide" data-save-desktop-file>Save to Files</button>`);
 panel.querySelector('[data-save-desktop-file]').onclick=async event=>{const button=event.currentTarget;button.disabled=true;const status=panel.querySelector('[role=status]');try{const chosen=[...panel.querySelectorAll('[data-save-file]:checked')].map(x=>files[Number(x.dataset.saveFile)]);if(!chosen.length)throw Error('Choose a file to save.');await hydrateFiles([{attachment:message.attachment}]);const nativeFiles=chosen.filter(file=>file.id&&!file.kind);if(nativeFiles.length){const {links}=await api('/file-links',{method:'POST',body:{ids:nativeFiles.map(file=>file.id)}});for(const file of nativeFiles){const link=links[file.id];if(!link)throw Error('This attachment is no longer available.');const signed=new URL(link);file.url=apiURL('/files/'+encodeURIComponent(file.id))+signed.search;}}for(const file of chosen){if(S.user?.uid!==owner)throw Error('Your account changed.');if(!file.url)throw Error('This attachment is no longer available.');status.textContent='Saving '+(file.name||'attachment')+'…';const response=await fetch(file.url);if(!response.ok)throw Error('This attachment could not be read.');const blob=await response.blob();await putDesktopFile({owner,blob:blob.type?blob:new Blob([blob],{type:file.type||'application/octet-stream'}),name:file.name||'Attachment',folder:panel.querySelector('select').value,source:{conversation:message.conversation||S.active,sender:user(message.sender).name,sent:message.created,message:message.id}});}panel.close();toast('Saved to your VELA Files.');}catch(error){status.textContent=error.message;button.disabled=false;}};
}

import './chat-desktop.css';

window.addEventListener('vela-apps-changed',()=>{if(!S.user)return;const tools=document.querySelector('.chat-tools-items');if(!tools)return;for(const [action,id]of [['shop','fortnite'],['music','music']]){const existing=tools.querySelector('[data-action='+action+']');if(existing&&!isAppInstalled(S.user.uid,id))existing.remove();else if(!existing&&isAppInstalled(S.user.uid,id)&&featureEnabled(S.user.uid,id)){const button=document.createElement('button');button.type='button';button.dataset.action=action;button.innerHTML=icon(action,19)+'<span>'+({shop:'Fortnite',music:'Music'})[action]+'</span>';tools.prepend(button);}}});
import './desktop-v3.css';

import './desktop-audio.css';

window.addEventListener('vela-desktop-lock',()=>{if(!S.user||!hub)return;document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());enterDesktop({user:S.user,forceLock:true,onDone:()=>hub.home()}).catch(error=>toast(error.message));});

window.addEventListener('vela-windows-changed',()=>{if(chatRenderPending&&!document.body.classList.contains('chat-app-hidden'))renderMessages()});

installChatFullscreen();
installChatVideoViewer({refreshSource:async(id,signal)=>(await api('/file-links',{method:'POST',body:{ids:[id]},signal})).links[id]});

import './desktop-performance.css';
import './desktop-experience.css';
import './simple-chat.css';

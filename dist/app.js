const $=id=>document.getElementById(id);
const form=$('config');
const presets={
  Classic:['#f49fbb','#f7d4aa','#fff2db','Berries',2],
  Vintage:['#a882cf','#f3c5d7','#fff1eb','Berries',2],
  Bento:['#96ceb5','#f5d6a6','#fff6dd','Sprinkles',1],
  Chocolate:['#66374b','#924e40','#e8b586','Chocolate',2],
  Strawberry:['#f36789','#ffd0b0','#fff8e9','Berries',2],
  Princess:['#f6abdb','#efd0ed','#fff4fa','Sprinkles',3],
  Minimalist:['#f3ece0','#ddae84','#ffffff','None',1],
  Fantasy:['#9271e3','#fbaac3','#aaf1df','Sprinkles',3],
};
for(const preset of Object.keys(presets))form.elements.preset.add(new Option(preset,preset));
const defaults=Object.fromEntries(new FormData(form));
let config=defaults, view, lit=0, timer, micCleanup, pendingCut=false, record, playbackUrl;
let audio, master, mix, musicTimer;
const mobileShare=$('native-share');
mobileShare.hidden=!navigator.share;
let step=0, pickedAudio, audioId='', uploadedFile, filePreviewUrl, filePlayer, fileSource;
const audioLimit=15*1024*1024;
function actionLabel(id, label){$(id).querySelector('span').textContent=label;}
function goToStep(index){
  step=index;
  document.querySelectorAll('[data-panel]').forEach(panel=>{panel.hidden=Number(panel.dataset.panel)!==step;});
  document.querySelectorAll('[data-step]').forEach(button=>{
    if(Number(button.dataset.step)===step)button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
  });
  $('previous-step').hidden=step===0;
  $('next-step').hidden=step===3;
  if(document.body.classList.contains('editing'))window.scrollTo({top:0,behavior:'instant'});
}
document.querySelectorAll('[data-step]').forEach(button=>{button.onclick=()=>goToStep(Number(button.dataset.step));});
$('next-step').onclick=()=>goToStep(step+1);
$('previous-step').onclick=()=>goToStep(step-1);
goToStep(0);
function refreshMusicFields(){
  const source=form.elements.music.value;
  $('music-url-field').hidden=!['Spotify','YouTube'].includes(source);
  $('music-url-label').textContent=source+' link';
  $('music-file-field').hidden=source!=='Audio file';
}
refreshMusicFields();
$('music-file').onchange=()=>{
  const file=$('music-file').files[0];
  pickedAudio=undefined;
  audioId='';
  if(!file){$('music-file-status').textContent='Choose an audio file up to 15 MB.';return;}
  if(file.size>audioLimit||!file.size||!file.type.startsWith('audio/')){
    $('music-file').value='';
    $('music-file-status').textContent='Choose a supported audio file up to 15 MB.';
    return;
  }
  pickedAudio=file;
  $('music-file-status').textContent=file.name+' is ready to use.';
};
function musicEmbed(source,value){
  try{
    const url=new URL(value);
    if(url.protocol!=='https:')return;
    if(source==='Spotify'&&url.hostname==='open.spotify.com'){
      const path=url.pathname.replace(/^\/intl-[a-z-]+\//i,'/').replace(/^\/embed\//,'/');
      if(/^\/(track|album|playlist)\/[A-Za-z0-9]{22}\/?$/.test(path))return 'https://open.spotify.com/embed'+path;
    }
    if(source==='YouTube'){
      let id;
      if(url.hostname==='youtu.be')id=url.pathname.split('/')[1];
      if(['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)){
        id=url.searchParams.get('v')||url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)\/?$/)?.[1];
      }
      if(id&&/^[A-Za-z0-9_-]{11}$/.test(id))return 'https://www.youtube.com/embed/'+id+'?playsinline=1';
    }
  }catch{}
}
function readStudio(){
  const invalid=[...form.elements].find(field=>field.willValidate&&!field.closest('label[hidden]')&&!field.validity.valid);
  if(invalid){goToStep(Number(invalid.closest('[data-panel]').dataset.panel));invalid.reportValidity();return;}
  const next=normalize(Object.fromEntries(new FormData(form)));
  if(['Spotify','YouTube'].includes(next.music)&&!musicEmbed(next.music,next.musicUrl)){
    goToStep(3);
    status('Enter a valid '+next.music+' link.');
    form.elements.musicUrl.focus();
    return;
  }
  if(next.music==='Audio file'&&!pickedAudio&&!audioId){
    goToStep(3);
    status('Choose an audio file.');
    return;
  }
  if(next.music==='Audio file'&&audioId)next.audioId=audioId;
  if(!['Spotify','YouTube'].includes(next.music))next.musicUrl='';
  return next;
}
async function uploadAudio(file){
  if(uploadedFile===file&&audioId)return audioId;
  $('music-file-status').textContent='Uploading '+file.name+'…';
  const response=await fetch('/api/audio',{method:'POST',headers:{'Content-Type':file.type},body:file});
  if(!response.ok)throw Error('Audio upload failed');
  const data=await response.json();
  if(!/^[a-f0-9]{32}$/.test(data.id))throw Error('Invalid upload response');
  uploadedFile=file;
  audioId=data.id;
  if(pickedAudio===file)$('music-file-status').textContent=file.name+' is ready to share.';
  return data.id;
}
function status(message){
  $('status').textContent=message;
  clearTimeout(timer);
  if(message)timer=setTimeout(()=>$('status').textContent='',6000);
}
function normalize(fields) {
  const result={...defaults};
  for(const [key,value] of Object.entries(fields)){
    const element=form.elements.namedItem(key);
    if(!Object.hasOwn(defaults,key)||typeof value!=='string')continue;
    if(element instanceof HTMLSelectElement){
      if([...element.options].some(o=>o.value===value))result[key]=value;
    }else if(element.type==='color'){
      if(/^#[a-f\d]{6}$/i.test(value))result[key]=value;
    }else if(element.type==='number'){
      if(value&&Number.isFinite(Number(value)))result[key]=String(Math.min(Number(element.max),Math.max(Number(element.min),Math.round(Number(value)))));
    }else result[key]=value.slice(0,element.maxLength);
  }
  return result;
}
function render(reset=false){
  const stage=$('viewport').closest('.stage');
  stage.dataset.theme=config.theme;
  lit=Number(config.candles);
  document.getElementById('slice-controls').hidden=true;
  view?.rebuild(config);
  if(reset)view?.reset();
  $('blow').disabled=false;
  $('mic').disabled=!navigator.mediaDevices?.getUserMedia;
  $('cut').disabled=!view;
  pendingCut=false;
  actionLabel('cut','Cut cake');
  $('cut').setAttribute('aria-pressed','false');
  actionLabel('mic','Blow candles');
  $('mic').setAttribute('aria-pressed','false');
  $('mic').disabled=false;
}
let lastGift;
function buildFallbackLink(gift){
  const link=new URL('/',location.origin);
  const changes=Object.fromEntries(Object.entries(gift).filter(([key,value])=>defaults[key]!==value));
  const bytes=new TextEncoder().encode(JSON.stringify(changes));
  link.hash='birthday='+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return link.href;
}
function readLink(){
  const stored=$('shared-gift');
  if(!stored&&!location.hash.startsWith('#birthday='))return null;
  try{
    let data;
    if(stored)data=JSON.parse(stored.textContent);
    else{
      const payload=location.hash.slice(10);
      if(payload.length>5000)throw Error('Invalid link');
      const raw=atob(payload.replaceAll('-','+').replaceAll('_','/'));
      data=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,char=>char.charCodeAt(0))));
    }
    if(![1,2].includes(data?.v))throw Error('Invalid link');
    const decoded=normalize(data);
    if(decoded.music==='Audio file'&&/^[a-f0-9]{32}$/.test(data.audioId||''))decoded.audioId=data.audioId;
    return decoded;
  }catch{status('This birthday link could not be opened.');return null;}
}
async function prepareGiftLink(gift){
  const body=JSON.stringify(gift);
  if(lastGift?.body===body)return lastGift;
  try{
    const response=await fetch('/api/birthday',{
      method:'POST',headers:{'Content-Type':'application/json'},body,
      signal:AbortSignal.timeout(7000),
    });
    if(response.ok){
      const {url}=await response.json();
      const link=new URL(url);
      if(!['https:','http:'].includes(link.protocol)||!/^\/birthday\/[A-Za-z0-9_-]{16}$/.test(link.pathname))throw Error('Invalid gift link');
      lastGift={body,url:link.href,short:true};
      return lastGift;
    }
  }catch{}
  return {url:buildFallbackLink(gift),short:false};
}
const stage=$("viewport").closest(".stage");
const hero=$("home");
function placeStudioPreview(){
  const active=location.hash==="#studio"&&!document.body.classList.contains("experience");
  document.body.classList.toggle("editing",active);
  if(active)$("studio").prepend(stage);else hero.append(stage);
}
window.addEventListener("hashchange",placeStudioPreview);
async function share(native){
  const next=readStudio();
  if(!next)return;
  $('share').disabled=mobileShare.disabled=true;
  try{
    if(next.music==='Audio file'&&pickedAudio&&pickedAudio!==uploadedFile){
      try{next.audioId=await uploadAudio(pickedAudio);}
      catch{
        $('music-file-status').textContent='Could not upload. Try sharing again.';
        return;
      }
    }
    config=next;
    const gift=await prepareGiftLink({v:2,...config});
    try{
      if(native&&(!navigator.userActivation||navigator.userActivation.isActive)){
        await navigator.share({title:'A BirthdayVerse surprise',url:gift.url});
        return;
      }
      await navigator.clipboard.writeText(gift.url);
      status(gift.short?'Birthday link copied.':'Birthday link copied. Short links are unavailable on this deployment.');
    }catch(error){
      if(error.name!=='AbortError')window.prompt('Copy your birthday link',gift.url);
    }
  }finally{$('share').disabled=mobileShare.disabled=false;}
}
$('share').onclick=()=>share(false);
mobileShare.onclick=()=>share(true);
function apply(next){
  config=next;
  for(const [key,value] of Object.entries(config)){
    const field=form.elements.namedItem(key);
    if(field)field.value=value;
  }
  audioId=config.audioId||'';
  refreshMusicFields();
  render(true);
}
form.addEventListener('input',event=>{
  if(event.target.name==='music')refreshMusicFields();
  if(!event.target.name||['recipient','sender','age','message','music','musicUrl'].includes(event.target.name))return;
  if(event.target.name==='preset'){
    const [frosting,body,cream,topping,layers]=presets[event.target.value];
    Object.assign(form.elements.frosting,{value:frosting});
    Object.assign(form.elements.body,{value:body});
    Object.assign(form.elements.cream,{value:cream});
    form.elements.topping.value=topping;
    form.elements.layers.value=layers;
  }
  config=normalize(Object.fromEntries(new FormData(form)));
  render();
});
function showExperience(){
  document.body.classList.add('experience');placeStudioPreview();
  $('studio').hidden=true;
  $('celebration').hidden=false;
  $('greeting').textContent=config.recipient?'Happy birthday, '+config.recipient+'!':'Happy birthday!';
  $('wish').textContent=config.message||'Close your eyes and make a wish.';
  $('from').textContent=[config.age?'Celebrating '+config.age+' years':'',config.sender?'With love, '+config.sender:''].filter(Boolean).join(' · ');
  view?.caption($('greeting').textContent+' '+config.message);
  render(true);
  setExtras(false);
  if(!navigator.mediaDevices?.getUserMedia){
    actionLabel('mic','Blow candles');
    $('mic').disabled=false;
  }
  $('music').disabled=config.music==='Off';
  actionLabel('music',config.music==='Off'?'Music off':'Play music');
  window.scrollTo(0,0);
}
$('edit').onclick=()=>{
  const startingFresh=document.body.classList.contains('recipient');
  micCleanup?.();
  stopMusic();
  const recorder=record?.recorder;
  if(recorder&&recorder.state!=='inactive')recorder.stop();
  document.body.classList.remove('experience','recipient');
  $('studio').hidden=false;
  $('celebration').hidden=true;
  if(startingFresh){
    history.replaceState(null,'','/#studio');
    $('shared-gift')?.remove();
    $('edit').textContent='Back to Cake Studio';
    form.reset();
    apply(defaults);
    goToStep(0);
  }else location.hash='studio';
  placeStudioPreview();
  $('studio').scrollIntoView({block:'start'});
};
form.onsubmit=event=>{
  event.preventDefault();
  if(step!==3){goToStep(step+1);return;}
  const next=readStudio();
  if(!next)return;
  config=next;
  showExperience();
};
$('demo').onclick=$('open-demo').onclick=()=>{apply({...defaults,recipient:'Jamie',message:'Here’s to a year full of good surprises!',cakeText:'Make a wish'});showExperience();};
$('reset-view').onclick=()=>view?.reset();

function setupAudio(){
  if(!audio){
    audio=new AudioContext();
    master=audio.createGain();
    master.gain.value=Number($('volume').value);
    mix=audio.createMediaStreamDestination();
    master.connect(audio.destination);
    master.connect(mix);
  }
  audio.resume().catch(()=>{});
}
function tone(note,when,duration,volume,type='sine'){
  const oscillator=audio.createOscillator();
  const gain=audio.createGain();
  oscillator.type=type;
  oscillator.frequency.value=440*2**((note-69)/12);
  gain.gain.setValueAtTime(.001,when);
  gain.gain.exponentialRampToValueAtTime(volume,when+.025);
  gain.gain.exponentialRampToValueAtTime(.001,when+duration);
  oscillator.connect(gain).connect(master);
  oscillator.start(when);
  oscillator.stop(when+duration+.02);
}
function playNotes(notes,beat=.16,volume=.15,type='sine'){
  for(const [index,note] of notes.entries())tone(note,audio.currentTime+.02+index*beat,beat*.9,volume,type);
}
const extras=$('gift-extras');
const musicPanel=$('music-player');
function setExtras(open){
  extras.hidden=!open;
  $('more').setAttribute('aria-expanded',String(open));
  if(open)setMusicPanel(false);
}
function setMusicPanel(open){
  if(open)setExtras(false);
  musicPanel.classList.toggle('is-closed',!open);
  musicPanel.inert=!open;
  $('music').setAttribute('aria-expanded',String(open));
}
function stopMusicPlayer(){
  setMusicPanel(false);
  filePlayer?.pause();
  fileSource?.disconnect();
  fileSource=null;
  filePlayer=null;
  if(filePreviewUrl)URL.revokeObjectURL(filePreviewUrl);
  filePreviewUrl=null;
  $('music-embed').replaceChildren();
  $('music').setAttribute('aria-pressed','false');
}
$('more').onclick=()=>setExtras(extras.hidden);
$('close-music').onclick=()=>{
  setMusicPanel(false);
  $('music').focus();
};
function stopMusic(){
  clearInterval(musicTimer);
  musicTimer=null;
  stopMusicPlayer();
  actionLabel('music','Play music');
}
$('music').onclick=()=>{
  if(musicTimer){stopMusic();return;}
  if($('music-embed').firstElementChild){
    setMusicPanel(musicPanel.inert);
    return;
  }
  if(config.music==='Off'){status('Music is off for this cake.');return;}
  const embedded=musicEmbed(config.music,config.musicUrl);
  if(embedded){
    const iframe=document.createElement('iframe');
    const playerUrl=new URL(embedded);
    if(config.music==='YouTube')playerUrl.searchParams.set('autoplay','1');
    iframe.src=playerUrl.href;
    $('music-instruction').textContent='Tap Play in the '+config.music+' player to start the soundtrack. You can hide this panel while it plays.';
    $('music-instruction').hidden=false;
    iframe.className=config.music==='YouTube'?'youtube':'spotify';
    iframe.height=config.music==='YouTube'?'230':'152';
    iframe.title=config.music+' birthday soundtrack';
    iframe.allow='autoplay; encrypted-media; picture-in-picture';
    iframe.allowFullscreen=true;
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    $('music-embed').replaceChildren(iframe);
    setMusicPanel(true);
    actionLabel('music','Music player');
    return;
  }
  if(config.music==='Audio file'){
    const player=document.createElement('audio');
    if(pickedAudio)filePreviewUrl=URL.createObjectURL(pickedAudio);
    player.src=filePreviewUrl||(config.audioId?'/api/audio/'+config.audioId:'');
    if(!player.getAttribute('src')){status('The audio file is unavailable.');return;}
    player.controls=true;player.loop=true;
    player.addEventListener('error',()=>status('This audio file could not be played.'),{once:true});
    try{
      setupAudio();
      fileSource=audio.createMediaElementSource(player);
      fileSource.connect(master);
    }catch{}
    filePlayer=player;
    $('music-instruction').hidden=true;
    $('music-embed').replaceChildren(player);
    setMusicPanel(true);
    actionLabel('music','Music player');
    player.play().catch(()=>{});
    return;
  }
  try{
    setupAudio();
    const notes=config.music==='Dreamy'?[60,67,71,74,72,67,64,59]:[60,60,62,60,65,64,60,60,62,60,67,65];
    const loop=()=>playNotes(notes,.31,.11);
    loop();musicTimer=setInterval(loop,notes.length*310+450);
    actionLabel('music','Pause music');
    $('music').setAttribute('aria-pressed','true');
  }catch{status('Audio is unavailable on this device.');}
};
$('volume').oninput=()=>{if(master)master.gain.value=Number($('volume').value);};
function celebrate(message,notes){
  view?.confetti();
  status(message);
  try{setupAudio();playNotes(notes);}catch{}
}
function extinguish(){
  if(!lit)return;
  view?.extinguish(Number(config.candles)-lit);
  lit--;
  if(lit)return;
  micCleanup?.();
  $('blow').disabled=true;
  $('mic').disabled=true;
  celebrate('Make a wish! Happy Birthday!',[72,76,79,84]);
}
$('blow').onclick=async()=>{
  $('blow').disabled=true;
  const current=config;
  while(lit&&current===config&&!$('celebration').hidden){
    extinguish();
    await new Promise(resolve=>setTimeout(resolve,120));
  }
};
$('mic').onclick=async()=>{
  if(micCleanup){micCleanup();return;}
  if(!navigator.mediaDevices?.getUserMedia){$('blow').click();return;}
  setExtras(false);
  $('mic').disabled=true;
  let stream;
  try{
    setupAudio();
    stream=await navigator.mediaDevices.getUserMedia({audio:{noiseSuppression:false,autoGainControl:false,echoCancellation:false}});
    if($('celebration').hidden||!lit){stream.getTracks().forEach(t=>t.stop());return;}
    const analyser=audio.createAnalyser();
    analyser.fftSize=1024;
    const source=audio.createMediaStreamSource(stream);
    source.connect(analyser);
    const pcm=new Float32Array(analyser.fftSize);
    const start=performance.now();
    let baseline=.008,last=0,sustained=0;
    const scan=setInterval(()=>{
      analyser.getFloatTimeDomainData(pcm);
      const energy=Math.sqrt(pcm.reduce((sum,sample)=>sum+sample*sample,0)/pcm.length);
      const now=performance.now();
      if(now-start<750){baseline=baseline*.85+energy*.15;return;}
      sustained=energy>Math.max(.018,baseline*2.7)?sustained+1:0;
      if(sustained>=3&&now-last>155){last=now;extinguish();}
    },55);
    micCleanup=()=>{
      clearInterval(scan);source.disconnect();stream.getTracks().forEach(t=>t.stop());
      micCleanup=null;
      actionLabel('mic','Blow candles');
      $('mic').setAttribute('aria-pressed','false');
    };
    actionLabel('mic','Listening…');
    $('mic').setAttribute('aria-pressed','true');
    status('Microphone is on. Blow toward it to put out the candles.');
  }catch{
    stream?.getTracks().forEach(t=>t.stop());
    setExtras(true);
    status('Microphone unavailable. You can blow without it.');
  }finally{$('mic').disabled=!lit;}
};
$('cut').onclick=()=>{
  if(pendingCut){performCut();return;}
  pendingCut=true;
  actionLabel('cut','Make the cut');
  $('cut').setAttribute('aria-pressed','true');
  status('Swipe across the cake or press Make the cut.');
};
function performCut(){
  if(!view?.cut())return;
  pendingCut=false;
  $('cut').disabled=true;
  actionLabel('cut','Cake sliced');
  $('cut').setAttribute('aria-pressed','false');
  document.getElementById('slice-controls').hidden=false;
  celebrate('Cake sliced! Open More to move or rotate the slice.',[56,62,69,74]);
}
for(const button of document.getElementById('slice-controls').querySelectorAll('button')){
  button.onclick=()=>button.dataset.rotate?view?.rotateSlice(Number(button.dataset.rotate)):view?.moveSlice(Number(button.dataset.move),0);
}
let gesture;
$('viewport').addEventListener('pointerdown',event=>{
  if(pendingCut||event.shiftKey||event.altKey){
    gesture={x:event.clientX,y:event.clientY,rotate:event.altKey,move:!pendingCut};
    event.stopImmediatePropagation();
    $('viewport').setPointerCapture(event.pointerId);
  }
},true);
$('viewport').addEventListener('pointermove',event=>{
  if(!gesture)return;
  const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
  if(gesture.move){
    if(gesture.rotate)view?.rotateSlice(dx*.012);
    else view?.moveSlice(dx*.006,dy*.006);
    gesture.x=event.clientX;gesture.y=event.clientY;
  }else if(Math.hypot(dx,dy)>50){performCut();gesture=null;}
},true);
$('viewport').addEventListener('pointerup',()=>{gesture=null;});
$('viewport').addEventListener('pointercancel',()=>{gesture=null;});
$('replay').onclick=()=>{micCleanup?.();render(true);status('Candles relit. Make another wish!');};
async function startRecording(screen){
  if(record)return;
  if(!window.MediaRecorder||(!screen&&!HTMLCanvasElement.prototype.captureStream)){status('Recording is unavailable on this device.');return;}
  const withVoice=$('record-voice').checked;
  const tracks=[];
  let micNode,screenNode,recordMix,audioEdge,ticker;
  const close=()=>{
    tracks.forEach(track=>track.stop());
    micNode?.disconnect();screenNode?.disconnect();
    if(audioEdge)master.disconnect(recordMix);
    recordMix?.stream.getTracks().forEach(track=>track.stop());
    if(!screen)view?.endCapture();
  };
  record={starting:true};
  try{
    const source=screen?await navigator.mediaDevices.getDisplayMedia({video:true,audio:true}):view?.capture();
    if(!source)throw Error('No video source');
    tracks.push(...source.getTracks());
    let micStream;
    if(withVoice){
      try{
        micStream=await navigator.mediaDevices.getUserMedia({audio:true});
        tracks.push(...micStream.getTracks());
      }catch{status('Microphone unavailable. Recording without your voice.');}
    }
    setupAudio();
    recordMix=audio.createMediaStreamDestination();
    if(source.getAudioTracks().length){
      screenNode=audio.createMediaStreamSource(source);
      screenNode.connect(recordMix);
    }else{
      master.connect(recordMix);
      audioEdge=true;
    }
    if(micStream){
      micNode=audio.createMediaStreamSource(micStream);
      micNode.connect(recordMix);
    }
    if(document.getElementById('celebration').hidden)throw Error('Celebration closed');
    const mimeType=['video/webm;codecs=vp9,opus','video/webm','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
    const recorder=new MediaRecorder(new MediaStream([...source.getVideoTracks(),...recordMix.stream.getAudioTracks()]),mimeType?{mimeType}:{});
    let elapsed=0,start=performance.now();
    const chunks=[];
    const update=()=>{
      const seconds=Math.floor((elapsed+(recorder.state==='recording'?performance.now()-start:0))/1000);
      $('timer').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    };
    ticker=setInterval(update,300);
    record={recorder};
    $('record').disabled=$('screen').disabled=true;
    $('pause').hidden=$('stop').hidden=false;
    $('pause').textContent='Pause';
    $('pause').onclick=()=>{
      if(recorder.state==='recording'){
        elapsed+=performance.now()-start;recorder.pause();$('pause').textContent='Resume';
      }else if(recorder.state==='paused'){start=performance.now();recorder.resume();$('pause').textContent='Pause';}
    };
    $('stop').onclick=()=>{if(recorder.state!=='inactive')recorder.stop();};
    source.getVideoTracks()[0].onended=$('stop').onclick;
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    recorder.onerror=()=>status('The recording could not be completed.');
    recorder.onstop=()=>{
      clearInterval(ticker);close();record=null;
      $('timer').textContent='';
      $('pause').hidden=$('stop').hidden=true;
      $('record').disabled=$('screen').disabled=false;
      if(!chunks.length){status('No video captured. Record for at least one second and try again.');return;}
      const file=new Blob(chunks,{type:recorder.mimeType||chunks[0].type});
      if(playbackUrl)URL.revokeObjectURL(playbackUrl);
      playbackUrl=URL.createObjectURL(file);
      $('video').src=playbackUrl;
      const download=$('download');
      download.href=playbackUrl;
      download.download='birthday-moment.'+(file.type.includes('mp4')?'mp4':'webm');
      $('recording-result').hidden=false;
    };
    recorder.start(500);
    update();
    status(screen?'Screen recording started.':'Recording the cake, greeting, and celebration.');
  }catch{
    clearInterval(ticker);close();record=null;
    $('pause').hidden=$('stop').hidden=true;
    $('record').disabled=$('screen').disabled=false;
    status('Recording could not start. Check browser support and permissions.');
  }
}
$('record').onclick=()=>startRecording(false);
$('screen').onclick=()=>startRecording(true);
$('screen').hidden=!navigator.mediaDevices?.getDisplayMedia;

async function configureAR(){
  const link=document.createElement('a');
  const quickLook=link.relList.supports('ar');
  const webXR=await navigator.xr?.isSessionSupported('immersive-ar').catch(()=>false);
  if(!quickLook&&!webXR)return;
  const button=$('ar');
  button.hidden=false;
  let launch;
  async function prepare(){
    if(webXR){
      const [{GLTFExporter}]=await Promise.all([
        import('three/addons/exporters/GLTFExporter.js'),
        import('https://cdn.jsdelivr.net/npm/@google/model-viewer@4.1.0/dist/model-viewer.min.js'),
      ]);
      const viewer=document.createElement('model-viewer');
      viewer.setAttribute('ar','');viewer.setAttribute('ar-modes','webxr');
      viewer.style.cssText='position:absolute;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none';
      const file=await new GLTFExporter().parseAsync(view.cake,{binary:true,onlyVisible:true});
      const url=URL.createObjectURL(new Blob([file],{type:'model/gltf-binary'}));
      viewer.src=url;
      document.body.append(viewer);
      try{
        await new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error('AR asset timed out')),15000);
          viewer.addEventListener('load',()=>{clearTimeout(timeout);resolve();},{once:true});
          viewer.addEventListener('error',()=>{clearTimeout(timeout);reject(Error('AR asset failed'));},{once:true});
        });
      }catch(error){viewer.remove();URL.revokeObjectURL(url);throw error;}
      return {open:()=>viewer.activateAR(),dispose:()=>{viewer.remove();URL.revokeObjectURL(url);}};
    }
    const {USDZExporter}=await import('three/addons/exporters/USDZExporter.js');
    const file=await new USDZExporter().parseAsync(view.cake);
    const url=URL.createObjectURL(new Blob([file],{type:'model/vnd.usdz+zip'}));
    link.href=url;link.rel='ar';
    const image=document.createElement('img');
    image.alt='Birthday cake';
    link.append(image);
    link.hidden=true;document.body.append(link);
    return {open:()=>link.click(),dispose:()=>{link.remove();link.replaceChildren();URL.revokeObjectURL(url);}};
  }
  let preparedConfig;
  button.onclick=async()=>{
    if(launch&&preparedConfig===config){
      try{await launch.open();}catch{status("AR is unavailable. Continue with the 3D cake.");}
      return;
    }
    launch?.dispose();launch=null;
    button.disabled=true;
    button.textContent='Preparing AR…';
    const requestedConfig=config;
    try{
      launch=await prepare();
      preparedConfig=requestedConfig;
      button.textContent='Open AR';
      status('Your cake is ready. Press Open AR to place it.');
    }catch{
      button.textContent='Place in AR';
      status('AR could not start. You can still interact with your cake in 3D.');
    }finally{button.disabled=false;}
  };
}
placeStudioPreview();
const shared=readLink();
if(shared){
  apply(shared);
  showExperience();
  document.body.classList.add('recipient');
  $('edit').textContent='Create your own cake';
}
try{
  const {createScene}=await import('./scene.js');
  view=createScene($('viewport'));
  render();
  if(shared)view.caption($('greeting').textContent+' '+config.message);
  configureAR().catch(()=>{});
}catch{
  $('reset-view').hidden=true;
  $('record').disabled=true;
  $('cut').disabled=true;
  document.querySelector('.stage-label').textContent='CAKE PREVIEW';
  document.querySelector('.stage-footer span').textContent='3D preview unavailable on this device';
}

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
  $('cut').textContent='Cut the cake';
}
function buildLink(){
  const link=new URL(location.href);
  const bytes=new TextEncoder().encode(JSON.stringify({v:1,...config}));
  link.hash='birthday='+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return link.href;
}
function readLink(){
  if(!location.hash.startsWith('#birthday='))return null;
  try{
    const payload=location.hash.slice(10);
    if(payload.length>5000)throw Error('Invalid link');
    const raw=atob(payload.replaceAll('-','+').replaceAll('_','/'));
    const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,char=>char.charCodeAt(0))));
    if(data?.v!==1)throw Error('Invalid link');
    return normalize(data);
  }catch{status('This birthday link could not be opened.');return null;}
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
  config=normalize(Object.fromEntries(new FormData(form)));
  const url=buildLink();
  try{
    if(native){await navigator.share({title:'A BirthdayVerse surprise',url});return;}
    await navigator.clipboard.writeText(url);
    status('Birthday link copied.');
  }catch(error){
    if(error.name!=='AbortError')window.prompt('Copy your birthday link',url);
  }
}
$('share').onclick=()=>share(false);
mobileShare.onclick=()=>share(true);
function apply(next){
  config=next;
  for(const [key,value] of Object.entries(config))form.elements.namedItem(key).value=value;
  render(true);
}
form.addEventListener('input',event=>{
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
  window.scrollTo(0,0);
}
$('edit').onclick=()=>{
  micCleanup?.();
  stopMusic();
  if(record&&record.recorder.state!=='inactive')record.recorder.stop();
  document.body.classList.remove('experience');
  $('studio').hidden=false;
  $('celebration').hidden=true;
  location.hash='studio';placeStudioPreview();
};
form.onsubmit=event=>{event.preventDefault();config=normalize(Object.fromEntries(new FormData(form)));showExperience();};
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
function stopMusic(){
  clearInterval(musicTimer);musicTimer=null;
  $('music').textContent='Play music';
}
$('music').onclick=()=>{
  if(musicTimer){stopMusic();return;}
  if(config.music==='Off'){status('Music is off for this cake.');return;}
  try{
    setupAudio();
    const notes=config.music==='Dreamy'?[60,67,71,74,72,67,64,59]:[60,60,62,60,65,64,60,60,62,60,67,65];
    const loop=()=>playNotes(notes,.31,.11);
    loop();musicTimer=setInterval(loop,notes.length*310+450);
    $('music').textContent='Pause music';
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
      micCleanup=null;$('mic').textContent='Blow with microphone';
    };
    $('mic').textContent='Stop microphone';
    status('Microphone is on. Blow toward it to put out the candles.');
  }catch{
    stream?.getTracks().forEach(t=>t.stop());
    status('Microphone unavailable. Use the Blow out candles button.');
  }finally{$('mic').disabled=!lit;}
};
$('cut').onclick=()=>{
  if(pendingCut){performCut();return;}
  pendingCut=true;
  $('cut').textContent='Make the cut';
  status('Swipe across the cake or press Make the cut.');
};
function performCut(){
  if(!view?.cut())return;
  pendingCut=false;
  $('cut').disabled=true;
  $('cut').textContent='Cake sliced';
  document.getElementById('slice-controls').hidden=false;
  celebrate('Cake sliced! Shift-drag to move it, or Alt-drag to rotate it.',[56,62,69,74]);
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
      if(!chunks.length)return;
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
if(shared){apply(shared);showExperience();}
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

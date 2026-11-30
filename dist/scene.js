import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export function createScene(viewport) {
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  viewport.replaceChildren(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, 1, .1, 60);
  camera.position.set(4.1, 3.3, 5.15);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, .85, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 3.6;
  controls.maxDistance = 10;
  controls.maxPolarAngle = Math.PI * .49;
  controls.update();
  controls.saveState();
  scene.add(new T.HemisphereLight(0xffe9fa, 0x655479, 2.2));
  const key = new T.DirectionalLight(0xffe4da, 3);
  key.position.set(3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .025;
  scene.add(key);
  const rim = new T.DirectionalLight(0xbdaaff, 2);
  rim.position.set(-4, 2, -3);
  scene.add(rim);
  const cake = new T.Group();
  const stage = new T.Group();
  const effects = new T.Group();
  scene.add(stage,effects);
  stage.add(cake);
  const table = mesh(stage, new T.CylinderGeometry(1.95,1.99,.18,80), {color:0x403052,roughness:.9});
  table.position.y = -.12;
  const clock = new T.Clock();
  let flames=[], wedge, knife, particles=[], cutTime=null, config, caption='';
  const captionCanvas = document.createElement('canvas');
  captionCanvas.width=1024; captionCanvas.height=256;

  function mesh(parent, geometry, options, x=0,y=0,z=0) {
    const material = new T.MeshStandardMaterial(options);
    const item = new T.Mesh(geometry,material);
    item.position.set(x,y,z);
    item.castShadow=true;
    item.receiveShadow=true;
    parent.add(item);
    return item;
  }
  function clear(group) {
    group.traverse(item=>{
      item.geometry?.dispose();
      item.material?.map?.dispose();
      item.material?.dispose();
    });
    group.clear();
  }
  function ring(parent, radius, width, y, color) {
    const item=mesh(parent,new T.TorusGeometry(radius,width,10,80),{color},0,y);
    item.rotation.x=Math.PI/2;
  }
  function rebuild(next) {
    config=next;
    clear(cake);
    clear(effects);
    particles=[];
    flames=[];
    cake.scale.setScalar({Small:.82,Medium:1,Large:1.12}[next.size]);
    table.material.color.set({Lavender:'#604875',Marble:'#ddd5d8',Walnut:'#614138'}[next.table]);
    key.color.set({Soft:'#ffe4da',Warm:'#ffc17c',Cool:'#c4dbff'}[next.lighting]);
    mesh(cake,new T.CylinderGeometry(1.56,1.49,.105,80),{color:'#ddab76',metalness:.55,roughness:.26},0,.053);
    ring(cake,1.50,.023,.103,'#fff1cc');
    wedge=new T.Group();
    cake.add(wedge);
    const angle=.75;
    const base=next.preset==='Bento'?.89:1.18;
    let radius=base;
    for(let layer=0;layer<Number(next.layers);layer++){
      radius=base-layer*.23;
      const floor=.11+layer*.51;
      const tier=new T.Group();
      cake.add(tier);
      for (const [parent,start,sweep] of layer===0 ? [[tier,angle,2*Math.PI-angle],[wedge,0,angle]] : [[tier,0,2*Math.PI]]) {
        const cylinder=(r,h,y,color)=>mesh(parent,new T.CylinderGeometry(r,r,h,Math.max(12,Math.round(64*sweep/6.28)),1,false,start,sweep),{color,roughness:.78},0,floor+y);
        cylinder(radius,.49,.245,next.body);
        cylinder(radius+.018,.15,.43,next.frosting);
        cylinder(radius+.009,.08,.23,next.cream);
        if(layer===0) {
          for (const side of [0,angle]) {
            const face=new T.Group();
            face.rotation.y=side;
            parent.add(face);
            for(const [height,heightAt,color] of [[.19,.095,next.body],[.08,.23,next.cream],[.08,.31,next.body],[.16,.43,next.frosting]]){
              mesh(face,new T.BoxGeometry(.003,height,radius),{color},0,floor+heightAt,radius/2);
            }
          }
        }
      }
      if(layer>0)ring(tier,radius,.027,floor+.09,next.cream);
      const decorations=['Vintage','Princess','Fantasy'].includes(next.preset)?38:28;
      for(let j=0;j<decorations;j++){
        const a=(j+.5)*2*Math.PI/decorations;
        const parent=layer===0&&a<angle?wedge:tier;
        const swirls=mesh(parent,new T.SphereGeometry(.063,10,7),{color:next.cream},Math.sin(a)*radius,floor+.49,Math.cos(a)*radius);
        swirls.scale.y=1.18;
        if(j%3===0){
          const drip=mesh(parent,new T.SphereGeometry(.052,9,8),{color:next.frosting},Math.sin(a)*radius,floor+.38,Math.cos(a)*radius);
          drip.scale.y=1.55;
        }
      }
    }
    const top=.11+(Number(next.layers)-1)*.51+.505;
    const topTarget=a=>Number(next.layers)===1&&a<angle?wedge:cake;
    for(let j=0;j<12&&next.topping!=='None';j++){
      const a=j*Math.PI/6;
      const color={Berries:j%3===0?'#571e55':'#cf244e',Chocolate:'#582c34',Sprinkles:['#fce36e','#91e4ba','#b49aea'][j%3]}[next.topping];
      const geometry=next.topping==='Berries'?new T.SphereGeometry(.078,12,8):new T.BoxGeometry(.075,.105,.065);
      const item=mesh(topTarget(a),geometry,{color},Math.sin(a)*radius*.86,top+.038,Math.cos(a)*radius*.86);
      item.rotation.y=a;
    }
    for(let j=0;j<Number(next.candles);j++){
      const a=j*Math.PI*2/Number(next.candles);
      const r=Number(next.candles)===1?0:radius*.53;
      const x=Math.sin(a)*r,z=Math.cos(a)*r;
      const parent=topTarget(a);
      mesh(parent,new T.CylinderGeometry(.032,.032,.31,14),{color:next.candle},x,top+.154,z);
      if(next.candleStyle==='Striped'){
        for(let stripe=0;stripe<4;stripe++)mesh(parent,new T.CylinderGeometry(.034,.034,.023,14),{color:'#fff1de'},x,top+.045+stripe*.067,z);
      }
      mesh(parent,new T.CylinderGeometry(.008,.008,.047,8),{color:'#341e29'},x,top+.32,z);
      const flame=mesh(parent,new T.SphereGeometry(.048,13,10),{color:'#ffbe65',emissive:'#ff7e21',emissiveIntensity:1.8},x,top+.41,z);
      flame.userData.extinguished=false;
      flames.push(flame);
    }
    if(next.cakeText.trim()){
      const text=document.createElement('canvas');
      text.width=768;text.height=160;
      const ctx=text.getContext('2d');
      ctx.fillStyle='#fff0db';ctx.roundRect(10,24,748,112,48);ctx.fill();
      ctx.fillStyle='#582b49';ctx.font='bold 66px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(next.cakeText,384,82,680);
      const texture=new T.CanvasTexture(text);texture.colorSpace=T.SRGBColorSpace;
      const plaque=new T.Mesh(new T.PlaneGeometry(1.05,.23),new T.MeshStandardMaterial({map:texture,transparent:true,alphaTest:.1,side:T.DoubleSide}));
      plaque.position.set(0,Math.min(top-.02,.49),base+.027);
      wedge.add(plaque);
    }
    knife=new T.Group();
    mesh(knife,new T.BoxGeometry(.7,.1,.024),{color:'#e5e3f8',metalness:.75,roughness:.25},.22);
    mesh(knife,new T.BoxGeometry(.32,.115,.087),{color:'#654243'},-.27);
    knife.visible=false;
    effects.add(knife);
    cutTime=null;
  }

  function confetti() {
    for(let i=0;i<75;i++){
      const p=mesh(effects,new T.PlaneGeometry(.075,.12),{color:[0xff91ad,0xffdd80,0xaceeca,0xc5a5ff][i%4],side:T.DoubleSide},0,1.5);
      p.castShadow=false;
      particles.push({p,velocity:new T.Vector3((Math.random()-.5)*4,1+Math.random()*3,(Math.random()-.5)*4),life:2.6+Math.random()});
    }
  }
  function drawCaption(ctx, width,height) {
    if(!caption)return;
    ctx.font='600 34px Georgia';
    ctx.textAlign='center';
    ctx.fillStyle='#fff2f6';
    ctx.fillText(caption,width/2,height-34,width-70);
  }
  let recordingCanvas=null;
  function frame() {
    const dt=Math.min(clock.getDelta(),.05);
    const t=clock.elapsedTime;
    controls.update();
    for(const [i,flame] of flames.entries()){
      const scale=flame.userData.extinguished?Math.max(0,flame.scale.x-dt*4):1+Math.sin(t*13+i)*.13;
      flame.scale.set(scale,scale*(1.72+Math.cos(t*17+i)*.18),scale);
    }
    if(cutTime!==null){
      const progress=Math.min(1,(t-cutTime)/1.25);
      knife.visible=progress<.7;
      knife.position.set(.2,1.9-progress*1.65,.36);
      knife.rotation.z=-.13-progress;
      const travel=Math.max(0,(progress-.3)/.7);
      if(progress<1){
        wedge.position.set(travel*.39,.02*travel,travel*.65);
        wedge.rotation.y=travel*.13;
      }
    }
    particles=particles.filter(p=>{
      p.life-=dt;
      p.p.position.addScaledVector(p.velocity,dt);
      p.velocity.y-=dt*3;
      p.p.rotation.x+=dt*4;
      p.p.rotation.y+=dt*5;
      if(p.life>0)return true;
      effects.remove(p.p);
      p.p.geometry.dispose();p.p.material.dispose();
      return false;
    });
    renderer.render(scene,camera);
    if(recordingCanvas){
      const ctx=recordingCanvas.getContext('2d');
      const {width,height}=recordingCanvas;
      const gradient=ctx.createRadialGradient(width*.5,height*.5,0,width*.5,height*.5,width*.67);
      gradient.addColorStop(0,{Midnight:'#62446d',Rosé:'#924e70',Mint:'#45795f'}[config.theme]);
      gradient.addColorStop(1,'#171025');
      ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
      ctx.drawImage(renderer.domElement,0,0,width,height);
      drawCaption(ctx,width,height);
    }
  }
  new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h}=viewport;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
  }).observe(viewport);
  renderer.setAnimationLoop(frame);
  return {
    rebuild,confetti,cake,reset:()=>controls.reset(),
    extinguish(index){if(flames[index])flames[index].userData.extinguished=true;},
    caption(value){caption=value;},
    cut(){if(cutTime!==null)return false;cutTime=clock.elapsedTime;return true;},
    rotateSlice(amount){if(cutTime!==null&&clock.elapsedTime-cutTime>=1.25)wedge.rotation.y+=amount;},
    moveSlice(x,z){if(cutTime!==null&&clock.elapsedTime-cutTime>=1.25){wedge.position.x=T.MathUtils.clamp(wedge.position.x+x,-.8,1.2);wedge.position.z=T.MathUtils.clamp(wedge.position.z+z,.3,1.2);}},
    capture(){recordingCanvas=document.createElement('canvas');recordingCanvas.width=Math.min(1080,renderer.domElement.width);recordingCanvas.height=Math.round(recordingCanvas.width/camera.aspect);try{return recordingCanvas.captureStream(30);}catch(error){recordingCanvas=null;throw error;}},
    endCapture(){recordingCanvas=null;},
  };
}

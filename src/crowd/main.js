import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { runners } from '../walking/runner.js';
import { STRIDE, JOG_STRIDE, RUN_STRIDE } from '../walking/gait.js';
import { crowdFrame, HIDDEN } from './detail.js';
import { loadCrowd } from './view.js';
import { originalView } from './originals.js';

const byId=id=>document.getElementById(id);
const status=byId('status');
const params=new URLSearchParams(location.search);
const frame=crowdFrame(100);
frame.count=params.get('count')==='100'?100:40;
let quality=['reference','low'].includes(params.get('detail'))?params.get('detail'):'auto';
const ids=Array.from({length:100},(_,i)=>runners[(i*7)%runners.length].id);
const pair=crowdFrame(ids.length);
pair.active.fill(0);
let slot=-1;
const runner=byId('runner'), motion=byId('motion');
for(const r of runners)runner.add(new Option(r.name,r.id));
if(ids.includes(params.get('compare')))runner.value=params.get('compare');
const lowMemory=params.get('memory')==='low';
if (lowMemory) {
  quality='low';
  byId('quality').hidden=byId('compare').hidden=true;
  byId('legend').textContent='Low memory';
}
let time=0, paused=params.has('paused');
const canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
const scene=new T.Scene(), camera=new T.PerspectiveCamera(47,1,.1,180);
const controls=new OrbitControls(camera,canvas);
controls.maxPolarAngle=Math.PI*.495;
controls.minDistance=1;
controls.maxDistance=86;
function reset(){
  if(slot>=0){
    camera.position.set(0,1.08,Math.max(innerHeight<560?4.6:3.85,1.34/camera.aspect));
    controls.target.set(0,.86,0);
    controls.update();
    return;
  }
  const distance=Math.max(8.35,6.9/camera.aspect);
  camera.position.set(0,4.55+(distance-8.35)*.16,distance);
  controls.target.set(0,1,-1.1);
  controls.update();
}
function resize(){
  renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight/(slot>=0?2:1);
  camera.updateProjectionMatrix();
}
addEventListener('resize',resize);
resize();
reset();
scene.background=new T.Color(0xcbdfea);
scene.fog=new T.Fog(0xcbdfea,32,102);
const light=new T.DirectionalLight(0xfff0df,2.6);
light.position.set(-5,8,4);
scene.add(light,new T.HemisphereLight(0xf1faff,0xe0c4af,1.92));
const ground=new T.Mesh(new T.PlaneGeometry(300,300),new T.MeshLambertMaterial({color:0x93a7b3}));
ground.rotation.x=-Math.PI/2;
const grid=new T.GridHelper(170,85,0x7998ac,0x9fb5c2);
grid.position.y=.012;
scene.add(ground,grid);

// A soft contact patch for each actor, outside the character-only counters.
const ink=document.createElement('canvas');
ink.width=ink.height=64;
const ctx=ink.getContext('2d'), gradient=ctx.createRadialGradient(32,32,0,32,32,32);
gradient.addColorStop(0,'#10254399'); gradient.addColorStop(1,'#10254300');
ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
const shadows=new T.InstancedMesh(new T.PlaneGeometry(1.2,.8).rotateX(-Math.PI/2),
  new T.MeshBasicMaterial({map:new T.CanvasTexture(ink),transparent:true,depthWrite:false}),100);
shadows.frustumCulled=false;
scene.add(shadows);
const placement=new T.Matrix4();
const strides=[0,STRIDE,JOG_STRIDE,RUN_STRIDE];
// Analytic lanes keep travel and clip phase tied to the same clock even
// while inspecting a paused frame or dropping an entire visual tier.
function sample(){
  for(let i=0;i<frame.count;i++){
    const row=Math.floor(i/10), radius=1.06, half=3.4+row*1.15;
    const speed=1.18+.12*(row%3)+(row%4===2?1.27:row%4===3?2.65:0);
    const loop=4*half+2*Math.PI*radius;
    const position=(loop*((i%10)+.31+.18*(row%2))/10+time*speed)%loop;
    const back=position>loop*.5, turn=back?-1:1;
    const s=position-(back?loop*.5:0);
    const angle=Math.max(0,s-2*half)/radius;
    frame.x[i]=turn*(s<=2*half?s-half:half+radius*Math.sin(angle));
    frame.z[i]=turn*radius*Math.cos(angle)-row*5.6;
    frame.yaw[i]=Math.PI*.5+angle+(back?Math.PI:0);
    frame.scale[i]=.97+.045*Math.sin(i*7.5);
    const motion=frame.motion[i]=speed>3?3:speed>2?2:1;
    frame.phase[i]=(i*.38197+time*speed/(strides[motion]*frame.scale[i]))%1;
    shadows.setMatrixAt(i,placement.makeTranslation(frame.x[i],.018,frame.z[i]));
  }
  shadows.count=frame.count;
  shadows.instanceMatrix.needsUpdate=true;
}

const savedEye=new T.Vector3(), savedTarget=new T.Vector3();
function selectSlot(next){
  if(next===slot)return;
  if(slot>=0)pair.active[slot]=0;
  if(next>=0)pair.active[next]=1;
  const changeCamera=(slot<0)!==(next<0);
  slot=next;
  if(!changeCamera)return;
  resize();
  if(slot>=0){
    savedEye.copy(camera.position);
    savedTarget.copy(controls.target);
    reset();
  }else{
    camera.position.copy(savedEye);
    controls.target.copy(savedTarget);
    controls.update();
  }
}

function refresh(){
  for(const button of document.querySelectorAll('fieldset button')){
    const current=button.parentElement.id==='size'?String(frame.count):quality;
    button.setAttribute('aria-pressed',String(button.value===current));
  }
  byId('pause').textContent=paused?'Resume':'Pause';
  byId('compare').setAttribute('aria-pressed',String(slot>=0));
  byId('compare').textContent=slot>=0?'Crowd':'Compare';
  byId('population').hidden=slot>=0;
  byId('comparison').hidden=byId('split').hidden=slot<0;
  byId('baseline').textContent=quality==='original'?'Tris vs 2K':'Saved vs 2K';
  byId('tier-label').textContent=quality==='original'?'Original':'Near';
}

const durations=[4,1.08,.75,.62];
const text=(id,value)=>{byId(id).textContent=value.toLocaleString('en-US');};

async function start(){
  const base=import.meta.env.BASE_URL+'characters/';
  const crowd=await loadCrowd(ids,base,{lowMemory});
  let calls=0, before=0, triangles=0;
  function track(mesh){
    mesh.onBeforeRender=()=>{before=renderer.info.render.triangles;};
    mesh.onAfterRender=()=>{calls++;triangles+=renderer.info.render.triangles-before;};
  }
  track(crowd.mesh);
  const originals=originalView(ids,base,crowd,track);
  scene.add(crowd.mesh,originals.root);
  const geometry=crowd.mesh.geometry;
  const geometryBytes=Object.values(geometry.attributes).reduce((sum,a)=>sum+a.array.byteLength,geometry.index.array.byteLength);

  // Commit a change only once every requested skin is available. A new
  // selection cancels the previous load without disturbing the live view.
  let ticket=0, loading=false, next=0;
  let requestedSize=frame.count, requestedDetail=quality;
  async function choose(size,detail,selected){
    requestedSize=size;
    requestedDetail=detail;
    const request=++ticket;
    const current=()=>request===ticket;
    const needed=selected>=0?[selected]:detail==='original'?Array.from({length:size},(_,i)=>i):[];
    loading=needed.length>0;
    status.hidden=!loading;
    if(loading){
      status.textContent='Loading original models…';
      try{
        await originals.prepare(needed,current,(done,total)=>{
          status.textContent='Loading originals · '+done+' / '+total;
        });
      }catch(error){
        if(!current())return;
        ticket++;
        requestedSize=frame.count;
        requestedDetail=quality;
        loading=false;
        if(slot>=0)runner.value=ids[slot];
        status.textContent='Could not load the original. Choose another character or try again.';
        console.warn(error);
        return;
      }
      if(!current())return;
    }
    loading=false;
    status.hidden=true;
    quality=detail;
    frame.count=size;
    selectSlot(selected);
    if(slot>=0){
      text('original-count',originals.triangles(slot).toLocaleString('en-US')+' triangles');
      text('proxy-count',crowd.fullTriangles[slot].toLocaleString('en-US')+' triangles');
    }
    next=0;
    refresh();
  }
  byId('home').onclick=reset;
  byId('pause').onclick=()=>{paused=!paused;refresh();};
  byId('compare').onclick=()=>choose(frame.count,quality,slot<0?ids.indexOf(runner.value):-1);
  runner.onchange=()=>choose(frame.count,quality,ids.indexOf(runner.value));
  for(const button of document.querySelectorAll('fieldset button')){
    button.onclick=()=>button.parentElement.id==='size'
      ?choose(Number(button.value),requestedDetail,-1):choose(requestedSize,button.value,-1);
  }
  refresh();
  choose(frame.count,!lowMemory && params.get('detail')==='original'?'original':quality,
    !lowMemory && params.has('compare')?ids.indexOf(runner.value):-1);

  function compare(){
    const clip=Number(motion.value);
    pair.motion[slot]=clip;
    pair.phase[slot]=(time/durations[clip])%1;
    shadows.count=1;
    shadows.setMatrixAt(0,placement.makeTranslation(0,.018,0));
    shadows.instanceMatrix.needsUpdate=true;
    crowd.update(pair,camera,'reference');
    // Render the two skins through exactly the same lens and lighting.
    const half=Math.floor(innerWidth/2);
    renderer.setScissorTest(true);
    renderer.setViewport(0,0,half,innerHeight);
    renderer.setScissor(0,0,half,innerHeight);
    originals.show();
    const visible=crowd.mesh.visible;
    crowd.mesh.visible=false;
    renderer.render(scene,camera);
    originals.root.visible=false;
    crowd.mesh.visible=visible;
    renderer.setViewport(half,0,innerWidth-half,innerHeight);
    renderer.setScissor(half,0,innerWidth-half,innerHeight);
    renderer.render(scene,camera);
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,innerWidth,innerHeight);
  }
  let last=performance.now();
  renderer.setAnimationLoop(now=>{
    if(!paused && !loading)time+=Math.max(0,now-last)/1000;
    last=now;
    calls=triangles=0;
    if(slot>=0){compare();return;}
    sample();
    const original=quality==='original';
    crowd.update(frame,camera,original?'reference':quality);
    originals.root.visible=original;
    if(original){
      originals.show();
      crowd.mesh.visible=false;
    }
    renderer.render(scene,camera);
    if(now>=next){
      next=now+120;
      const [near,mid,far]=crowd.counts;
      text('near',near);text('mid',mid);text('far',far);
      text('visible',near+mid+far);text('triangles',triangles);text('draws',calls);
      let full=0;
      for(let i=0;i<frame.count;i++)if(crowd.tiers[i]!==HIDDEN)full+=crowd.fullTriangles[i];
      text('savings',!full?'–':original?(triangles/full).toFixed(1)+'×':Math.round(100*(1-triangles/full))+'%');
    }
  });
  window.__crowd={sample:()=>({count:frame.count,paused,quality,time,calls,triangles,tiers:Array.from(crowd.counts),
    loading,compare:ids[slot],outfits:new Set(ids.slice(0,frame.count)).size,geometryBytes})};
}
start().catch(error=>{status.hidden=false;status.textContent='Could not load the crowd. Reload to retry.';console.error(error);});

import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { runners } from '../walking/runner.js';
import { STRIDE, JOG_STRIDE, RUN_STRIDE } from '../walking/gait.js';
import { crowdFrame, HIDDEN } from './detail.js';
import { loadCrowd } from './view.js';

const byId=id=>document.getElementById(id);
const status=byId('status');
const params=new URLSearchParams(location.search);
const frame=crowdFrame(100);
frame.count=params.get('count')==='100'?100:40;
let quality=['reference','low'].includes(params.get('detail'))?params.get('detail'):'auto';
const lowMemory=params.get('memory')==='low';
if (lowMemory) {
  quality='low';
  byId('quality').hidden=true;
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
  const distance=Math.max(8.35,6.9/camera.aspect);
  camera.position.set(0,4.55+(distance-8.35)*.16,distance);
  controls.target.set(0,1,-1.1);
  controls.update();
}
function resize(){
  renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight;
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

function refresh(){
  for(const button of document.querySelectorAll('fieldset button')){
    const current=button.parentElement.id==='size'?String(frame.count):quality;
    button.setAttribute('aria-pressed',String(button.value===current));
  }
  byId('pause').textContent=paused?'Resume':'Pause';
}
byId('home').onclick=reset;
byId('pause').onclick=()=>{paused=!paused;refresh();};
for(const button of document.querySelectorAll('fieldset button')){
  button.onclick=()=>{
    if(button.parentElement.id==='size')frame.count=Number(button.value);
    else quality=button.value;
    refresh();
  };
}
refresh();

async function start(){
  const ids=Array.from({length:100},(_,i)=>runners[(i*7)%runners.length].id);
  const crowd=await loadCrowd(ids,import.meta.env.BASE_URL+'characters/',{lowMemory});
  scene.add(crowd.mesh);
  status.hidden=true;
  let calls=0, before=0, triangles=0, full=0;
  crowd.mesh.onBeforeRender=()=>{before=renderer.info.render.triangles;};
  crowd.mesh.onAfterRender=()=>{calls++;triangles+=renderer.info.render.triangles-before;};
  const text=(id,value)=>{byId(id).textContent=value.toLocaleString('en-US');};
  const geometry=crowd.mesh.geometry;
  const geometryBytes=Object.values(geometry.attributes).reduce((sum,a)=>sum+a.array.byteLength,geometry.index.array.byteLength);
  let last=performance.now(), next=0;
  renderer.setAnimationLoop(now=>{
    if(!paused)time+=Math.max(0,now-last)/1000;
    last=now;
    sample();
    crowd.update(frame,camera,quality);
    calls=triangles=0;
    renderer.render(scene,camera);
    if(now>=next){
      next=now+120;
      const [near,mid,far]=crowd.counts;
      text('near',near);text('mid',mid);text('far',far);
      text('visible',near+mid+far);text('triangles',triangles);text('draws',calls);
      full=0;
      for(let i=0;i<frame.count;i++)if(crowd.tiers[i]!==HIDDEN)full+=crowd.fullTriangles[i];
      text('savings',(full?Math.round(100*(1-triangles/full)):0)+'%');
    }
  });
  window.__crowd={sample:()=>({count:frame.count,paused,quality,time,calls,triangles,tiers:Array.from(crowd.counts),
    outfits:new Set(ids.slice(0,frame.count)).size,geometryBytes})};
}
start().catch(error=>{status.textContent='Could not load the crowd. Reload to retry.';console.error(error);});

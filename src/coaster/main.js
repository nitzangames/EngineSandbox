import * as T from 'three';
import {landscape} from './landscape.js';
import {park,lanes} from './park.js';
import {trackLength,poseAt,createRide,stepRide,buildTrack} from './track.js';
import {createTrain,createCrowd} from './cast.js';
import {leadRider} from './front-seat.js';
import {gardens} from './gardens.js';
import {makeAudio} from './audio.js';
import {installWorldTaste} from '../review/world-taste-hook.js';
const canvas=document.querySelector('#view'),notice=document.querySelector('#notice'),hud=document.querySelector('#hud');
const params=new URLSearchParams(location.search);
hud.hidden=params.get('hud')==='0';
const shots={
 hero:{position:[-55,21,66],target:[-18,9,-24],fov:60},
 midway:{position:[-19.15,1.67,12.7],target:[-12.6,1.48,3.2],fov:56},
 loop:{position:[-26,2,-44],target:[-14,15,-65],fov:62},
 lake:{position:[80,1.8,15],target:[38,5,-14],fov:60}
};
function boot(){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.09,1180);
 const updateLand=landscape(scene,renderer);buildTrack(scene);const updatePark=park(scene);gardens(scene);
 const train=createTrain(),leadHead=leadRider(train.cars[0]);for(const car of train.cars)scene.add(car);
 const updateCrowd=createCrowd(scene,lanes),sound=makeAudio();
 const ride=createRide(),viewYaw=new T.Quaternion(),viewPitch=new T.Quaternion();
 const localEye=new T.Vector3(0,1.57,.10),up=new T.Vector3(0,1,0),right=new T.Vector3(1,0,0),aim=new T.Vector3();
 let view='hero',yaw=0,pitch=0,drag=null,paused=false,rate=1,time=0,prev=null,accum=0,lastUI=-1;
 const buttons=[...document.querySelectorAll('[data-view]')],phase=document.querySelector('#section'),speed=document.querySelector('#speed'),alt=document.querySelector('#alt'),progress=document.querySelector('#progress');
 function select(name){
  view=name;leadHead.visible=name!=='ride';yaw=pitch=0;
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.view===name));
  if(name!=='ride'){
   const s=shots[name]??shots.hero;
   camera.position.set(...s.position);camera.up.copy(up);camera.lookAt(aim.set(...s.target));camera.fov=s.fov;
  }else camera.fov=76;
  camera.updateProjectionMatrix();
 }
 for(const b of buttons)b.addEventListener('click',()=>select(b.dataset.view));
 function pause(){paused=!paused;document.querySelector('#pause').textContent=paused?'Resume':'Pause';}
 function restart(){Object.assign(ride,createRide());paused=false;document.querySelector('#pause').textContent='Pause';select('ride');}
 document.querySelector('#restart').onclick=restart;document.querySelector('#pause').onclick=pause;
 const rateButton=document.querySelector('#rate');
 function setRate(value){rate=value;rateButton.textContent=value===1?'1×':'¼×';rateButton.setAttribute('aria-pressed',String(value!==1));}
 rateButton.onclick=()=>setRate(rate===1?.25:1);
 document.querySelector('#sound').onclick=async e=>{const el=e.currentTarget,on=await sound.toggle();el.textContent=on?'Sound on':'Sound off';el.setAttribute('aria-pressed',String(on));};
 addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();pause();}if(e.code==='KeyR')restart();
 if(e.code==='Digit1')select('ride');if(e.code==='Digit2')select('midway');if(e.code==='Digit3')select('hero');});
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!drag)return;yaw=T.MathUtils.clamp(yaw-(e.clientX-drag[0])*.004,-1.8,1.8);pitch=T.MathUtils.clamp(pitch-(e.clientY-drag[1])*.003,-1.1,1.1);drag=[e.clientX,e.clientY];};
 canvas.onpointercancel=canvas.onpointerup=()=>{drag=null;};canvas.ondblclick=()=>{yaw=pitch=0;};
 function size(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}addEventListener('resize',size);size();
 function render(){
  let at;
  train.cars.forEach((car,i)=>{const s=poseAt(ride.distance-i*3.13,car);if(!i)at=s;});
  train.animate(time,ride.speed);updateCrowd(time);updatePark(time);updateLand(time);
  if(view==='ride'){
   const front=train.cars[0];camera.position.copy(localEye).applyQuaternion(front.quaternion).add(front.position);camera.quaternion.copy(front.quaternion);
  }else{
   const s=shots[view]??shots.hero;camera.position.set(...s.position);camera.up.copy(up);camera.lookAt(aim.set(...s.target));
  }
  camera.quaternion.multiply(viewYaw.setFromAxisAngle(up,yaw)).multiply(viewPitch.setFromAxisAngle(right,pitch));
  sound.update(ride.dwell>0?0:ride.speed,ride.distance,at.name,paused,view==='ride',camera.position.distanceTo(train.cars[0].position));
  if(!hud.hidden&&Math.floor(time*12)!==lastUI){lastUI=Math.floor(time*12);phase.textContent=at.name;speed.textContent=Math.round((ride.dwell>0?0:ride.speed)*3.6)+' km/h';alt.textContent=Math.round(train.cars[0].position.y)+' m';progress.style.width=(100*ride.distance/trackLength)+'%';}
  renderer.render(scene,camera);
 }
 function advance(dt){accum+=dt;while(accum>=1/120){stepRide(ride,1/120);accum-=1/120;time+=1/120;}}
 function frame(stamp){if(prev!==null&&!paused&&!manual)advance(Math.min(.15,(stamp-prev)/1000)*rate);prev=stamp;
 if(!manual)render();requestAnimationFrame(frame);}
 let manual=false;
 select(params.get('view')==='ride'?'ride':params.get('view')==='midway'?'midway':'hero');
 installWorldTaste({camera,cameras:{hero:shots.hero,loop:shots.loop,lake:shots.lake,motion:shots.midway},setView:(_s,name)=>select(name==='motion'?'midway':name),setTimeScale:setRate});
 // Record the uninterrupted physics timeline at exact frame intervals on slow capture machines.
 window.__oriole={get state(){return {...ride,time,view,paused,rate,length:trackLength};},
   captureStart(name){manual=true;Object.assign(ride,createRide());time=accum=0;select(name);render();},
   captureFrame(dt){advance(dt);render();},captureEnd(){manual=false;prev=null;},
   get audioStream(){return sound.stream;},get rendererInfo(){return {...renderer.info.render};}};
 render();notice.hidden=true;requestAnimationFrame(frame);
}
try{boot();}catch(err){notice.hidden=false;notice.textContent='The ride could not open. Check that hardware acceleration is enabled, then reload.';console.error(err);}

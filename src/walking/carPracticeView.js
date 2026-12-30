import { clone } from 'three/addons/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { createCarDamageView } from '../art/carDamage.js';
import { createHandoff } from './handoff.js';
import { createEntryRig, openAngle } from '../art/carEntry.js';
import { createDriverMotion } from '../art/driverMotion.js';
import { createCarModel, createDistantCars, placeVehicle } from '../art/carView.js';
import { bankLift } from '../carJumps.js';
import { carDisabled } from '../carFire.js';
import { paintLane,parkView } from './motorParkView.js';
import { parkCars } from './motorPark.js';
import { wheelDamage } from './tyreView.js';
import { createCarFireView } from './carFireView.js';
import { createJumpRamps } from '../art/jumpRamps.js';
import { carTypes, doorSwing } from '../cars.js';
import { impactCars, jumpCars, rolloverCars, testLoop } from './carPractice.js';
import { STEP } from './controller.js';

// Paint the circuit directly over the metre grid. The lines are guides,
// so a missed turn leaves the whole practice floor available as run-off.
function circuit(spawns){
  const {halfStraight:h,radius:r,centreZ:z,width:w}=testLoop;
  const canvas=document.createElement('canvas');
  canvas.width=4096;canvas.height=2048;
  const g=canvas.getContext('2d');
  // Motor Park extends beyond the oval. Offset the same texture budget
  // to include the run-out and drift circle.
  const pixelY=spawns===parkCars?17:22,centre=spawns===parkCars?-39:z;
  g.translate(2048,1024+(z-centre)*pixelY);g.scale(22,pixelY);
  const navy='#234b78', white='#ffffff', gold='#ffbb24';
  function oval(radius,color,width){
    g.beginPath();g.arc(h,0,radius,-Math.PI/2,Math.PI/2);
    g.arc(-h,0,radius,Math.PI/2,Math.PI*1.5);
    g.closePath();g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  oval(r,'rgba(41,77,122,.34)',w);
  for(const edge of [r-w/2,r+w/2]){
    oval(edge,navy,.47);oval(edge,white,.2);
  }
  g.setLineDash([2,2]);oval(r,gold,.18);g.setLineDash([]);
  for(let side=0;side<2;side++){
    g.save();g.rotate(side*Math.PI);
    for(let x=-50;x<=50;x+=10){
      g.fillStyle=white;g.fillRect(x,r+w/2-.95,.15,.96);
      g.save();g.translate(x+.06,r+w/2-1.2);g.rotate(Math.PI/2);
      g.font='bold 1px Arial';g.textAlign='right';g.fillText(String(x+50),0,.32);
      g.restore();
      if(x%20===0)for(const y of [r-2.3,r+2.3]){
        g.strokeStyle=white;g.lineWidth=.25;g.beginPath();
        g.moveTo(x-1,y-.76);g.lineTo(x+.2,y);g.lineTo(x-1,y+.76);g.stroke();
      }
    }
    for(let i=0;i<20;i++)for(let j=0;j<2;j++){
      g.fillStyle=(i+j)%2?white:navy;
      g.fillRect(-50+j*.5,r-w/2+i*.5,.51,.51);
    }
    // Alternating kerbs on each bend.
    for(let i=0;i<40;i++){
      g.strokeStyle=i%2?white:'#e75636';g.lineWidth=.74;g.beginPath();
      g.arc(h,0,r-w/2+.64,-Math.PI/2+i*Math.PI/40,-Math.PI/2+(i+1)*Math.PI/40);
      g.stroke();
    }
    g.restore();
  }
  if(spawns===parkCars)paintLane(g,z);
  for(const v of spawns){
    const spec=carTypes[v.body],half=spec.length/2+.38,depth=spec.width/2+.42;
    g.save();g.translate(v.x,v.z-z);g.rotate(-v.yaw-Math.PI/2);
    g.strokeStyle=white;g.lineWidth=.09;
    g.strokeRect(-half,-depth,half*2,depth*2);
    g.restore();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(canvas.width/22,canvas.height/pixelY),
    new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,
      polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  mesh.rotation.x=-Math.PI/2;mesh.position.z=centre;mesh.receiveShadow=true;
  return mesh;
}

// Keep the small type sharp at walking distance without increasing the
// resolution of the entire driving loop.
function bayLabel(v){
  const spec=carTypes[v.body],angle=v.yaw-Math.sign(v.yaw)*Math.PI/2;
  const c=document.createElement('canvas');
  c.width=768;c.height=112;
  const g=c.getContext('2d');
  g.fillStyle='#173b65';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#ffcb4b';g.fillRect(0,0,18,c.height);
  g.fillStyle='#fff';g.font='italic 900 53px Arial';g.fillText(v.name.toUpperCase(),42,75);
  g.fillStyle='#ffcb4b';g.textAlign='right';g.fillText(spec.roof.toFixed(2)+' m',734,75);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(spec.length+.76,.72),
    new THREE.MeshStandardMaterial({map,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  const offset=spec.width/2+.78;
  mesh.rotation.set(-Math.PI/2,angle,0,'YXZ');
  mesh.position.set(v.x+offset*Math.sin(angle),0,v.z+offset*Math.cos(angle));
  mesh.receiveShadow=true;
  return mesh;
}

export function createCarPracticeView(scene,actor,practice,wideView=false) {
  const {spawns}=practice;
  const scenery=practice.course.enabled?parkView(scene,practice.course):undefined;
  const driver=createEntryRig(actor,spawns.map(v=>v.body));
  const handoff=createHandoff(actor,driver.model);
  const models=spawns.map(createCarModel);
  const distant=wideView && createDistantCars(spawns);
  if(distant)scene.add(distant.mesh);
  const motion=createDriverMotion(spawns.length);
  // Each street driver owns a skeleton and borrows the shared rig to pose it.
  const bones=[],riders=[];
  driver.model.traverse(o=>bones.push(o));
  if(practice.traffic)for(let i=1;i<practice.traffic.end;i++){
    driver.sample(i,-1,1);
    const copy=clone(driver.model),joints=[];
    copy.traverse(o=>joints.push(o));
    models[i].add(copy);
    riders[i]={model:copy,joints};
  }
  function drive(i,now,weight){
    const ride=motion.step(i,practice.d,carTypes[spawns[i].body].steer,now);
    driver.steer(i,ride.wheel,weight);
    return ride;
  }
  // Only drivers close enough to read through the glass are worth posing.
  function poseRiders(now,eye){
    const d=practice.d;
    for(let i=1;i<riders.length;i++){
      const {model,joints}=riders[i];
      if(!models[i].visible || d.wreck[i] ||
        (eye && (d.x[i]-eye.x)**2+(d.y[i]-eye.y)**2+(d.z[i]-eye.z)**2>45*45))continue;
      driver.sample(i,-1,1);
      const ride=drive(i,now,1);
      // Everyone sits a little differently and glances about.
      const glance=Math.sin(now*(.43+.07*(i%3))+2.3*i)**5;
      ride.look+=.55*glance;
      ride.pitch+=.035*(i*3%5-2);
      ride.lean+=.025*(i*2%3-1);
      driver.ride(ride);
      model.position.copy(driver.model.position);
      model.scale.copy(driver.model.scale);
      for(let j=0;j<joints.length;j++)joints[j].quaternion.copy(bones[j].quaternion);
    }
  }
  const fire=createCarFireView(scene,models,practice);
  const tyres=models.map((model,i)=>wheelDamage(model,carTypes[spawns[i].body]));
  const damage=models.map((model,i)=>createCarDamageView(model,carTypes[spawns[i].body]));
  if(!practice.traffic)scene.add(circuit(spawns),createJumpRamps());
  scene.add(...models);
  // The jump bays face straight down the run-up. Keep that sightline clear.
  for(const v of spawns)if(!practice.traffic && (spawns!==parkCars || v.id===2) && spawns!==jumpCars && spawns!==rolloverCars && (spawns!==impactCars || v.id===0))scene.add(bayLabel(v));
  let occupied=-1,shown='foot';
  function update(alpha,eye,dt=0) {
    const {target,d,stage,side}=practice;
    const vehicle=stage==='approach'?-1:target;
    handoff.restore();
    if(occupied!==vehicle){
      // The driver takes over from the walk, and the runner from the step out.
      if(occupied<0 && stage==='enter')handoff.take(true);
      else if(vehicle<0 && shown==='exit')handoff.take(false);
      occupied=vehicle;
      actor.visible=vehicle<0;
      driver.model.removeFromParent();
      if(vehicle>=0)models[vehicle].add(driver.model);
    }
    const roll=stage==='rollout',t=practice.progress(alpha);
    const entryTime=roll?1-.5*t:t;
    if(distant)distant.mesh.count=0;
    for(const v of spawns){
      const car=models[v.id];
      // A small overlap keeps the two versions from flickering at the boundary.
      const range=car.visible?180:165;
      car.visible=!distant || v.id===vehicle ||
        (d.x[v.id]-eye.x)**2+(d.y[v.id]-eye.y)**2+(d.z[v.id]-eye.z)**2 < range*range;
      placeVehicle(car,d,v.id,alpha,car.visible);
      const pitch=THREE.MathUtils.lerp(d.prevPitch[v.id],d.pitch[v.id],alpha);
      const roll=THREE.MathUtils.lerp(d.prevRoll[v.id],d.roll[v.id],alpha);
      const grade=THREE.MathUtils.lerp(d.prevGrade[v.id],d.grade[v.id],alpha);
      const bank=THREE.MathUtils.lerp(d.prevBank[v.id],d.bank[v.id],alpha);
      const spring=THREE.MathUtils.lerp(d.prevCompression[v.id],d.compression[v.id],alpha);
      car.rotation.x=pitch+Math.atan(grade*Math.cos(car.rotation.y));
      car.rotation.z=bank+roll+Math.atan(grade*Math.sin(car.rotation.y)*Math.cos(car.rotation.x));
      car.position.y+=spring+bankLift(carTypes[v.body],bank);
      if(!car.visible){
        distant.put(car,v,d.wreck[v.id]);
        continue;
      }
      damage[v.id](d,v.id);
      // The tyres follow the road angle, independently of body compression.
      tyres[v.id](d,v.id,alpha,spring,pitch,roll);
      // Ease the tint while the runner is inside so the transfer is visible.
      car.userData.glass.opacity=.8-(v.id===vehicle ? .51*THREE.MathUtils.smoothstep(entryTime,.29,.64) : 0);
      for(let j=0;j<6;j++){
        const pane=car.userData.panes[j];
        pane.visible=!(d.brokenGlass[v.id]&(1<<j));
        pane.opacity=car.userData.glass.opacity;
      }
      const doors=car.userData.doors;
      const doorSide=d.inverted[v.id]?-side:side;
      for(let k=0;k<2;k++){
        const sign=k?1:-1;
        doors[k].rotation.y=sign*(v.id===practice.closing && practice.closingSide===sign ?
          doorSwing*(1-THREE.MathUtils.smoothstep(practice.closeProgress(alpha),0,1)):
          v.id===vehicle && doorSide===sign ? openAngle(entryTime,roll?-1:side):0);
      }
    }
    if(distant)distant.finish();
    shown=stage;
    scenery?.(alpha);
    fire(alpha);
    const now=d.clock-(1-alpha)*STEP;
    poseRiders(now,eye);
    if(vehicle>=0){
      driver.model.visible=!d.wreck[vehicle];
      if(stage==='enter')motion.reset(vehicle);
      // The ride fades out as the driver reaches for the door or bails.
      let weight=0;
      if(roll && carDisabled(d,vehicle))driver.escape(vehicle,t,side,d.inverted[vehicle]*Math.PI,practice.releaseAngle);
      else if(stage==='exit'){
        driver.exit(vehicle,side,t);
        weight=THREE.MathUtils.smoothstep(t,.9,1);
      }else{
        driver.sample(vehicle,side,t,roll,practice.releaseAngle);
        weight=roll?1-THREE.MathUtils.smoothstep(t,0,.3):stage==='drive'?1:0;
      }
      if(weight)driver.ride(drive(vehicle,now,weight),weight);
      handoff.apply(dt);
    }
    return models[vehicle];
  }
  // Runs after the runner is posed.
  function blendRelease(alpha,dt){
    if(occupied<0)handoff.apply(dt);
    const id=practice.closing;
    if(id<0)return;
    const weight=1-THREE.MathUtils.smoothstep(practice.closeProgress(alpha),0,.32);
    if(weight>0){
      driver.sample(id,-1,1,true,practice.releaseAngle);
      driver.blendRelease(weight);
    }
  }
  return {update,blendRelease,driver:driver.model};
}

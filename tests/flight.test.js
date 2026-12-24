import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { aircraft, airplane, planeSections, section } from '../src/aircraft.js';
import { practiceAircraft } from '../src/art/practiceAircraft.js';
import { createPlaneChase } from '../src/walking/flightView.js';
import { planeClearance, pivotHeight } from '../src/walking/aerodynamics.js';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { SETTLED } from '../src/walking/reaction.js';
import { partHit, roomToStand, viewDistance } from '../src/walking/course.js';
import { createFlight, canBail, canExit, fieldBuildings, HELI, nearestAircraft, padX, padZ, PLANE, resetFlight, runway,
  stepBailout, stepFlight, takeoffSpeed, useAircraft } from '../src/walking/flight.js';

function board(i) {
  const f=createFlight(),w=createWalker(),d=f.current;
  w.x=d.x[i]+(i===HELI?3.4:-3.4);w.z=-2.65;
  assert.equal(nearestAircraft(f,w),i);
  assert.ok(useAircraft(f,w));
  assert.equal(f.pilot,i);
  return {f,w,d};
}
function run(f,ticks,forward=0,turn=0,lift=0,rudder=0) {
  for(let j=0;j<ticks;j++)stepFlight(f,forward,turn,lift,rudder);
}
test('the trainer needs elevator to rotate and holds its power setting after release',()=>{
  const {f,w,d}=board(PLANE);
  run(f,110,1,0,1);
  assert.ok(d.speed[0]>0 && d.speed[0]<takeoffSpeed && d.wheel[0]>0);
  assert.equal(d.y[0],0);
  assert.ok(!useAircraft(f,w));
  run(f,64,1);
  assert.ok(d.speed[0]>takeoffSpeed && f.plane.grounded);
  run(f,20,0,0,1);
  run(f,150);
  assert.ok(d.y[0]>4 && d.pitch[0]>0 && d.rotor[0]>0);
  assert.equal(f.plane.throttle,1);
  assert.equal(f.gate[0],1);
  assert.ok(canBail(f));
  run(f,180);
  assert.equal(f.gate[0],3);
  assert.equal(f.complete[0],0);
  run(f,560,-1);
  assert.equal(f.complete[0],1);
  assert.ok(!f.wreck.active && !canBail(f));
  assert.ok(d.z[0]>runway.back && d.z[0]<-295);
  assert.deepEqual([d.y[0],d.speed[0],d.pitch[0],d.roll[0]],[0,0,0,0]);
  assert.ok(useAircraft(f,w));
  assert.ok(roomToStand(w.x,w.z,f.parts));
  assert.equal(nearestAircraft(f,w),0);
  assert.ok(useAircraft(f,w));
  run(f,190,1,0,1);
  assert.ok(d.y[0]>0);
});

test('counter-roll levels the wings after a turn and the parked hull follows the new heading',()=>{
  const {f,w,d}=board(PLANE);
  run(f,180,1);run(f,20,0,0,1);run(f,170);
  run(f,13,0,1);run(f,33);
  assert.ok(d.roll[0]<-.5 && d.yaw[0]<0 && d.x[0]>.5 && d.y[0]>7);
  run(f,13,0,-1);run(f,50);
  assert.ok(Math.abs(d.roll[0])<.05);
  run(f,650,-1);
  assert.ok(canExit(f));
  assert.ok(useAircraft(f,w));
  const cabin=f.parts[f.first[0]];
  assert.ok(Math.abs(cabin.orientation.s)>.1);
  assert.ok(roomToStand(w.x,w.z,f.parts));
  resetFlight(f);
  assert.deepEqual(f,createFlight());
});

test('loop crosses both verticals continuously, trading speed for height and recovering it',()=>{
  const f=createFlight(true),d=f.current,chase=createPlaneChase();
  const eye=new Vector3(),up=new Vector3(),focus=new Vector3(),prevEye=new Vector3(),prevUp=new Vector3();
  let climbing=false,diving=false;
  for(let t=0;t<312;t++){
    stepFlight(f,0,0,t<276?1:0);
    assert.ok(Math.abs(Math.hypot(d.qx[0],d.qy[0],d.qz[0],d.qw[0])-1)<1e-10);
    eye.set(0,0,1);
    chase.frame(f,.5,1/60,eye,focus,up,1);
    if(t){
      assert.ok(prevEye.dot(eye)>.998 && prevUp.dot(up)>.998,'follow camera must not flip at vertical');
    }
    prevEye.copy(eye);prevUp.copy(up);
    if(d.fy[0]>.999)climbing=true;
    if(d.fy[0]<-.999)diving=true;
    if(t===143){
      assert.ok(up.y<-.9 && d.fz[0]>.98 && Math.abs(d.roll[0])>3);
      assert.ok(d.y[0]>200 && d.speed[0]<33 && f.plane.load>2);
    }
  }
  assert.ok(climbing && diving && !f.impact);
  assert.ok(d.fz[0]<-.99 && d.speed[0]>44 && Math.abs(d.y[0]-150)<4 && up.y>.99);
  assert.equal(f.gate[0],0);
  resetFlight(f);assert.deepEqual(f,createFlight(true));
});

test('aileron rolls turn through 360 degrees and inverted lift costs altitude',()=>{
  for(const sign of [-1,1]){
    const f=createFlight(true),d=f.current;
    run(f,73,0,sign);
    assert.ok(-sign*d.roll[0]>2.8 && f.vy[0]<-9);
    run(f,72,0,sign);run(f,30);
    assert.ok(Math.abs(d.roll[0])<.08 && Math.abs(d.yaw[0])<.05);
    assert.ok(d.y[0]<120 && f.vy[0]<-20 && !f.impact);
  }
});

test('combining elevator and aileron traces a barrel roll in either direction',()=>{
  for(const sign of [-1,1]){
    const f=createFlight(true),d=f.current;
    run(f,22,0,0,1);
    assert.ok(f.vy[0]>13);
    run(f,59,0,sign,1);
    assert.ok(-sign*d.roll[0]>2.9 && d.y[0]>173 && d.x[0]*sign>11);
    run(f,63,0,sign,1);run(f,38);
    assert.ok(Math.abs(d.pitch[0])<.08 && Math.abs(d.roll[0])<.1 && Math.abs(d.yaw[0])<.12);
    assert.ok(d.x[0]*sign>34 && d.y[0]>162 && f.vy[0]<0 && !f.impact);
  }
});

test('rudder changes heading independently and a push over can produce negative g and a hard impact',()=>{
  const f=createFlight(true),d=f.current;
  run(f,45,0,0,0,1);
  assert.ok(d.yaw[0]<-.28 && d.x[0]>2 && Math.abs(d.roll[0])<.01);
  resetFlight(f);
  run(f,50,0,0,-1);
  assert.ok(f.plane.load< -3 && f.vy[0]<-30);
  run(f,230);
  assert.ok(f.impact && !canExit(f) && planeClearance(f)>=0);
});

test('pulling hard at low airspeed stalls the wing and easing the elevator restores airflow',()=>{
  const {f,d}=board(PLANE);
  run(f,180,1);run(f,154,0,0,1);
  assert.ok(f.plane.stall && f.plane.load<1 && d.speed[0]<21);
  run(f,42,0,0,-1);
  assert.ok(!f.plane.stall && Math.abs(f.plane.attack)<.06);
  run(f,175);
  assert.ok(!f.impact && d.speed[0]>29 && f.vy[0]<0);
});

test('a wing strike while rolling near the runway stops the airplane above the wheel datum',()=>{
  const {f,d}=board(PLANE);
  run(f,180,1);run(f,10,0,0,1);run(f,35);run(f,48,0,1);
  assert.ok(f.impact && d.y[0]>.5 && Math.abs(d.roll[0])>.4 && planeClearance(f)>=0);
  assert.ok(f.wreck.active && !canExit(f));
});

test('a nose strike separates the actual assemblies, which tumble, settle and reset',()=>{
  const f=createFlight(true),m=practiceAircraft(PLANE),w=f.wreck,d=w.current;
  run(f,55,0,0,-1);
  for(let j=0;j<300 && !f.impact;j++)stepFlight(f,0,0,0);
  assert.ok(f.impact && w.active && !w.age);
  assert.equal(m.sections.length,planeSections.length);
  assert.deepEqual(d,w.previous);
  const span=()=>Math.hypot(d.x[section.left]-d.x[section.right],d.y[section.left]-d.y[section.right],
    d.z[section.left]-d.z[section.right]);
  assert.ok(Math.abs(span()-airplane.span/2)<1e-6);
  const before=d.roll[section.left];
  run(f,55);
  assert.ok(span()>airplane.span && Math.abs(d.roll[section.left]-before)>.2);
  run(f,320);
  const bounds=new Box3(),offset=new Vector3();
  for(let j=0;j<m.sections.length;j++){
    const b=planeSections[j],part=m.sections[j],solid=f.parts[w.first+j];
    assert.ok(solid.w>0 && Math.abs(solid.y)<1e-6);
    assert.ok(!roomToStand(solid.x,solid.z,[solid]));
    part.rotation.set(d.pitch[j],d.yaw[j],d.roll[j],'YXZ');
    part.position.set(d.x[j],d.y[j],d.z[j]).sub(offset.set(b.x,b.y+b.h/2,b.z).applyQuaternion(part.quaternion));
    const low=bounds.setFromObject(part,true).min.y;
    assert.ok(low>=-1e-5 && low<.03,`piece ${j} bottom at ${low}`);
  }
  resetFlight(f);assert.deepEqual(f,createFlight(true));
});

test('jumping out, closing and reopening the chute lets the pilot walk away as the empty plane crashes',()=>{
  const f=createFlight(true),w=createWalker(),d=f.current;
  w.forwardMantle=1;
  assert.ok(useAircraft(f,w));
  assert.ok(f.bailed && f.pilot<0 && w.y>149 && w.vz<-45 && w.vx>4);
  assert.equal(f.parts[f.first[PLANE]].w,0);
  assert.ok(!useAircraft(f,w));
  const controls=structuredClone(f);
  let reopened=false;
  for(let t=0;t<1800 && f.bailed;t++){
    stepFlight(f,1,-1,1,1);
    stepFlight(controls,0,0,0);
    const reopen=t>215 && w.y<45 && !reopened;
    if(reopen){
      assert.ok(!f.parachute.fill && w.verticalVelocity< -20);
      reopened=true;
    }
    stepBailout(f,w,t===130 || t===215 || reopen);
    if(t===125)assert.ok(w.y>100 && w.y<140 && w.verticalVelocity<-12 && w.z>d.z[0]+20);
    if(t===210)assert.ok(f.parachute.fill===1 && w.verticalVelocity> -6);
  }
  assert.deepEqual(d,controls.current);
  assert.ok(reopened && !f.bailed && !f.dead && f.wreck.active && !w.y && w.impact);
  const z=w.z;
  for(let j=0;j<90;j++){
    stepFlight(f,0,0,0);
    stepWalker(w,0,-1,STEP,'jog',false,Math.PI,false,f.parts,[]);
  }
  assert.ok(!w.impact && !f.parachute.fill && w.z<z-1);
  w.x=d.x[0]+1.75;w.z=d.z[0]-1.27;
  assert.equal(nearestAircraft(f,w),-1);
  w.x=d.x[HELI]+3.4;w.z=d.z[HELI]-2.65;
  assert.ok(useAircraft(f,w) && f.pilot===HELI);
  run(f,115,0,0,1);
  assert.ok(d.y[HELI]>5 && !f.impact);
  resetFlight(f);assert.deepEqual(f,createFlight(true));
});

test('closed, cut and last-second deployments cause a fatal impact until reset',()=>{
  for(const mode of ['closed','cut','late']){
    const f=createFlight(true),w=createWalker();
    assert.ok(useAircraft(f,w));
    for(let t=0;t<900 && f.bailed;t++){
      stepFlight(f,0,0,0);
      const toggle=mode==='cut' ? t===60 || t===170 : mode==='late' && w.y<2 && !f.parachute.open;
      stepBailout(f,w,toggle);
    }
    assert.ok(f.dead && !f.bailed && !w.y && !f.parachute.open,mode);
    if(mode==='late')assert.ok(f.parachute.fill>0 && f.parachute.fill<1);
    const {x,z}=w;
    for(let j=0;j<150;j++){
      stepFlight(f,0,0,0);
      stepBailout(f,w,true,1,1);
    }
    assert.equal(f.fatal.current.fall,SETTLED);
    assert.ok(!f.parachute.fill && w.x===x && w.z===z);
    w.x=f.current.x[HELI]+3.4;w.z=f.current.z[HELI]-2.65;
    assert.ok(!useAircraft(f,w));
    resetFlight(f);assert.deepEqual(f,createFlight(true));
  }
});

test('bailouts above a hangar touch down on its roof with or without a canopy',()=>{
  const roof=fieldBuildings[0];
  for(const deploy of [false,true]){
    const f=createFlight(true),w=createWalker();
    assert.ok(useAircraft(f,w));
    w.x=roof.x;w.z=roof.z+7;w.y=roof.h+10;
    w.vx=0;w.vz=-3;w.yaw=Math.PI;w.speed=3;w.verticalVelocity=-3;
    for(let t=0;t<400 && f.bailed;t++){
      stepFlight(f,0,0,0);
      stepBailout(f,w,deploy && t===0,0,-1);
    }
    assert.equal(w.groundY,roof.y+roof.h);
    assert.ok(!f.bailed && !w.y && f.dead!==deploy);
  }
});

test('canopy turns both ways and trades descent rate for forward speed',()=>{
  function glide(turn,forward){
    const f=createFlight(true),w=createWalker();
    useAircraft(f,w);
    const yaw=w.yaw;
    for(let t=0;t<180;t++){
      stepFlight(f,0,0,0);
      stepBailout(f,w,t===0,t>120?turn:0,forward);
    }
    return {turn:w.yaw-yaw,speed:w.speed,sink:-w.verticalVelocity};
  }
  assert.ok(glide(-1,0).turn>.9 && glide(1,0).turn<-.9);
  const slow=glide(0,-1),normal=glide(0,0),fast=glide(0,1);
  assert.ok(slow.sink<normal.sink && normal.sink<fast.sink && fast.sink<9);
  assert.ok(slow.speed<normal.speed && normal.speed<fast.speed);
});

test('bailout uses the rotated door and preserves the vertical velocity of inverted flight',()=>{
  const f=createFlight(true),w=createWalker();
  run(f,78,0,1);
  const vy=f.vy[0],d=f.current;
  assert.ok(Math.abs(d.roll[0])>3 && useAircraft(f,w));
  assert.ok(w.x<d.x[0]-1 && Math.abs(w.verticalVelocity-vy)<2 && w.verticalVelocity<0);
  assert.ok(!useAircraft(f,w));
});

test('rotor spools up, holds a hover, translates and brakes to a landing on H',()=>{
  const {f,w,d}=board(HELI);
  run(f,30,1,1,1);
  assert.equal(d.y[1],0);assert.equal(d.z[1],0);assert.equal(d.yaw[1],0);
  run(f,104,0,0,1);
  run(f,60);
  const height=d.y[1];
  assert.ok(height>8 && height<11);
  assert.ok(canExit(f) && canBail(f));
  run(f,50,1);
  const accelerationTilt=d.pitch[1];
  run(f,397,1);
  assert.equal(d.y[1],height);
  assert.ok(accelerationTilt<d.pitch[1] && d.pitch[1]<0);
  assert.equal(f.gate[1],3);
  run(f,38,0,0,-1);
  assert.ok(d.pitch[1]>0,'nose comes up under braking');
  run(f,132,0,0,-1);
  assert.ok(Math.abs(d.z[1]-padZ)<2);
  assert.equal(f.complete[1],1);
  assert.equal(d.y[1],0);
  assert.ok(useAircraft(f,w));
  run(f,90);
  assert.equal(d.rpm[1],0);
  assert.ok(roomToStand(w.x,w.z,f.parts));
  assert.equal(nearestAircraft(f,w),1);
});

test('helicopter climbs through 100 m, yaws in place, reverses and returns to hover',()=>{
  const {f,d}=board(HELI);
  run(f,1150,0,0,1);
  assert.ok(d.y[1]>109 && f.vy[1]>5);
  run(f,62,0,1);
  const height=d.y[1];
  assert.ok(d.yaw[1]<-1.5 && !d.z[1]);
  run(f,180,-1);
  assert.ok(d.x[1]<padX-19);
  run(f,120);
  assert.equal(d.speed[1],0);
  assert.equal(d.y[1],height);
});

test('exit selects a clear side, rejects two obstructions and restores the occupied mask',()=>{
  const {f,w}=board(PLANE);
  const a=aircraft[PLANE];
  const block={x:-a.doorX,y:0,z:a.doorZ,w:.5,h:2,d:.5,kind:'wall'};
  f.parts.push(block,{...block,x:-block.x});
  assert.ok(!useAircraft(f,w));
  assert.equal(f.pilot,PLANE);
  assert.equal(f.parts[f.first[0]].w,0);
  f.parts.pop();
  assert.ok(useAircraft(f,w));
  assert.equal(w.x,a.doorX);
  assert.ok(roomToStand(w.x,w.z,f.parts));
  w.y=.1;assert.equal(nearestAircraft(f,w),-1);
});

test('parked cabin blocks camera and rays, occupied wing and rotor hit field solids',()=>{
  const f=createFlight();
  const cabin=f.parts[f.first[0]];
  assert.ok(partHit(cabin,-4,1.33,-1,1,0,0)<4);
  assert.ok(viewDistance(-4,1.33,-1,1,0,0,8,f.parts,[],true)<4);
  for(const i of [PLANE,HELI]){
    const {f,d}=board(i);
    f.parts.push({x:d.x[i]+4.5,y:0,z:-12,w:.25,d:1,h:15,kind:'wall'});
    if(i===HELI)run(f,120,0,0,1);
    run(f,240,1);
    assert.ok(f.impact);
    assert.ok(!canExit(f));
    assert.ok(d.z[i]>-12 && d.speed[i]===0);
    const z=d.z[i];
    run(f,30,1);
    assert.equal(d.z[i],z);
    resetFlight(f);
    assert.ok(!f.impact);
  }
});

test('wheels and skids meet the floor, wings and moving hubs use the shared dimensions',()=>{
  for(const i of [PLANE,HELI]){
    const {root,rotor,tail,wheels}=practiceAircraft(i);
    const bounds=new Box3().setFromObject(root,true);
    assert.ok(Math.abs(bounds.min.y)<1e-6);
    if(i===PLANE){
      assert.ok(Math.abs(bounds.max.x-airplane.span/2)<.02);
      assert.equal(wheels.length,3);
      for(const wheel of wheels)assert.ok(Math.abs(new Box3().setFromObject(wheel,true).min.y)<1e-6);
    }else assert.ok(tail.children.length);
    assert.ok(rotor.children.length);
  }
});

test('a high pass misses the first ring and cannot score later rings out of order',()=>{
  const {f,d}=board(HELI);
  run(f,240,0,0,1);
  run(f,170,1);
  assert.ok(d.z[1]<-32 && d.y[1]>18);
  run(f,108,1,0,-1);
  run(f,45,1);
  assert.ok(d.z[1]<-65 && Math.abs(d.y[1]-10)<2);
  assert.equal(f.gate[1],0);
  assert.equal(f.complete[1],0);
});

test('both airframes stay clear of the floor through a turn and landing',()=>{
  for(const i of [PLANE,HELI]){
    const {f,d}=board(i),model=practiceAircraft(i),bounds=new Box3();
    if(i===PLANE){
      run(f,180,1);run(f,20,0,0,1);run(f,170);
      run(f,13,0,1);run(f,33);run(f,13,0,-1);run(f,50);
    }else run(f,205,1,0,1);
    assert.ok(d.y[i]>6);
    for(let t=0;t<650;t++){
      if(i===PLANE)stepFlight(f,-1,0,0);
      else stepFlight(f,0,1,-1,.5);
      if(d.y[i]>=4)continue;
      const root=model.root;
      if(i===PLANE){
        root.quaternion.set(d.qx[i],d.qy[i],d.qz[i],d.qw[i]);
        root.position.set(0,-pivotHeight,0).applyQuaternion(root.quaternion);
        root.position.y+=d.y[i]+pivotHeight;
      }else{
        root.rotation.set(d.pitch[i],d.yaw[i],d.roll[i],'YXZ');
        root.position.set(0,-pivotHeight,0).applyQuaternion(root.quaternion);
        root.position.y+=d.y[i]+pivotHeight;
      }
      assert.ok(bounds.setFromObject(root,true).min.y> -1e-5);
    }
    assert.equal(f.impact,false);
    assert.equal(d.y[i],0);
  }
});

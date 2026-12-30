import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Vector3 } from 'three';
import { aircraft, HELI, PLANE } from '../src/aircraft.js';
import { createPilotRig, doorTravel, positionDoor } from '../src/art/aircraftEntry.js';
import { practiceAircraft } from '../src/art/practiceAircraft.js';
import { createWalker } from '../src/walking/controller.js';
import { createFlight, canExit, nearestAircraft, resetFlight, stepAircraftTransfer, stepFlight, useAircraft } from '../src/walking/flight.js';
import { roomToStand } from '../src/walking/course.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { runners } from '../src/walking/runner.js';

function tick(f,w){
  // Held flight input must wait until the pilot is seated.
  stepFlight(f,1,1,1);
  stepAircraftTransfer(f,w,[]);
}

test('both sides walk to the door, wait for the latch and release on the ground',()=>{
  for(const i of [PLANE,HELI])for(const side of [-1,1]){
    const f=createFlight(),d=f.current,t=f.transfer,w=createWalker();
    w.x=d.x[i]+side*3.4;w.z=-2.65;
    assert.ok(useAircraft(f,w,true));
    assert.equal(t.side,side);
    assert.ok(!useAircraft(f,w,true) && !canExit(f));
    for(let k=0;k<160 && t.approach;k++)tick(f,w);
    assert.equal(t.index,i);
    assert.equal(w.x,d.x[i]+side*aircraft[i].doorX);
    assert.equal(w.z,aircraft[i].doorZ);
    const ticks=aircraft[i].entry.ticks;
    for(let k=0;k<ticks;k++){
      assert.equal(t.tick,k);
      assert.equal(f.pilot,-1);
      assert.equal(nearestAircraft(f,w),-1);
      tick(f,w);
      assert.ok(!d.y[i] && !d.speed[i] && !d.rpm[i]);
    }
    assert.equal(f.pilot,i);
    assert.ok(canExit(f) && useAircraft(f,w,true));
    assert.ok(!canExit(f) && !useAircraft(f,w,true));
    for(let k=ticks;k>0;k--){
      assert.equal(t.tick,k);
      assert.equal(f.pilot,i);
      tick(f,w);
    }
    assert.equal(f.pilot,-1);
    assert.ok(roomToStand(w.x,w.z,f.parts));
    assert.equal(nearestAircraft(f,w),i);
    assert.equal(f.transfer,t);
  }
});

test('a turned cockpit switches to its clear exit and reverses if that side closes',()=>{
  const f=createFlight(),w=createWalker(),i=HELI,a=aircraft[i],t=f.transfer;
  w.x=f.current.x[i]+2;w.z=a.doorZ;
  assert.ok(useAircraft(f,w));
  f.current.yaw[i]=Math.PI/2;
  const obstacle={x:f.current.x[i]+a.doorZ,z:-a.doorX,y:0,w:.5,h:2,d:.5};
  f.parts.push(obstacle);
  assert.ok(useAircraft(f,w,true));
  assert.equal(t.side,-1);
  for(let k=0;k<55;k++)tick(f,w);
  f.parts.push({...obstacle,z:a.doorX});
  for(let k=0;k<80 && t.index>=0;k++)tick(f,w);
  assert.equal(f.pilot,i);
  assert.equal(t.index,-1);
  assert.ok(!useAircraft(f,w,true));
  f.parts.pop();
  assert.ok(useAircraft(f,w,true));
  for(let k=0;k<25;k++)tick(f,w);
  resetFlight(f);
  assert.equal(f.transfer,t);
  assert.equal(t.index,-1);
  assert.equal(f.pilot,-1);
  assert.ok(f.parts[f.first[i]].w>0);
});

for (const runner of runners) test(runner.name + ' — the pilot plants a shoe on each step, clears the header and sits at the controls',async()=>{
  const {scene,animations}=await loadWalkerRig({path:'public/characters/'+runner.id+'.glb',withMesh:true});
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(animations.find(a=>a.name==='idle')).play();mixer.update(0);
  const rig=createPilotRig(scene),model=rig.model,mesh=model.getObjectByName('studio-runner');
  const hips=model.getObjectByName('hips'),p=new Vector3(),previous=new Vector3();
  rig.sample(PLANE,1,0);model.updateMatrixWorld(true);
  const head=[];
  for(let j=0;j<mesh.geometry.attributes.position.count;j+=12){
    mesh.localToWorld(mesh.getVertexPosition(j,p));
    if(p.y>1.56)head.push(j);
  }
  assert.ok(head.length>40);
  for(const i of [PLANE,HELI]){
    const a=aircraft[i],e=a.entry,{doors}=practiceAircraft(i);
    for(const side of [-1,1]){
      const door=doors[side<0?0:1],suffix=side<0?'L':'R';
      const foot=model.getObjectByName('foot_'+suffix),hand=model.getObjectByName('hand_'+suffix);
      for(let k=0;k<=e.ticks;k++){
        const t=k/e.ticks;
        rig.sample(i,side,t);model.updateMatrixWorld(true);
        positionDoor(door,e,side,doorTravel(t));
        hips.getWorldPosition(p);
        if(k)assert.ok(previous.distanceTo(p)<.085);
        previous.copy(p);
        if(t===0 || t===1){
          assert.equal(door.position.z,e.front);
          assert.equal(Math.abs(door.rotation.y),0);
          const goal=t?new Vector3(0,a.seatY,a.seatZ):new Vector3(side*a.doorX,.934,a.doorZ);
          assert.ok(p.distanceTo(goal)<.001);
        }
        if(t>.42 && t<.46){
          assert.ok(foot.getWorldPosition(p).distanceTo(new Vector3(side*e.stepX,e.stepY+.088,a.doorZ-.045))<.02);
          assert.ok(Math.abs(hand.getWorldPosition(p).x-side*e.x)<.13);
          if(i===PLANE)assert.ok(door.rotation.y*side>1.3);
          else assert.ok(door.position.z>=e.back);
        }
        for(const j of head){
          mesh.localToWorld(mesh.getVertexPosition(j,p));
          assert.ok(p.y<e.top-.06);
        }
      }
    }
  }
});

test('the pilot climbs in with bent arms that stay out of his own trunk',async()=>{
  const {scene,animations}=await loadWalkerRig();
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(animations.find(a=>a.name==='idle')).play();mixer.update(0);
  const rig=createPilotRig(scene),bone=n=>rig.model.getObjectByName(n);
  const hips=bone('hips'),neck=bone('neck');
  const arms=['L','R'].map(s=>['upperarm_','forearm_','hand_'].map(n=>bone(n+s)));
  const [a,b,c,low,high,p]=Array.from({length:6},()=>new Vector3());
  // Distance from a point to the line up the middle of the trunk.
  const clear=point=>{
    const along=p.subVectors(high,low);
    const t=Math.max(0,Math.min(1,point.clone().sub(low).dot(along)/along.lengthSq()));
    return point.distanceTo(along.multiplyScalar(t).add(low));
  };
  for(const i of [PLANE,HELI])for(const side of [-1,1]){
    let inside=Infinity,flex=180,flip=0;
    const last=arms.map(()=>null);
    for(let k=0;k<=aircraft[i].entry.ticks;k++){
      const t=k/aircraft[i].entry.ticks;
      rig.sample(i,side,t);rig.model.updateMatrixWorld(true);
      hips.getWorldPosition(low);neck.getWorldPosition(high);
      arms.forEach(([upper],j)=>{
        if(last[j])flip=Math.max(flip,last[j].angleTo(upper.quaternion)*180/Math.PI);
        last[j]=upper.quaternion.clone();
      });
      for(const [upper,fore,hand] of arms){
        upper.getWorldPosition(a);fore.getWorldPosition(b);hand.getWorldPosition(c);
        inside=Math.min(inside,clear(c),clear(b.clone().lerp(c,.5)));
        // Standing on one leg to take the posts.
        // An arm left hanging is not reaching for anything.
        if(t>.34 && t<.42 && a.y-c.y<.35)flex=Math.min(flex,b.clone().sub(a).angleTo(c.clone().sub(b))*180/Math.PI);
      }
    }
    assert.ok(flip<30,(i===PLANE?'plane ':'helicopter ')+side+' arm flipped '+flip);
    assert.ok(inside>.13,(i===PLANE?'plane ':'helicopter ')+side+' arm through the trunk '+inside);
    assert.ok(flex>28,(i===PLANE?'plane ':'helicopter ')+side+' elbows locked '+flex);
  }
});

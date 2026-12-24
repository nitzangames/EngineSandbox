import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { aircraft, heliSections, heliSection } from '../src/aircraft.js';
import { practiceAircraft } from '../src/art/practiceAircraft.js';
import { createWalker } from '../src/walking/controller.js';
import { createFlight, canBail, canExit, HELI as i, PLANE, nearestAircraft, resetFlight,
  stepBailout, stepFlight, useAircraft } from '../src/walking/flight.js';

function fly(f,n,pitch=0,yaw=0,lift=0,bank=0){
  for(let k=0;k<n;k++)stepFlight(f,pitch,yaw,lift,bank);
}
function hover(side=1){
  const f=createFlight(),w=createWalker(),d=f.current;
  w.x=d.x[i]+side*3.4;w.z=-2.65;
  assert.ok(useAircraft(f,w) && f.pilot===i);
  fly(f,410,0,0,1);
  fly(f,40);
  assert.ok(d.y[i]>35 && canBail(f) && canExit(f));
  return {f,w,d};
}

test('cyclic moves sideways without yaw and turning does not rotate momentum instantly',()=>{
  for(const sign of [-1,1]){
    const {f,d}=hover();
    const x=d.x[i],height=d.y[i];
    fly(f,90,0,0,0,sign);
    assert.ok(sign*(d.x[i]-x)>9 && sign*d.roll[i]<-.16);
    assert.equal(d.yaw[i],0);assert.equal(d.z[i],0);
    fly(f,25,1,sign);
    assert.ok(sign*d.yaw[i]<-.6 && sign*d.fx[i]>.8 && d.fz[i]<0);
    assert.equal(d.y[i],height);
    fly(f,180);
    assert.equal(d.speed[i],0);
    assert.ok(Math.abs(d.roll[i])+Math.abs(d.pitch[i])<1e-6);
  }
});

test('manual flight keeps tilt, converts rotor thrust to drift and recovers to a hover',()=>{
  const {f,d}=hover();
  stepFlight(f,0,0,0,0,true);
  assert.ok(!f.hoverAssist);
  fly(f,14,1,0,0,-1);
  const pitch=d.pitch[i],roll=d.roll[i],height=d.y[i],speed=d.speed[i];
  fly(f,80);
  assert.ok(d.speed[i]>speed+5 && d.y[i]<height && d.z[i]<0 && d.fx[i]<0);
  assert.equal(d.pitch[i],pitch);assert.equal(d.roll[i],roll);
  fly(f,50,0,1,1);
  assert.ok(d.yaw[i]<-1 && f.vy[i]>0);
  stepFlight(f,0,0,0,0,true);
  fly(f,240);
  assert.ok(f.hoverAssist && !d.speed[i] && !f.vy[i] && !d.roll[i] && !d.pitch[i]);
});

test('full manual roll passes inverted and a rotor strike breaks the helicopter',()=>{
  const {f,d}=hover();
  stepFlight(f,0,0,0,0,true);
  fly(f,90,0,0,0,1);
  assert.ok(d.roll[i]<-Math.PI && f.vy[i]<-10);
  fly(f,90,0,0,0,1);
  assert.ok(d.roll[i]<-2*Math.PI && !f.impact);
  fly(f,180);
  assert.ok(f.impact && f.wrecks[i].active && !f.wreck.active);
  assert.ok(!canExit(f));
});

test('a banked exit inherits the rotating door and velocity, with an independent unpowered descent',()=>{
  for(const side of [-1,1]){
    const {f,w,d}=hover(side),door=aircraft[i];
    fly(f,34,0,-1);
    fly(f,60,1,0,1,1);
    const {root}=practiceAircraft(i);
    root.rotation.set(d.pitch[i],d.yaw[i],d.roll[i],'YXZ');
    const pivot=new Vector3(d.x[i],d.y[i]+1.4,d.z[i]);
    const exit=new Vector3(side*door.doorX,0,door.doorZ).applyQuaternion(root.quaternion).add(pivot);
    const velocity=new Vector3(5*side,0,0).applyQuaternion(root.quaternion)
      .add(new Vector3(d.speed[i]*d.fx[i],f.vy[i]+.8,d.speed[i]*d.fz[i]));
    assert.ok(useAircraft(f,w,true) && f.bailed && f.pilot<0 && f.transfer.index<0);
    assert.ok(exit.distanceTo(new Vector3(w.x,w.y+1.14,w.z))<1e-6);
    assert.ok(velocity.distanceTo(new Vector3(w.vx,w.verticalVelocity,w.vz))<1e-6);
    const empty=structuredClone(f),start=d.z[i];
    for(let k=0;k<860;k++){
      stepFlight(f,1,-1,1,1,true);
      stepFlight(empty,0,0,0);
      stepBailout(f,w,k===15 || k===90 || k===120);
      if(k===45)assert.ok(d.z[i]<start && d.rpm[i]<.5 && !d.rpm[PLANE]);
    }
    assert.deepEqual(f.current,empty.current);
    assert.deepEqual(f.wrecks,empty.wrecks);
    assert.ok(!f.bailed && !f.dead && !w.y && f.wrecks[i].active && !f.impact);
    w.x=d.x[i]+door.doorX;w.z=d.z[i]+door.doorZ;
    assert.equal(nearestAircraft(f,w),-1);
    w.x=d.x[PLANE]-3;w.z=-2;
    assert.ok(useAircraft(f,w) && f.pilot===PLANE);
    fly(f,40,1);
    assert.ok(d.speed[PLANE]>0);
  }
});

test('hover bailout without a canopy is fatal and debris settles before reset',()=>{
  const {f,w,d}=hover(),wreck=f.wrecks[i];
  assert.ok(useAircraft(f,w,true));
  const below=createWalker();
  below.x=d.x[i]+2;below.z=-1;
  assert.equal(nearestAircraft(f,below),-1);
  for(let k=0;k<710;k++){
    stepFlight(f,0,0,0);
    stepBailout(f,w);
  }
  assert.ok(f.dead && !f.bailed && wreck.active && !f.wreck.active);
  const {sections}=practiceAircraft(i),poses=wreck.current,bounds=new Box3();
  assert.equal(sections.length,heliSections.length);
  for(let j=0;j<sections.length;j++){
    const p=f.parts[wreck.first+j],b=heliSections[j],part=sections[j];
    assert.ok(p.w>0 && Math.abs(p.y)<1e-6,'ground contact '+j);
    part.rotation.set(poses.pitch[j],poses.yaw[j],poses.roll[j],'YXZ');
    part.position.set(poses.x[j],poses.y[j],poses.z[j]).sub(new Vector3(b.x,b.y+b.h/2,b.z).applyQuaternion(part.quaternion));
    const floor=bounds.setFromObject(part,true).min.y;
    assert.ok(floor>-.02 && floor<.04,'geometry '+j+' floor '+floor);
  }
  assert.ok(poses.x[heliSection.boom]!==poses.x[heliSection.cabin]);
  resetFlight(f);
  assert.equal(f.wrecks[i].current,poses);
  assert.deepEqual(f,createFlight());
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { carTypes, doorFit, doorTicks } from '../src/cars.js';
import { createCarPractice, practiceCars, impactCars, handleGap, rolloutTicks, releaseGap } from '../src/walking/carPractice.js';
import { overlapsVehicle } from '../src/carMotion.js';
import { SHOULDER } from '../src/walking/traversal.js';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { groundAt } from '../src/walking/ground.js';
import { obstruction } from '../src/walking/equipment.js';
import { VAULT_END } from '../src/walking/vault.js';

function until(lot,w,stage){
  for(let t=0;t<400 && lot.stage!==stage;t++)lot.tick(w);
  assert.equal(lot.stage,stage);
}

test('studio parking puts contacts, camera and shots at the new heading, then resets every slot',()=>{
  const lot=createCarPractice(),d=lot.d,w=createWalker();
  const height=(i)=>groundAt(d.x[i],d.z[i],lot.surfaces);
  for(const car of practiceCars){
    const i=car.id;
    const spec=carTypes[car.body];
    assert.equal(height(i),spec.roof);
    w.x=car.x;w.z=car.z+2;
    assert.equal(lot.nearest(w),i);
    assert.ok(lot.interact(w));
    assert.equal(lot.stage,'approach');
    assert.equal(height(i),spec.roof);
    until(lot,w,'drive');
    assert.equal(height(i),0);
    for(let n=0;n<80;n++)lot.tick(w,1,n>50?.38:0,false);
    assert.ok(lot.moving);
    for(let n=0;n<60;n++)lot.tick(w,0,0,true);
    assert.ok(lot.interact(w));
    assert.equal(lot.stage,'exit');
    until(lot,w,'foot');
    assert.equal(lot.vehicle,-1);
    assert.notEqual(d.yaw[i],car.yaw);
    assert.equal(groundAt(car.x,car.z,lot.surfaces),0);
    assert.equal(height(i),spec.roof);
    assert.equal(groundAt(w.x,w.z,lot.surfaces),0);
    const dist=obstruction(w.x,1.21,w.z,Math.sin(w.yaw),0,Math.cos(w.yaw),5,[],lot.surfaces);
    assert.ok(Math.abs(dist-(handleGap-.055))<.001);
    lot.reset();
    assert.equal(d.px[i],car.x);assert.equal(d.pz[i],car.z);
    assert.equal(d.prevYaw[i],car.yaw);assert.equal(d.speed[i],0);
    assert.equal(d.travel[i],0);
  }
});

test('roll out through the driver door of every body, forward and in reverse, then run',()=>{
  for(const car of practiceCars)for(const direction of [1,-1]){
    const lot=createCarPractice([{...car,id:0}]),d=lot.d,w=createWalker();
    w.x=car.x+2*Math.cos(car.yaw);w.z=car.z-2*Math.sin(car.yaw);
    w.bodyClearance=.3;w.cameraSprint=w.forwardMantle=1;w.combatMoves=Number(direction<0);
    assert.ok(lot.interact(w));assert.equal(lot.side,1);until(lot,w,'drive');
    for(let n=0;n<80;n++)lot.tick(w,direction,n>68?.38:0);
    const speed=Math.abs(d.speed[0]),yaw=d.yaw[0],c=Math.cos(yaw),s=Math.sin(yaw);
    assert.ok(lot.interact(w));assert.equal(lot.stage,'rollout');
    assert.equal(lot.side,-1);assert.equal(lot.progress(0),0);
    for(let n=0;n<rolloutTicks;n++){
      assert.equal(lot.interact(w),false);
      lot.tick(w,-direction,-1,true);
    }
    assert.equal(lot.stage,'foot');assert.equal(lot.vehicle,-1);assert.equal(lot.closing,0);
    assert.equal(d.yaw[0],yaw);assert.ok(d.speed[0]*direction>2 && Math.abs(d.speed[0])<speed);
    assert.equal(d.braking[0],0);assert.equal(d.steer[0],0);
    assert.equal(w.impact,SHOULDER);assert.equal(lot.nearest(w),-1);
    assert.ok(Math.abs(c*(w.x-d.x[0])-s*(w.z-d.z[0])+carTypes[car.body].width/2+releaseGap)<1e-6);
    assert.ok(w.vx*c-w.vz*s < -3 && (-s*w.vx-c*w.vz)*direction>3);
    assert.ok(w.speed<7);
    const x=w.x,z=w.z;
    for(let n=0;n<40;n++){
      lot.tick(w);
      stepWalker(w,-s*direction,-c*direction,STEP,'run',false,yaw+Math.PI,false,[],lot.surfaces);
      assert.ok(!overlapsVehicle(d,-1,w.x,0,w.z,1,0,.31,.31,1.8));
      assert.equal(w.groundY,0);
    }
    assert.equal(lot.closing,-1);assert.equal(w.impact,0);
    assert.ok((w.x-x)*c-(w.z-z)*s < -1.5);
    if(direction>0)assert.ok(w.speed>5);
  }
});

test('rollout forecasts a blocked landing beyond an open door without changing the live fleet',()=>{
  const lot=createCarPractice(),d=lot.d,w=createWalker();
  lot.interact(w);until(lot,w,'drive');
  d.yaw.fill(0);d.speed[0]=12;d.vz[0]=-12;d.x[2]=15;
  d.x[1]=-3.7;d.z[1]=d.z[0]-6;
  assert.equal(lot.interact(w),false);assert.match(lot.notice,/No room/);
  assert.equal(lot.stage,'drive');assert.equal(d.z[0],practiceCars[0].z);assert.equal(d.speed[0],12);
  d.x[1]=-15;
  assert.ok(lot.interact(w));lot.tick(w);lot.reset();
  assert.equal(lot.stage,'foot');assert.equal(lot.closing,-1);
  assert.equal(d.speed[0],0);assert.equal(lot.progress(1),0);
});

test('an empty car keeps moving and damages another car only at actual contact',()=>{
  const lot=createCarPractice(impactCars),w=createWalker(),d=lot.d;
  lot.interact(w);until(lot,w,'drive');
  for(let n=0;n<74;n++)lot.tick(w,1);
  assert.ok(lot.interact(w));until(lot,w,'foot');
  const start=d.x[0];
  assert.ok(!d.damage[0] && !d.damage[1]);
  for(let n=0;n<240;n++)lot.tick(w);
  assert.ok(d.x[0]>start+3 && d.x[1]>impactCars[1].x);
  assert.ok(d.damage[0]>0 && d.damage[1]>0);
  assert.equal(d.speed[0],0);
});

test('from the Cars start a single running jump reaches the red roof and carries through',()=>{
  const lot=createCarPractice(),w=createWalker(Math.PI);
  w.forwardMantle=w.cameraSprint=1;w.bodyClearance=.3;
  let climbed=false,ran=false;
  for(let n=0;n<114;n++){
    stepWalker(w,0,-1,STEP,'run',n===26,Math.PI,false,[],lot.surfaces);
    if(w.vaultTime<VAULT_END)climbed=true;
    if(w.groundY>=1.43 && w.speed>5.3)ran=true;
  }
  assert.ok(climbed && ran);
  assert.ok(w.z< -7 && w.groundY===0);
});

test('studio exits use the open door and stay seated if both sides are blocked',()=>{
  const lot=createCarPractice(),d=lot.d,w=createWalker();
  lot.interact(w);until(lot,w,'drive');
  d.yaw.fill(0);
  for(const i of [1,2]) { d.x[i]=i===1?-2.2:2.2;d.z[i]=d.z[0]; }
  assert.ok(!lot.interact(w));assert.equal(lot.vehicle,0);
  d.x[1]=-10;
  assert.ok(lot.interact(w));assert.equal(lot.side,-1);
  until(lot,w,'foot');assert.ok(w.x< -1.3);
});

test('both sides of each model approach the latch, gate throttle, exit on the driver side, and reset mid-entry',()=>{
  for(const v of practiceCars)for(const side of [-1,1]){
    const lot=createCarPractice(),w=createWalker(),fit=doorFit[v.body];
    w.x=v.x+Math.cos(v.yaw)*side*2;
    w.z=v.z-Math.sin(v.yaw)*side*2;
    assert.ok(lot.interact(w));
    assert.equal(lot.side,side);
    until(lot,w,'enter');
    const x=w.x,z=w.z;
    assert.ok(Math.abs((x-v.x)*Math.sin(v.yaw)+(z-v.z)*Math.cos(v.yaw)-fit.back+.06)<1e-6);
    for(let n=0;n<doorTicks(side);n++){
      assert.equal(lot.interact(w),false);
      lot.tick(w,1,1);
      assert.equal(lot.d.x[v.id],v.x);
      assert.equal(lot.d.z[v.id],v.z);
      assert.equal(lot.d.speed[v.id],0);
    }
    assert.equal(lot.vehicle,v.id);
    assert.ok(lot.interact(w));
    assert.equal(lot.stage,'exit');assert.equal(lot.side,-1);
    until(lot,w,'foot');
    const localX=(w.x-v.x)*Math.cos(v.yaw)-(w.z-v.z)*Math.sin(v.yaw);
    assert.ok(Math.abs(localX+carTypes[v.body].width/2+handleGap)<1e-6);
    assert.ok(lot.interact(w));until(lot,w,'enter');
    for(let n=0;n<42;n++)lot.tick(w);
    lot.reset();
    assert.equal(lot.target,-1);assert.equal(lot.progress(.5),0);
    assert.equal(groundAt(v.x,v.z,lot.surfaces),carTypes[v.body].roof);
  }
});

test('a narrow obstacle beyond the foot position can still block the door swing',()=>{
  const lot=createCarPractice(),d=lot.d,w=createWalker();
  lot.interact(w);until(lot,w,'drive');
  d.yaw.fill(0);
  d.x[1]=-3.02;d.z[1]=d.z[0];
  assert.ok(lot.interact(w));assert.equal(lot.side,1);
  assert.equal(lot.progress(.5),1);
  until(lot,w,'foot');assert.ok(w.x>1.3);
});

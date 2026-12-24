import test from 'node:test';
import assert from 'node:assert/strict';
import { carTypes } from '../src/cars.js';
import { resolveCars } from '../src/carContacts.js';
import { overlapsVehicle } from '../src/carMotion.js';
import { createCarPractice, impactCars } from '../src/walking/carPractice.js';
import { createWalker } from '../src/walking/controller.js';
import { groundAt } from '../src/walking/ground.js';

function separated(d) {
  for(const v of d.world.vehicles)if(v.kind===0){
    const {width,length,roof}=carTypes[v.body],i=v.id;
    assert.ok(!overlapsVehicle(d,i,d.x[i],d.y[i],d.z[i],Math.cos(d.yaw[i]),Math.sin(d.yaw[i]),
      width/2,length/2,roof),v.name+' overlaps another car');
  }
}

function driving(){
  const lot=createCarPractice(impactCars),w=createWalker();
  assert.ok(lot.interact(w));
  for(let n=0;n<300 && lot.stage!=='drive';n++)lot.tick(w);
  assert.equal(lot.vehicle,0);
  return {lot,w,d:lot.d};
}

test('a square hit conserves momentum, moves the heavier SUV less and leaves both cars facing straight',()=>{
  const {d}=createCarPractice(impactCars);
  d.x[1]=4;
  d.vx[0]=d.speed[0]=22;
  d.vx[1]=d.speed[1]=-4;
  const momentum=()=>carTypes.sprint.mass*d.vx[0]+carTypes.trail.mass*d.vx[1];
  const before=momentum();
  resolveCars(d,0,0);
  separated(d);
  assert.ok(Math.abs(momentum()-before)<1e-8);
  assert.ok(d.vx[1]>d.vx[0] && d.vx[1]+4<22-d.vx[0]);
  assert.ok(Math.abs(d.spin[0])+Math.abs(d.spin[1])<1e-8);
  assert.ok(Math.abs(d.speed[0]-d.vx[0])<1e-5);
  assert.ok(d.pitchRate[0]<0 && d.pitchRate[1]>0);
});

test('a sideswipe preserves forward travel, a corner strike turns the car, and separating cars never bounce twice',()=>{
  const {d}=createCarPractice(impactCars);
  d.x[1]=1.3;d.z[1]=d.z[0]+1.85;
  d.vx[0]=d.speed[0]=25;d.vz[0]=3;
  resolveCars(d,0,0);
  separated(d);
  assert.ok(d.vx[0]>24 && d.vz[0]<2 && d.vz[1]>0);
  assert.ok(Math.abs(d.spin[1])>.1);
  d.z[1]=d.z[0]+1.85;
  d.vz[0]=-3;d.vz[1]=2;
  const spin=d.spin[1];
  resolveCars(d,0,0);
  separated(d);
  assert.equal(d.vz[0],-3);assert.equal(d.spin[1],spin);
});

test('reverse contact moves the parked car backwards and ignores vehicles above the road',()=>{
  const {lot,w,d}=driving();
  d.x[1]=-5;d.x[2]=-4;d.y[2]=3;
  for(let n=0;n<85;n++){lot.tick(w,-1);separated(d);}
  assert.ok(d.x[1]<-6 && d.travel[1]<-1);
  assert.equal(d.x[2],-4);
  for(let n=0;n<120;n++)lot.tick(w,1);
  assert.ok(d.x[0]>0);
});

test('an impact can pass through three cars at top speed without tunnelling or leaving them interlocked',()=>{
  const {lot,w,d}=driving();
  d.x.set([0,4.1,8.6]);d.z.fill(-4.3);d.yaw.fill(-Math.PI/2);
  d.speed[0]=d.vx[0]=carTypes.sprint.maxSpeed;
  lot.tick(w,1);separated(d);
  assert.ok(d.vx[2]>5 && d.x[0]<d.x[1] && d.x[1]<d.x[2]);
  for(let n=0;n<240;n++){
    lot.tick(w,0,0,true);separated(d);
    if(n===0)assert.ok(d.px[2]<d.x[2] && d.prevTravel[2]<d.travel[2]);
  }
  for(const i of [0,1,2])assert.ok(!d.vx[i] && !d.vz[i] && !d.spin[i]);
});

test('the impact drill updates moving roofs, coasts during exit, settles and resets all samples',()=>{
  const {lot,w,d}=driving();
  for(let n=0;n<140;n++){
    lot.tick(w,Number(n<112),0,n>=124);
    separated(d);
    assert.equal(groundAt(d.x[1],d.z[1],lot.surfaces),carTypes.trail.roof);
    assert.equal(groundAt(d.x[2],d.z[2],lot.surfaces),carTypes.coupe.roof);
  }
  const hit=d.x[1];
  assert.ok(hit>impactCars[1].x+2 && d.yaw[2]>impactCars[2].yaw+.4);
  assert.equal(groundAt(impactCars[1].x,impactCars[1].z,lot.surfaces),0);
  assert.ok(lot.interact(w));
  for(let n=0;n<220;n++)lot.tick(w);
  assert.equal(lot.stage,'foot');assert.ok(d.x[1]>hit+.4);
  assert.equal(groundAt(w.x,w.z,lot.surfaces),0);
  assert.equal(groundAt(d.x[0],d.z[0],lot.surfaces),carTypes.sprint.roof);
  for(const i of [0,1,2]){
    assert.equal(d.x[i],d.px[i]);assert.equal(d.yaw[i],d.prevYaw[i]);
    assert.ok(!d.vx[i] && !d.vz[i] && !d.spin[i] && !d.roll[i] && !d.pitch[i]);
  }
  lot.reset();
  for(const {id:i,x,z,yaw} of impactCars){
    assert.equal(d.px[i],x);assert.equal(d.pz[i],z);assert.equal(d.prevYaw[i],yaw);
    assert.ok(!d.travel[i] && !d.prevTravel[i] && !d.rollRate[i] && !d.pitchRate[i]);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { blastRadius, burnSeconds, ignite, rolloverSeconds, stepFires } from '../src/carFire.js';
import { createCarPractice, rolloverCars, rolloutTicks } from '../src/walking/carPractice.js';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { groundAt } from '../src/walking/ground.js';
import { carTypes } from '../src/cars.js';

const damageTicks=Math.round(rolloverSeconds/STEP), burnTicks=Math.round(burnSeconds/STEP);

function flip(initialDamage=0){
  const lot=createCarPractice(rolloverCars),d=lot.d,w=createWalker();
  w.x=rolloverCars[0].x;
  assert.ok(lot.interact(w));
  for(let t=0;t<400 && lot.stage!=='drive';t++)lot.tick(w);
  assert.equal(lot.vehicle,0);
  d.damage[0]=initialDamage;
  let upsideDownInFlight=false;
  for(let t=0;t<400 && !d.inverted[0];t++){
    if(d.airborne[0] && Math.abs(d.bank[0])>Math.PI/2){
      upsideDownInFlight=true;
      assert.equal(d.damage[0],initialDamage);
      assert.equal(d.fuse[0],0);
    }
    lot.tick(w,1);
  }
  assert.ok(upsideDownInFlight && d.inverted[0] && !d.airborne[0]);
  assert.equal(d.fuse[0],0);
  assert.ok(d.damage[0]>initialDamage && d.damage[0]<initialDamage+.01);
  return {lot,d,w};
}

test('roof damage adds to previous hits before starting a full fire countdown',()=>{
  for(const initial of [0,.5]){
    const {lot,w,d}=flip(initial);
    const ticks=(1-initial)*damageTicks;
    for(let n=1;n<ticks;n++){
      assert.equal(d.fuse[0],0);
      assert.ok(Math.abs(d.damage[0]-(initial+n/damageTicks))<1e-8);
      lot.tick(w,1,1);
    }
    assert.equal(d.damage[0],1);
    assert.equal(d.fuse[0],burnSeconds);
    assert.equal(d.speed[0],0);
    assert.equal(d.yaw[0],0);
    for(let n=1;n<burnTicks;n++)lot.tick(w);
    assert.equal(d.wreck[0],0);
    lot.tick(w);
    assert.equal(d.wreck[0],1);
  }
});

test('upright cars keep their existing damage and reset cancels a pending rollover fire',()=>{
  const {lot,w,d}=flip();
  d.damage[1]=.75;
  for(let n=0;n<damageTicks/2;n++)lot.tick(w);
  assert.equal(d.damage[1],.75);
  assert.ok(d.damage[0]>.49 && !d.fuse[0]);
  lot.reset();
  for(let n=0;n<damageTicks+burnTicks;n++)lot.tick(w);
  for(const field of [d.damage,d.inverted,d.fuse,d.wreck])assert.ok(field.every(x=>!x));
});

test('escape the sliding roof, sprint clear, and leave the burning fleet ticking on foot',()=>{
  const {lot,w,d}=flip();
  assert.ok(d.speed[0]>10 && lot.interact(w));
  assert.equal(lot.side,1);
  for(let i=0;i<rolloutTicks;i++)lot.tick(w);
  assert.equal(lot.stage,'foot');
  assert.ok(w.impact && w.x>d.x[0]+1.5);
  assert.equal(lot.nearest(w),-1);
  for(let t=0;t<360;t++){
    lot.tick(w);
    stepWalker(w,0,-1,STEP,'run',false,Math.PI,false,[],lot.surfaces);
  }
  assert.ok(Math.hypot(w.x-d.x[0],w.z-d.z[0])>blastRadius);
  assert.ok(d.damage[0]>.75 && !d.fuse[0]);
  for(let n=0;n<damageTicks;n++)lot.tick(w);
  assert.equal(lot.health,100);
  assert.equal(d.wreck[0],1);assert.ok(d.fuse[1]>0);
  assert.ok(d.damage[2]>0 && d.damage[2]<1);
  assert.ok(d.x[1]<rolloverCars[1].x);
  assert.equal(groundAt(d.x[0],d.z[0],lot.surfaces),carTypes.sprint.roof);
  for(let n=0;n<340;n++)lot.tick(w);
  assert.deepEqual([...d.wreck],[1,1,1]);
  assert.equal(lot.health,100);
  w.x=d.x[0];w.z=d.z[0]+3;
  assert.equal(lot.interact(w),false);
});

test('staying in the car is lethal, reset restores the driver and the entire fleet',()=>{
  const {lot,w,d}=flip();
  for(let t=0;t<damageTicks+burnTicks-10;t++)lot.tick(w,1,1);
  assert.equal(lot.health,100);assert.equal(d.wreck[0],0);
  assert.equal(d.speed[0],0);
  assert.equal(d.yaw[0],0);
  for(let t=0;t<12;t++)lot.tick(w);
  assert.equal(lot.health,0);assert.equal(d.wreck[0],1);
  assert.ok(!lot.interact(w));
  lot.reset();
  assert.equal(lot.health,100);assert.equal(lot.stage,'foot');
  for(const field of [d.damage,d.crush,d.inverted,d.bank,d.wreck,d.fuse,d.blastAge,d.blastX,d.blastZ,d.burnDuration])
    assert.ok(field.every(x=>!x));
  for(let t=0;t<400;t++)lot.tick(w);
  assert.ok(d.wreck.every(x=>!x));
});

test('escape uses the opposite door if the inverted driver side is blocked',()=>{
  const {lot,w,d}=flip();
  for(let t=0;t<100;t++)lot.tick(w);
  d.x[1]=d.x[0]+2.25;d.z[1]=d.z[0];
  assert.ok(lot.interact(w));
  assert.equal(lot.side,-1);
  for(let t=0;t<rolloutTicks;t++)lot.tick(w);
  assert.ok(w.x<d.x[0]-1.5 && w.vx<0);
});

test('a blast applies once with distance falloff, no damage outside the sphere and no immediate chain',()=>{
  const lot=createCarPractice(rolloverCars),d=lot.d;
  for(const [distance,expected] of [[0,110],[5,78],[9,26],[blastRadius,0],[13,0]]){
    lot.reset();
    d.x[0]=d.z[0]=0;d.x[1]=3;d.z[1]=0;d.x[2]=blastRadius;d.z[2]=0;
    ignite(d,0,STEP);
    const hit=stepFires(d,STEP,0,.75,distance);
    assert.equal(hit,expected);
    assert.equal(d.fuse[1],2.5);assert.ok(!d.wreck[1] && d.vx[1]>0);
    assert.equal(d.damage[2],0);assert.equal(d.vx[2],0);
    const kick=d.vx[1];
    assert.equal(stepFires(d,STEP,0,.75,distance),0);
    assert.equal(d.vx[1],kick);
  }
});

test('a late escape can take splash damage and a fatal hit triggers a fall',()=>{
  for(const distance of [2,7]){
    const {lot,w,d}=flip();
    for(let t=0;t<damageTicks+100;t++)lot.tick(w);
    assert.ok(d.fuse[0]>0);
    assert.ok(lot.interact(w));
    for(let t=0;t<rolloutTicks;t++)lot.tick(w);
    w.x=d.x[0]+distance;w.z=d.z[0];
    for(let t=0;t<248;t++)lot.tick(w);
    if(distance===2){
      assert.equal(lot.health,0);assert.ok(lot.impact.current.fall>0);
    }else assert.ok(lot.health>0 && lot.health<100);
  }
});

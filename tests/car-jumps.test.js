import assert from 'node:assert/strict';
import test from 'node:test';
import { jumpRamps } from '../src/carJumps.js';
import { carTypes } from '../src/cars.js';
import { createCarPractice, jumpCars } from '../src/walking/carPractice.js';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { groundAt, surfaceHit } from '../src/walking/ground.js';

function drive(i=0){
  const lot=createCarPractice(jumpCars),w=createWalker();
  w.x=jumpCars[i].x;
  assert.ok(lot.interact(w));
  for(let n=0;n<350 && lot.stage!=='drive';n++)lot.tick(w);
  assert.equal(lot.vehicle,i);
  return {lot,w,d:lot.d};
}

test('each ramp follows its painted grade, launches on the tangent and lands on its springs',()=>{
  for(const v of jumpCars){
    const i=v.id,{lot,w,d}=drive(i);
    const p=jumpRamps.find(r=>r.x===v.x);
    let peak=0,compressed=false;
    for(let n=0;n<240 && !d.airborne[i];n++){
      const y=d.y[i];lot.tick(w,1);
      assert.equal(d.py[i],y);
      if(d.ramp[i] && d.z[i]<p.front-2){
        assert.ok(Math.abs(d.y[i]-groundAt(d.x[i],d.z[i],jumpRamps))<1e-6);
        assert.ok(!d.airborne[i]);
      }
    }
    assert.ok(d.airborne[i] && d.vy[i]>0);
    assert.equal(d.bank[i],0);assert.equal(d.bankRate[i],0);
    assert.ok(d.takeoffPitchRate[i]<0);
    assert.equal(lot.interact(w),false);
    const vx=d.vx[i],vz=d.vz[i],vy=-vz*p.backY/(p.front-p.back);
    const flight=(vy+Math.sqrt(vy*vy+2*9.81*p.backY))/9.81;
    for(let n=0;n<300 && d.airborne[i];n++){
      peak=Math.max(peak,d.y[i]);
      lot.tick(w,-1,1,true);
      assert.equal(d.vx[i],vx);assert.equal(d.vz[i],vz);assert.equal(d.yaw[i],0);
    }
    assert.ok(Math.abs(peak-p.backY-vy*vy/19.62)<.002);
    assert.ok(Math.abs(d.airTime[i]-flight)<.0001);
    assert.ok(Math.abs(d.airDistance[i]+vz*flight)<.001);
    assert.equal(d.y[i],0);assert.equal(d.vy[i],0);
    for(let n=0;n<140;n++){
      compressed ||= d.compression[i]<-.02;
      lot.tick(w,0,0,true);
    }
    assert.ok(compressed);assert.equal(d.compression[i],0);
    assert.equal(d.speed[i],0);assert.equal(d.damage[i],0);
    assert.ok(lot.interact(w));assert.equal(lot.stage,'exit');
  }
});

test('straddling either edge carries roll through takeoff and starts damage on roof contact',()=>{
  for(const v of jumpCars)for(const side of [-1,1]){
    const i=v.id,{lot,w,d}=drive(i);
    const p=jumpRamps.find(r=>r.x===v.x);
    // Centre outside the painted edge, both inside tyres still supported.
    d.x[i]+=side*(p.w/2+.2);
    let climbing=false;
    for(let n=0;n<260 && !d.airborne[i];n++){
      const bank=d.bank[i];
      lot.tick(w,1);
      assert.equal(d.prevBank[i],bank);
      if(d.ramp[i] && -side*d.bank[i]>.2)climbing=true;
    }
    assert.ok(climbing && d.airborne[i] && d.z[i]<=p.back);
    const angle=-side*d.bank[i],rate=-side*d.bankRate[i],grade=d.grade[i];
    assert.ok(angle>.3 && rate>0);
    for(let n=0;n<18;n++)lot.tick(w,0,-side,true);
    assert.ok(-side*d.bank[i]>angle+.02 && -side*d.bankRate[i]<rate);
    assert.ok(d.grade[i]<grade);
    for(let n=0;n<240 && d.airborne[i];n++)lot.tick(w,1);
    assert.ok(!d.airborne[i] && d.landed[i] && !d.fuse[i]);
    assert.equal(d.inverted[i],-side);
    for(let n=0;n<160;n++)lot.tick(w,0,0,true);
    assert.ok(d.damage[i]>.3 && d.damage[i]<.4 && !d.fuse[i]);
    assert.equal(d.bank[i],-side*Math.PI);
    for(const field of [d.bankRate,d.y,d.pitch,d.roll,d.compression,d.speed])assert.equal(field[i],0);
    assert.ok(lot.interact(w));assert.equal(lot.stage,'rollout');
  }
});

test('a shallow edge clip still lands on two tyres and recovers without igniting',()=>{
  for(const side of [-1,1]){
    const {lot,w,d}=drive();
    d.x[0]=side*3.4;
    for(let n=0;n<260 && !d.airborne[0];n++)lot.tick(w,1);
    assert.ok(d.airborne[0]);
    for(let n=0;n<240 && d.airborne[0];n++)lot.tick(w,1);
    assert.ok(d.landed[0] && d.y[0]>.2 && side*d.bankRate[0]>0);
    for(let n=0;n<160;n++)lot.tick(w,0,0,true);
    assert.equal(d.bank[0],0);assert.equal(d.y[0],0);assert.equal(d.fuse[0],0);assert.equal(d.damage[0],0);
    assert.ok(lot.interact(w));assert.equal(lot.stage,'exit');
  }
});

test('a clear miss stays level and resetting a banked jump clears angular state',()=>{
  const {lot,w,d}=drive();
  d.x[0]=5.2;
  for(let n=0;n<190;n++){
    lot.tick(w,1);
    assert.equal(d.y[0],0);assert.equal(d.bank[0],0);
  }
  assert.ok(d.z[0]<jumpRamps[1].back);
  const run=drive();
  run.d.x[0]=-4;
  for(let n=0;n<180;n++)run.lot.tick(run.w,1);
  assert.ok(run.d.bank[0]>.2 && run.d.airborne[0]);
  run.lot.reset();
  for(const field of [run.d.bank,run.d.prevBank,run.d.bankRate,run.d.takeoffPitchRate])assert.equal(field[0],0);
});

test('longitudinal load moves to the rear under power and to the front on braking',()=>{
  const dive=[];
  for(const v of jumpCars){
    const i=v.id,{lot,w,d}=drive(i);
    for(let n=0;n<42;n++)lot.tick(w,1);
    assert.ok(d.pitch[i]>.008);
    // Compare chassis response at matching speed on flat ground.
    d.vz[i]=-10;d.speed[i]=10;
    for(let n=0;n<15;n++)lot.tick(w,0,0,true);
    assert.ok(!d.grade[i] && d.pitch[i]<-.01);
    dive[i]=-d.pitch[i];
    for(let n=0;n<100;n++)lot.tick(w,0,0,true);
    assert.equal(d.pitch[i],0);
    for(let n=0;n<24;n++)lot.tick(w,-1);
    assert.ok(d.pitch[i]<-.008);
  }
  assert.ok(dive[1]>dive[2],'higher SUV transfers more weight than the low coupe');
});

test('slow approach, braking on the grade and reversing down do not trigger a jump',()=>{
  const {lot,w,d}=drive();
  for(let n=0;n<500 && d.z[0]>-31;n++)lot.tick(w,.2);
  for(let n=0;n<80;n++)lot.tick(w,0,0,true);
  assert.ok(d.ramp[0] && d.y[0]>.4 && !d.speed[0]);
  assert.equal(lot.interact(w),false);
  for(let n=0;n<100;n++)lot.tick(w,-1);
  assert.ok(d.z[0]>-27 && !d.ramp[0] && !d.y[0] && !d.airTime[0]);
});

test('a glancing jump carries lateral momentum and reset clears all airborne samples',()=>{
  const {lot,w,d}=drive();
  for(let n=0;n<200 && !d.airborne[0];n++)lot.tick(w,1,d.z[0]<-28?.35:0);
  assert.ok(d.vx[0]>1 && d.airborne[0]);
  const x=d.x[0],vx=d.vx[0];
  for(let n=0;n<24;n++)lot.tick(w,0,-1,true);
  assert.ok(Math.abs(d.x[0]-x-vx*24*STEP)<.001);
  lot.reset();
  for(const field of [d.y,d.py,d.vy,d.airborne,d.grade,d.prevGrade,d.ramp,d.airTime,d.airDistance,d.compression,d.landed])
    assert.ok(field.every(value=>value===0));
});

test('an unoccupied car can launch after a rolling exit, land and coast to rest',()=>{
  const {lot,w,d}=drive();
  for(let n=0;n<90;n++)lot.tick(w,1);
  assert.ok(lot.interact(w));
  for(let n=0;n<450;n++)lot.tick(w);
  assert.equal(lot.stage,'foot');
  assert.ok(d.airDistance[0]>4 && d.z[0]<-45);
  assert.ok(!d.y[0] && !d.speed[0] && !d.compression[0]);
});

test('a car cannot drive through the back or side, and the same wedge supports feet and rays',()=>{
  const p=jumpRamps[1];
  for(const side of [false,true]){
    const {lot,w,d}=drive();
    d.x[0]=side?-5.3:0;d.z[0]=side?-36:-47;
    d.yaw[0]=side?-Math.PI/2:Math.PI;
    for(let n=0;n<80;n++)lot.tick(w,1);
    const half=carTypes.sprint.length/2;
    assert.ok(side?d.x[0]<=p.x-p.w/2-half+.001:d.z[0]<=p.back-half+.001);
    assert.ok(!d.y[0] && !d.airTime[0]);
  }
  const lot=createCarPractice(jumpCars),w=createWalker(Math.PI);
  w.z=p.front+.1;
  const mid=(p.front+p.back)/2;
  assert.equal(groundAt(0,mid,lot.surfaces),p.backY/2);
  assert.ok(Math.abs(surfaceHit(p,0,5,mid,0,-1,0)-(5-p.backY/2))<.06);
  for(let n=0;n<100;n++)stepWalker(w,0,-1,STEP,'run',false,Math.PI,false,[],lot.surfaces);
  assert.ok(w.groundY>1.8 && w.speed>4.5);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { carTypes } from '../src/cars.js';
import { carRay, GLASS, marksPerCar, PANEL, shootCar, TYRE } from '../src/carShots.js';
import { burnSeconds, ignite } from '../src/carFire.js';
import { createCarPractice, rightTicks } from '../src/walking/carPractice.js';
import { createWalker, STEP } from '../src/walking/controller.js';
import { createEquipment, equipmentInput, LAUNCHER, PISTOL, stepEquipment } from '../src/walking/equipment.js';
import { laneX, obstacles, parkCars } from '../src/walking/motorPark.js';
import { SETTLED } from '../src/walking/reaction.js';

function setup(){
  const lot=createCarPractice(parkCars),d=lot.d,w=createWalker(Math.PI);
  w.x=laneX;
  const run=(ticks,forward=0,steer=0,stop=false,drift=false,hold=false)=>{
    for(let n=0;n<ticks;n++)lot.tick(w,forward,steer,stop,drift,hold);
  };
  const enter=()=>{
    assert.ok(lot.interact(w));
    run(340);
    assert.equal(lot.vehicle,0);
  };
  return {lot,d,w,run,enter};
}

test('a shot through a rear window can reach the opposite glass only on the next round',()=>{
  const {d,lot}=setup();
  const fire=()=>{
    d.rayCar=-1;
    const dist=carRay(d,laneX,1.1,0,0,0,-1,20);
    if(dist<20)shootCar(d,PISTOL,laneX,1.1,-dist);
    return dist;
  };
  const rear=fire();
  assert.equal(d.rayZone,GLASS+5);
  assert.equal(d.brokenGlass[0],32);
  const front=fire();
  assert.ok(front>rear+1);
  assert.equal(d.brokenGlass[0],48);
  assert.equal(fire(),20);
  assert.equal(d.markCount[0],0);
  lot.reset();
  assert.ok(!d.shardAge.some(Boolean) && !d.brokenGlass.some(Boolean));
  assert.equal(fire(),rear);
});

test('four independent sidewall strikes on an angled car leave the paint untouched',()=>{
  const {d,lot}=setup(),spec=carTypes.sprint;
  d.yaw[0]=.51;
  const c=Math.cos(.51),s=Math.sin(.51);
  for(let j=0;j<4;j++){
    const side=j%2?1:-1,z=(j<2?-1:1)*spec.axle;
    const ox=d.x[0]+3*side*c+z*s,oz=d.z[0]-3*side*s+z*c;
    const t=carRay(d,ox,.33,oz,-side*c,0,side*s,5);
    assert.equal(d.rayCar,0);
    assert.equal(d.rayZone,TYRE+j);
    shootCar(d,PISTOL,ox-t*side*c,.33,oz+t*side*s);
    assert.equal(d.flats[0],(2<<j)-1);
  }
  assert.equal(d.markCount[0],0);
  lot.reset();assert.ok(!d.flats.some(Boolean));
});

test('nearest body takes the hit, engine shots do more damage and marks wrap per car',()=>{
  const {d,lot}=setup();
  d.z[2]=-11;d.x[2]=laneX;
  const fire=(front)=>{
    const dz=front?1:-1,oz=front?-8:0;
    const t=carRay(d,laneX,.68,oz,0,0,dz,25);
    assert.equal(d.rayCar,0);
    assert.equal(d.rayZone,PANEL);
    const old=d.damage[0];
    shootCar(d,PISTOL,laneX,.68,oz+t*dz);
    return d.damage[0]-old;
  };
  const rear=fire(false);
  assert.ok(fire(true)>rear);
  for(let j=0;j<marksPerCar;j++)fire(false);
  assert.equal(d.fuse[0],burnSeconds);
  assert.equal(d.markCount[0],marksPerCar+2);
  assert.ok(!d.damage[2] && !d.marks.subarray(marksPerCar*4).some(Boolean));
  lot.reset();
  assert.ok(!d.marks.some(Boolean) && !d.fuse.some(Boolean));
});

test('gunfire checks cover first and a rocket damages nearby cars on detonation only',()=>{
  for(const blocked of [true,false]){
    const {d,lot,w}=setup(),k=createEquipment(false,true),input=equipmentInput();
    k.fleet=d;input.pitch=.32;input.focus=true;
    const wall={kind:'wall',x:laneX,y:0,z:-1.9,w:5,h:2,d:.14};
    const parts=blocked?[wall]:lot.course.parts;
    const step=(n)=>{for(let j=0;j<n;j++)stepEquipment(k,w,input,STEP,parts,lot.surfaces);};
    step(40);input.fire=true;step(1);input.fire=false;
    assert.equal(k.shots,1);
    if(blocked){assert.ok(!d.damage.some(Boolean));continue;}
    assert.equal(d.markCount[0],1);
    input.slot=LAUNCHER;step(1);input.slot=0;step(60);
    d.x[2]=laneX+3;d.z[2]=-2;d.yaw[2]=0;
    input.fire=true;step(1);input.fire=false;
    assert.ok(k.rocket>0 && d.damage[0]<.2 && !d.damage[2]);
    step(30);
    assert.equal(d.fuse[0],burnSeconds);
    assert.ok(d.damage[2]>0 && d.damage[2]<1 && !d.damage[1]);
  }
});

test('a slow bumper is stopped by the same barrier that blocks a runner',()=>{
  const {lot,d}=setup(),p=obstacles[0].part;
  d.z[0]=p.z+carTypes.sprint.length/2;
  d.vz[0]=-1.6;
  lot.course.tick(d,STEP);
  assert.equal(d.vz[0],0);
  assert.ok(d.z[0]>p.z+p.d/2+carTypes.sprint.length/2);
  assert.ok(lot.course.parts.includes(p) && lot.course.blocks(p.x,p.z,.37));
  assert.equal(lot.course.smashed,0);
});

test('smash lane removes only struck solids, then rear lock breaks traction and steering recovers',()=>{
  const {lot,d,run,enter}=setup();
  enter();run(216,1);
  assert.equal(lot.course.smashed,5);
  assert.ok(d.damage[0]>.15 && d.speed[0]>18);
  assert.deepEqual(lot.course.parts,obstacles.slice(5).map(b=>b.part));
  assert.equal(d.trails,0);
  run(34,1,1,false,true);
  assert.ok(d.handbrake[0] && d.slip[0]>.28 && d.trails>=64 && d.spin[0]<-.6);
  const angle=d.yaw[0];
  run(60,1);
  assert.ok(d.yaw[0]<angle && !d.handbrake[0] && d.slip[0]<.04);
  lot.reset();
  assert.equal(lot.course.parts.length,obstacles.length);
  assert.equal(lot.course.smashed+d.trails+d.clock,0);
});

test('a flat pulls to its own side, increases stopping distance and leaves rim traces',()=>{
  const stop=(flat)=>{
    const {d,run,enter}=setup();
    enter();d.x[0]=60;d.flats[0]=flat;d.speed[0]=18;d.vz[0]=-18;
    const start=d.z[0];
    run(90,0,0,true);
    assert.equal(d.vz[0],0);
    assert.equal(d.rim.some(Boolean),!!flat);
    return {dist:start-d.z[0],angle:d.yaw[0]};
  };
  const normal=stop(0),left=stop(1),right=stop(2);
  assert.ok(left.dist>normal.dist && right.dist>normal.dist);
  assert.ok(left.angle>0 && right.angle<0);
});

test('righting requires uninterrupted input, room, and a car that has not ignited',()=>{
  const {w,lot,d,run}=setup();
  d.inverted[0]=1;d.bank[0]=Math.PI;d.damage[0]=.31;w.z=d.z[0];w.x+=2;
  const hold=(n)=>run(n,0,0,false,false,true);
  hold(29);assert.ok(lot.righting>0);run(1);assert.equal(lot.righting,0);
  hold(rightTicks-1);
  assert.equal(d.inverted[0],1);
  const damage=d.damage[0];
  hold(1);run(65);
  assert.ok(!d.inverted[0] && Math.abs(d.bank[0])<.05);
  assert.equal(d.damage[0],damage);
  assert.ok(lot.interact(w));
  lot.reset();d.inverted[0]=-1;d.bank[0]=-Math.PI;
  d.x[1]=laneX-1.92;d.z[1]=d.z[0];d.yaw[1]=0;
  hold(90);
  assert.ok(!lot.righting && d.inverted[0]);
  d.x[1]+=20;ignite(d,0);hold(90);
  assert.equal(lot.recoverable(w),-1);assert.ok(d.inverted[0]);
});

test('the crossing SUV hits once, rolls the body clear and releases control after getting up',()=>{
  const {w,lot,run}=setup();
  w.adventureMoves=1;
  assert.ok(lot.sendCar() && !lot.sendCar());
  run(80);
  assert.ok(lot.down && lot.health>0 && lot.health<100 && w.x<laneX);
  assert.ok(lot.impact.current.lift>0 && lot.impact.current.fling);
  const hp=lot.health;
  assert.equal(lot.interact(w),false);
  run(54);
  assert.equal(lot.impact.current.fall,SETTLED);
  run(105);
  assert.equal(lot.health,hp);assert.ok(!lot.down && !lot.impact.current.fall);
  assert.equal(w.adventureMoves,1);
  lot.reset();assert.ok(lot.sendCar());assert.equal(lot.health,100);
});

test('a glancing nudge, a roof clearance and a fatal strike have different outcomes',()=>{
  for(const speed of [1,3,25]){
    const {w,lot,d,run}=setup();
    w.z=d.z[0]+carTypes.sprint.length/2+.26;
    d.vz[0]=speed;
    w.y=2;
    run(1);assert.equal(lot.health,100);
    w.y=0;run(1);
    if(speed===1)assert.equal(lot.health,100);
    else if(speed===3)assert.ok(lot.health<100 && !lot.down);
    else{
      assert.equal(lot.health,0);
      run(260);
      assert.ok(lot.down && lot.impact.current.fall===SETTLED);
    }
  }
});

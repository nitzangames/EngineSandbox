import test from 'node:test';
import assert from 'node:assert/strict';
import { carTypes, damageSamples, damageStride } from '../src/cars.js';
import { resolveCars } from '../src/carContacts.js';
import { createCarPractice, impactCars, practiceCars } from '../src/walking/carPractice.js';
import { createCarDamageView } from '../src/art/carDamage.js';
import { createCarModel } from '../src/art/carView.js';
import { createWalker } from '../src/walking/controller.js';

function strike(speed) {
  const lot=createCarPractice(impactCars),d=lot.d;
  d.x[1]=4;d.vx[0]=d.speed[0]=speed;
  resolveCars(d,0,0);
  return lot;
}

test('crush belongs to the two contacting panels, scales with impact and persists on separation',()=>{
  const tap=strike(1).d,moderate=strike(7).d,{d}=strike(19);
  assert.ok(!tap.damage.some(Boolean) && !tap.crush.some(Boolean));
  assert.ok(d.damage[0]>d.damage[1] && d.damage[1]>0 && d.damage[2]===0);
  assert.ok(d.damage[0]>moderate.damage[0] && d.damage[1]>moderate.damage[1]);
  const centre=(damageSamples-1)/2;
  assert.ok(d.crush[centre]>.8 && d.crush[damageStride+damageSamples+centre]>.5);
  assert.ok(!d.crush.slice(damageSamples,damageStride+damageSamples).some(Boolean));
  assert.ok(!d.crush.slice(damageStride+2*damageSamples).some(Boolean));
  const before=d.crush.slice();
  d.x[1]=d.x[0]+4; // Still touching but separating.
  resolveCars(d,0,0);
  assert.deepEqual(d.crush,before);
});

test('successive crashes accumulate up to the limit and reset clears every car',()=>{
  const lot=strike(11),d=lot.d;
  const before=d.damage[0];
  for(let k=0;k<10;k++){
    d.x[1]=d.x[0]+4;d.vx[0]=11;d.vx[1]=0;
    resolveCars(d,0,0);
  }
  assert.ok(d.damage[0]>before && d.damage[0]===1);
  assert.ok(d.crush.every(n=>n>=0 && n<=1));
  lot.reset();
  assert.ok(!d.damage.some(Boolean) && !d.crush.some(Boolean) && !d.damageRevision.some(Boolean));
});

test('the drill dents all three bodies, preserves the tyres and restores the original geometry on reset',()=>{
  const lot=createCarPractice(impactCars),d=lot.d,w=createWalker();
  lot.interact(w);
  for(let n=0;n<320 && lot.stage!=='drive';n++)lot.tick(w);
  for(let n=0;n<145;n++)lot.tick(w,1);
  assert.ok(d.damage.every(n=>n>0));
  const models=impactCars.map(createCarModel);
  const views=models.map((model,i)=>createCarDamageView(model,carTypes[impactCars[i].body]));
  const paint=models.map(m=>m.children.find(o=>o.material?.name==='paint').geometry);
  const originals=paint.map(g=>g.attributes.position.array.slice());
  for(const {id:i} of impactCars){
    views[i](d,i);
    assert.ok(paint[i].attributes.crush.array.some(n=>n>.03));
    assert.ok(paint[i].attributes.position.array.some((n,k)=>Math.abs(n-originals[i][k])>.012));
    for(const w of models[i].userData.wheels)w.pivot.traverse(o=>assert.ok(!o.geometry?.attributes.crush));
  }
  lot.reset();
  for(const {id:i} of impactCars){
    views[i](d,i);
    assert.deepEqual(paint[i].attributes.position.array,originals[i]);
    assert.ok(!paint[i].attributes.crush.array.some(Boolean));
  }
});

test('a side hit damages the door skin on the struck side only, even after turning',()=>{
  const lot=createCarPractice(),d=lot.d;
  d.yaw.fill(Math.PI/2);d.x[1]=d.x[0];d.z[1]=d.z[0]-1.86;d.vz[0]=-13;
  resolveCars(d,0,0);
  const car=createCarModel(practiceCars[0]);
  createCarDamageView(car,carTypes.sprint)(d,0);
  const damaged=car.userData.doors.map(door=>door.children[0].children.some(
    o=>o.geometry.attributes.crush?.array.some(Boolean)));
  assert.deepEqual(damaged,[false,true]);
});

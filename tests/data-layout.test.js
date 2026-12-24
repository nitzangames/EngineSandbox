import assert from 'node:assert/strict';
import test from 'node:test';
import { aircraft, planeSections } from '../src/aircraft.js';
import { createDoors, resetDoors, stepDoors, studioShops } from '../src/shops.js';
import { createFlight, resetFlight, stepFlight } from '../src/walking/flight.js';
import { createCarPractice } from '../src/walking/carPractice.js';
import { createBlock } from '../src/walking/block.js';
import { createPedestrians, resetPedestrians, stepPedestrians } from '../src/walking/pedestrians.js';
import { planTraffic, townCars } from '../src/walking/traffic.js';
import { createWalker, STEP } from '../src/walking/walkerData.js';
import { createEquipment, resetEquipment, targets, weapons } from '../src/walking/equipment.js';
import { createSquad, stepSquad } from '../src/walking/squad.js';
import { intentNames, PATROL, squadRoles } from '../src/walking/squadData.js';
import { LIMIT, tape } from '../src/parkour/raceData.js';
import { createCrowdData, sampleCrowd } from '../src/coaster/crowd.js';
import { advanceRide, createRide, LIFT, BRAKE, COAST } from '../src/coaster/ride.js';

test('airframes and their detached sections reuse independent pose buffers on retry', () => {
  const f = createFlight(true);
  const {current, previous, wreck, first} = f;
  assert.ok(first instanceof Uint32Array);
  for (let i=0; i<aircraft.length; i++)
    assert.equal(first[i+1]-first[i], aircraft[i].hull.length);
  assert.equal(first[aircraft.length], wreck.first);
  assert.equal(wreck.current.x.length, planeSections.length);
  assert.ok(current.qw instanceof Float64Array);
  assert.notEqual(previous.qw.buffer, current.qw.buffer);
  const attitude = previous.qw, velocity = wreck.velocity.y;
  for (let i=0; i<600 && !wreck.active; i++) stepFlight(f,0,0,i<55 ? -1 : 0);
  assert.ok(wreck.active && velocity.some(Boolean));
  resetFlight(f);
  assert.equal(f.previous.qw, attitude);
  assert.equal(f.wreck.velocity.y, velocity);
  assert.ok(!velocity.some(Boolean));
});

test('the city reuses walker, door and fleet columns during play and reset', () => {
  const w = createWalker(), block = createBlock();
  const people = createPedestrians(block), lot = createCarPractice(townCars,block);
  const doors = createDoors(studioShops());
  const {d,traffic} = lot;
  const {phase} = doors, {route} = traffic, {x,px} = people, {vx,braking} = d;
  assert.ok(phase instanceof Float64Array && route instanceof Uint16Array);
  assert.ok(vx instanceof Float64Array && braking instanceof Uint8Array);
  assert.ok(x instanceof Float64Array && px.buffer !== x.buffer);
  assert.equal(vx.length,townCars.length);
  doors.target[0]=1;
  for(let i=0; i<12; i++){
    stepDoors(doors,w.x,w.groundY,w.z,STEP);
    stepPedestrians(people,w,d);
    planTraffic(traffic,d,w,true,people);
  }
  assert.ok(phase[0]>0 && x.some((v,i)=>v!==px[i]));
  resetDoors(doors);
  resetPedestrians(people);
  lot.reset();
  assert.equal(doors.phase,phase);
  assert.equal(people.x,x);
  assert.equal(lot.traffic.route,route);
  assert.equal(lot.d.vx,vx);
  assert.equal(lot.d.braking,braking);
  assert.deepEqual(x,px);
});

test('squad decisions, range targets and replays use fixed slot counts', () => {
  const w = createWalker(), kit = createEquipment(false,true), squad = createSquad(w,kit);
  const {intent,health} = squad;
  assert.ok(intent instanceof Uint8Array && health instanceof Uint8Array);
  assert.equal(intent.length,squadRoles.length);
  for (let i=0; i<60; i++) stepSquad(squad,w,kit,true);
  assert.ok(intent.every(code=>intentNames[code]));
  squad.reset();
  assert.equal(squad.intent,intent);
  assert.ok(intent.every(code=>code===PATROL));
  const lab = createEquipment(true), {ammo,lit,endX} = lab;
  assert.equal(ammo.length,weapons.length+1);
  assert.equal(lit.length,targets.length);
  ammo.fill(0);
  resetEquipment(lab,true);
  assert.equal(lab.ammo,ammo);
  assert.equal(lab.lit,lit);
  assert.equal(lab.endX,endX);
  for (const weapon of weapons) assert.equal(ammo[weapon.id],weapon.capacity);
  const recording = tape();
  assert.ok(recording.keys instanceof Uint32Array && recording.heading instanceof Float32Array);
  assert.equal(recording.keys.length,LIMIT);
  assert.equal(recording.heading.length,LIMIT);
});

test('only moving crowd slots advance and replaying the clock restores the same pose', () => {
  const crowd = createCrowdData([{x:0,z:0,dx:1,dz:0,length:78},{x:2,z:4,dx:0,dz:1,length:42}]);
  const {x,z,phase,moving} = crowd;
  const walking = new Set(moving);
  assert.ok(moving instanceof Uint32Array && x instanceof Float64Array);
  assert.ok(walking.size>0 && walking.size<crowd.count);
  assert.equal(walking.size,moving.length);
  sampleCrowd(crowd,2);
  const before = x.slice(), depth = z.slice(), stride = phase.slice();
  sampleCrowd(crowd,3);
  for (let i=0; i<crowd.count; i++)
    assert.equal(x[i]!==before[i] || z[i]!==depth[i],walking.has(i));
  sampleCrowd(crowd,2);
  assert.equal(crowd.x,x);
  assert.deepEqual(x,before);
  assert.deepEqual(z,depth);
  assert.deepEqual(phase,stride);
});

test('the coaster step runs on a numeric track profile without a scene', () => {
  const profile = {length:30,grade:Float64Array.of(0,-.5,0),mode:Uint8Array.of(LIFT,COAST,BRAKE)};
  const ride = createRide();
  ride.dwell=0;
  advanceRide(ride,profile,STEP);
  assert.ok(ride.speed>4);
  ride.distance=10;
  const crest = ride.speed;
  advanceRide(ride,profile,STEP);
  assert.ok(ride.speed>crest);
  ride.distance=29.99;
  const approach = ride.speed;
  advanceRide(ride,profile,STEP);
  assert.ok(ride.speed<approach && ride.dwell>0 && ride.lap===1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Group,Quaternion,Vector3 } from 'three';
import { createWalker,STEP } from '../src/walking/controller.js';
import { createCarry,createEquipment,interpolateCarry,stepEquipment,equipmentInput,resetEquipment,labX,
  LAUNCHER,PISTOL,SHOTGUN,labDeck,labParts,weapons,pumpTravel,slideTravel } from '../src/walking/equipment.js';
import { casingFlight,surfaceHit } from '../src/walking/ground.js';
import { capacity,CONCRETE,createImpacts,recordHit,STEEL,TARGET } from '../src/walking/impacts.js';
import { buildWeapon } from '../src/walking/rangeProps.js';
import { createItemView } from '../src/walking/rangeView.js';
import { panFor,synthesize,HURT } from '../src/walking/weaponSound.js';

function range(slot,parts=labParts){
  const w=Object.assign(createWalker(Math.PI),{x:labX,z:3});
  const kit=createEquipment(true);
  const input=Object.assign(equipmentInput(),{slot,focus:true});
  function step(n=1){
    for(let i=0;i<n;i++)stepEquipment(kit,w,input,STEP,parts,[labDeck]);
  }
  step(30);
  const fire=()=>{input.fire=true;step();input.fire=false;};
  return {kit,w,input,step,fire};
}

test('one recoil impulse per shot, independent flash, pump and recovery on each slot',()=>{
  const peaks=new Set();
  for(const r of weapons){
    const {kit:k,step,fire}=range(r.id);
    fire();
    const frame=createCarry();
    interpolateCarry(frame,k.previous,k.carry,.1);
    assert.equal(frame.shotAge,0);
    let peak=0;
    for(let i=0;i<72;i++){
      step();
      peak=Math.max(peak,k.carry.recoil);
      if(i===13){
        assert.equal(k.carry.flash,0);
        assert.ok(pumpTravel(k.carry.shotAge)>.061);
        assert.equal(slideTravel(k.carry.shotAge),0);
      }
    }
    assert.equal(k.shots,1);
    assert.equal(k.carry.recoil,0);
    assert.ok(peak>.7*r.kick && peak<1.2*r.kick);
    peaks.add(peak);
  }
  assert.equal(peaks.size,weapons.length);
});

test('empty slide stays open until seating and pump returns to its rest transform',()=>{
  for(const slot of [PISTOL,SHOTGUN]){
    const {kit:k,step,fire}=range(slot);
    const view=createItemView(new Group(),weapons.map(r=>buildWeapon(r.id)),k);
    const grip={position:new Vector3(),rotation:new Quaternion(),scale:1,visibility:1,
      tokenSize:0,token:new Vector3(),tokenRotation:new Quaternion()};
    const action=view.items[slot-1].getObjectByName('Action');
    k.ammo[slot]=1;
    fire();step(15);view.pose(grip,k.carry);
    assert.equal(action.position.z,slot===PISTOL?.035:.068);
    step(55);view.pose(grip,k.carry);
    assert.equal(action.position.z,0);
  }
});

test('only completed shot traces leave effects, with no marks for open air, actors or rocket flight',()=>{
  const {kit:k,input,fire,step}=range(PISTOL);
  assert.equal(k.impacts.total,0);
  fire();
  assert.equal(k.impacts.kind[0],TARGET);
  input.pitch=-.5;
  step(24);fire();
  assert.equal(k.impacts.total,1);
  input.pitch=.47;
  step(24);fire();
  assert.equal(k.impacts.kind[1],CONCRETE);
  assert.ok(Math.abs(k.impacts.y[1])<1e-6);
  resetEquipment(k);
  assert.equal(k.impacts.total,0);
  const r=range(LAUNCHER);
  r.fire();assert.equal(r.kit.impacts.total,0);
  const duel=range(PISTOL);
  duel.kit.opponent=Object.assign(createWalker(0),{x:labX+.75,z:-2});
  duel.fire();assert.ok(duel.kit.damage>0);assert.equal(duel.kit.impacts.total,0);
});

test('both shoulder and body occlusion put a steel chip on the blocking face',()=>{
  for(const offset of [.75,.24]){
    const {kit:k,fire}=range(PISTOL,[{kind:'post',x:labX+offset,y:0,z:0,w:.18,h:3,d:.2}]);
    fire();
    assert.equal(k.impacts.total,1);
    assert.equal(k.impacts.kind[0],STEEL);
    assert.ok(Math.abs(k.impacts.z[0]-.1)<1e-6);
    assert.equal(k.impacts.nz[0],1);
  }
});

test('marks follow visible slabs and sloping faces, ring storage is bounded',()=>{
  const h=createImpacts();
  const r={...labDeck,kind:'ramp',front:1,back:-1,frontY:.5,backY:1.5};
  for(let i=0;i<=capacity;i++){
    const y=3-surfaceHit(r,labX,3,0,0,-1,0);
    recordHit(h,i,labX,y,0,false,[],[r]);
  }
  assert.equal(h.time.length,capacity);
  assert.equal(h.time[0],capacity);
  assert.ok(Math.abs(h.y[0]-1)<1e-6 && Math.abs(h.nz[0]/h.ny[0]-.5)<1e-6);
  recordHit(h,100,labX,1,-surfaceHit(labDeck,labX,1,0,0,0,-1),false,[],[labDeck]);
  assert.ok(Math.abs(h.z[1]-labDeck.front)<1e-6);assert.equal(h.nz[1],1);
});

test('ejected brass lands on a platform or falls past the edge onto the floor',()=>{
  const time=(x)=>casingFlight(x,3,-11,1.5,1,0,[labDeck]);
  const height=(t)=>3+t-4.9*t*t;
  assert.ok(Math.abs(height(time(labX))-labDeck.frontY)<1e-6);
  assert.ok(Math.abs(height(time(labX+3.73)))<1e-6);
});

test('sampled effects are bounded and directional panning follows the camera',()=>{
  for(let i=0;i<=HURT;i++){
    const out=synthesize(i,44100);
    assert.ok(out.every(v=>Math.abs(v)<.9));
    assert.ok(out.some(v=>Math.abs(v)>.6));
    assert.ok(Math.abs(out.at(-1))<.01);
  }
  assert.ok(panFor(10,0,0)>.9);
  assert.ok(panFor(10,0,Math.PI)<-.9);
  assert.equal(panFor(0,0,0),0);
});

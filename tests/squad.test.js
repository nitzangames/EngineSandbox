import { PATROL, FLANK, SEARCH, PEEK, COVER } from '../src/walking/squadData.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWalker,STEP} from '../src/walking/controller.js';
import {advanceRocket,createEquipment,equipmentInput,stepEquipment,targets,PISTOL,MACHINE_GUN,SHOTGUN,LAUNCHER,UZI} from '../src/walking/equipment.js';
import {createSquad,stepSquad} from '../src/walking/squad.js';
import {duelDecks,duelParts,rivalSpawn,yardX as X} from '../src/walking/rivalYard.js';
import {CLIMB_ONTO,VAULT_END} from '../src/walking/vault.js';

function round(){
  const p=Object.assign(createWalker(Math.PI),{x:rivalSpawn.x,z:rivalSpawn.z});
  const k=createEquipment(false,true),input=equipmentInput(),s=createSquad(p,k);
  function step(n=1){
    for(let j=0;j<n;j++){
      stepEquipment(k,p,input,STEP,duelParts,duelDecks);
      stepSquad(s,p,k,true);
    }
  }
  return {p,k,input,s,step};
}

function checkSpacing(s){
  for(let i=1;i<s.actors.length;i++)for(let j=0;j<i;j++){
    const a=s.actors[i],b=s.actors[j];
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z,a.groundY+a.y-b.groundY-b.y)>.7,
      `overlap ${i} and ${j} at ${s.time}s`);
  }
}

test('squad signals, covers a flank, vaults, peeks, reloads and resets after a loss',()=>{
  const {p,k,s,step}=round();
  stepSquad(s,p,k,false);
  assert.equal(s.time,0);
  assert.deepEqual(s.guns.map(g=>g.selected),[MACHINE_GUN,UZI,SHOTGUN]);
  let called=false,crossfire=false,vault=false,peekShot=false,reload=false;
  const warned=[0,0,0];
  for(let t=0;t<960 && !s.result;t++){
    step();
    checkSpacing(s);
    if(s.guns[0].carry.signal>.9 && s.flanker===1)called=true;
    if(s.actors[2].vaultTime<VAULT_END)vault=true;
    assert.ok(s.fired.reduce((a,b)=>a+b,0)<=1);
    for(let i=0;i<3;i++){
      if(s.fired[i]){
        assert.ok(warned[i]>.4,'burst must have a wind-up');
        if(i===0 && s.intent[1]===FLANK)crossfire=true;
        if(s.intent[i]===PEEK)peekShot=true;
      }
      warned[i]=s.warning[i]?warned[i]+STEP:0;
      if(s.guns[i].reload && s.guns[i].cover.active>=0 && s.actors[i].crouch>.9)reload=true;
    }
  }
  assert.ok(called && crossfire && vault && peekShot && reload);
  assert.ok(s.guns.every(g=>g.shots>0));
  assert.equal(s.result,-1);
  s.reset();
  assert.equal(s.shooter,-1);
  assert.equal(s.flanker,-1);
  assert.ok(!s.live && s.remaining===3 && s.hp===100 && s.time===0);
  assert.ok(s.guns.every(g=>!g.shots && !g.reload && g.cover.active===-1 && !g.carry.signal));
  assert.deepEqual(s.actors,s.start);
});

test('pursuit mantles high cover without wall runs and leaves space at both platform corners',()=>{
  for(const b of duelDecks.slice(0,2)){
    const {p,s,step}=round();
    Object.assign(p,{x:b.x,z:(b.front+b.back)/2,groundY:b.frontY});
    const climbed=new Set();
    const arrived=new Set();
    for(let t=0;t<660 && !s.result;t++){
      step();
      checkSpacing(s);
      for(const [i,a] of s.actors.entries()){
        assert.equal(a.action,0);
        if(a.vaultTime<VAULT_END && a.vaultOnto===CLIMB_ONTO)climbed.add(i);
        if(a.groundY===b.frontY)arrived.add(i);
      }
    }
    assert.equal(climbed.size,s.actors.length);
    assert.equal(arrived.size,s.actors.length);
  }
});

test('without a witness the team searches its last sighting, then resumes patrol',()=>{
  const {p,s,step}=round();
  step(15);
  assert.ok(s.sees.every(Boolean));
  Object.assign(p,{x:X-4,z:7,crouch:1});step(5);
  Object.assign(p,{x:X+9,z:10});
  step(60);
  assert.ok(!s.sees.some(Boolean) && s.intent.includes(SEARCH));
  assert.ok(s.lastX.every(x=>x===rivalSpawn.x) && s.lastZ.every(z=>z===rivalSpawn.z));
  step(380);
  assert.ok(!s.shots && !s.memory.some(Boolean) && s.intent.every(a=>a===PATROL));
});

test('pressure interrupts the signal and sends the hit runner into real cover',()=>{
  const {input,s,step}=round();
  input.focus=true;step(50);
  assert.ok(s.signal);
  input.fire=true;step();input.fire=false;
  assert.equal(s.health[0],74);
  assert.ok(s.stagger[0] && !s.signal && s.face[0]>=0);
  assert.equal(s.intent[0],COVER);
  step(68);
  assert.ok(s.guns[0].cover.active>=0);
});

test('a living teammate between the shooter and player stops the shot',()=>{
  const {p,s}=round(),g=s.guns[0],w=s.actors[0];
  Object.assign(w,{x:p.x+.17,z:-6});
  Object.assign(s.actors[1],{x:p.x,z:0});
  const input=Object.assign(equipmentInput(),{focus:true,yaw:Math.PI});
  for(let i=0;i<=30;i++){
    input.fire=i===30;
    stepEquipment(g,w,input,STEP,[],[]);
  }
  assert.equal(g.shots,1);
  assert.equal(g.damage,0);
  assert.ok(Math.abs(g.endZ[0])<.5);
});

function volley(slot,xs,dead=-1){
  const {p,k,s,input}=round();
  xs.forEach((x,i)=>Object.assign(s.actors[i],{x:X+x,z:slot===PISTOL?i-1:-6.5}));
  if(dead>=0)s.health[dead]=0;
  const wall={kind:'post',x:X+.18,z:-6.5,w:.14,h:3,d:1.8,y:0};
  Object.assign(input,{slot,focus:true});
  for(let i=0;i<100 && !k.damage;i++){
    input.fire=i===30;
    stepEquipment(k,p,input,STEP,[wall],[]);
  }
  assert.equal(k.shots,1);
  assert.equal(k.hits,1);
  return {k,s};
}

test('the nearest living runner owns the reticle and receives the hit regardless of roster order',()=>{
  const {k,s}=volley(PISTOL,[.75,.75,.75]);
  assert.equal(k.target,targets.length+2);
  assert.deepEqual([...s.damage],[0,0,26]);
  assert.deepEqual([...volley(PISTOL,[.75,.75,.75],2).s.damage],[0,26,0]);
});

test('pellets split across bodies and a wall shields only the occluded runner from splash',()=>{
  const {k,s}=volley(SHOTGUN,[.75,1.8,-.3]);
  assert.ok(s.damage.every(d=>d>0));
  assert.equal(s.damage.reduce((a,b)=>a+b,0),k.damage);
  const {damage}=volley(LAUNCHER,[.75,1.9,-.45]).s;
  assert.equal(damage[0],100);
  assert.ok(damage[1]>0 && damage[1]<100);
  assert.equal(damage[2],0);
});

test('rocket splash reaches five metres and only the low crate hit can transmit damage',()=>{
  const {k,s}=round();
  const blast=(decks=[])=>{
    s.damage.fill(0);
    Object.assign(k,{fromX:X,fromY:1,fromZ:10,toX:X,toY:1,toZ:0,rocket:STEP});
    advanceRocket(k,STEP,[],decks);
    return [...s.damage];
  };
  for(const [i,z] of [-.5,-4,-5.25].entries())Object.assign(s.actors[i],{x:X,z});
  const [near,far,beyond]=blast();
  assert.equal(near,100);
  assert.ok(far>=23 && far<=26);
  assert.equal(beyond,0);
  const crate={kind:'landing',w:3,x:X,front:-.055,back:-1.4,frontY:1.34,backY:1.34};
  s.actors[0].z=-2;
  const [blocked]=blast([crate]);
  assert.ok(blocked>35 && blocked<50);
  assert.equal(blast([{...crate,frontY:2,backY:2}])[0],0);
  assert.equal(blast([crate,{...crate,front:-2.4,back:-3.4}])[1],0);
});

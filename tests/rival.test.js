import test from 'node:test';
import assert from 'node:assert/strict';
import {createWalker,STEP} from '../src/walking/controller.js';
import {createEquipment,equipmentInput,stepEquipment,weapons,LAUNCHER,PISTOL} from '../src/walking/equipment.js';
import {createDuel,stepDuel,canSee} from '../src/walking/rival.js';
import {duelParts,duelDecks,rivalSpawn,yardX as X} from '../src/walking/rivalYard.js';
import {VAULT_END} from '../src/walking/vault.js';

function setup(){
  const player=Object.assign(createWalker(Math.PI),{x:rivalSpawn.x,z:rivalSpawn.z});
  const kit=createEquipment(false,true),input=equipmentInput(),d=createDuel(player,kit);
  const weapon=()=>stepEquipment(kit,player,input,STEP,duelParts,duelDecks);
  function advance(n=1,begin=true){
    for(let i=0;i<n;i++){
      weapon();
      stepDuel(d,player,kit,begin);
    }
  }
  return {player,kit,input,d,r:d.rival,advance,weapon};
}

test('the round waits for input, then the rival vaults, strafes, warns and can win',()=>{
  const {d,r,advance}=setup();
  advance(150,false);
  assert.equal(d.live,false);
  assert.equal(d.time,0);
  let vaulted=false,warned=false,strafed=false;
  for(let i=0;i<1000 && !d.result;i++){
    const shots=d.shots;
    advance();
    if(r.vaultTime<VAULT_END){
      vaulted=true;
      assert.equal(d.shots,shots);
    }
    if(d.intent==='Engage' && Math.abs(r.vx)>.6)strafed=true;
    if(d.warning>.1)warned=true;
    if(shots!==d.shots){assert.ok(warned && vaulted && d.sees && r.z>0);warned=false;}
  }
  assert.ok(strafed && d.shots>=10);
  assert.equal(d.result,-1);
  const t=d.time;
  advance(80);
  assert.equal(d.time,t);
  d.reset();
  assert.equal(d.hp,100);
  assert.equal(d.gun.shots,0);
  assert.equal(d.memory,0);
  assert.equal(d.previous.z,r.z);
  assert.equal(d.live,false);
});

test('a real hit triggers a retreat behind cover, crouch and re-engagement',()=>{
  const {d,r,advance,input,player}=setup();
  input.focus=true;
  advance(30);
  input.fire=true;advance();input.fire=false;
  assert.equal(d.enemyHP,74);
  assert.equal(d.intent,'Cover');
  advance(78);
  assert.ok(r.crouch>.9 && !canSee(player,r,true) && !d.sees);
  assert.equal(d.shots,0);
  advance(330);
  assert.ok(d.hp<100 && d.sees && r.z>0 && !r.crouch);
  assert.equal(d.enemyHP,74);
});

test('the rival patrols out of sight, investigates a sound once and forgets a lost target',()=>{
  const {d,r,advance,player,kit,input}=setup();
  player.x=X-10;player.z=12;
  advance(320);
  assert.ok(d.patrol>1 && d.intent==='Patrol' && !d.sees && !d.shots);
  d.reset();
  player.x=X+6.25;player.z=6.15;
  input.focus=true;advance(14);
  input.fire=true;advance();input.fire=false;
  assert.ok(kit.shots && !d.sees && d.heard);
  assert.equal(d.intent,'Investigate');
  assert.equal(d.lastX,Math.round(player.x));
  assert.equal(d.lastZ,Math.round(player.z));
  assert.ok(d.routeX!==d.lastX || d.routeZ!==d.lastZ);
  player.x=X-11;player.z=-14;
  advance(355);
  assert.equal(d.shots,0);
  assert.ok(!d.memory && !d.heard && d.intent==='Patrol');
  assert.ok(r.z>0);
});

test('losing sight sends the rival to the last visible place, not the hidden player',()=>{
  const {d,player,advance}=setup();
  advance(80);
  assert.ok(d.sees);
  player.x=X+6.5;player.z=6;
  advance(40);
  assert.equal(d.intent,'Search');
  assert.equal(d.lastX,rivalSpawn.x);
  assert.equal(d.lastZ,rivalSpawn.z);
  assert.equal(d.shots,0);
  advance(150);
  assert.ok(d.sees && d.lastX===player.x && d.shots);
});

test('an elevated target leads to a real climb and a stable firing position',()=>{
  for(const side of [1,-1]){
    const {d,r,advance,player}=setup();
    if(side===1) advance(90);
    player.x=X+5.6*side;player.z=1.9*side;player.groundY=1.92;
    let climbed=false,landed=false;
    for(let i=0;i<500;i++){
      advance();
      if(r.vaultTime<VAULT_END && r.vaultOnto)climbed=true;
      if(r.groundY===1.92)landed=true;
      if(landed)assert.equal(r.groundY,1.92);
    }
    assert.ok(climbed && landed && d.hp<100);
  }
});

test('a low obstruction changes the firing angle and close contact separates both runners',()=>{
  const {r,player,d,advance}=setup();
  player.x=X+5;player.z=-4;
  advance(630);
  assert.ok(d.hp<100);
  d.reset();
  player.x=r.x;player.z=r.z;
  advance();
  assert.ok(Math.hypot(player.x-r.x,player.z-r.z)>.74);
});

test('all five weapons hit the opponent, with cover blocking both direct and splash damage',()=>{
  for(const {id} of weapons)for(const blocked of [false,true]){
    const {r,player,kit,input,weapon}=setup();
    if(blocked){
      player.x=X+4.15;player.z=12;
      r.x=X+4.9;r.z=7.2;
      assert.ok(!canSee(player,r,true));
    }
    input.slot=id;input.focus=true;
    for(let i=0;i<38;i++)weapon();
    input.fire=true;weapon();input.fire=false;
    assert.equal(kit.shots,1);
    let damage=kit.damage;
    if(id===LAUNCHER)assert.equal(damage,0);
    for(let i=0;i<55;i++){weapon();damage+=kit.damage;}
    assert.equal(kit.damage,0);
    if(blocked)assert.equal(damage,0);
    else{
      assert.ok(damage>0);
      if(id===PISTOL)assert.equal(damage,26);
      if(id===LAUNCHER)assert.equal(damage,100);
    }
  }
});

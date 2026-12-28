import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, interpolateWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { cliffsideRuins, resetRuins, stepRuins } from '../src/walking/ruins.js';
import { aqueductSample, transferReady } from '../src/walking/aqueduct.js';
import { CATCH, CRACK_TIME, FIRST, LIFT, SECOND, STRIPE } from '../src/walking/aqueductData.js';
import { HANG, LEDGE_JUMP, WALL } from '../src/walking/traversal.js';
import { JUMP_FLIGHT, VAULT_END } from '../src/walking/walkerData.js';
import { CLIMB_GRIP_INSET } from '../src/walking/vault.js';
import { groundAt } from '../src/walking/ground.js';

function route(stage,pace='jog'){
  const c=cliffsideRuins(stage),q=c.aqueduct,s=c.checkpoints[c.first];
  const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{x:s.x,z:s.z,groundY:s.y,forwardMantle:1});
  function tick(up=0,jump=false,right=0,held=jump){
    stepWalker(w,right,-up,STEP,pace,jump,Math.PI,false,c.parts,c.surfaces,false,false,held,'adventure');
    stepRuins(c,w,STEP);
  }
  const forward=()=>tick(1);
  function until(check,move=tick,budget=260){
    for(let i=0;i<budget && !check() && !c.fell;i++)move();
    assert.ok(check(),JSON.stringify({stage,x:w.x,z:w.z,h:w.groundY+w.y,action:w.action,face:w.face,time:q.time}));
  }
  function wait(n){for(let i=0;i<n;i++)tick();}
  function catchFrom(p){
    until(()=>w.z<p.back+STRIPE,forward);
    tick(1,true);
    until(()=>w.vaultTime<VAULT_END,forward);
    until(()=>w.action===HANG);
  }
  function climb(){
    tick(0,true);
    until(()=>w.vaultTime===VAULT_END&&!w.action);
    wait(18);
  }
  return {c,q,w,until,tick,forward,wait,catchFrom,climb};
}

test('every green transfer from the first swinging deck can catch the second one',()=>{
  let attempts=0;
  for(let phase=0;phase<306;phase+=9){
    const {q,w,wait,until,tick,forward}=route('aqueduct');
    wait(phase);
    const p=q.platforms[FIRST];
    w.z=p.back+2.02;
    w.groundY=p.frontY;
    until(()=>w.z<p.back+STRIPE,forward);
    if(!transferReady(q))continue;
    attempts++;
    tick(1,true);
    until(()=>w.vaultTime<VAULT_END,forward);
    until(()=>w.action===HANG);
    assert.equal(w.face,q.face+SECOND);
    let travel=0;
    for(let i=0;i<60;i++){
      const start=w.z;
      tick();
      travel+=Math.abs(w.z-start);
      assert.ok(Math.abs(w.vaultHandZ-q.platforms[SECOND].front+CLIMB_GRIP_INSET)<1e-7);
    }
    assert.ok(travel>.2);
    tick(0,true);
    until(()=>q.rider===SECOND);
    assert.equal(w.groundY,q.y[SECOND]);
  }
  assert.ok(attempts>=8);
});

test('the first swing accepts both a hand catch and a clean sprint landing across its cycle',()=>{
  for(const pace of ['jog','run']){
    let hangs=0,landings=0;
    for(let phase=0;phase<=300;phase+=6){
      const {q,w,wait,until,tick,forward}=route('aqueduct',pace);
      wait(phase);
      w.z=q.entry.back+2.02;
      until(()=>w.z<q.entry.back+STRIPE,forward);
      tick(1,true);
      until(()=>w.vaultTime<VAULT_END || q.rider===FIRST,forward,110);
      if(q.rider===FIRST)landings++;
      else{
        until(()=>w.action===HANG);
        assert.equal(w.face,q.face+FIRST);
        hangs++;
      }
    }
    assert.ok(hangs && (pace==='jog' || landings));
  }
});

test('the lift takes a rising catch and holds the same interpolated grip until the pull-up',()=>{
  const {q,w,c,wait,until,tick,catchFrom,climb}=route('lift');
  const previous={...w},display={...w},contacts=[...c.surfaces],sample=aqueductSample(q,contacts);
  wait(49);
  catchFrom(q.launch);
  assert.equal(w.face,q.face+LIFT);
  assert.ok(q.y[LIFT]>q.prevY[LIFT]);
  const y=w.vaultTop;
  until(()=>q.y[LIFT]===q.gallery.frontY,()=>{
    Object.assign(previous,w);
    tick();
    interpolateWalker(previous,w,.41,display);
    const p=sample(.41)[LIFT];
    assert.equal(w.action,HANG);
    assert.ok(Math.abs(display.vaultTop-p.frontY)<1e-8);
    assert.equal(c.checkpoint,c.first);
  });
  assert.ok(w.vaultTop-y>3);
  climb();
  assert.equal(q.rider,LIFT);
  until(()=>w.z<q.platforms[LIFT].back+STRIPE,()=>tick(1));
  tick(1,true);
  until(()=>w.vaultTime<VAULT_END,()=>tick(1));
  assert.equal(c.surfaces[w.face],q.gallery);
  until(()=>w.action===HANG);
  climb();
  assert.equal(c.checkpoints[c.checkpoint].id,'fracture');
});

test('a vertical takeoff carries the signed lift velocity exactly once',()=>{
  for(const sign of [1,-1]){
    const {q,w,tick,until,wait}=route('lift');
    const p=q.platforms[LIFT];
    w.z=q.z[LIFT];
    w.groundY=p.frontY;
    wait(sign===1?230:594);
    assert.equal(q.rider,LIFT);
    tick(0,true);
    let vy;
    until(()=>w.y>0,()=>{
      vy=(q.y[LIFT]-q.prevY[LIFT])/STEP;
      tick();
    });
    assert.ok(sign*vy>1);
    assert.ok(Math.abs(w.gravity*(w.airDuration-JUMP_FLIGHT)/2-vy)<1e-7);
    const rise=w.verticalVelocity;
    wait(5);
    assert.ok(Math.abs(w.verticalVelocity-rise+5*STEP*w.gravity)<1e-7);
    assert.equal(q.rider,-1);
  }
});

test('a loaded stone breaks, releases its climber and restores its geometry at retry',()=>{
  const {q,w,c,catchFrom,tick,until}=route('fracture');
  const age=q.age, prev=q.prevY;
  catchFrom(q.gallery);
  const p=q.stones[0];
  tick(0,true);
  assert.equal(w.action,HANG);
  until(()=>q.age[0]>=CRACK_TIME);
  assert.equal(w.action,0);
  assert.equal(q.age[1],0);
  assert.equal(groundAt(p.x,p.front-.3,c.surfaces),0);
  until(()=>c.fell);
  assert.equal(resetRuins(c,c.checkpoint).id,'fracture');
  assert.equal(q.age,age);
  assert.equal(q.prevY,prev);
  assert.deepEqual(q.prevY,q.y);
  assert.deepEqual(q.prevZ,q.z);
  assert.equal(age[0],0);
  assert.equal(groundAt(p.x,p.front-.3,c.surfaces),q.runway.frontY);
});

test('leave both failing stones, then run the wall and kick onto the final swing',()=>{
  const {q,w,c,catchFrom,climb,tick,forward,until,wait}=route('fracture');
  catchFrom(q.gallery);
  for(let i=0;i<2;i++){
    assert.equal(w.face,q.stoneFace+i);
    until(()=>q.age[i]>=CRACK_TIME-.31);
    tick(0,true,1);
    assert.equal(w.action,LEDGE_JUMP);
    until(()=>w.action===HANG);
    assert.ok(q.age[i]>CRACK_TIME);
  }
  climb();
  assert.equal(c.checkpoints[c.checkpoint].id,'kick');
  until(()=>w.action===WALL,forward);
  until(()=>w.z<q.runway.back-4.5,forward);
  tick(1,true);
  assert.ok(w.wallKick && w.vx<-3);
  until(()=>w.vaultTime<VAULT_END,forward);
  until(()=>w.action===HANG);
  assert.equal(w.face,q.face+CATCH);
  assert.ok(!w.wallKick && !c.finished);
  wait(20);
  climb();
  assert.equal(q.rider,CATCH);
  until(()=>w.z<q.platforms[CATCH].back+STRIPE,forward);
  tick(1,true);
  until(()=>c.aqueductComplete,forward);
  assert.equal(w.groundY,q.end.frontY);
  assert.ok(!c.finished);
  until(()=>c.checkpoints[c.checkpoint].id==='bell',forward);
});

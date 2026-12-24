import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalker, RUN_SPEED, STEP, stepWalker } from '../src/walking/controller.js';
import { createCrouchControl } from '../src/walking/crouch.js';
import { bodyHeight, RADIUS } from '../src/walking/course.js';
import { HANG, SHOULDER, SOFT, STUMBLE } from '../src/walking/traversal.js';
import { JUMP_END, SLIDE_LOAD } from '../src/walking/jump.js';
import { VAULT_END } from '../src/walking/vault.js';
import { momentumDeck, momentumGate, momentumMarks, momentumStart } from '../src/parkour/layout.js';
import { FINISH, MISS, momentumStep, READY } from '../src/walking/momentum.js';

function practice(parts=momentumGate) {
  const w=Object.assign(createWalker(Math.PI),{x:momentumStart.x,z:momentumStart.z,combatMoves:1,forwardMantle:1});
  const crouch=createCrouchControl();
  const tick=(jump=false,low=false,held=false,z=-1)=>{
    const stance=crouch.update(w,low,true,jump);
    stepWalker(w,0,z,STEP,'run',jump,Math.PI,stance,parts,[momentumDeck],false,false,held,'sprint');
    crouch.afterStep(w);
  };
  return {w,tick};
}

test('sprint, mantle, slide and jump use the same inputs across a range of timings',()=>{
  for (const offset of [-.23,0,.22]) for(const leap of [-.24,0,.54]) for(const roll of ['hold','tap','stride','release']){
    const {w,tick}=practice();
    let jumped=false,slid=false,launched=0,air=0,landing=0,tapped=false,stage=READY,prep=0;
    const rail=momentumGate[0];
    for(let i=1;i<=365;i++){
      const first=!jumped && w.z<momentumMarks.jump+offset;
      const low=!slid && w.z<momentumMarks.slide+offset;
      const launch=!launched && w.z<momentumMarks.launch+leap;
      if(launch)launched=i;
      const tap=roll==='tap' && !tapped && air>0 && w.verticalVelocity< -3 && w.touchIn<.15;
      tapped ||= tap;
      jumped ||= first; slid ||= low;
      tick(first||launch||tap,low,roll==='hold' && !!launched,roll==='release' && air && !landing ? 0 : -1);
      stage=momentumStep(stage,w);
      if(Math.abs(w.z-rail.z)<rail.d/2+RADIUS){
        assert.ok(!w.y && w.groundY+bodyHeight(w.crouch)<=rail.y);
        assert.ok(w.speed>4);
      }
      if(w.slideJump && w.y) {
        air ||= i;
        assert.ok(!w.edgeLeap && w.speed>5.5 && w.speed<=6.51);
        prep=Math.max(prep,w.rollPrep);
      }
      assert.notEqual(w.action,HANG);
      if(air && !w.y) {
        landing ||= w.impact;
        if(roll==='stride')assert.ok(w.vz < -5.5 && !w.crouch);
      }
    }
    assert.ok(air && (air-launched)*STEP<=SLIDE_LOAD+.15);
    assert.equal(landing,roll==='release'?STUMBLE:roll==='stride'?SOFT:SHOULDER);
    assert.equal(stage,roll==='release'?MISS:FINISH);
    assert.ok(roll==='release' || roll==='stride' ? !prep : prep>.45);
    assert.ok(!w.impact && !w.y && !w.slideJumpBuffer && w.jumpTime===JUMP_END && w.speed===RUN_SPEED);
  }
});

test('slide on the receiving foot, then jump on the first clear push even with back-to-back taps',()=>{
  for(const offset of [-8,-1,0,1,5]) for(const gap of [1,2,4]){
    const {w,tick}=practice([]);
    w.z=60;
    for(let i=0;i<70;i++)tick();
    tick(true);
    for(let i=0;i<50 && w.verticalVelocity>=0;i++)tick();
    assert.ok(w.y && w.verticalVelocity<0);
    let contact=0,slide=0,launch=0,tap=0;
    for(let i=1;i<65;i++){
      const low=!tap && (offset<0 ? w.touchIn <= -offset*STEP : !!contact && i===contact+offset+1);
      if(low)tap=i;
      tick(!!slide && i===slide+gap,low);
      if(!w.y)contact ||= i;
      if(w.slide)slide ||= i;
      if(w.slideJump && w.y)launch ||= i;
    }
    assert.ok(tap && contact && launch && !w.slideQueued && !w.slideJumpBuffer);
    assert.equal(slide,Math.max(tap,contact+1));
    assert.ok(launch-slide<=gap+Math.ceil(SLIDE_LOAD/STEP)+2);
  }
});

test('turning off the predicted deck cancels the slide before reaching the lower floor',()=>{
  const w=Object.assign(createWalker(Math.PI),{x:momentumDeck.x+momentumDeck.w/2, z:momentumDeck.back+8,
    groundY:momentumDeck.frontY, vz:-RUN_SPEED, speed:RUN_SPEED, run:1, combatMoves:1, forwardMantle:1});
  let tapped=false,missed=false;
  for(let i=0;i<112;i++){
    const low=!tapped && w.verticalVelocity<0 && w.touchIn<.14;
    if(low)assert.equal(w.touchSurface,1);
    tapped ||= low;
    stepWalker(w,tapped?.88:0,-1,STEP,'run',!i,Math.PI,low,[],[momentumDeck],false,false,false,'sprint');
    if(low)assert.equal(w.slideQueued,1);
    missed ||= tapped && w.y>0 && !w.touchSurface && !w.slideQueued;
    assert.ok(!w.slide);
  }
  assert.ok(missed && !w.groundY && !w.y);
});

test('a sprint out of a slide jump can take another jump or slide on touchdown',()=>{
  for(const next of ['jump','slide']){
    const {w,tick}=practice();
    Object.assign(w,{z:momentumMarks.slide,groundY:momentumDeck.frontY,vz:-RUN_SPEED,speed:RUN_SPEED,run:1});
    tick(false,true);
    let pushed=false,tapped=false,landed=0,linked=0;
    for(let i=1;i<140;i++){
      const push=!pushed && w.z<momentumMarks.launch;
      const slide=next==='slide' && !tapped && w.verticalVelocity<0 && w.touchIn<.1;
      pushed ||= push;
      tapped ||= slide;
      tick(push || (next==='jump' && !!landed && i===landed+1),slide);
      if(w.impact===SOFT)landed ||= i;
      if(landed && (next==='slide' ? w.slide : w.y)){
        linked=i;
        assert.ok(w.speed>5.5 && !w.impact && !w.slideQueued && !w.jumpBuffer);
        break;
      }
    }
    assert.ok(landed && linked && linked-landed<=(next==='slide'?1:9));
  }
});

test('a slide request expires if too early, braking, or replaced by a fresh jump',()=>{
  for(const mode of ['early','brake','jump']){
    const {w,tick}=practice([]);
    w.z=60;
    let tapped=false,landed=false,rebound=false;
    for(let i=0;i<160;i++){
      const low=!tapped && w.verticalVelocity<0 && w.touchIn<=(mode==='early'?.23:.13);
      const cancel=tapped && !!w.slideQueued;
      tick(i===70 || (cancel && mode==='jump'),low,false,cancel && mode==='brake'?0:-1);
      if(low)assert.equal(!!w.slideQueued,mode!=='early');
      tapped ||= low;
      landed ||= tapped && !w.y;
      rebound ||= landed && !!w.y;
      assert.ok(!w.slide);
    }
    assert.ok(landed && !w.slideQueued);
    assert.equal(rebound,mode==='jump');
  }
});

test('a late slide tap survives a moving pull-up, and releasing movement cancels it',()=>{
  for(const cancel of [false,true]){
    const {w,tick}=practice();
    let jump=false,queued=false,finished=false;
    for(let i=0;i<165;i++){
      const tap=!jump && w.z<momentumMarks.jump;
      jump ||= tap;
      const crouch=w.movingClimb && !queued && w.vaultTime>.78*VAULT_END;
      tick(tap,!!crouch,false,cancel && queued ? 0 : -1);
      if(crouch){queued=true;assert.equal(w.slideQueued,1);}
      if(queued && w.vaultTime===VAULT_END){
        finished=true;
        tick(false,false,false,cancel?0:-1);
        assert.equal(!!w.slide,!cancel);
        assert.equal(w.slideQueued,0);
        break;
      }
    }
    assert.ok(finished);
  }
});

test('an early slide jump expires inside a long gate and never launches on the other side',()=>{
  const gate={...momentumGate[0],d:1.9};
  const {w,tick}=practice([gate]);
  Object.assign(w,{z:gate.z+2.8,groundY:momentumDeck.frontY,vz:-RUN_SPEED,speed:RUN_SPEED});
  tick(false,true);
  let pressed=false,cleared=false;
  for(let i=0;i<80;i++){
    const jump=!pressed && w.z<gate.z+.55;
    tick(jump,false,pressed);
    pressed ||= jump;
    if(jump)assert.ok(w.slideJumpBuffer);
    assert.ok(!w.y && !w.slideJump && w.jumpTime===JUMP_END);
    if(w.z<gate.z-gate.d/2-RADIUS){cleared=true;break;}
  }
  assert.ok(pressed && cleared && !w.slideJumpBuffer);
});

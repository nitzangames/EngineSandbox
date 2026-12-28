import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { HANG, LOWER } from '../src/walking/traversal.js';
import { cliffsideRuins, resetRuins, stepRuins } from '../src/walking/ruins.js';
import { groundAt } from '../src/walking/ground.js';
import { STRIPE, HOIST, BEAM, WHEEL, WHEEL_STOP, WHEEL_RATE, ARC } from '../src/walking/tideData.js';
import { tideSample, stepTide, paddleAngle, wheelReady } from '../src/walking/tideworks.js';
import { tideReady, wheelOpen, wheelTarget } from '../src/walking/tideHint.js';

function route(stage,pace='run'){
  const c=cliffsideRuins(stage),t=c.tide,s=c.checkpoints[c.first];
  const w=Object.assign(createWalker(Math.PI,{profile:'explorer',autoHurdle:true}),
    {x:s.x,z:s.z,groundY:s.y,forwardMantle:1,cameraSprint:1});
  function step(up=1,jump=false,drop=false,side=0){
    stepWalker(w,side,-up,STEP,pace,jump,Math.PI,drop,c.parts,c.surfaces,false,false,jump,'adventure');
    stepRuins(c,w,STEP);
  }
  const idle=()=>step(0);
  function wait(ticks,fn=idle){
    for(let i=0;i<ticks;i++)fn();
  }
  function until(done,fn=step,budget=260){
    for(let n=0;n<budget && !done() && !c.fell;n++)fn();
    assert.ok(done(),JSON.stringify({x:w.x,z:w.z,tick:Math.round(t.time/STEP),action:w.action,grip:w.tideGrip,fell:c.fell}));
  }
  function jump(deck){
    until(()=>w.z<deck.back+STRIPE);
    step(1,true);
  }
  return {c,t,w,step,idle,wait,until,jump};
}

test('walking off the drop lowers first, then a held direction cannot lose the lower catch',()=>{
  const {c,t,w,step,idle,until,wait}=route('tide');
  until(()=>w.action===LOWER);
  until(()=>w.action===HANG);
  assert.equal(w.face,t.entryFace);
  step(1,false,true);
  assert.ok(w.dropTarget && !w.action);
  until(()=>w.action===HANG);
  assert.equal(w.face,t.entryFace+1);
  assert.equal(w.vaultTop,t.rim.frontY);
  wait(30);
  assert.ok(!w.dropTarget && w.action===HANG);
  step(0,false,true);until(()=>!w.y,idle);
  assert.equal(c.checkpoints[c.checkpoint].id,'hoist');
});

test('rope brake and rung reversals keep the active grip in place until a fresh release',()=>{
  const {c,t,w,step,idle,wait,until,jump}=route('hoist');
  for(const [deck,kind] of [[t.foot,HOIST],[t.fork,BEAM]]){
    jump(deck);until(()=>w.tideGrip===kind);
    wait(65,step);wait(16);
    const before=w.gripTravel;
    wait(60);assert.equal(w.gripTravel,before);
    wait(13,()=>step(-1));wait(20);
    assert.ok(w.gripTravel<before && !w.gripSpeed);
    if(kind===HOIST)assert.equal(w.poleY,w.gripTravel);
    else assert.equal(w.poleZ,t.beam.z-w.gripTravel);
    until(()=>tideReady(t,w),step,510);
    wait(35,idle);assert.ok(tideReady(t,w));
    step(1,true);assert.ok(!w.tideGrip && w.barFlight);
    until(()=>!w.y);
  }
  assert.equal(t.route,1);
  assert.equal(c.checkpoints[c.checkpoint].id,'tilt');
});

test('the piston shortcut reaches the same bank faster and never attaches to the beam',()=>{
  const {c,t,w,step,wait,until,jump}=route('beam');
  until(()=>w.z<t.fork.front-2);wait(22);
  until(()=>w.x>t.right-1.26,()=>step(0,false,false,1));wait(23);
  for(const deck of [t.fork,...t.pistons])jump(deck);
  until(()=>c.checkpoints[c.checkpoint].id==='tilt');
  assert.equal(t.route,2);
  assert.ok(t.time<t.beam.length/1.22);
  assert.ok(!w.tideGrip);
});

test('board torque changes sign across the axle, carries feet, then damps back to level',()=>{
  const {c,t,w}=route('tilt'),p=t.planks[0],contacts=[...c.surfaces];
  const sample=tideSample(t,contacts);
  for(const side of [1,-1]){
    w.z=p.centerZ+side*2.1;w.groundY=p.pivotY;
    for(let tick=0;tick<64;tick++){
      const previous=w.groundY;
      stepTide(t,w,STEP);
      assert.equal(t.rider,0);
      assert.ok(Math.abs(w.groundY-groundAt(w.x,w.z,c.surfaces,true))<1e-7);
      sample(.5);
      assert.ok(Math.abs(groundAt(w.x,w.z,contacts,true)-(w.groundY+previous)/2)<.001);
    }
    assert.ok(t.angle[0]*side>.105);
    assert.ok(w.groundY<p.pivotY-.2);
    w.z=t.quay.back+2;
    for(let i=0;i<200;i++)stepTide(t,w,STEP);
    assert.ok(Math.abs(t.angle[0])<.0001);
  }
});

test('both tilted takeoffs tolerate early and late taps at sprint speed',()=>{
  for(const offset of [-.23,0,.24]){
    const {c,t,w,step,until}=route('tilt');
    for(const [i,deck] of [t.quay,...t.planks].entries()){
      until(()=>w.z<=deck.back+STRIPE+offset);
      assert.equal(t.rider,i-1);
      step(1,true);
    }
    until(()=>c.checkpoints[c.checkpoint].id==='wheel');
    assert.ok(!c.finished);
  }
});

test('the wheel stop blocks travel over the lip without forcing a strafe or blocking a turn',()=>{
  for(const pace of ['jog','run']){
    const {c,t,w,step,wait}=route('wheel',pace);
    wait(260,step);
    wait(120,()=>step(1,false,false,.04));
    assert.equal(w.z,t.dock.back+WHEEL_STOP);
    assert.equal(w.x,t.x);
    assert.ok(!c.fell && !w.speed && !w.y && !w.action && Math.cos(w.yaw)<-.999);
    wait(22,()=>step(0,false,false,1));
    assert.ok(w.x>t.x+.2 && Math.sin(w.yaw)>.999 && w.rightStep<.01);
    wait(36,step);
    assert.ok(Math.cos(w.yaw)<-.999 && !w.speed && !w.weight);
    assert.equal(w.z,t.dock.back+WHEEL_STOP);
    wait(40,()=>step(-1));
    assert.ok(w.z>t.dock.back+STRIPE && Math.cos(w.yaw)>.999 && w.backStep<.01);
  }
});

test('every green takeoff from the stop reaches the indicated paddle without a run-up',()=>{
  for(const pace of ['jog','run']){
    const {t,w,step,wait}=route('wheel',pace);
    wait(260,step);
    const stopped={...w},start=t.time;
    let green=0;
    for(let i=0;i<Math.ceil(ARC/WHEEL_RATE/STEP);i++){
      Object.assign(w,stopped);
      t.time=start+i*STEP;
      if(!tideReady(t,w))continue;
      green++;
      const paddle=wheelTarget(t,w);
      step(1,true);
      for(let n=0;n<60 && !w.tideGrip;n++)step();
      assert.equal(w.tideGrip,WHEEL);
      assert.equal(w.paddle,paddle);
    }
    assert.ok(green>=15);
  }
});

test('a missed paddle resets to a clean wheel, and each green approach catches a rising bar',()=>{
  for(let delay=0;delay<Math.ceil(ARC/WHEEL_RATE/STEP);delay+=4){
    const {t,c,w,step,wait,until,jump,idle}=route('wheel');
    wait(delay);
    const cue=wheelOpen(t,w);
    if(!delay)assert.ok(cue);
    jump(t.dock);
    until(()=>w.tideGrip===WHEEL || c.fell);
    if(c.fell){
      assert.ok(!cue);
      assert.equal(resetRuins(c,c.checkpoint).id,'wheel');
      assert.equal(t.time,0);assert.equal(t.route,0);assert.equal(t.rider,-1);
      continue;
    }
    assert.ok(Math.cos(paddleAngle(t.time,w.paddle))>.75);
    wait(14);
    for(let i=0;i<Math.ceil(2*Math.PI/WHEEL_RATE/STEP);i++){
      const a=paddleAngle(t.time,w.paddle);
      assert.ok(Math.abs(w.poleZ-t.wheel.z-t.wheel.r*Math.cos(a))<1e-7);
      assert.ok(Math.abs(w.poleY-t.wheel.y-t.wheel.r*Math.sin(a))<1e-7);
      idle();
      assert.ok(!c.fell && !c.finished);
    }
    until(()=>wheelReady(paddleAngle(t.time,w.paddle)),idle);
    step(1,true);until(()=>c.finished);
    assert.ok(w.z<t.exit.front);
  }
});

test('dropping off a bar does not immediately snap the hands back onto it',()=>{
  for(const stage of ['beam','wheel']){
    const {t,w,step,jump,until,wait}=route(stage);
    jump(stage==='beam'?t.fork:t.dock);until(()=>w.tideGrip);
    wait(18);step(0,false,true);wait(10);
    assert.ok(w.verticalVelocity<0 && !w.tideGrip && !w.action);
  }
});

test('the balcony stop and sprint stripe both cue reachable descending bars',()=>{
  for(const pace of ['jog','run']){
    const {t,w,step,until,wait,c}=route('wheel',pace);
    const back=()=>step(-1);
    Object.assign(w,{groundY:t.exit.frontY,z:t.exit.front-5,yaw:0});
    until(()=>w.z>=t.exit.front-STRIPE,back);
    const stripe={...w};
    wait(80,back);
    const stop={...w};
    assert.equal(w.z,t.exit.front-WHEEL_STOP);
    assert.ok(!w.speed && !w.y && Math.cos(w.yaw)>.999);
    wait(18,step);
    assert.ok(w.z<stop.z-.1);
    for(const start of pace==='run'?[stripe,stop]:[stop]){
      let green=0,miss=0;
      for(let i=0;i<Math.ceil(ARC/WHEEL_RATE/STEP);i++){
        Object.assign(w,start);t.time=i*STEP;
        const cue=tideReady(t,w),paddle=wheelTarget(t,w);
        step(-1,true);
        for(let n=0;n<74 && !w.tideGrip;n++)back();
        if(!w.tideGrip)miss++;
        if(!cue)continue;
        green++;
        assert.equal(w.tideGrip,WHEEL);
        assert.equal(w.paddle,paddle);
        assert.ok(w.moveSign===1 && Math.cos(paddleAngle(t.time,paddle))<0);
      }
      assert.ok(green>=15 && miss>0);
      assert.ok(c.finished);
    }
  }
});

test('riding underneath keeps the same grip and every green release clears the dock',()=>{
  const {t,c,w,step,idle,until,wait}=route('wheel','jog');
  Object.assign(w,{groundY:t.exit.frontY,z:t.exit.front-WHEEL_STOP,yaw:0});
  step(-1,true);until(()=>w.tideGrip===WHEEL,()=>step(-1));
  const slot=w.paddle;
  wait(16);
  let low=Infinity;
  for(let n=0;n<500 && !tideReady(t,w);n++){
    const a=paddleAngle(t.time,slot);
    assert.ok(w.tideGrip===WHEEL && !c.fell && Math.cos(w.yaw)>.99);
    assert.ok(Math.abs(w.poleZ-t.wheel.z-t.wheel.r*Math.cos(a))<1e-7);
    assert.ok(Math.abs(w.poleY-t.wheel.y-t.wheel.r*Math.sin(a))<1e-7);
    low=Math.min(low,w.poleY);
    idle();
  }
  assert.ok(low<t.wheel.y-t.wheel.r+.001);
  let count=0;
  while(tideReady(t,w)){
    const ready={...w},time=t.time;
    step(0,true);
    assert.ok(w.vz>0 && !w.tideGrip && w.barFlight);
    until(()=>!w.y,idle,110);
    assert.ok(!c.fell && w.z>t.dock.back && w.groundY===t.dock.frontY);
    count++;
    Object.assign(w,ready);t.time=time;
    idle();
  }
  assert.ok(count>30);
});

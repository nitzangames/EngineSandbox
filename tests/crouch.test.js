import test from 'node:test';
import assert from 'node:assert/strict';
import { GamepadInput, Pad } from '../src/gamepad.js';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { createCrouchControl } from '../src/walking/crouch.js';
import { beam, courseParts, roomToStand } from '../src/walking/course.js';
import { JUMP_END, JUMP_LOAD } from '../src/walking/jump.js';
import { HANG, SWING, WALL } from '../src/walking/traversal.js';
import { makeRoute } from '../src/parkour/layout.js';
import { CROUCH, CROUCH_ONLY, CROUCH_JUMP, FAST, FORWARD, JUMP, playFrame, startTrial, stepTrial, tape } from '../src/parkour/race.js';

function practice(atBeam = false) {
  const w = createWalker(Math.PI), control = createCrouchControl();
  const parts = atBeam ? courseParts : [];
  function tick({ tap=false, sprint=false, jump=false, move=false }={}, count=1) {
    for (let i=0; i<count; i++) {
      const low = control.update(w, tap && i===0, sprint, jump && i===0);
      stepWalker(w, 0, move ? -1 : 0, STEP, sprint ? 'run' : 'jog', jump && i===0, Math.PI, low, parts);
      control.afterStep(w);
    }
  }
  return { w, control, tick };
}

test('a crouch tap survives release, walking and a held sprint modifier until a second tap or fresh sprint', () => {
  const { w, control, tick } = practice();
  tick({sprint:true});
  tick({tap:true, sprint:true, move:true},80);
  assert.ok(control.active && w.crouch===1 && w.speed>0 && !w.slide);
  tick({tap:true},40);
  assert.ok(!control.active && !w.crouch);
  tick({tap:true},40);
  tick({sprint:true, move:true},60);
  assert.ok(!control.active && !w.crouch && w.speed>5);
  tick({tap:true, sprint:true, move:true});
  assert.ok(w.slide && !control.active);
  tick({sprint:true, move:true},90);
  assert.ok(!w.slide && !w.crouch && w.speed>5);
});

test('R3 triggers one slide immediately at speed, even if released between ticks or held through recovery',()=>{
  for(const duration of [0,1,3,6,12,125]){
    const {w,control,tick}=practice();
    tick({sprint:true,move:true},80);
    const pad=new GamepadInput(true);
    const device={index:0,id:'DualSense Wireless Controller',mapping:'standard',connected:true,
      axes:[0,-1,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    device.buttons[11].pressed=true;
    pad.sample([device]);
    let starts=0;
    for(let i=0;i<125;i++){
      device.buttons[11].pressed=i<duration;
      pad.sample([device]);
      const low=control.update(w,!!(pad.consume(STEP)&Pad.crouch),true,false);
      const wasSliding=w.slide;
      stepWalker(w,0,-1,STEP,'run',false,Math.PI,low);
      control.afterStep(w);
      if(w.slide && !wasSliding)starts++;
      if(i===0)assert.ok(w.slide && !control.active);
    }
    assert.equal(starts,1);
    assert.ok(!w.crouch && !w.slide && !control.active);
  }
});

test('a press just below slide speed survives acceleration but clears if sprint stops',()=>{
  for(const cancel of [false,true]){
    const {w,tick}=practice();
    tick({sprint:true,move:true},14);
    assert.ok(w.speed>2 && w.speed<3);
    tick({tap:true,sprint:true,move:true});
    assert.ok(!w.crouch && !w.slide);
    tick({sprint:!cancel,move:true},12);
    assert.equal(!!w.slide,!cancel);
    if(cancel){
      tick({sprint:true,move:true},40);
      assert.ok(!w.slide && !w.crouch);
    }
  }
});

test('a click at jog speed toggles crouch immediately and a held drop does not toggle on landing',()=>{
  const {w,control,tick}=practice();
  tick({move:true},80);
  tick({move:true,tap:true});
  assert.ok(w.crouch && !w.slide && control.active);
  w.action=HANG;
  assert.equal(control.update(w,true,false,false),true);
  w.action=0;
  assert.equal(control.update(w,false,false,false),false);
});

test('replay distinguishes a fast crouch from the legacy slide at identical speed',()=>{
  const route=makeRoute();
  for(const flag of [0,CROUCH_ONLY]){
    const a=startTrial(route,false), ghost=startTrial(route,false), log=tape();
    for(let i=0;i<57;i++){
      stepTrial(a,route,FORWARD|FAST|(i>=52 ? CROUCH : 0)|(i===52 ? flag : 0),0,log);
      playFrame(ghost,route,log);
      assert.deepEqual(ghost.walker,a.walker);
    }
    assert.equal(a.walker.slide>0,!flag);
    assert.ok(a.walker.crouch>0);
  }
});

test('a single jump rises from crouch during anticipation, with no slide boost or second jump', () => {
  const { w, control, tick } = practice();
  tick({tap:true},40);
  tick({jump:true});
  assert.ok(!control.active && w.jumpTime===STEP && !w.slideJump);
  tick({},Math.ceil(JUMP_LOAD/STEP));
  assert.ok(w.y>0 && !w.crouch && !w.speed);
  tick({},100);
  assert.ok(!w.y && !w.crouch && w.jumpTime===JUMP_END);
});

test('a beam keeps the capsule low and consumes a blocked jump without launching on exit', () => {
  for (const command of [{tap:true}, {sprint:true}, {jump:true}]) {
    const { w, control, tick } = practice(true);
    w.z = beam.z+1;
    tick({tap:true},35);
    for (let i=0; i<110 && w.z>beam.z; i++) tick({move:true});
    assert.equal(roomToStand(w.x,w.z,courseParts),false);
    tick(command,10);
    assert.ok(!control.active && w.crouch===1 && w.jumpTime===JUMP_END);
    for (let i=0; i<130; i++) {
      tick({move:true, sprint:!!command.sprint});
      assert.ok(!w.y && w.jumpTime===JUMP_END);
      if (!roomToStand(w.x,w.z,courseParts)) assert.equal(w.crouch,1);
    }
    assert.ok(w.z<beam.z-1 && w.crouch===0);
  }
});

test('a traversal press drops once without leaving a toggled stance on landing', () => {
  const { w, control } = practice();
  for (const action of [HANG, SWING, WALL]) {
    w.action=action;
    assert.equal(control.update(w,true,false,false),true);
    assert.equal(control.update(w,false,false,false),false);
    w.action=0;
    assert.equal(control.update(w,false,false,false),false);
    assert.equal(control.active,false);
  }
});

test('Rooftops replays the crouch takeoff and keeps older jump presses during the rise inert', () => {
  const route=makeRoute();
  for (const flag of [CROUCH_JUMP, 0]) {
    const log=tape(), a=startTrial(route,false), ghost=startTrial(route,false);
    for(let i=0;i<62;i++) {
      stepTrial(a,route,i<36 ? CROUCH : i===36 ? JUMP|flag : 0,0,log);
      playFrame(ghost,route,log);
      assert.deepEqual(ghost.walker,a.walker);
    }
    assert.equal(a.walker.y>0,!!flag);
    if (flag) assert.equal(a.walker.crouch,0);
  }
});

test('a ledge drop requires full stick travel before movement scaling and excludes diagonals',()=>{
  const w=createWalker(Math.PI,{profile:'explorer'}),control=createCrouchControl();
  const pad=new GamepadInput();
  const device={index:0,id:'Xbox Wireless Controller',mapping:'standard',connected:true,
    axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  w.action=HANG;
  function push(x,y,steps=20){
    device.axes[0]=x;device.axes[1]=y;
    pad.sample([device]);
    let drops=0;
    for(let i=0;i<steps;i++)drops+=Number(control.update(w,false,false,false,pad.rawY,pad.rawX));
    return drops;
  }
  for(const [x,y] of [[1,.01],[.72,.7],[0,.01],[0,.5],[0,.96],[0,.99],[0,.99999]]){
    assert.equal(push(x,y),0);
  }
  assert.equal(pad.forward,-1);
  assert.equal(push(.6,1),0);
  push(0,0);
  assert.equal(push(0,1),1);
  assert.equal(push(0,.99)+push(0,1),0);
  push(0,0);
  assert.equal(push(0,1),1);
  assert.equal(control.active,false);
  pad.suspend();
  assert.equal(pad.rawY,0);
});

test('down drops once per hang, leaves time for back jumps and never toggles crouch',()=>{
  const control=createCrouchControl(),w=createWalker(Math.PI,{profile:'adventure'});
  const tick=(down,jump=false)=>control.update(w,false,false,jump,down);
  for(const action of [0,SWING,WALL]){
    w.action=action;
    assert.ok(!tick(0));
    for(let i=0;i<18;i++)assert.ok(!tick(1));
  }
  w.action=HANG;
  for(let i=0;i<18;i++)assert.ok(!tick(1),'direction held into a catch');
  tick(0);
  for(let i=0;i<5;i++)assert.ok(!tick(1));
  assert.ok(!tick(1,true));
  for(let i=0;i<18;i++)assert.ok(!tick(1),'jump takes priority even if blocked');
  tick(0);
  assert.ok(!tick(1));
  assert.ok(tick(0),'quick tap drops on release');
  assert.ok(!tick(0));
  assert.ok(!tick(1));
  control.reset();
  assert.ok(!tick(0));
  assert.ok(!control.active);
});

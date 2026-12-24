import test from 'node:test';
import assert from 'node:assert/strict';
import { GamepadInput, Pad, gamepadCue } from '../src/gamepad.js';
import { makeRoute } from '../src/parkour/layout.js';
import { ADVENTURE, FAST, FORWARD, JUMP, JUMP_HELD, playFrame, startTrial, stepTrial, stickBits, tape } from '../src/parkour/race.js';
import { readRecord, saveRecord } from '../src/parkour/records.js';

function device(index = 0, id = 'Xbox Wireless Controller') {
  return {
    index, id, connected:true, mapping:'standard',
    axes:[0,0,0,0], buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))
  };
}

test('small drift is neutral, cardinal movement stays straight and diagonals preserve the radius', () => {
  const pad = new GamepadInput(), d = device();
  d.axes = [.12,-.07,.07,-.09];
  pad.sample([d]);
  assert.ok(!pad.x && !pad.forward && !pad.yawRate && !pad.pitchRate);
  d.axes = [.043,-.56,1,.1];
  pad.sample([d]);
  assert.ok(!pad.x && Math.abs(pad.forward-(Math.hypot(.043,.56)-.16)/.8)<1e-6 && pad.yawRate<0 && pad.pitchRate>0);
  d.axes = [-1,-1,0,0];
  pad.sample([d]);
  assert.ok(pad.x<0 && pad.forward>0 && Math.abs(Math.hypot(pad.x,pad.forward)-1)<1e-6);
  d.axes=[0,-1,0,0];
  pad.sample([d]);
  assert.equal(pad.forward,1);
});

test('a quick tap survives empty render frames and a held climb only triggers one jump', () => {
  const pad = new GamepadInput(), d = device();
  d.buttons[0].pressed=true;
  pad.sample([d]);
  d.buttons[0].pressed=false;
  pad.sample([d]);
  pad.sample([d]);
  assert.equal(pad.held,0);
  assert.equal(pad.consume(),Pad.jump);
  assert.equal(pad.consume(),0);
  d.buttons[5].pressed=true;
  pad.sample([d]);
  assert.equal(pad.consume(),Pad.jump);
  for(let i=0;i<35;i++){
    pad.sample([d]);
    assert.equal(pad.held,Pad.jump);
    assert.equal(pad.consume(),0);
  }
  pad.dismiss();
  pad.sample([d]);
  assert.equal(pad.held,0);
  d.buttons[5].pressed=false;
  pad.sample([d]);
  d.buttons[0].pressed=true;
  pad.sample([d]);
  assert.equal(pad.consume(),Pad.jump);
});

test('equipment bumpers send a single weapon press, leaving jump and orbit independent',()=>{
  const d=device(), pad=new GamepadInput(true), traversal=new GamepadInput();
  for(const [index,combat,practice] of [
    [4,Pad.previousWeapon,Pad.orbit],[5,Pad.nextWeapon,Pad.jump],
    [0,Pad.jump,Pad.jump],[1,Pad.lower,Pad.lower],[2,Pad.interact,Pad.interact],
    [10,Pad.run,Pad.run],[11,Pad.crouch,Pad.crouch],[12,Pad.orbit,Pad.up],
    [14,Pad.left,Pad.left],[15,Pad.right,Pad.right]
  ]){
    d.buttons[index].pressed=true;
    pad.sample([d]);traversal.sample([d]);
    assert.equal(traversal.consume(),practice);
    assert.equal(pad.held,combat);
    assert.equal(pad.consume(),combat);
    pad.sample([d]);
    assert.equal(pad.consume(),0);
    d.buttons[index].pressed=false;
    pad.sample([d]);traversal.sample([d]);
    assert.equal(pad.held,0);
  }
  // A press between physics steps still changes slots without losing aim.
  d.buttons[6].pressed=d.buttons[5].pressed=true;
  pad.sample([d]);
  d.buttons[5].pressed=false;
  pad.sample([d]);
  assert.equal(pad.consume(),Pad.strafe | Pad.nextWeapon);
  assert.equal(pad.held,Pad.strafe);
});

test('dismiss, blur, disconnect and changing devices cannot leave queued actions or motion behind', () => {
  const pad=new GamepadInput(), d=device(), other=device(2,'Sony DualSense');
  const cue=gamepadCue(pad);
  d.axes[1]=-1;
  d.buttons[1].pressed=true;
  pad.sample([d,null,other]);
  assert.equal(cue('A / D   Shimmy · Space   Climb · C   Drop'),'Stick ← / →   Shimmy · A   Climb · RS click   Drop');
  pad.dismiss();
  pad.sample([d,null,other]);
  assert.ok(!pad.held && !pad.consume() && pad.forward===1);
  pad.suspend();
  pad.sample([d]);
  assert.ok(!pad.forward && !pad.held && !pad.consume());
  d.axes[1]=0;
  d.buttons[1].pressed=false;
  pad.sample([d,null,other]);
  other.buttons[0].pressed=true;
  pad.sample([d,null,other]);
  assert.equal(pad.index,2);
  assert.equal(cue('Hold Space to climb'),'Hold × to climb');
  pad.sample([]);
  assert.ok(!pad.forward && !pad.held && !pad.consume() && !pad.active);
  assert.equal(cue('Hold Space to climb'),'Hold Space to climb');
  d.mapping='';
  pad.sample([d]);
  assert.equal(pad.index,-1);
});

test('stick click toggles sprint once, survives quick reversals and clears on stopping or disconnect', () => {
  const pad = new GamepadInput(), d = device();
  const step = (axis, click = false) => {
    d.axes[1] = axis;
    d.buttons[10].pressed = click;
    pad.sample([d]);
    pad.consume(1 / 60);
    return pad.sprinting;
  };
  for (let i=0; i<5; i++) assert.equal(step(-1,true),true);
  assert.equal(step(-1),true);
  assert.equal(step(0),true);
  assert.equal(step(1),true);
  assert.equal(step(1,true),false);
  assert.equal(step(-1),false);
  assert.equal(step(-1,true),true);
  for (let i=0; i<12; i++) step(0);
  assert.equal(step(-1),false);
  assert.equal(step(-1,true),true);
  pad.sample([]);
  assert.equal(pad.sprinting,false);
  d.buttons[7].pressed = true;
  assert.equal(step(-1),false);
  assert.equal(pad.held,0);
  const cue = gamepadCue(pad);
  assert.equal(cue('Hold Shift + W · E · Hold Q'), 'Stick up + LS click · A · Hold LT');
});

test('trigger hysteresis prevents strafe flicker during a light squeeze', () => {
  const pad=new GamepadInput(), d=device();
  for (const [value, held] of [[.33,0],[.7,Pad.strafe],[.35,Pad.strafe],[.05,0]]) {
    d.buttons[6].value=value;
    pad.sample([d]);
    assert.equal(pad.held,held);
  }
});

test('a saved mixed-input ghost replays exactly and old digital tapes remain readable', () => {
  const storage = new Map();
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:(k)=>storage.get(k),setItem:(k,v)=>storage.set(k,v)
  }});
  try {
    const route=makeRoute(3);
    const live=startTrial(route,false), replay=startTrial(route,false), recording=tape();
    for (let i=0;i<178;i++) {
      const keys=i<22 ? FORWARD | FAST : stickBits(.37*Math.sin(i*.07),.68*Math.cos(i*.039)) |
        (i===41 ? JUMP : 0) | (i>=41 && i<82 ? JUMP_HELD : 0);
      stepTrial(live,route,keys | (i < 60 || i > 104 ? ADVENTURE : 0),.18*Math.cos(i*.016),recording);
    }
    assert.ok(saveRecord('trial',live.time,live.score,recording));
    const saved=readRecord('trial').tape;
    assert.equal(saved.length,178);
    for(let i=0;i<saved.length;i++) playFrame(replay,route,saved);
    assert.deepEqual(replay,live);

    const bytes=new Uint8Array(18);
    new Float32Array(bytes.buffer,0,3).set([0,-.25,.75]);
    new Uint16Array(bytes.buffer,12,3).set([FORWARD,FAST|JUMP,JUMP_HELD]);
    storage.set('old',JSON.stringify({version:16,time:3,flow:0,replay:btoa(String.fromCharCode(...bytes))}));
    const old=readRecord('old').tape;
    assert.equal(old.length,3);
    assert.deepEqual(Array.from(old.keys.slice(0,3)),[FORWARD,FAST|JUMP,JUMP_HELD]);
    assert.deepEqual(Array.from(old.heading.slice(0,3)),[0,-.25,.75]);
  } finally {
    if (original) Object.defineProperty(globalThis,'localStorage',original);
    else Reflect.deleteProperty(globalThis,'localStorage');
  }
});

test('equipment auto-run takes two distinct clicks and cancels on steering, aim or disconnect',()=>{
  const pad=new GamepadInput(true), d=device();
  const press=(id=-1,n=1)=>{
    for(const [i,b] of d.buttons.entries())b.pressed=i===id;
    for(let tick=0;tick<n;tick++){ pad.sample([d]);pad.consume(1/60); }
  };
  press(10,24);
  assert.ok(!pad.autoRun);
  for(const cancel of [10,6,7,11,1,-1,-2]){
    press();press(10);press(-1,11);press(10);press(-1,30);
    assert.ok(pad.autoRun && pad.sprinting);
    if(cancel===-2)pad.sample([]);
    else {
      if(cancel===-1)d.axes[1]=1;
      press(cancel);
      d.axes[1]=0;
    }
    assert.ok(!pad.autoRun && !pad.sprinting);
  }
});

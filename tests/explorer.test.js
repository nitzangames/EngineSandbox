import test from 'node:test';
import assert from 'node:assert/strict';
import { climbingWall } from '../src/walking/climbingWall.js';
import { createWalker, STEP, stepWalker, interpolateWalker } from '../src/walking/controller.js';
import { CLIMB, MAX_GRIP_JUMP, MAX_GRIP_ACROSS } from '../src/walking/explorer.js';
import { roomToStand, insidePart, viewDistance } from '../src/walking/course.js';
import { needsHands } from '../src/walking/equipment.js';
import { VAULT_END } from '../src/walking/vault.js';

function setup(layout='standard',profile='explorer') {
  const course=climbingWall({x:4.5,z:-2.25,layout});
  const {parts,surfaces,wall,holds}=course;
  const w=Object.assign(createWalker(Math.PI,{profile}), {x:wall.x,z:holds[0].z+2.6,forwardMantle:1});
  const prev={...w}, display={...w};
  function step(right=0,up=0,press=false,held=false,drop=false) {
    Object.assign(prev,w);
    const c=Math.cos(w.yaw), s=Math.sin(w.yaw);
    stepWalker(w,-right*c+up*s,right*s+up*c,STEP,'jog',press,w.yaw,drop,parts,surfaces,false,false,held,'adventure');
    interpolateWalker(prev,w,.4,display);
    assert.equal(display.holdId,w.holdId);
    assert.equal(display.nextHold,w.nextHold);
    if (w.action===CLIMB) {
      assert.ok(roomToStand(w.x,w.z,parts,w.y));
      assert.ok(needsHands(w));
      assert.ok(Math.hypot(w.x-prev.x,w.z-prev.z,w.y-prev.y)<.11);
    }
  }
  for (let i=0;i<100;i++) step(0,1);
  step(0,0,true);
  for (let i=0;i<26;i++) step();
  function move(right,up,id) {
    step(right,up,true);
    assert.equal(w.nextHold,id);
    for (let i=0;i<80;i++) step();
    assert.equal(w.holdId,id);
    assert.equal(w.nextHold,-1);
  }
  return {...course,w,step,move};
}

test('Explorer checks the approach, extends a hand without letting go and can change its mind',()=>{
  for (const profile of ['shooter','adventure']) {
    const {w}=setup('standard',profile);
    assert.equal(w.holdId,-1);
    assert.notEqual(w.action,CLIMB);
  }
  const {w,move,step}=setup();
  assert.equal(w.holdId,0);
  move(0,1,1); move(0,1,2);
  const {x,y,z}=w;
  for (let i=0;i<32;i++) step(1,0);
  assert.equal(w.aimHold,9);
  assert.ok(w.reachX>.98);
  step(-1,1);
  assert.equal(w.aimHold,3);
  assert.deepEqual([w.x,w.y,w.z],[x,y,z]);
  move(0,-1,1);
  move(0,-1,0);
  step(0,-1,true);
  assert.equal(w.nextHold,-1);
  assert.equal(w.holdId,0);
});

test('both lines and the final dismount work on each translated wall, including the long catch and outside corner',()=>{
  for (const layout of ['compact','standard','reach','max']) for (const route of [1,2]) {
    const {w,step,cap,holds}=setup(layout);
    const visited=new Set();
    let jump=0, hanging=0;
    for (let i=0;i<750 && w.action===CLIMB;i++) {
      visited.add(w.holdId);
      jump+=w.longReach;
      hanging+=Number(holds[w.holdId].bare);
      const right=route===2 && w.holdId>=2 && w.holdId<15;
      step(+right,+!right,false,true);
    }
    assert.equal(visited.size,holds.filter(h=>!h.route || h.route===route).length);
    assert.equal(jump>30,route===1 || layout==='max');
    assert.equal(hanging>90,route===2);
    assert.equal(w.action,0);
    assert.ok(w.vaultTime<VAULT_END);
    for(let i=0;i<120;i++) step();
    assert.equal(w.groundY,cap.h+cap.y);
    assert.ok(insidePart(cap,w.x,w.z));
    assert.equal(w.vaultTime,VAULT_END);
    assert.ok(!w.y && !needsHands(w));
  }
});

test('each wall contains only the wall, roof and handholds, with no dedicated steps for feet',()=>{
  for (const layout of ['compact','standard','reach','max']) {
    const {parts,wall,cap,holds}=climbingWall({layout});
    const grips=new Set(holds.map(h=>h.part));
    assert.deepEqual(parts,[wall,cap,...Array.from(grips).filter(p=>p!==cap)]);
    for (const h of holds) for (const support of [h.left,h.right]) {
      if (layout==='max') assert.equal(support,null);
      if (support) assert.ok(grips.has(support));
    }
  }
});

test('Max gap uses the full jump radius and refuses a grip one millimetre beyond it',()=>{
  const {holds,step,w,move}=setup('max');
  for (let i=1;i<=8;i++) {
    const a=holds[i-1], b=holds[i];
    assert.ok(Math.abs(Math.hypot(b.u-a.u,b.y-a.y)-MAX_GRIP_JUMP)<1e-9);
  }
  for (const i of [9,10,11,12,14,15]) {
    const a=holds[i===9 ? 2 : i-1], b=holds[i];
    assert.ok(Math.abs(b.u-a.u-MAX_GRIP_ACROSS)<1e-9);
  }
  const above=holds[1];
  above.part.y+=.001;
  above.y+=.001;
  step(0,1,true);
  assert.equal(w.aimHold,-1);
  assert.equal(w.nextHold,-1);
  assert.equal(w.holdId,0);
  above.part.y-=.001;
  above.y-=.001;
  move(0,1,1);
  move(0,-1,0);
});

test('a blocked jump or dismount keeps the old grip, and removing a grip starts a fall',()=>{
  const {w,parts,holds,move,step}=setup();
  for(let i=1;i<=4;i++) move(0,1,i);
  const beam={kind:'wall',x:w.x,y:w.y+2,z:w.z,w:2,h:.12,d:1};
  parts.push(beam);
  step(0,1,true);
  assert.equal(w.nextHold,-1);
  assert.equal(w.holdId,4);
  parts.pop();
  for(let i=5;i<=8;i++) move(0,1,i);
  parts.push({...beam,x:w.x,z:w.z-1,y:holds[8].y+.5});
  step(0,1,true);
  assert.equal(w.holdId,8);
  assert.equal(w.action,CLIMB);
  assert.equal(w.vaultTime,VAULT_END);
  holds[8].part.w=0;
  step();
  assert.equal(w.action,0);
  assert.ok(w.verticalVelocity<0);
});

test('reversing around the corner, dropping while moving and holding jump do not reattach',()=>{
  const {w,step,move,parts,surfaces}=setup();
  move(0,1,1); move(0,1,2);
  for(let i=9;i<=14;i++) move(1,0,i);
  assert.equal(w.nx,-1);
  assert.ok(viewDistance(w.x,w.y+1,w.z,-1,0,0,4,parts,surfaces,true)<.6);
  move(-1,0,13); move(-1,0,12);
  assert.equal(w.nz,-1);
  step(-1,0,true);
  for(let i=0;i<8;i++) step();
  step(0,0,false,true,true);
  for(let i=0;i<120;i++) {
    assert.equal(w.holdId,-1);
    step(0,0,false,true);
  }
  assert.equal(w.y,0);
  assert.equal(w.groundY,0);
  assert.ok(!needsHands(w));
});

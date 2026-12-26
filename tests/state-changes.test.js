// One action cut into another must not throw the body or a shoe across a single tick.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { runnerFile } from '../src/walking/runner.js';
import { createWalkerPose, createDummyPose } from '../src/walking/pose.js';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { courseParts } from '../src/walking/course.js';
import { groundAt, studioGround, tallPlatform } from '../src/walking/ground.js';
import { createCover, moveInCover } from '../src/walking/cover.js';
import { createEquipment, equipmentInput, stepEquipment } from '../src/walking/equipment.js';
import { duelDecks, duelParts, yardX } from '../src/walking/rivalYard.js';

async function load(name) {
  const bytes = await readFile(new URL('../public/characters/' + name, import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
}

const rigs = await (async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const takes = [];
  for (const name of ['walk', 'jog', 'run', 'jump', 'leap', 'strafe-left', 'strafe-right', 'backpedal'])
    takes.push(...(await load(name + '.glb')).animations);
  const dummy = await load('practice-dummy.glb');
  return [
    ['studio', createWalkerPose(studio.scene, studio.animations, takes),
      { hips: 'hips', head: 'head', handL: 'hand_L', handR: 'hand_R', footL: 'foot_L', footR: 'foot_R' }],
    ['dummy', createDummyPose(dummy.scene, dummy.animations),
      { hips: 'Hips', head: 'Head', handL: 'LeftHand', handR: 'RightHand', footL: 'LeftFoot', footR: 'RightFoot' }]
  ];
})();

// The furthest each named joint moves in one tick, measured from the body.
function meter(actor, names) {
  const keys = Object.keys(names), joints = keys.map(key => actor.model.getObjectByName(names[key]));
  const last = keys.map(() => new Vector3()), now = new Vector3(), up = new Vector3(0, 1, 0);
  let seen = false;
  return {
    worst: Object.fromEntries(keys.map(key => [key, 0])),
    step(w, record) {
      actor.model.updateMatrixWorld(true);
      for (let i = 0; i < joints.length; i++) {
        joints[i].getWorldPosition(now);
        now.x -= w.x; now.y -= w.groundY + w.y; now.z -= w.z;
        now.applyAxisAngle(up, -w.yaw);
        if (seen && record) this.worst[keys[i]] = Math.max(this.worst[keys[i]], now.distanceTo(last[i]));
        last[i].copy(now);
      }
      seen = true;
    }
  };
}

const at = new Vector3();

// Walk the studio stair flight and let go. Returns the worst shoe step, and how
// far an ankle stood over the ground beneath it while the stance settled.
function stairStop(actor, names, direction, crouch, release) {
  const w = createWalker(direction < 0 ? Math.PI : 0);
  w.x = 8.2; w.z = direction < 0 ? -1.2 : -6.6;
  if (direction > 0) w.groundY = .9;
  actor.releaseContacts();
  const joints = meter(actor, { footL: names.footL, footR: names.footR });
  let hover = 0;
  for (let tick = 0; tick < release + 90; tick++) {
    stepWalker(w, 0, tick < release ? direction : 0, STEP, 'walk', false, undefined, crouch, courseParts, studioGround);
    actor.pose(w, STEP, studioGround);
    joints.step(w, tick >= release);
    if (tick < release + 6 || tick >= release + 30) continue;
    for (const foot of actor.feet) {
      foot.ankle.getWorldPosition(at);
      hover = Math.max(hover, at.y - groundAt(at.x, at.z, studioGround) - .084);
    }
  }
  return { step: Math.max(joints.worst.footL, joints.worst.footR), hover };
}

test('stopping on the stair flight keeps both shoes down on their treads', () => {
  for (const [rig, actor, names] of rigs) {
    for (const crouch of [false, true]) for (const direction of [-1, 1]) {
      let step = 0, hover = 0;
      for (let stop = 0; stop < 60; stop += 3) {
        const result = stairStop(actor, names, direction, crouch, 90 + stop * 2);
        step = Math.max(step, result.step);
        hover = Math.max(hover, result.hover);
      }
      const label = rig + (crouch ? ' crouched' : ' standing') + (direction < 0 ? ' going up' : ' going down');
      // A crouched stop lifts a shoe over and rests on a raised rear heel, so its
      // ankle stands higher. Counting the tread twice gave .31.
      assert.ok(hover < (crouch ? .26 : .2), label + ' held a shoe ' + hover.toFixed(3) + ' m over the ground');
      assert.ok(step < (!crouch && direction > 0 ? .13 : .152), label + ' moved a shoe ' + step.toFixed(3) + ' m in one tick');
    }
  }
});

// Jump, then jump again a few ticks after touching down.
function rejump(actor, names, forward, delay) {
  const w = createWalker(0);
  actor.releaseContacts();
  const joints = meter(actor, names);
  let landed, pressed;
  for (let tick = 0; tick < 200 && !(tick > pressed + 12); tick++) {
    if (tick > 75 && landed === undefined && !w.y && w.jumpTime >= .8 - 1e-6) landed = tick;
    const again = tick === landed + delay;
    if (again) pressed = tick;
    const jump = tick === 70 || again;
    stepWalker(w, 0, forward, STEP, forward ? 'walk' : 'jog', jump, undefined, false, [], [], false, false, jump, 'adventure');
    actor.pose(w, STEP, []);
    joints.step(w, tick >= pressed);
  }
  return joints.worst;
}

// Slide out of a run, then jump from it.
function slideJump(actor, names, press) {
  const w = createWalker(0);
  actor.releaseContacts();
  const joints = meter(actor, names);
  for (let tick = 0; tick < press + 12; tick++) {
    const jump = tick === press;
    stepWalker(w, 0, 1, STEP, 'run', jump, undefined, tick > 60 && tick < 100, [], [], false, false, jump, 'adventure');
    actor.pose(w, STEP, []);
    joints.step(w, tick >= press);
  }
  return joints.worst;
}

function sweep(run, count) {
  const worst = {};
  for (let i = 0; i < count; i++)
    for (const [key, value] of Object.entries(run(i))) worst[key] = Math.max(worst[key] ?? 0, value);
  return worst;
}

// Every timing of a change, as the worst single tick each joint sees.
function hold(label, worst, limits) {
  for (const [key, limit] of Object.entries(limits))
    assert.ok(worst[key] < limit, label + ' moved ' + key + ' ' + worst[key].toFixed(3) + ' m in one tick');
}

test('jumping again during a landing keeps the body where it was', () => {
  for (const [rig, actor, names] of rigs) {
    hold(rig + ' standing', sweep(delay => rejump(actor, names, 0, delay), 20),
      { hips: .09, head: .11, handL: .18, handR: .18, footL: .06, footR: .06 });
    hold(rig + ' walking', sweep(delay => rejump(actor, names, 1, delay), 20),
      { hips: .08, head: .09, handL: .11, handR: .18, footL: .14, footR: .2 });
  }
});

test('jumping out of a slide never throws the right hand', () => {
  for (const [rig, actor, names] of rigs)
    hold(rig + ' slide jump', sweep(i => slideJump(actor, names, 62 + i * 2), 20), { handR: .25 });
});

// Walk, jump, and let go of the stick some time later.
function jumpAndStop(actor, names, takeoff, release) {
  const w = createWalker(0);
  actor.releaseContacts();
  const joints = meter(actor, { footL: names.footL, footR: names.footR });
  let landed;
  for (let tick = 0; tick < takeoff + 130; tick++) {
    const jump = tick === takeoff;
    stepWalker(w, 0, tick < takeoff + release ? 1 : 0, STEP, 'walk', jump, undefined, false, [], [], false, false, jump, 'adventure');
    actor.pose(w, STEP, []);
    if (tick > takeoff + 20 && !w.y && landed === undefined) landed = tick;
    joints.step(w, tick > landed + 4);
  }
  return joints.worst;
}

test('a shoe replanted after a walking jump crosses over instead of jumping', () => {
  for (const [rig, actor, names] of rigs) {
    const worst = sweep(i => jumpAndStop(actor, names, 40 + (i % 4) * 9, 60 + (i >> 2) * 3), 24);
    hold(rig + ' walking jump', worst, { footL: .13, footR: .13 });
  }
});

// Settle behind a low yard wall, then leave it with a jump. `tap` presses the
// cover key with the jump; otherwise the stick pulls back and the jump follows.
function coverJump(actor, names, x, tap, delay) {
  const w = createWalker(Math.PI);
  Object.assign(w, { x: yardX + x, z: 7.3 });
  const kit = createEquipment(false, true), input = equipmentInput();
  const cover = kit.cover = createCover(duelParts, duelDecks);
  actor.releaseContacts();
  const joints = meter(actor, names);
  let low = false;
  input.yaw = 0;
  for (let tick = 0; tick < 220; tick++) {
    const t = tick - 170;
    const toggle = tick === 20 || (tap && t === 0), back = !tap && t >= 0, jump = t === delay;
    const moving = moveInCover(cover, w, kit, duelParts, duelDecks, 0, 0, back ? -1 : 0, false, toggle, jump, jump);
    if (!moving) stepWalker(w, 0, back ? 1 : 0, STEP, 'jog', jump, Math.PI, false, duelParts, duelDecks, false, false, jump, 'combat');
    stepEquipment(kit, w, input, STEP, duelParts, duelDecks);
    actor.pose(w, STEP, duelDecks, kit.carry);
    if (t === -1) low = cover.active >= 0 && !!cover.low;
    joints.step(w, t >= 0);
  }
  assert.ok(low, 'the run should end up behind a low wall');
  return joints.worst;
}

test('jumping out of low cover eases out of the crouched stance', () => {
  for (const [rig, actor, names] of rigs) for (const x of [-3, 0]) {
    hold(rig + ' cover key and jump', coverJump(actor, names, x, true, 0), { hips: .11, head: .15, footL: .2, footR: .2 });
    for (const delay of [0, 1, 2, 4])
      hold(rig + ' back and jump +' + delay, coverJump(actor, names, x, false, delay), { hips: .15, head: .15, footL: .24, footR: .2 });
  }
});

// Run off the side of the tall platform, with a jump pressed `lead` ticks from
// the edge. The clip is then entered past its crouch.
function edgeJump(actor, names, pace, lead) {
  const start = () => Object.assign(createWalker(Math.PI / 2),
    { x: tallPlatform.x, z: (tallPlatform.front + tallPlatform.back) / 2, groundY: tallPlatform.frontY });
  const step = (w, jump) => stepWalker(w, 1, 0, STEP, pace, jump, undefined, false, [], studioGround,
    false, false, jump, 'adventure');
  let w = start(), edge = 0;
  while (!w.y) { step(w, false); edge++; }
  w = start();
  actor.releaseContacts();
  const joints = meter(actor, names);
  for (let tick = 0; tick < edge + 12; tick++) {
    step(w, tick === edge - 1 + lead);
    actor.pose(w, STEP, studioGround);
    joints.step(w, tick >= edge - 1);
  }
  return joints.worst;
}

test('a jump off a ledge eases into flight', () => {
  for (const [rig, actor, names] of rigs) for (const pace of ['walk', 'jog', 'run'])
    hold(rig + ' ' + pace + ' off the ledge', sweep(i => edgeJump(actor, names, pace, i - 1), 3),
      { footL: .22, footR: .22, handL: .2, handR: .2 });
});

test('a settled crouch rests on a flat front shoe and a raised rear heel', () => {
  for (const [rig, actor] of rigs) {
    const w = createWalker(0);
    actor.releaseContacts();
    for (let tick = 0; tick < 90; tick++) {
      stepWalker(w, 0, 0, STEP, 'jog', false, undefined, true);
      actor.pose(w, STEP, []);
    }
    actor.model.updateMatrixWorld(true);
    const feet = actor.feet.map(foot => foot.ankle.getWorldPosition(new Vector3())).sort((a, b) => b.z - a.z);
    assert.ok(feet[1].y - feet[0].y > .04, rig + ' rear ankle ' + feet[1].y.toFixed(3) + ' m, front ' + feet[0].y.toFixed(3) + ' m');
  }
});

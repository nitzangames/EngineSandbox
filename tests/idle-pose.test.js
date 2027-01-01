import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { studioGround } from '../src/walking/ground.js';
import * as body from '../src/walking/bodyMotion.js';

const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
async function make(dummy) {
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy
    ? { hips: 'Hips', neck: 'Neck', head: 'Head', shoulder: 'LeftArm', hand: 'LeftHand', toe: 'LeftToe' }
    : { hips: 'hips', neck: 'neck', head: 'head', shoulder: 'upperarm_L', hand: 'hand_L', toe: 'toe_L' };
  return { actor, bones: Object.fromEntries(Object.entries(names).map(([k, n]) => [k, actor.model.getObjectByName(n)])) };
}
const PHASE = 8;
const at = bone => bone.getWorldPosition(new Vector3());

// Two actors stand in step, one held at a full breath in and one at a full
// breath out, so what differs between them is the breath alone.
async function breathe(dummy, equipment) {
  const pair = [await make(dummy), await make(dummy)];
  const w = createWalker(Math.PI);
  const most = { shoulder: 0, neck: 0, hand: 0, toe: 0 };
  for (let tick = 0; tick < 600; tick++) {
    stepWalker(w, 0, 0, STEP, 'jog', false, Math.PI, false, [], studioGround);
    pair.forEach(({ actor }, i) => {
      actor.idle[PHASE] = (i ? -1 : 1) * Math.PI / 2 - STEP * 2 * Math.PI * 14 / 60;
      actor.pose(w, STEP, studioGround, equipment);
      actor.model.updateMatrixWorld(true);
    });
    if (tick < 240) continue;
    const [a, b] = pair.map(p => p.bones);
    const move = k => at(a[k]).sub(at(a.hips)).sub(at(b[k]).sub(at(b.hips)));
    most.shoulder = Math.max(most.shoulder, Math.abs(move('shoulder').y));
    most.neck = Math.max(most.neck, move('neck').length());
    most.hand = Math.max(most.hand, Math.abs(move('hand').z));
    most.toe = Math.max(most.toe, at(a.toe).distanceTo(at(b.toe)));
  }
  return most;
}

for (const dummy of [false, true]) {
  test((dummy ? 'dummy' : 'studio') + ' breathing lifts the shoulders without swinging the arms or shoes', async () => {
    const m = await breathe(dummy);
    assert.ok(m.shoulder > .01 && m.shoulder < .016, 'shoulder rise over the hips ' + m.shoulder);
    assert.ok(m.neck > .01 && m.neck < .016, 'upper chest travel ' + m.neck);
    assert.ok(m.hand < .012, 'hand swings fore and aft ' + m.hand);
    assert.ok(m.toe < .001, 'shoe moves ' + m.toe);
  });
}

test('the added breath stops behind a drawn weapon', async () => {
  const m = await breathe(false, { draw: 1, focus: 0, hip: 0, brace: 0, loading: 0, solve: undefined,
    selected: 0, holstered: true });
  assert.ok(m.shoulder < .007, 'shoulder rise ' + m.shoulder);
});

test('breathing is slow at rest, quickens after a sprint and calms in seconds', () => {
  const idle = body.createIdle();
  let clock = 0;
  const rate = seconds => {
    let breaths = 0;
    for (let i = 0; i < seconds / STEP; i++) {
      const was = idle[body.IDLE_BREATH];
      body.stepIdle(idle, clock += STEP, STEP, false, false);
      if (was < 0 && idle[body.IDLE_BREATH] >= 0) breaths++;
    }
    return breaths * 60 / seconds;
  };
  const rest = rate(120);
  assert.ok(rest >= 12 && rest <= 16, 'at rest ' + rest);
  for (let i = 0; i < 2 / STEP; i++) body.stepIdle(idle, clock += STEP, STEP, false, true);
  const winded = rate(3.5);
  assert.ok(winded > 20, 'after a sprint ' + winded);
  rate(5);
  const calm = rate(60);
  assert.ok(calm >= 12 && calm <= 16, 'calm again ' + calm);
});

test('the wrist check looks at the wrist', async () => {
  const { actor, bones } = await make(false);
  const rest = bones.head.getWorldQuaternion(new Quaternion()).invert();
  const w = createWalker(0);
  for (let tick = 0; tick < 400; tick++) {
    stepWalker(w, 0, 0, STEP, 'jog', false, 0, false, [], studioGround);
    if (tick > 300) {
      actor.idle[body.IDLE_FIDGET] = body.WRIST_CHECK;
      actor.idle[body.IDLE_FIDGET_TIME] = 1.5 - STEP;
      actor.idle[body.IDLE_FIDGET_WEIGHT] = 1;
    }
    actor.pose(w, STEP, studioGround);
  }
  actor.model.updateMatrixWorld(true);
  const facing = new Vector3(0, 0, 1).applyQuaternion(bones.head.getWorldQuaternion(new Quaternion()).multiply(rest));
  const toHand = at(bones.hand).sub(at(bones.head));
  const yaw = Math.abs(Math.atan2(toHand.x, toHand.z) - Math.atan2(facing.x, facing.z)) * 180 / Math.PI;
  assert.ok(yaw < 15, 'head turned past the wrist by ' + yaw);
  const down = -Math.asin(facing.y) * 180 / Math.PI;
  assert.ok(down > 30, 'head pitched ' + down);
});

// From the front a sprinter's elbow is about a third of a shoulder width out
// from the shoulder, and half of one as the hand comes up to the chin.
// Footage: docs/MOVEMENT_REFERENCE.md, sprint.
test('a sprinting hand passes the hip behind and drives up toward the chin in front, the elbow clear of the ribs', async () => {
  const { actor } = await make(false);
  const part = n => actor.model.getObjectByName(n);
  const w = createWalker(Math.PI, { profile: 'adventure' });
  const high = [-Infinity, -Infinity], back = [Infinity, Infinity], out = [0, 0], tucked = [Infinity, Infinity];
  for (let tick = 0; tick < 180; tick++) {
    stepWalker(w, 0, -1, STEP, 'run', false, Math.PI, false, [], []);
    actor.pose(w, STEP, []);
    if (tick < 120) continue;
    actor.model.updateMatrixWorld(true);
    const ahead = new Vector3(Math.sin(w.yaw), 0, Math.cos(w.yaw)), across = new Vector3(ahead.z, 0, -ahead.x);
    ['L', 'R'].forEach((side, i) => {
      const hand = at(part('hand_' + side)), hip = at(part('thigh_' + side));
      high[i] = Math.max(high[i], hand.y - at(part('head')).y);
      back[i] = Math.min(back[i], hand.sub(hip).dot(ahead));
      const aside = (i ? -1 : 1) * at(part('forearm_' + side)).sub(at(part('upperarm_' + side))).dot(across);
      out[i] = Math.max(out[i], aside);
      tucked[i] = Math.min(tucked[i], aside);
    });
  }
  for (let i = 0; i < 2; i++) {
    assert.ok(high[i] > -.18, i + ' hand stays ' + -high[i] + ' m under the head joint');
    assert.ok(back[i] < -.02, i + ' hand only ' + -back[i] + ' m behind the hip');
    assert.ok(out[i] > .14 && out[i] < .2, i + ' elbow ' + out[i] + ' m out from the shoulder at most');
    assert.ok(tucked[i] > .08, i + ' elbow only ' + tucked[i] + ' m out from the shoulder at least');
  }
});

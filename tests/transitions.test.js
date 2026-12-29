import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

// Getting going, stopping and turning round on flat ground.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy
    ? { hips: 'Hips', neck: 'Neck', head: 'Head', toeL: 'LeftToe', toeR: 'RightToe', ankleL: 'LeftFoot', ankleR: 'RightFoot',
      armL: 'LeftArm', armR: 'RightArm', handL: 'LeftHand', handR: 'RightHand' }
    : { hips: 'hips', neck: 'neck', head: 'head', toeL: 'toe_L', toeR: 'toe_R', ankleL: 'foot_L', ankleR: 'foot_R',
      armL: 'upperarm_L', armR: 'upperarm_R', handL: 'hand_L', handR: 'hand_R' };
  const bones = Object.entries(names).map(([key, name]) => [key, actor.model.getObjectByName(name)]);
  actors.push({ actor, bones, name: dummy ? 'dummy' : 'studio' });
}

// World positions and the walker on every tick up to `last`.
const traces = new Map();
function trace({ actor, bones, name }, route, last) {
  const key = name + route + last;
  if (traces.has(key)) return traces.get(key);
  const ticks = [];
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    if (tick >= 0) ticks[tick] = { w: { ...w }, ...Object.fromEntries(bones.map(([k, bone]) => [k, bone.getWorldPosition(new Vector3())])) };
    return tick < last;
  });
  traces.set(key, ticks);
  return ticks;
}
const moved = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('releasing run in a curve, or a slight steer while slowing, is not an about-turn', () => {
  for (const rig of actors) for (const [route, from, to] of [['turns', 262, 280], ['carve', 330, 346]]) {
    const t = trace(rig, route, to);
    for (let i = from; i <= to; i++) for (const side of ['L', 'R']) {
      const reach = moved(t[i]['hand' + side], t[i]['arm' + side]);
      const rise = t[i]['hand' + side].y - t[i]['arm' + side].y;
      assert.ok(rise < 0 && reach < .48, `${rig.name} ${route} t${i} hand_${side} thrown ${reach.toFixed(2)} m out, ${rise.toFixed(2)} up`);
    }
  }
});

test('an unarmed about-turn brakes on one planted shoe', () => {
  for (const rig of actors) {
    const t = trace(rig, 'cut', 100);
    assert.ok(t[64].w.yaw - t[78].w.yaw > 1.5, 'the body comes round over it');
    for (let i = 65; i <= 79; i++)
      assert.ok(moved(t[i].toeL, t[64].toeL) < .03, `${rig.name} braking shoe moved ${moved(t[i].toeL, t[64].toeL).toFixed(2)} m by t${i}`);
    // Off the mark it is lifted, not dragged.
    for (let i = 80; i <= 96; i++)
      if (moved(t[i].toeL, t[i-1].toeL) > .04) assert.ok(t[i].toeL.y > .045, `${rig.name} dragged at t${i}, toe ${t[i].toeL.y.toFixed(3)}`);
  }
});

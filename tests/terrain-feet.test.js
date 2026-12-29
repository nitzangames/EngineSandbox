import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

// Where the feet and hips go at a run start, at take-off and after a step.
const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
const rig = await load(runnerFile, true);
const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
const actor = createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
const named = name => actor.model.getObjectByName(name);
const hips = named('hips');
const legs = ['L', 'R'].map(side => ['thigh_', 'calf_', 'foot_', 'toe_'].map(n => named(n + side)));

function trace(route, last) {
  const ticks = [];
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    if (tick >= 0) ticks[tick] = {
      hips: hips.getWorldPosition(new Vector3()).y - w.groundY - w.y,
      feet: legs.map(bones => {
        const [hip, knee, ankle, toe] = bones.map(b => b.getWorldPosition(new Vector3()));
        return { toe, bend: knee.clone().sub(hip).angleTo(ankle.clone().sub(knee)) * 180 / Math.PI, floor: toe.y - w.groundY };
      })
    };
    return tick < last;
  });
  return ticks;
}

test('the take-off foot steps out to its mark without skating along the floor', () => {
  const t = trace('jump-run', 56);
  for (let i = 46; i <= 56; i++) for (let side = 0; side < 2; side++) {
    const a = t[i - 1].feet[side], b = t[i].feet[side];
    const slid = Math.hypot(b.toe.x - a.toe.x, b.toe.z - a.toe.z);
    assert.ok(slid < .05 || b.floor > .06, `toe ${side} skates ${(slid * 100).toFixed(1)} cm at t${i}`);
  }
});

test('the push-off leg of a run start extends and leaves without snapping back', () => {
  const t = trace('jump-run', 32);
  for (let i = 22; i <= 32; i++) {
    const bend = k => t[k].feet[1].bend, turn = Math.abs(bend(i) - 2 * bend(i - 1) + bend(i - 2));
    assert.ok(turn < 14, `right knee changes speed by ${turn.toFixed(1)} deg at t${i}`);
  }
});

test('walking on from a step, the hips do not sink after the shoe left behind', () => {
  const t = trace('step', 100);
  for (let i = 80; i <= 100; i++)
    assert.ok(t[i].hips > .76, `hips sink to ${t[i].hips.toFixed(3)} m at t${i}`);
});

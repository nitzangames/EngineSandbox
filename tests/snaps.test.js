import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

// No limb teleports. In the hips' frame, so a roll or a turn of the whole
// body does not count, and each bone's own turn against its parent.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy ? { thigh: 'UpLeg', calf: 'Leg', foot: 'Foot', upperarm: 'Arm', forearm: 'ForeArm', hand: 'Hand' } : null;
  const bone = (part, side) => actor.model.getObjectByName(dummy ? (side === 'L' ? 'Left' : 'Right') + names[part] : part + '_' + side);
  const limbs = [];
  for (const [part, end] of [['thigh', 'calf'], ['calf', 'foot'], ['upperarm', 'forearm'], ['forearm', 'hand']])
    for (const side of ['L', 'R']) limbs.push({ name: part + '_' + side, bone: bone(part, side), end: bone(end, side) });
  actors.push({ actor, limbs, hips: actor.model.getObjectByName(dummy ? 'Hips' : 'hips'), name: dummy ? 'dummy' : 'studio' });
}

// Largest one-tick move of any limb end and turn of any limb bone, from..to.
function worst({ actor, limbs, hips }, route, from, to, only, nudge) {
  const chosen = only ? limbs.filter(l => only.test(l.name)) : limbs;
  const at = chosen.map(() => new Vector3()), turn = chosen.map(() => new Quaternion());
  const point = new Vector3(), origin = new Vector3(), frame = new Quaternion();
  const out = { move: 0, moveAt: '', turn: 0, turnAt: '' };
  let seen = false;
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    if (tick > to) return false;
    actor.pose(w, STEP, surfaces, carry);
    if (tick < from - 1) return true;
    actor.model.updateMatrixWorld(true);
    hips.getWorldQuaternion(frame).invert();
    hips.getWorldPosition(origin);
    chosen.forEach((limb, i) => {
      limb.end.getWorldPosition(point).sub(origin).applyQuaternion(frame);
      if (seen) {
        const move = point.distanceTo(at[i]), angle = turn[i].angleTo(limb.bone.quaternion) * 180 / Math.PI;
        if (move > out.move) Object.assign(out, { move, moveAt: limb.name + ' t' + tick });
        if (angle > out.turn) Object.assign(out, { turn: angle, turnAt: limb.name + ' t' + tick });
      }
      at[i].copy(point);
      turn[i].copy(limb.bone.quaternion);
    });
    seen = true;
    return true;
  }, nudge);
  return out;
}

// rows: [what, route, from, to, metres a tick, degrees a tick, limbs, nudges]
// A nudge shifts the approach a little, for faults that hang on a few mm.
function still(rows) {
  for (const [what, route, from, to, move, turn, only, nudges = [0]] of rows) test(what, () => {
    for (const rig of actors) for (const nudge of nudges) {
      const got = worst(rig, route, from, to, only, nudge), who = `${rig.name} at ${nudge}`;
      assert.ok(got.move <= move, `${who} ${got.moveAt} moved ${got.move.toFixed(3)} m in a tick`);
      assert.ok(got.turn <= turn, `${who} ${got.turnAt} turned ${got.turn.toFixed(0)} deg in a tick`);
    }
  });
}

still([
  ['a standing catch leaves the planted shoe on the floor', 'hang', 55, 76, .12, 25, /thigh|calf/, [0, -.01, -.03]],
  ['a jump back to the far lip keeps the legs under the body', 'ledges', 138, 200, .12, 24, /thigh|calf/],
  ['a wall run eases into the kick off the wall', 'wallrun', 74, 100, .33, 45, /thigh|calf/],
  ['a wall kick eases off the first wall', 'wall-kick', 96, 130, .33, 45, /thigh|calf/],
  ['wall jumps push off each face', 'wall-jumps', 68, 130, .33, 45, /thigh|calf/],
  ['a corner run eases into its kick', 'corner', 118, 150, .33, 45, /thigh|calf/],
  ['a shaft kick keeps the legs moving from wall to wall', 'kick-shaft', 80, 150, .33, 45, /thigh|calf/],
  ['an armed standing takeoff pushes off without a one frame squat', 'jump-armed', 38, 70, .2, 32, /thigh|calf/],
  ['releasing a walking backpedal keeps the backward step', 'backpedal-walk', 90, 118, .09, 14, /thigh|calf/],
  ['releasing a jogging backpedal keeps the backward step', 'backpedal-jog', 82, 114, .09, 14, /thigh|calf/],
  ['a roll lets the palms leave with their forearms', 'roll', 120, 146, .24, 42, /forearm/],
  ['a long roll lets the palms leave with their forearms', 'roll-long', 126, 156, .24, 42, /forearm/],
  ['a roll off a ledge lets the palms leave with their forearms', 'ledge-roll', 168, 196, .24, 42, /forearm/],
  ['a leap onto a beam fades into the walk', 'beam-jump', 98, 140, .18, 28, /thigh|calf/]
]);

test('the knees take a landing on a beam', () => {
  for (const { actor, hips, name } of actors) {
    const height = {};
    actor.releaseContacts();
    playRoute('beam-jump', (tick, w, surfaces, carry) => {
      actor.pose(w, STEP, surfaces, carry);
      actor.model.updateMatrixWorld(true);
      height[tick] = hips.getWorldPosition(new Vector3()).y - w.groundY - w.y;
      return tick < 140;
    });
    assert.ok(height[140] - height[111] > .06, `${name} hips gave ${(height[140] - height[111]).toFixed(3)} m`);
  }
});

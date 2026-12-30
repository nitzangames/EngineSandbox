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
      armL: 'LeftArm', armR: 'RightArm', elbowL: 'LeftForeArm', elbowR: 'RightForeArm', handL: 'LeftHand', handR: 'RightHand' }
    : { hips: 'hips', neck: 'neck', head: 'head', toeL: 'toe_L', toeR: 'toe_R', ankleL: 'foot_L', ankleR: 'foot_R',
      armL: 'upperarm_L', armR: 'upperarm_R', elbowL: 'forearm_L', elbowR: 'forearm_R', handL: 'hand_L', handR: 'hand_R' };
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
// Trunk lean in degrees, forward positive, and how bent an elbow is.
const lean = f => Math.atan2((f.neck.x - f.hips.x) * Math.sin(f.w.yaw) + (f.neck.z - f.hips.z) * Math.cos(f.w.yaw),
  f.neck.y - f.hips.y) * 180 / Math.PI;
const bent = (f, side) => f['elbow' + side].clone().sub(f['arm' + side])
  .angleTo(f['hand' + side].clone().sub(f['elbow' + side])) * 180 / Math.PI;

test('releasing run in a curve, or a slight steer while slowing, is not an about-turn', () => {
  for (const rig of actors) for (const [route, from, to] of [['turns', 262, 280], ['carve', 330, 346]]) {
    const t = trace(rig, route, to);
    for (let i = from; i <= to; i++) for (const side of ['L', 'R']) {
      const reach = moved(t[i]['hand' + side], t[i]['arm' + side]);
      const rise = t[i]['hand' + side].y - t[i]['arm' + side].y;
      // A sprint's front hand rides just above its shoulder, up by the chin.
      assert.ok(rise < .06 && reach < .48, `${rig.name} ${route} t${i} hand_${side} thrown ${reach.toFixed(2)} m out, ${rise.toFixed(2)} up`);
    }
  }
});

test('an unarmed about-turn brakes on one planted shoe', () => {
  for (const rig of actors) {
    const t = trace(rig, 'cut', 100);
    assert.ok(t[64].w.yaw - t[74].w.yaw > 1.5, 'the body comes round over it');
    for (let i = 65; i <= 75; i++)
      assert.ok(moved(t[i].toeL, t[64].toeL) < .03, `${rig.name} braking shoe moved ${moved(t[i].toeL, t[64].toeL).toFixed(2)} m by t${i}`);
    // Off the mark it is lifted, not dragged.
    for (let i = 76; i <= 96; i++)
      if (moved(t[i].toeL, t[i-1].toeL) > .04) assert.ok(t[i].toeL.y > .045, `${rig.name} dragged at t${i}, toe ${t[i].toeL.y.toFixed(3)}`);
  }
});

test('a sprint stop leans back while the feet are still braking, then comes over them', () => {
  for (const rig of actors) {
    const t = trace(rig, 'stops', 130);
    let back = 60;
    for (let i = 61; i <= 130; i++) if (lean(t[i]) < lean(t[back])) back = i;
    assert.ok(t[back].w.speed > .8, `${rig.name} furthest back at t${back}, ${t[back].w.speed.toFixed(1)} m/s`);
    assert.ok(lean(t[back]) > -5 && lean(t[back]) < 4, `${rig.name} leans ${lean(t[back]).toFixed(1)} deg`);
    assert.ok(lean(t[91]) - lean(t[back]) > 3, `${rig.name} stays back`);
    // No arms held out sideways once the feet are down.
    for (let i = 90; i <= 104; i++) for (const side of ['L', 'R']) {
      const f = t[i], out = Math.abs((f['hand' + side].x - f['arm' + side].x) * Math.cos(f.w.yaw) -
        (f['hand' + side].z - f['arm' + side].z) * Math.sin(f.w.yaw));
      assert.ok(out < .17, `${rig.name} hand_${side} ${out.toFixed(2)} m out at t${i}`);
    }
  }
});

test('a run sets off without a squat, the arms driving from the first step', () => {
  // route, first key tick, tick the arms must be up by, ticks watched, most the hips may drop
  for (const rig of actors) for (const [route, from, step, ticks, drop] of
      [['jog', 0, 9, 18, .055], ['starts', 72, 78, 12, .04]]) {
    const t = trace(rig, route, from + 24);
    // A lean from the ankles, not a stoop.
    if (route === 'jog') for (let i = from; i <= from + 24; i++)
      assert.ok(lean(t[i]) < 20.5, `${rig.name} ${route} stooped ${lean(t[i]).toFixed(1)} deg at t${i}`);
    for (let i = from; i <= from + ticks; i++)
      assert.ok(t[from].hips.y - t[i].hips.y < drop, `${rig.name} ${route} sat ${(t[from].hips.y - t[i].hips.y).toFixed(3)} m at t${i}`);
    for (const side of ['L', 'R'])
      assert.ok(bent(t[step], side) > 45, `${rig.name} ${route} elbow_${side} ${bent(t[step], side).toFixed(0)} deg at t${step}`);
  }
});

test('a shoe that moves as the body stops is lifted over, never dragged', () => {
  for (const rig of actors) for (const [route, from, to] of
      [['crouch', 88, 104], ['crouch-strafe', 181, 196], ['backpedal-walk', 98, 114], ['stops', 80, 104], ['jog', 90, 112]]) {
    const t = trace(rig, route, to);
    for (const side of ['L', 'R']) {
      const floor = Math.min(...t.slice(0, to + 1).map(f => f['toe' + side].y));
      for (let i = from; i <= to; i++) {
        const step = moved(t[i]['toe' + side], t[i-1]['toe' + side]), up = t[i]['toe' + side].y - floor;
        assert.ok(step < .012 || up > .008,
          `${rig.name} ${route} toe_${side} dragged ${(step * 100).toFixed(1)} cm at t${i}, ${(up * 100).toFixed(1)} cm up`);
      }
    }
  }
});

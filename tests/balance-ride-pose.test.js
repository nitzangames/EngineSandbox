import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { createWalker, STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

// Balance on a rail and on a two-foot block, and a body carried by its grip.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy
    ? { head: 'Head', neck: 'Neck', ankleL: 'LeftFoot', ankleR: 'RightFoot', armL: 'LeftArm', armR: 'RightArm',
      elbowL: 'LeftForeArm', elbowR: 'RightForeArm', handL: 'LeftHand', handR: 'RightHand',
      thighL: 'LeftUpLeg', thighR: 'RightUpLeg', kneeL: 'LeftLeg', kneeR: 'RightLeg' }
    : { head: 'head', neck: 'neck', ankleL: 'foot_L', ankleR: 'foot_R', armL: 'upperarm_L', armR: 'upperarm_R',
      elbowL: 'forearm_L', elbowR: 'forearm_R', handL: 'hand_L', handR: 'hand_R',
      thighL: 'thigh_L', thighR: 'thigh_R', kneeL: 'calf_L', kneeR: 'calf_R' };
  const bones = Object.entries(names).map(([key, name]) => [key, actor.model.getObjectByName(name)]);
  actors.push({ actor, bones, name: dummy ? 'dummy' : 'studio' });
}

const traces = new Map();
function trace({ actor, bones, name }, route) {
  if (traces.has(name + route)) return traces.get(name + route);
  const ticks = [];
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    if (tick >= 0) ticks[tick] = { w: { ...w }, ...Object.fromEntries(bones.map(([k, bone]) => [k, bone.getWorldPosition(new Vector3())])) };
  });
  traces.set(name + route, ticks);
  return ticks;
}
// The upper arm's angle out from hanging, seen from the front, in degrees.
function out(f, side) {
  const arm = f['elbow' + side].clone().sub(f['arm' + side]);
  const across = arm.x * Math.cos(f.w.yaw) - arm.z * Math.sin(f.w.yaw);
  return Math.atan2(Math.abs(across), -arm.y) * 180 / Math.PI;
}
const bent = (f, side) => f['elbow' + side].clone().sub(f['arm' + side])
  .angleTo(f['hand' + side].clone().sub(f['elbow' + side])) * 180 / Math.PI;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('on a rail the arms stay low and uneven and never make a T', () => {
  for (const rig of actors) {
    const t = trace(rig, 'balance');
    let apart = 0;
    for (let i = 140; i <= 330; i++) {
      for (const side of ['L', 'R']) assert.ok(out(t[i], side) > 24 && out(t[i], side) < 62,
        `${rig.name} t${i} arm ${side} ${out(t[i], side).toFixed(0)} deg out`);
      apart = Math.max(apart, Math.abs(out(t[i], 'L') - out(t[i], 'R')));
    }
    assert.ok(apart > 8, `${rig.name} arms mirror each other, ${apart.toFixed(0)} deg`);
  }
});

test('a runner resting on a rail stands heel to toe, keeps correcting and eyes it', () => {
  for (const rig of actors) {
    const t = trace(rig, 'balance');
    // The rail runs along z.
    const f = t[268];
    assert.ok(Math.abs(f.ankleL.z - f.ankleR.z) > .18, `${rig.name} feet level, ${Math.abs(f.ankleL.z - f.ankleR.z).toFixed(2)} m apart`);
    assert.ok(Math.abs(f.ankleL.x - f.ankleR.x) < .05, `${rig.name} feet abreast`);
    const still = trace(rig, 'balance-stand').slice(180, 420);
    for (const side of ['L', 'R']) {
      const height = still.map(x => x['hand' + side].y - x['arm' + side].y);
      assert.ok(Math.max(...height) - Math.min(...height) > .025, `${rig.name} hand ${side} is a statue`);
      for (const x of still) assert.ok(out(x, side) > 24 && out(x, side) < 62, `${rig.name} arm ${side} at rest`);
    }
    assert.ok(Math.hypot(f.head.x - f.neck.x, f.head.z - f.neck.z) >
      Math.hypot(t[60].head.x - t[60].neck.x, t[60].head.z - t[60].neck.z) + .012, rig.name + ' eyes stay on the horizon');
  }
});

test('stopping on a rail steps the shoes into place and never drags one', () => {
  for (const rig of actors) {
    const t = trace(rig, 'balance');
    for (const side of ['ankleL', 'ankleR']) {
      const floor = Math.min(...t.slice(150, 300).map(x => x[side].y));
      let dragged = 0;
      for (let i = 228; i <= 270; i++)
        if (t[i][side].y - floor < .012) dragged += flat(t[i][side], t[i - 1][side]);
      assert.ok(dragged < .08, `${rig.name} ${side} dragged ${dragged.toFixed(2)} m along the rail`);
    }
  }
});

test('a two-foot catch drives the arms forward, then lowers them on the block', () => {
  for (const rig of actors) {
    const t = trace(rig, 'precision-stand');
    const contact = t.findIndex(x => x?.w.impact);
    for (let i = contact; i < 140; i++) for (const side of ['L', 'R'])
      assert.ok(bent(t[i], side) < 90, `${rig.name} t${i} elbow ${side} folded ${bent(t[i], side).toFixed(0)} deg`);
    for (const side of ['L', 'R']) {
      const f = t[contact + 4], forward = (f['hand' + side].z - f['arm' + side].z) * Math.cos(f.w.yaw);
      assert.ok(forward > .24, `${rig.name} hand ${side} only ${forward.toFixed(2)} m ahead at the catch`);
      assert.ok(out(t[255], side) < 26, `${rig.name} arm ${side} still held ${out(t[255], side).toFixed(0)} deg out`);
    }
  }
});

const knee = (f, side) => f['knee' + side].clone().sub(f['thigh' + side])
  .angleTo(f['ankle' + side].clone().sub(f['knee' + side])) * 180 / Math.PI;

test('the legs keep living under a zip and the wheel', () => {
  for (const rig of actors) for (const [route, from, to, least] of [['zip', 180, 245, 12], ['wheel', 140, 270, 30]]) {
    const t = trace(rig, route).slice(from, to);
    let apart = 0;
    for (const side of ['L', 'R']) {
      const bend = t.map(f => knee(f, side));
      assert.ok(Math.max(...bend) - Math.min(...bend) > least,
        `${rig.name} ${route} knee ${side} moved ${(Math.max(...bend) - Math.min(...bend)).toFixed(0)} deg`);
    }
    for (const f of t) apart = Math.max(apart, Math.abs(knee(f, 'L') - knee(f, 'R')));
    assert.ok(apart > 10, `${rig.name} ${route} legs move as one, ${apart.toFixed(0)} deg apart`);
  }
});

test('the rope climb clamps both shoes and draws the knees up under the overhead hand', () => {
  for (const rig of actors) {
    const t = trace(rig, 'hoist').slice(120, 220);
    for (const f of t) {
      for (const side of ['L', 'R']) {
        const off = Math.hypot(f['ankle' + side].x - f.w.poleX, f['ankle' + side].z - f.w.poleZ);
        assert.ok(off < .18, `${rig.name} ankle ${side} ${off.toFixed(2)} m off the rope`);
      }
      const reach = Math.max(f.handL.y, f.handR.y) - f.head.y;
      assert.ok(reach > .05, `${rig.name} upper hand only ${reach.toFixed(2)} m above the head`);
    }
    const bend = t.map(f => knee(f, 'L'));
    assert.ok(Math.max(...bend) - Math.min(...bend) > 40, rig.name + ' legs do not push');
  }
});

test('the fingers close round the rope with the palms to it, never over the back of the hand', async () => {
  const { actor } = actors[0], rest = (await loadWalkerRig({ path: 'public/characters/' + runnerFile })).scene;
  const turned = new Quaternion();
  // Degrees each knuckle has turned from rest about its hinge, either way.
  const knuckles = (route, from, to) => {
    const seen = [];
    actor.releaseContacts();
    playRoute(route, (tick, w, surfaces, carry) => {
      actor.pose(w, STEP, surfaces, carry);
      if (tick < from) return;
      seen.push(['L', 'R'].flatMap(side => ['index', 'middle', 'ring', 'pinky'].map(finger => {
        const name = finger + '_01_' + side;
        turned.copy(rest.getObjectByName(name).quaternion).invert().multiply(actor.model.getObjectByName(name).quaternion);
        return 2 * Math.atan2(turned.z, turned.w) * 180 / Math.PI;
      })));
      return tick < to;
    });
    return seen;
  };
  // A level bar shows which way each hand closes.
  const [bar] = knuckles('swing', 104, 104);
  let closed = 0;
  for (const frame of knuckles('hoist', 110, 220)) frame.forEach((angle, i) => {
    const shut = angle * Math.sign(bar[i]);
    assert.ok(shut > -30, `knuckle ${i} bends ${(-shut).toFixed(0)} degrees back`);
    closed = Math.max(closed, shut);
  });
  assert.ok(closed > 60, `the hand never closes, ${closed.toFixed(0)} degrees at most`);
});

test('the fall off a trampoline is taken in the hips', () => {
  for (const { actor, name } of actors) {
    const pelvis = actor.model.getObjectByName(name === 'dummy' ? 'LeftUpLeg' : 'thigh_L').parent, at = new Vector3();
    const w = createWalker(0, { profile: 'adventure' });
    const hips = () => {
      actor.pose(w, STEP, []);
      actor.model.updateMatrixWorld(true);
      return pelvis.getWorldPosition(at).y - w.y;
    };
    actor.releaseContacts();
    let standing;
    for (let i = 0; i < 30; i++) standing = hips();
    Object.assign(w, { y: 1, launchPad: 1, verticalVelocity: -7 });
    hips();
    Object.assign(w, { y: 0, launchPad: 0, verticalVelocity: 0 });
    let low = Infinity, last;
    for (let i = 0; i < 40; i++) {
      last = hips();
      low = Math.min(low, last);
    }
    assert.ok(standing - low > .08, `${name} hips only gave ${(standing - low).toFixed(3)} m`);
    assert.ok(standing - last < .03, `${name} hips never came back up`);
  }
});

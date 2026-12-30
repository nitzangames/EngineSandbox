import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';
import { ROLL, SHOULDER } from '../src/walking/traversal.js';

// What the body does from the tick its shoes come down.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy ? { hips: 'Hips', thigh: 'UpLeg', calf: 'Leg', foot: 'Foot', toe: 'ToeBase', upperarm: 'Arm', hand: 'Hand' } : null;
  const bone = (part, side) => {
    if (!dummy) return actor.model.getObjectByName(side ? part + '_' + side : part);
    const prefix = side ? (side === 'L' ? 'Left' : 'Right') : '';
    const found = actor.model.getObjectByName(prefix + names[part]);
    // The dummy's toe is whatever hangs off its foot.
    return found ?? actor.model.getObjectByName(prefix + 'Foot').children[0];
  };
  const bones = { hips: bone('hips') };
  for (const part of ['thigh', 'calf', 'foot', 'toe', 'upperarm', 'hand']) bones[part] = ['L', 'R'].map(side => bone(part, side));
  actors.push({ actor, bones, name: dummy ? 'dummy' : 'studio' });
}

// Every tick from the first touchdown that follows a real flight, `count` of
// them, with the tick before it first.
function landing(rig, route, count, from = 0) {
  const { actor, bones } = rig;
  const out = [];
  let air = 0, started = false, before = null;
  const position = node => node.getWorldPosition(new Vector3());
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    const frame = () => ({
      tick, impact: w.impact, speed: w.speed, hips: position(bones.hips).y - w.groundY,
      knees: [0, 1].map(i => {
        const knee = position(bones.calf[i]);
        return knee.clone().sub(position(bones.thigh[i])).angleTo(position(bones.foot[i]).sub(knee)) * 180 / Math.PI;
      }),
      toes: bones.toe.map(position),
      turns: Object.fromEntries(['calf', 'foot', 'upperarm'].map(part =>
        [part, bones[part].map(node => node.getWorldQuaternion(new Quaternion()))]))
    });
    const grounded = !(w.y > .02);
    if (!started && grounded && air > 12 && tick > from) { started = true; if (before) out.push(before); }
    if (started) out.push(frame());
    else before = frame();
    air = grounded ? 0 : air + 1;
    return out.length <= count;
  });
  assert.ok(out.length > count, `${rig.name}: ${route} never lands`);
  return out;
}

const fastest = (frames, part) => Math.max(...frames.slice(1).flatMap((f, i) =>
  f.turns[part].map((q, side) => q.angleTo(frames[i].turns[part][side]) * 180 / Math.PI)));

for (const route of ['drop', 'hard', 'deep-landing']) test(`${route} gives from the first contact tick and keeps its shoes down`, () => {
  for (const rig of actors) {
    const [, ...down] = landing(rig, route, 40);
    for (let i = 1; i < 12; i++) {
      assert.ok(down[i].hips <= down[i - 1].hips + .005, `${rig.name}: hips rise at contact + ${i}`);
      for (let side = 0; side < 2; side++) assert.ok(down[i].knees[side] >= down[i - 1].knees[side] - 2,
        `${rig.name}: knee ${side} straightens at contact + ${i}`);
    }
    for (let side = 0; side < 2; side++) {
      const moved = Math.max(...down.slice(2).map(f => Math.hypot(f.toes[side].x - down[2].toes[side].x,
        f.toes[side].z - down[2].toes[side].z)));
      assert.ok(moved < .05, `${rig.name}: shoe ${side} slides ${(moved * 100).toFixed(1)} cm`);
    }
  }
});

test('a running release lands into a stride, not onto both shoes at once', () => {
  for (const rig of actors) {
    const [, ...down] = landing(rig, 'chain', 14);
    const apart = Math.max(...down.map(f => Math.abs(f.toes[0].y - f.toes[1].y)));
    assert.ok(apart > .15, `${rig.name}: shoes stay level (${apart.toFixed(2)} m)`);
    assert.ok(fastest(down, 'calf') < 30, `${rig.name}: a shin snaps ${fastest(down, 'calf').toFixed(0)} deg in a tick`);
  }
});

test('a wall kick does not snap back on the contact tick', () => {
  for (const rig of actors) {
    const frames = landing(rig, 'wall-kick', 5);
    assert.ok(fastest(frames, 'calf') < 30, `${rig.name}: a shin turns ${fastest(frames, 'calf').toFixed(0)} deg in a tick`);
  }
});

for (const route of ['wheel', 'hoist', 'rope', 'zip', 'wallrun']) test(`${route} carries the arms into the roll without throwing an elbow over`, () => {
  for (const rig of actors) {
    const frames = landing(rig, route, 16);
    const turn = fastest(frames, 'upperarm');
    assert.ok(turn < 50, `${rig.name}: an upper arm turns ${turn.toFixed(0)} deg in a tick`);
  }
});

test('going into a roll the shoes touch once and leave, not drag along the floor', () => {
  for (const rig of actors) for (const route of ['rope', 'zip', 'wheel']) {
    const { actor, bones } = rig, entries = [];
    let rolling = false;
    actor.releaseContacts();
    playRoute(route, (tick, w, surfaces, carry) => {
      actor.pose(w, STEP, surfaces, carry);
      const roll = (w.impact === ROLL || w.impact === SHOULDER) && w.y < .02 && w.impactTime < .2;
      if (roll) {
        actor.model.updateMatrixWorld(true);
        if (!rolling) entries.push([]);
        entries.at(-1).push(bones.toe.map(toe => toe.getWorldPosition(new Vector3()).add({ x: 0, y: -w.groundY, z: 0 })));
      }
      rolling = roll;
    });
    assert.ok(entries.length, rig.name + ' ' + route + ' never rolled');
    for (const ticks of entries) for (let i = 0; i < 2; i++) {
      const floor = Math.min(...ticks.map(t => t[i].y));
      let drag = 0;
      for (let t = 1; t < ticks.length; t++) {
        const now = ticks[t][i], was = ticks[t - 1][i];
        // Down and level is planted: moving then is a slide.
        if (now.y < floor + .025 && Math.abs(now.y - was.y) < .0025) drag += Math.hypot(now.x - was.x, now.z - was.z);
      }
      assert.ok(drag < .11, rig.name + ' ' + route + ' shoe ' + i + ' dragged ' + drag);
    }
  }
});

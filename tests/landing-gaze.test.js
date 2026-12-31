import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { createCarry } from '../src/walking/equipmentData.js';
import { interpolateWalker, STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

// Where the face points while he is off the ground, and after he comes down.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const bone = name => actor.model.getObjectByName(dummy ? name[0].toUpperCase() + name.slice(1) : name);
  actors.push({ actor, head: bone('head'), neck: bone('neck'), chest: bone('chest'), name: dummy ? 'dummy' : 'studio' });
}

const quaternion = new Quaternion(), forward = new Vector3();
// Degrees below level that a bone's front points, and the bone's rotation.
function read(bone) {
  bone.getWorldQuaternion(quaternion);
  forward.set(0, 0, 1).applyQuaternion(quaternion);
  return { nod: -Math.asin(forward.y) * 180 / Math.PI, turn: quaternion.clone() };
}

// Every shown frame of a route at `hz`, up to the tick `last`.
function play(rig, route, { hz = 60, aiming = false, last = Infinity, change } = {}) {
  const frames = [], shown = {};
  const sight = aiming ? { ...createCarry(), focus: 1 } : undefined;
  let time = 0, next = 0;
  rig.actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry, previous, current) => {
    for (time += STEP; next < time - 1e-9; next += 1 / hz) {
      if (hz !== 60) interpolateWalker(previous, current, 1 - (time - next) / STEP, shown);
      const state = hz === 60 ? w : shown;
      change?.(state);
      rig.actor.pose(state, 1 / hz, surfaces, sight ?? carry);
      rig.actor.model.updateMatrixWorld(true);
      frames.push({
        tick, y: state.y, action: state.action, vault: state.vaultTime, impact: state.impact,
        head: read(rig.head), neck: read(rig.neck), chest: read(rig.chest),
        weight: rig.actor.gaze?.[0]
      });
    }
    return tick < last;
  });
  return frames;
}

// The flights in a run of frames, as [first frame in the air, first one down].
function flights(frames) {
  const out = [];
  let start = -1;
  frames.forEach((f, i) => {
    const air = f.y > .001 && !f.action && f.vault >= .9599;
    if (air && start < 0) start = i;
    else if (!air && start >= 0) {
      if (i - start > 6) out.push([start, i]);
      start = -1;
    }
  });
  return out;
}

for (const route of ['drop', 'hard']) test(`${route}: he is looking down the fall by a third of the way`, () => {
  for (const rig of actors) {
    const frames = play(rig, route);
    const [[off, down]] = flights(frames);
    const third = frames[off + Math.round((down - off) / 3)];
    // The landing spot is under the chin's reach, so the limit of 65 degrees rules.
    assert.ok(third.head.nod > 50, `${rig.name}: face ${third.head.nod.toFixed(0)} at a third`);
    assert.ok(frames[off].head.nod > 25, `${rig.name}: face ${frames[off].head.nod.toFixed(0)} leaving the edge`);
    for (const f of frames.slice(off, down)) assert.ok(f.head.nod < 72, `${rig.name}: chin in the chest`);
  }
});

test('a level jump goes up level and glances down at the spot', () => {
  for (const rig of actors) {
    const frames = play(rig, 'jump-run', { last: 100 });
    const [[off, down]] = flights(frames);
    const rising = frames[off + Math.round((down - off) / 3)], falling = frames[down - 1];
    assert.ok(rising.head.nod < 8, `${rig.name}: face ${rising.head.nod.toFixed(0)} going up`);
    assert.ok(falling.head.nod > 18 && falling.head.nod < 33,
      `${rig.name}: face ${falling.head.nod.toFixed(0)} coming down`);
  }
});

test('a flight that ends on a hold leaves the head to it', () => {
  for (const rig of actors) for (const [route, holds] of [['gap-catch', [1]], ['chain', [0, 1, 2]], ['wall-kick', [0]],
    ['kick-shaft', [0, 1, 2]], ['wall-jumps', [0, 1]], ['swing', [0]]]) {
    const frames = play(rig, route);
    const all = [];
    let start = -1;
    // Bar and wall flights end in an action or a vault, not on their feet.
    frames.forEach((f, i) => {
      const air = f.y > .001 && !f.action && f.vault >= .9599;
      if (air && start < 0) start = i;
      else if (!air && start >= 0) { if (i - start > 3) all.push([start, i]); start = -1; }
    });
    for (const n of holds) for (let i = all[n][0]; i < all[n][1]; i++)
      assert.ok(frames[i].weight < .05, `${rig.name}: ${route} looks away from the hold at tick ${frames[i].tick}`);
  }
});

test('a vault over a rail keeps the eyes up, however high the deck is', () => {
  for (const rig of actors) {
    // A rail vault leaves the end height of an earlier move behind.
    const frames = play(rig, 'vault-run', { last: 100, change: w => { w.vaultEndY = w.vaultStartY - 4.5; } });
    assert.ok(frames.some(f => f.vault > .1 && f.vault < .9), `${rig.name}: never vaults`);
    for (const f of frames) if (f.vault < .9599)
      assert.ok(f.weight < .05, `${rig.name}: looks down over a level vault at tick ${f.tick}`);
  }
});

test('a head behind a sight stays with it', () => {
  for (const rig of actors) {
    const free = play(rig, 'drop'), aimed = play(rig, 'drop', { aiming: true });
    const [[off, down]] = flights(free);
    const at = off + Math.round((down - off) / 2);
    assert.ok(free[at].head.nod > 50, `${rig.name}: never looks down`);
    for (let i = off; i < down; i++) assert.ok(aimed[i].weight === 0 && Math.abs(aimed[i].head.nod) < 30,
      `${rig.name}: aiming face ${aimed[i].head.nod.toFixed(0)} at tick ${aimed[i].tick}`);
  }
});

test('after a heavy landing the look comes up after the chest', () => {
  for (const rig of actors) for (const route of ['drop', 'hard']) {
    const frames = play(rig, route);
    const [[off, down]] = flights(frames);
    const after = frames.slice(down, down + 90);
    const folded = Math.max(...after.map(f => f.chest.nod));
    const rest = after.at(-1).chest.nod;
    const chestUp = after.findIndex((f, i) => i > 12 && f.chest.nod < (folded + rest) / 2);
    const headUp = after.findIndex(f => f.weight < .5);
    assert.ok(frames[down].weight > .9, `${rig.name}: ${route} is not watching the floor at touchdown`);
    assert.ok(chestUp > 0 && headUp > chestUp,
      `${rig.name}: ${route} head up at ${headUp}, chest at ${chestUp}`);
  }
});

test('a move that blends out of a landing does not lay the look on twice', () => {
  for (const rig of actors) {
    // He takes hold of the wall while his eyes are still coming up.
    const frames = play(rig, 'climb-top', { last: 170 });
    const grip = frames.findIndex((f, i) => i > 0 && f.action && !frames[i - 1].action);
    assert.ok(frames[grip].weight > .2, `${rig.name}: the look is over before the climb`);
    const step = frames[grip].head.nod - frames[grip - 1].head.nod;
    assert.ok(Math.abs(step) < 3, `${rig.name}: face jumps ${step.toFixed(1)} degrees as he takes hold`);
  }
});

// The sharpest change of turning speed in degrees a second, between shown frames.
function jolts(frames, part, hz) {
  const speed = frames.slice(1).map((f, i) => {
    const q = quaternion.copy(frames[i][part].turn).invert().multiply(f[part].turn);
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const sine = Math.hypot(q.x, q.y, q.z);
    const k = sine > 1e-9 ? 2 * Math.atan2(sine, q.w) / sine * 180 / Math.PI * hz : 0;
    return [q.x * k, q.y * k, q.z * k];
  });
  return speed.slice(1).map((v, i) => Math.hypot(v[0] - speed[i][0], v[1] - speed[i][1], v[2] - speed[i][2]));
}

test('the look adds no jolt to the head or neck at any frame rate', () => {
  for (const rig of actors) for (const hz of [30, 60, 144]) for (const route of ['drop', 'jump-run', 'roll']) {
    const looking = play(rig, route, { hz, last: 180 }), still = play(rig, route, { hz, aiming: true, last: 180 });
    assert.ok(looking.some(f => f.weight > .9), `${rig.name}: ${route} never looks`);
    for (const part of ['head', 'neck']) {
      const seen = jolts(looking, part, hz), without = jolts(still, part, hz);
      // Against the pose's own sharpest change a frame or two either side, so a
      // jolt the landing already has is not counted again when the look shifts it.
      const added = seen.map((v, i) => v - Math.max(...without.slice(Math.max(0, i - 2), i + 3)));
      const worst = Math.max(...added), at = added.indexOf(worst);
      assert.ok(worst < 600, `${rig.name}: ${route} at ${hz} Hz jolts the ${part} by ${worst.toFixed(0)} at tick ${looking[at + 1]?.tick}`);
    }
  }
});

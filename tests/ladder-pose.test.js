import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { UP } from '../src/walking/traversal.js';
import { VAULT_END } from '../src/walking/vault.js';
import { playRoute, routes } from './routes.js';

// How the body goes up the ladder drill and off the top of it.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy ? ['Hips', 'Arm', 'ForeArm', 'Hand', 'Foot'] : ['hips', 'upperarm', 'forearm', 'hand', 'foot'];
  const bone = (part, side) => actor.model.getObjectByName(
    dummy ? (side ? (side === 'L' ? 'Left' : 'Right') + part : part) : (side ? part + '_' + side : part));
  const bones = { hips: bone(names[0]) };
  for (const [i, key] of ['upperarm', 'forearm', 'hand', 'foot'].entries())
    bones[key] = ['L', 'R'].map(side => bone(names[i + 1], side));
  actors.push({ actor, bones, name: dummy ? 'dummy' : 'studio' });
}

// Every tick of the route, then `after` ticks more standing on the roof.
const recorded = new Map();
function climbed(rig, after = 40) {
  if (recorded.has(rig)) return recorded.get(rig);
  const { actor, bones } = rig, out = [];
  const at = node => node.getWorldPosition(new Vector3());
  actor.releaseContacts();
  const last = routes.ladder[2];
  routes.ladder[2] = last + after;
  playRoute('ladder', (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    out.push({
      tick, action: w.action, root: w.groundY + w.y, time: w.actionTime, vault: w.vaultTime / VAULT_END,
      wrists: rig.name === 'studio' ? ['L', 'R'].map(side => at(bones.hand[side === 'L' ? 0 : 1]).sub(at(bones.forearm[side === 'L' ? 0 : 1]))
        .angleTo(at(actor.model.getObjectByName('middle_01_' + side)).sub(at(bones.hand[side === 'L' ? 0 : 1]))) * 180 / Math.PI) : [0, 0],
      onto: w.vaultOnto, hips: at(bones.hips), hands: bones.hand.map(at), feet: bones.foot.map(at),
      shoulders: bones.upperarm.map(at),
      elbows: [0, 1].map(i => at(bones.forearm[i]).sub(at(bones.upperarm[i]))
        .angleTo(at(bones.hand[i]).sub(at(bones.forearm[i]))) * 180 / Math.PI)
    });
    return true;
  });
  routes.ladder[2] = last;
  assert.ok(out.some(f => f.action === UP), rig.name + ': never gets on the ladder');
  recorded.set(rig, out);
  return out;
}
// Well clear of the floor and of the lip.
const midway = rig => climbed(rig).filter(f => f.action === UP && f.root > 1 && f.root < 4);
const steps = (frames, of) => frames.slice(1).map((f, i) => of(f, frames[i]));
const spread = list => Math.max(...list) - Math.min(...list);

test('the hips surge off each rung and hang back, not ride up like a lift', () => {
  for (const rig of actors) {
    const frames = midway(rig).filter(f => f.time < 1);
    const rise = steps(frames, (f, a) => f.hips.y - a.hips.y);
    assert.ok(spread(rise) > .012, rig.name + ': rise a tick varies by ' + spread(rise));
    const depth = spread(frames.map(f => f.hips.z));
    assert.ok(depth > .025 && depth < .08, rig.name + ': depth varies by ' + depth);
  }
});

test('a reaching hand travels in an even arc, not a whip', () => {
  for (const rig of actors) {
    const climbing = climbed(rig).filter(f => f.action === UP && f.time > .3);
    for (const side of [0, 1]) {
      const fastest = Math.max(...steps(climbing, (f, a) => f.hands[side].distanceTo(a.hands[side])));
      assert.ok(fastest < .14, rig.name + ': hand ' + side + ' moves ' + fastest + ' in a tick');
    }
  }
});

test('the arms open out, the hands above the shoulders', () => {
  for (const rig of actors) for (const side of [0, 1]) {
    const frames = midway(rig);
    const open = Math.min(...frames.map(f => f.elbows[side]));
    assert.ok(open < 58, rig.name + ': elbow ' + side + ' never opens past ' + open);
    const low = Math.min(...frames.map(f => f.hands[side].y - f.shoulders[side].y));
    assert.ok(low > .02, rig.name + ': hand ' + side + ' drops to ' + low);
  }
});

test('a planted shoe stays put while the other hand reaches', () => {
  for (const rig of actors) for (const side of [0, 1]) {
    let from, moved = 0;
    for (const f of midway(rig)) {
      const foot = f.feet[side];
      // Held while its height is.
      if (!from || Math.abs(foot.y - from.y) > .002) from = foot;
      else moved = Math.max(moved, Math.hypot(foot.x - from.x, foot.z - from.z));
    }
    assert.ok(moved < .009, rig.name + ': foot ' + side + ' slides ' + moved);
  }
});

test('one hand takes the ladder before the other', () => {
  for (const rig of actors) {
    const first = climbed(rig).find(f => f.action === UP && f.time > .11);
    const apart = first.hands[0].y - first.hands[1].y;
    assert.ok(apart > .3, rig.name + ': hands apart by ' + apart);
  }
});

test('the shoes leave the top rung one at a time', () => {
  for (const rig of actors) {
    const frames = climbed(rig);
    const start = frames.findIndex(f => f.onto && f.vault < 1 && frames.some(g => g.action === UP && g.tick < f.tick));
    const top = frames[start].feet[0].y;
    const rung = frames[start].feet[1].clone().setY(top);
    const pushing = frames.slice(start).filter(f => f.vault > .17 && f.vault < .25);
    for (const f of pushing) {
      const off = Math.hypot(f.feet[1].y - rung.y, f.feet[1].z - (frames[start].feet[0].z));
      assert.ok(off < .14, rig.name + ': trailing shoe already ' + off + ' off the rung at ' + f.vault);
    }
    const gap = frames.slice(start).find(f => f.vault > .19);
    assert.ok(gap.feet[0].distanceTo(frames[start].feet[0]) > .09,
      rig.name + ': lead shoe has not left, ' + gap.feet[0].distanceTo(frames[start].feet[0]));
  }
});

test('off the top the knees give once and come back', () => {
  for (const rig of actors) {
    const frames = climbed(rig);
    const end = frames.findIndex((f, i) => i && f.vault >= 1 && frames[i - 1].vault < 1);
    const stand = frames[end].hips.y;
    const low = Math.min(...frames.slice(end, end + 22).map(f => f.hips.y));
    assert.ok(stand - low > .03 && stand - low < .08, rig.name + ': dips ' + (stand - low));
    assert.ok(Math.abs(frames[end + 30].hips.y - stand) < .012, rig.name + ': stays down');
  }
});

test('the wrists do not fold back on the way onto the lip', () => {
  // The dummy has solid hands, so only the studio rig has a wrist to read.
  const frames = climbed(actors[0]).filter(f => f.action === UP && f.root > 4.3);
  assert.ok(frames.length > 8, 'too few frames at the lip');
  for (const f of frames) for (const side of [0, 1])
    assert.ok(f.wrists[side] < 68, 'wrist ' + side + ' bent ' + f.wrists[side] + ' at ' + f.tick);
});

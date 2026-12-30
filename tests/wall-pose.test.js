import test from 'node:test';
import assert from 'node:assert/strict';
import { Line3, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { VAULT_END } from '../src/walking/walkerData.js';
import { WALL_PULL } from '../src/walking/vault.js';
import { playRoute } from './routes.js';

// What the body does against walls and climbing holds.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy ? { thigh: 'UpLeg', calf: 'Leg', foot: 'Foot', toe: 'ToeBase', upperarm: 'Arm', forearm: 'ForeArm', hand: 'Hand' } : null;
  const bone = (part, side) => {
    if (!dummy) return actor.model.getObjectByName(side ? part + '_' + side : part);
    if (!side) return actor.model.getObjectByName('Hips');
    const prefix = side === 'L' ? 'Left' : 'Right';
    // The dummy's toe is whatever hangs off its foot.
    return actor.model.getObjectByName(prefix + names[part])
      ?? actor.model.getObjectByName(prefix + 'Foot').children[0];
  };
  const bones = { hips: bone('hips') };
  for (const part of ['thigh', 'calf', 'foot', 'toe', 'upperarm', 'forearm', 'hand'])
    bones[part] = ['L', 'R'].map(side => bone(part, side));
  bones.finger = dummy ? [] : ['L', 'R'].map(side => bone('middle_01', side));
  actors.push({ actor, bones, dummy, name: dummy ? 'dummy' : 'studio' });
}

const at = node => node.getWorldPosition(new Vector3());
const bend = (a, b, c) => b.clone().sub(a).angleTo(c.clone().sub(b)) * 180 / Math.PI;

// Every tick of a route, posed, up to the last one `keep` wants.
function replay(rig, route, keep) {
  const { actor, bones } = rig;
  const out = [];
  actor.releaseContacts();
  let seen = false;
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    const wanted = keep(w);
    seen ||= wanted;
    if (!wanted) return true;
    out.push({
      tick, root: w.groundY + w.y, transfer: w.transfer, time: w.actionTime, vault: w.vaultTime / VAULT_END,
      hips: at(bones.hips), toes: bones.toe.map(at), ankles: bones.foot.map(at),
      knees: [0, 1].map(i => bend(at(bones.thigh[i]), at(bones.calf[i]), at(bones.foot[i]))),
      elbows: [0, 1].map(i => bend(at(bones.upperarm[i]), at(bones.forearm[i]), at(bones.hand[i]))),
      wrists: rig.dummy ? [] : [0, 1].map(i => bend(at(bones.forearm[i]), at(bones.hand[i]), at(bones.finger[i]))),
      // Fingers to thigh, the two taken as capsules of 10 cm together.
      buried: rig.dummy ? [] : [0, 1].map(i => {
        const wrist = at(bones.hand[i]), tip = at(bones.finger[i]).sub(wrist).multiplyScalar(1.5).add(wrist);
        const hand = new Line3(wrist, tip), thigh = new Line3(at(bones.thigh[i]), at(bones.calf[i]));
        const near = new Vector3();
        let gap = Infinity;
        for (let k = 0; k <= 20; k++)
          gap = Math.min(gap, thigh.closestPointToPoint(hand.at(k / 20, new Vector3()), true, near)
            .distanceTo(hand.at(k / 20, new Vector3())));
        return .1 - gap;
      })
    });
    return true;
  });
  assert.ok(seen, `${rig.name}: ${route} never gets there`);
  return out;
}

test('every wall leaves a shoe planted while the hips pass it', () => {
  for (const rig of actors) for (const route of ['wallrun', 'wall-jumps', 'kick-shaft']) {
    const frames = replay(rig, route, w => w.action === 4);
    // One entry a wall: the longest either toe stays put on it.
    const held = [], from = [0, 0];
    for (let i = 0; i < frames.length; i++) {
      if (!i || frames[i].tick !== frames[i - 1].tick + 1) { held.push(0); from.fill(i); }
      for (let side = 0; side < 2; side++) {
        if (frames[i].toes[side].distanceTo(frames[from[side]].toes[side]) > .02) from[side] = i;
        else if (frames[i].hips.distanceTo(frames[from[side]].hips) > .25)
          held[held.length - 1] = Math.max(held[held.length - 1], i - from[side] + 1);
      }
    }
    assert.ok(Math.min(...held) >= 4, `${rig.name}: ${route} holds a toe for ${held} ticks on its walls`);
  }
});

test('the corner catch reaches without folding the wrist back', () => {
  for (const rig of actors.filter(r => !r.dummy)) {
    const frames = replay(rig, 'corner', w => w.wallId >= 0 && w.vaultTime < .17 * VAULT_END && w.vaultTime > 0);
    const most = Math.max(...frames.map(f => f.wrists[1]));
    assert.ok(most <= 57, `${rig.name}: right wrist ${most.toFixed(1)} deg`);
  }
});

test('a hand on the way round stays out of the thigh', () => {
  for (const rig of actors.filter(r => !r.dummy)) for (const route of ['roll', 'wallrun', 'wall-kick']) {
    const frames = replay(rig, route, w => w.impact === 3 || w.impact === 4);
    for (let side = 0; side < 2; side++) {
      const most = Math.max(...frames.map(f => f.buried[side]));
      assert.ok(most <= .05, `${rig.name}: ${route} hand ${side} ${(most * 100).toFixed(1)} cm into the thigh`);
    }
  }
});

test('climbing legs keep a little knee at full reach', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'climb-top', w => w.action === 8);
    for (let side = 0; side < 2; side++) {
      const locked = frames.filter(f => f.knees[side] < 8).length;
      assert.ok(locked <= 2, `${rig.name}: knee ${side} locked for ${locked} ticks`);
    }
  }
});

test('coming on to the holds, the hips load first and the hands lead', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'climb-top', w => w.action === 8).slice(0, 16);
    const height = frames.map(f => f.hips.y - f.root);
    const dip = height[0] - Math.min(...height);
    assert.ok(dip > .04, `${rig.name}: hips dip ${(dip * 100).toFixed(1)} cm`);
  }
});

test('a rest on the holds hangs from the arms, one straighter than the other', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'climb-top', w => w.action === 8 && w.transfer === 0 && w.actionTime > .5);
    const straighter = frames.reduce((sum, f) => sum + Math.min(...f.elbows), 0) / frames.length;
    assert.ok(straighter < 62, `${rig.name}: straighter elbow ${straighter.toFixed(0)} deg`);
  }
});

test('the trailing shoe steps over the edge instead of skating up', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'high-wall', w => w.vaultStyle === WALL_PULL && w.vaultTime < VAULT_END
      && w.vaultTime > .76 * VAULT_END);
    const last = frames[frames.length - 1];
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1].ankles[1], b = frames[i].ankles[1];
      assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < .025 || b.y - last.ankles[1].y > .02,
        `${rig.name}: trailing foot skates at ${frames[i].vault.toFixed(2)}`);
      for (let side = 0; side < 2; side++)
        assert.ok(frames[i].knees[side] > 12, `${rig.name}: knee ${side} locked at ${frames[i].vault.toFixed(2)}`);
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Line3, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { VAULT_END } from '../src/walking/walkerData.js';
import { CLIMB_ONTO, CLIMB_OVER, WALL_PULL } from '../src/walking/vault.js';
import { tallPlatform } from '../src/walking/ground.js';
import { contactSamples } from '../src/walking/shoes.js';
import { HANG, UP } from '../src/walking/traversal.js';
import { LEDGE_JUMP, LEDGE_LOAD } from '../src/walking/ledgeJump.js';
import { playRoute } from './routes.js';

// Catches, hangs and the way over the top.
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

// Each shoe's sole points in the world.
function soles({ actor }) {
  const mesh = actor.model.getObjectByName('studio-runner') ?? actor.model.getObjectByName('humanoid');
  return ['L', 'R'].map(side => contactSamples(mesh).soles[side]
    .map(id => mesh.localToWorld(mesh.getVertexPosition(id, new Vector3()))));
}

// Every tick of a route, posed, up to the last one `keep` wants.
function replay(rig, route, keep, more) {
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
      tick, root: w.groundY + w.y, action: w.action, flight: w.action === LEDGE_JUMP ? (w.actionTime - LEDGE_LOAD) / w.gripFlight : 0,
      vault: w.vaultTime / VAULT_END, lipX: w.vaultHandX, x: w.x, z: w.z, yaw: w.yaw, side: w.jumpSide, lip: w.vaultHandZ,
      shoulders: bones.upperarm.map(at), forearms: bones.forearm.map(at), hands: bones.hand.map(at),
      hips: at(bones.hips), toes: bones.toe.map(at), ankles: bones.foot.map(at),
      knees: [0, 1].map(i => bend(at(bones.thigh[i]), at(bones.calf[i]), at(bones.foot[i]))),
      elbows: [0, 1].map(i => bend(at(bones.upperarm[i]), at(bones.forearm[i]), at(bones.hand[i]))),
      ...more?.(rig),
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

test('a standing catch sinks before it leaves the floor', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'hang', w => w.vaultOnto === CLIMB_ONTO && w.vaultTime < VAULT_END * .13);
    const first = frames[0].hips.y - frames[0].root;
    const low = Math.min(...frames.map(f => f.hips.y - f.root));
    assert.ok(first - low > .008, `${rig.name}: hips sank ${(first - low).toFixed(3)} m`);
  }
});

test('one hand reaches the lip before the other, elbows under them', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'hang', w => w.vaultOnto === CLIMB_ONTO && w.vaultTime < VAULT_END * .19);
    const top = frames.at(-1).hands.map(h => h.y);
    const there = [0, 1].map(i => frames.find(f => f.hands[i].y > top[i] - .08).tick);
    assert.ok(Math.abs(there[0] - there[1]) >= 2, `${rig.name}: hands arrive on ticks ${there}`);
    // Elbows out past the shoulders at chest height are wings.
    const outs = frames.filter(f => f.vault > .08 && f.vault < .12).map(f => [0, 1].reduce((sum, i) =>
      sum + Math.abs(f.forearms[i].x - f.hips.x) - Math.abs(f.shoulders[i].x - f.hips.x), 0) / 2);
    const wing = outs.reduce((a, b) => a + b, 0) / outs.length;
    assert.ok(wing < .23, `${rig.name}: elbows ${wing.toFixed(3)} m outside the shoulders`);
  }
});

test('a freed arm swings by the ribs over the top', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'tall-platform', w => w.vaultOnto === CLIMB_ONTO && w.vaultTime > VAULT_END * .55 &&
      w.vaultTime < VAULT_END * .75);
    const outs = frames.map(f => Math.abs(
      (f.hands[0].x - f.hips.x) * Math.cos(f.yaw) - (f.hands[0].z - f.hips.z) * Math.sin(f.yaw)));
    const wide = outs.reduce((a, b) => a + b, 0) / outs.length;
    assert.ok(wide < .44, `${rig.name}: left hand ${wide.toFixed(3)} m out to the side`);
  }
});

test('hanging shoes brush the face', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'hang', w => w.action === HANG);
    const gap = frames.map(f => Math.min(...f.toes.map(t => t.z - f.lip)));
    const mean = gap.reduce((a, b) => a + b, 0) / gap.length;
    assert.ok(mean < .19 && Math.min(...gap) > -.02, `${rig.name}: toes ${mean.toFixed(3)} m off the face`);
  }
});

test('a pull from a hang pushes off the trailing shoe', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'hang', w => w.action !== HANG && w.vaultOnto === CLIMB_ONTO &&
      w.vaultTime >= VAULT_END * .235 && w.vaultTime < VAULT_END * .31);
    const pull = frames.filter(f => f.tick > 150);
    const hips = pull.at(-1).hips.y - pull[0].hips.y;
    const shoe = pull.at(-1).ankles[1].y - pull[0].ankles[1].y;
    assert.ok(shoe < .55 * hips, `${rig.name}: shoe rose ${shoe.toFixed(3)} m of the hips' ${hips.toFixed(3)} m`);
  }
});

test('legs trail the hips through a side leap', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'ledges', w => w.action === LEDGE_JUMP && w.jumpSide !== 0);
    let drag = 0;
    for (let k = 1; k < frames.length; k++) {
      const a = frames[k - 1], f = frames[k], dx = f.x - a.x, dz = f.z - a.z, run = Math.hypot(dx, dz);
      if (run < .005 || f.flight < .4 || f.flight > .75) continue;
      drag = Math.max(drag, ...f.ankles.map(p => -((p.x - f.hips.x) * dx + (p.z - f.hips.z) * dz) / run));
    }
    assert.ok(drag > .32, `${rig.name}: trailing shoe ${drag.toFixed(3)} m behind the hips`);
  }
});

test('a wall pull presses without throwing the chest down, a shoe still by the face', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'climb-top', w => w.vaultStyle === WALL_PULL && w.vaultOnto === CLIMB_ONTO &&
      w.vaultTime > VAULT_END * .28 && w.vaultTime < VAULT_END * .52);
    const chest = Math.min(...frames.filter(f => f.vault > .42).map(f =>
      (f.shoulders[0].y + f.shoulders[1].y) / 2 - f.hips.y));
    const early = frames.filter(f => f.vault < .4);
    const out = Math.max(...early.map(f => (f.lip - f.ankles[1].z) * Math.cos(f.yaw) +
      (f.lipX - f.ankles[1].x) * Math.sin(f.yaw)));
    assert.ok(chest > .11, `${rig.name}: shoulders only ${chest.toFixed(3)} m above the hips`);
    assert.ok(out < .52, `${rig.name}: trailing shoe ${out.toFixed(3)} m behind the lip`);
  }
});

test('a running mantle pushes off the floor and steps up the face', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'tall-platform', w => w.vaultOnto === CLIMB_ONTO && w.vaultTime < VAULT_END * .42,
      rig => ({ soles: soles(rig) }));
    // One shoe stays on the floor until the hips have started up.
    const up = frames.findIndex(f => f.hips.y - frames[0].hips.y > .09);
    assert.ok([0, 1].some(i => frames.slice(0, up).every(f => Math.min(...f.soles[i].map(p => p.y)) < .05) &&
      Math.hypot(frames[up - 1].toes[i].x - frames[0].toes[i].x, frames[up - 1].toes[i].z - frames[0].toes[i].z) < .08),
    `${rig.name}: no shoe stays down for the push`);
    // The other one plants on the wall, knee bent, and stays put.
    const off = i => f => Math.min(...f.soles[i].filter(p => p.y < tallPlatform.frontY - .1).map(p => p.z - tallPlatform.front));
    let best = 0;
    for (const i of [0, 1]) {
      let held = 1;
      for (let k = 1; k < frames.length; k++) {
        const f = frames[k];
        held = Math.abs(off(i)(f)) < .03 && f.knees[i] > 40 && f.ankles[i].distanceTo(frames[k - 1].ankles[i]) < .012
          ? held + 1 : 1;
        best = Math.max(best, held);
      }
      const through = Math.min(...frames.map(off(i)));
      assert.ok(through > -.02, `${rig.name}: shoe ${i} goes ${(-through).toFixed(3)} m into the face`);
    }
    assert.ok(best >= 5, `${rig.name}: a shoe holds the face for ${best} ticks`);
  }
});

test('a running catch takes the lip from below, elbows down', () => {
  for (const rig of actors) for (const route of ['tall-platform', 'climb-over']) {
    const frames = replay(rig, route, w => w.movingClimb && (w.vaultOnto === CLIMB_ONTO || w.vaultOnto === CLIMB_OVER) &&
      w.vaultTime < VAULT_END * .2);
    for (const i of [0, 1]) {
      const high = Math.max(...frames.map(f => f.forearms[i].y - f.shoulders[i].y));
      const over = Math.max(...frames.map(f => f.hands[i].y)) - frames.at(-1).hands[i].y;
      assert.ok(high < .16, `${rig.name} ${route}: elbow ${high.toFixed(3)} m over the shoulder`);
      assert.ok(over < .03, `${rig.name} ${route}: hand ${over.toFixed(3)} m past the lip and back`);
    }
  }
});

test('the right wrist leaves a wall pull without folding over the lip', () => {
  const limits = { 'high-wall': 74.6, bridge: 72, 'climb-top': 74.7, 'tower-climb': 76.4 };
  const rig = actors[0];
  for (const [route, most] of Object.entries(limits)) {
    // From the press to the hand leaving: progress .40 to .48 of the pull.
    const frames = replay(rig, route, w => w.vaultStyle === WALL_PULL && w.vaultOnto === CLIMB_ONTO &&
      w.vaultTime > VAULT_END * .40 && w.vaultTime < VAULT_END * .48);
    const worst = Math.max(...frames.map(f => f.wrists[1]));
    assert.ok(worst < most, `${route}: wrist ${worst.toFixed(1)} deg`);
  }
});

test('a gap catch presses both palms on the deck', () => {
  for (const rig of actors) {
    let top = 0;
    const frames = replay(rig, 'gap-catch', w => w.vaultGapCatch > .5 && w.vaultTime > VAULT_END * .19 &&
      w.vaultTime < VAULT_END * .33 && (top = w.vaultTop) > 0);
    for (const i of [0, 1]) {
      const over = Math.max(...frames.map(f => f.hands[i].y)) - top;
      assert.ok(over < .16, `${rig.name}: wrist ${over.toFixed(3)} m over the deck`);
    }
  }
});

test('a wall pull drives the knees up at the face, not out like a frog', () => {
  for (const rig of actors) {
    let nx = 0, nz = 0;
    const frames = replay(rig, 'wall-pull', w => w.action === UP && w.wallRise > 0 && w.actionTime > .36 &&
      w.actionTime < .46 && ((nx = w.nx, nz = w.nz), true),
    ({ bones }) => ({ thighs: bones.thigh.map(at), calves: bones.calf.map(at) }));
    for (const i of [0, 1]) {
      const open = Math.max(...frames.map(f => {
        const leg = f.ankles[i].clone().sub(f.thighs[i]).normalize();
        const pole = f.calves[i].clone().sub(f.thighs[i]);
        pole.addScaledVector(leg, -pole.dot(leg)).setY(0);
        return Math.acos((pole.x * nx + pole.z * nz) / pole.length()) * 180 / Math.PI;
      }));
      // degrees between where the knee points and into the face
      assert.ok(open < 62, `${rig.name}: knee ${open.toFixed(1)} deg off the face`);
    }
  }
});

test('the legs reach for the floor coming off the far side', () => {
  for (const rig of actors) {
    const frames = replay(rig, 'climb-over', w => w.movingClimb && w.vaultOnto === CLIMB_OVER &&
      w.vaultTime > VAULT_END * .58 && w.vaultTime < VAULT_END * .70);
    const short = Math.min(...frames.map(f => f.hips.y - f.ankles[0].y));
    assert.ok(short > .55, `${rig.name}: ankle only ${short.toFixed(3)} m under the hips`);
  }
});

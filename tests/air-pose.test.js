import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { VAULT_END } from '../src/walking/vault.js';
import { playRoute } from './routes.js';

// Arms that drive a jump, and a body that never holds one shape in the air.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy ? { thigh: 'UpLeg', calf: 'Leg', upperarm: 'Arm', forearm: 'ForeArm', hand: 'Hand' } : null;
  const bone = (part, side) => actor.model.getObjectByName(dummy ? (side === 'L' ? 'Left' : 'Right') + names[part] : part + '_' + side);
  const limbs = ['L', 'R'].flatMap(side => [['upperarm', 'forearm'], ['thigh', 'calf']]
    .map(([part, end]) => ({ name: part + '_' + side, from: bone(part, side), to: bone(end, side) })));
  actors.push({ actor, limbs, hands: ['L', 'R'].map(side => bone('hand', side)),
    chest: actor.model.getObjectByName(dummy ? 'Chest' : 'chest'), name: dummy ? 'dummy' : 'studio' });
}

// Poses a route and hands each tick to `see` in the runner's own frame.
const UP = new Vector3(0, 1, 0);
function watch(rig, route, see) {
  const { actor } = rig;
  const point = new Vector3();
  const local = (node, w) => node.getWorldPosition(point).sub(actor.model.position).applyAxisAngle(UP, -w.yaw).clone();
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    return see(tick, w, node => local(node, w));
  });
}

// Every flight of a route longer than 20 ticks: each limb's direction, per tick.
function flights(rig, route) {
  const out = [];
  let run = [];
  const end = () => { if (run.length > 20) out.push(run); run = []; };
  watch(rig, route, (tick, w, at) => {
    if (!(w.y > 0) || w.action || w.vaultTime < VAULT_END || w.impact) { end(); return true; }
    run.push({ tick, limbs: rig.limbs.map(l => at(l.to).sub(at(l.from)).normalize()) });
    return true;
  });
  end();
  return out;
}

const degrees = (a, b) => a.angleTo(b) * 180 / Math.PI;

const ROUTES = ['jump', 'jump-run', 'jump-side', 'soft-landing', 'precision', 'rebound', 'drop', 'hard',
  'deep-landing', 'chain', 'momentum', 'swing', 'rope', 'zip', 'hoist', 'wheel', 'wallrun', 'wall-jumps', 'wall-kick', 'kick-shaft'];
// Ticks over which a limb has to have moved, and the least it may have moved.
const WINDOW = 12, MOVE = 1.5;

for (const route of ROUTES) test(`${route} keeps the arms and thighs moving, and the arms unalike, in flight`, () => {
  for (const rig of actors) {
    const found = flights(rig, route);
    assert.ok(found.length, `${rig.name}: ${route} has no flight to check`);
    for (const flight of found) {
      // The first ticks belong to the push and the last to the landing.
      for (let start = 4; start + WINDOW <= flight.length - 4; start++) {
        const span = flight.slice(start, start + WINDOW);
        rig.limbs.forEach((limb, i) => {
          const moved = Math.max(...span.map(s => degrees(s.limbs[i], span[0].limbs[i])));
          assert.ok(moved >= MOVE, `${rig.name} ${limb.name} held still from t${span[0].tick} (${moved.toFixed(1)} deg)`);
        });
        // Upper arms are limbs 0 and 2.
        const mirrored = span.every(s => degrees(s.limbs[0], s.limbs[2].clone().multiply(new Vector3(-1, 1, 1))) < 6);
        assert.ok(!mirrored, `${rig.name} arms mirrored from t${span[0].tick}`);
      }
    }
  }
});

// Forward raise of each upper arm from hanging, in degrees.
const raise = v => Math.atan2(v.z, -v.y) * 180 / Math.PI;

test('a standing jump drives the arms up with the take-off, one above the other', () => {
  for (const rig of actors) {
    let left, right, air = 0;
    watch(rig, 'jump', (tick, w, at) => {
      if (w.y > 0) air++;
      // Five ticks off the floor.
      if (air === 5) {
        [left, right] = [0, 2].map(i => raise(at(rig.limbs[i].to).sub(at(rig.limbs[i].from))));
        return false;
      }
      return true;
    });
    assert.ok(Math.min(left, right) > 30, `${rig.name} arms only ${left.toFixed(0)} / ${right.toFixed(0)} deg`);
    assert.ok(right - left > 8, `${rig.name} arms rose as a pair ${left.toFixed(0)} / ${right.toFixed(0)}`);
  }
});

test('a running jump never lands with both hands side by side', () => {
  for (const rig of actors) for (const route of ['jump-run', 'jump-side']) {
    let landed = null, flew = false, least = Infinity;
    watch(rig, route, (tick, w, at) => {
      const up = w.y > 0;
      if (flew && !up) landed = tick;
      // The last tenth of a second of flight and the contact.
      if (up && w.touchIn < .1 || landed === tick) {
        const [a, b] = rig.hands.map(at);
        least = Math.min(least, Math.abs(a.z - b.z));
      }
      flew = up;
      return landed === null;
    });
    assert.ok(least > .2, `${rig.name} ${route} hands ${least.toFixed(2)} m apart fore and aft`);
  }
});

test('a step up keeps the hands below the chest', () => {
  for (const rig of actors) {
    let highest = -Infinity;
    watch(rig, 'step', (tick, w, at) => {
      if (w.vaultTime < VAULT_END) for (const hand of rig.hands) highest = Math.max(highest, at(hand).y - at(rig.chest).y);
      return true;
    });
    assert.ok(highest < -.05, `${rig.name} hand ${highest.toFixed(2)} m above the chest`);
  }
});

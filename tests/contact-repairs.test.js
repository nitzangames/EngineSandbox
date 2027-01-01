import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, DoubleSide, Line3, MeshBasicMaterial, Quaternion, Raycaster, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { ROLL, SHOULDER } from '../src/walking/traversal.js';
import { LAZY_VAULT, VAULT_END } from '../src/walking/vault.js';
import { createEntryRig, openAngle } from '../src/art/carEntry.js';
import { createPilotRig, doorTravel, positionDoor } from '../src/art/aircraftEntry.js';
import { aircraft, PLANE } from '../src/aircraft.js';
import { doorTicks } from '../src/cars.js';
import { createCar } from '../src/art/vehicleModels.js';
import { createStreetCar } from '../src/art/streetCars.js';
import { practiceAircraft } from '../src/art/practiceAircraft.js';
import { practiceParts, practiceSurfaces, yardHeight, yardRails } from '../src/parkour/layout.js';
import { createCover, moveInCover } from '../src/walking/cover.js';
import { createEquipment, equipmentInput, stepEquipment } from '../src/walking/equipment.js';
import { duelDecks, duelParts, rivalSpawn, yardX } from '../src/walking/rivalYard.js';
import { playRoute } from './routes.js';

// Hands that let go in one movement and go round a door, and shoes that
// either stand still or leave the floor.
const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
const rig = await load(runnerFile, true);
const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
const actor = createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
const at = name => actor.model.getObjectByName(name).getWorldPosition(new Vector3());

function play(route, read) {
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    read(w, tick, carry);
  });
}

for (const route of ['roll', 'roll-long', 'ledge-roll', 'wall-kick']) test(`coming out of the ${route} a shoe on the floor stands still or is picked up`, t => {
  const last = [null, null], skim = [0, 0];
  let worst = 0, ticks = 0;
  play(route, (w, tick) => {
    const phase = w.impactTime / w.impactDuration;
    const rising = (w.impact === ROLL || w.impact === SHOULDER) && w.y < .02 && phase > .5;
    for (const [i, name] of ['toe_L', 'toe_R'].entries()) {
      const toe = at(name), before = last[i];
      last[i] = toe;
      if (!rising) { skim[i] = 0; continue; }
      ticks++;
      // Under 6 cm the sole is all but on the floor. Count what it slides there.
      if (before && toe.y - w.groundY < .06) skim[i] += Math.hypot(toe.x - before.x, toe.z - before.z);
      worst = Math.max(worst, skim[i]);
    }
  });
  t.diagnostic('longest skim ' + (100 * worst).toFixed(0) + ' cm');
  assert.ok(ticks > 10, 'never came out of a roll');
  assert.ok(worst < .28, route + ': a shoe skims ' + (100 * worst).toFixed(0) + ' cm along the floor');
});

test('the lazy vault lets go of the rail in one movement without folding the wrist', t => {
  const [narrow, rail] = yardRails;
  let bend = 0, spin = 0;
  for (const distance of [.54, 1.03, 1.48, 2.15, 2.55]) {
    const w = Object.assign(createWalker(Math.PI, { profile: 'adventure' }), { x: narrow.x, z: rail.z + 7, groundY: yardHeight });
    const last = [null, null];
    let pressed = false, ticks = 0;
    actor.releaseContacts();
    for (let k = 0; k < 190 && !(ticks && w.vaultTime >= VAULT_END); k++) {
      const jump = !pressed && w.z - rail.z < distance;
      pressed ||= jump;
      const cut = pressed && w.vaultTime === VAULT_END;
      stepWalker(w, cut ? -1 : 0, -1, STEP, 'run', jump, Math.PI, false, practiceParts, practiceSurfaces, false, false, false, 'adventure');
      actor.pose(w, STEP, practiceSurfaces);
      if (w.vaultTime >= VAULT_END) continue;
      assert.equal(w.vaultStyle, LAZY_VAULT);
      ticks++;
      actor.model.updateMatrixWorld(true);
      for (const [i, side] of ['L', 'R'].entries()) {
        const hand = at('hand_' + side), fore = hand.clone().sub(at('forearm_' + side));
        bend = Math.max(bend, fore.angleTo(at('middle_01_' + side).sub(hand)));
        const turn = actor.model.getObjectByName('hand_' + side).getWorldQuaternion(new Quaternion());
        if (last[i]) spin = Math.max(spin, last[i].angleTo(turn));
        last[i] = turn;
      }
    }
    assert.ok(ticks > 15, 'no lazy vault from ' + distance);
  }
  t.diagnostic('wrist ' + (bend * 57.3).toFixed(0) + ' deg, turn ' + (spin * 57.3).toFixed(0) + ' deg a tick');
  assert.ok(bend < 1.4, 'wrist folds ' + (bend * 57.3).toFixed(0) + ' deg');
  assert.ok(spin < .7, 'hand turns ' + (spin * 57.3).toFixed(0) + ' deg in a tick');
});

test('on the climbing wall a shoe leaves its hold by a step, not a jump', t => {
  const last = [null, null];
  let worst = 0, when = 0;
  play('climb-top', (w, tick) => {
    for (const [i, name] of ['foot_L', 'foot_R'].entries()) {
      const foot = at(name);
      if (last[i] && tick > 500 && tick < 560 && foot.distanceTo(last[i]) > worst) { worst = foot.distanceTo(last[i]); when = tick; }
      last[i] = foot;
    }
  });
  t.diagnostic('fastest shoe ' + (100 * worst).toFixed(1) + ' cm at ' + when);
  assert.ok(worst < .14, 'a shoe jumps ' + (100 * worst).toFixed(0) + ' cm at ' + when);
});

// Follow the middle knuckle in the door's own space and count the times it
// goes through the real panel or glass between two ticks.
function crossings(door, knuckle) {
  const ray = new Raycaster(), was = new Vector3(), now = new Vector3(), from = new Vector3(), to = new Vector3();
  let started = false, count = 0;
  door.traverse(o => { if (o.isMesh) o.material = new MeshBasicMaterial({ side: DoubleSide }); });
  return {
    read() {
      door.updateWorldMatrix(true, true);
      door.worldToLocal(now.copy(knuckle()));
      if (started && now.distanceTo(was) > 1e-5) {
        door.localToWorld(from.copy(was)); door.localToWorld(to.copy(now));
        ray.far = from.distanceTo(to);
        ray.set(from, to.sub(from).normalize());
        count += Number(ray.intersectObject(door, true).length > 0);
      }
      was.copy(now); started = true;
    },
    get count() { return count; }
  };
}
const standing = async () => {
  const { scene, animations } = await load(runnerFile, true), mixer = new AnimationMixer(scene);
  mixer.clipAction(animations.find(a => a.name === 'idle')).play(); mixer.update(0);
  return scene;
};

test('getting in or out of a car the hand goes round the door, not through its window', async () => {
  const bodies = ['sprint', 'trail', 'coupe'], cars = createEntryRig(await standing(), bodies);
  for (const [i, body] of bodies.entries()) for (const side of [-1, 1]) for (const out of [false, true]) {
    const car = body === 'coupe' ? createCar() : createStreetCar(body, '#884422');
    const door = car.userData.doors[side < 0 ? 0 : 1], ticks = doorTicks(side);
    const hand = cars.model.getObjectByName('middle_01_' + (side > 0 ? 'R' : 'L')), p = new Vector3();
    const face = crossings(door, () => hand.getWorldPosition(p));
    for (let k = 0; k <= ticks; k++) {
      const t = out ? 1 - k / ticks : k / ticks;
      if (out) cars.exit(i, side, t); else cars.sample(i, side, t);
      cars.model.updateMatrixWorld(true);
      door.rotation.y = side * openAngle(t, side);
      // From the handle until he sits and pulls it shut by the armrest.
      if (t > .04 && t < .6) face.read();
    }
    assert.equal(face.count, 0, body + (out ? ' out' : ' in') + ' side ' + side + ': the hand goes through the door');
  }
});

test('boarding the plane the hand goes round the edge of the door', async () => {
  const pilot = createPilotRig(await standing()), e = aircraft[PLANE].entry, { doors } = practiceAircraft(PLANE);
  for (const side of [-1, 1]) {
    const door = doors[side < 0 ? 0 : 1], p = new Vector3();
    const hand = pilot.model.getObjectByName('middle_01_' + (side > 0 ? 'R' : 'L'));
    const face = crossings(door, () => hand.getWorldPosition(p));
    for (let k = 0; k <= e.ticks; k++) {
      const t = k / e.ticks;
      pilot.sample(PLANE, side, t);
      pilot.model.updateMatrixWorld(true);
      positionDoor(door, e, side, doorTravel(t));
      // Until it moves he is holding the handle on its face.
      if (doorTravel(t) > .01 && t < .36) face.read();
    }
    assert.equal(face.count, 0, 'side ' + side + ': the hand goes through the door');
  }
});

// How far apart two limbs are, each a tapering round bar.
function between([a, b, r0, r1], [c, d, s0, s1]) {
  const bar = new Line3(c, d), near = new Vector3();
  let gap = Infinity;
  for (let i = 0; i <= 10; i++) {
    const p = a.clone().lerp(b, i / 10), t = bar.closestPointToPointParameter(p, true);
    gap = Math.min(gap, bar.at(t, near).distanceTo(p) - r0 - (r1 - r0) * i / 10 - s0 - (s1 - s0) * t);
  }
  return gap;
}
function legBars(side) {
  const [hip, knee, ankle, toe] = ['thigh_', 'calf_', 'foot_', 'toe_'].map(n => at(n + side));
  return [[hip.lerp(knee, .35), knee, .07, .055], [knee, ankle, .055, .04], [ankle, toe, .04, .035]];
}

test('turning about behind low cover he keeps his hips over his feet and his legs apart', t => {
  // From rest, and with a shoe still in the air from walking along the wall.
  const starts = [[44, 30], [44, 0], [30, 30], [20, 14], [12, 0], [60, 14]].flatMap(s => [[1, ...s], [-1, ...s]]);
  let wide = 0, close = Infinity;
  for (const [first, walk, rest] of starts) {
    const yaw = 0, w = Object.assign(createWalker(yaw + Math.PI), { x: yardX, z: rivalSpawn.z });
    const kit = createEquipment(false, true), input = equipmentInput(), c = kit.cover = createCover(duelParts, duelDecks);
    const name = `after ${walk} ticks ${first > 0 ? 'right' : 'left'} and ${rest} still`;
    actor.releaseContacts();
    const advance = (n, side, toggle, read) => {
      for (let i = 0; i < n; i++) {
        input.yaw = yaw;
        moveInCover(c, w, kit, duelParts, duelDecks, yaw, side, 0, false, toggle && !i, false, false, false, false, false);
        stepEquipment(kit, w, input, STEP, duelParts, duelDecks);
        actor.pose(w, STEP, duelDecks, kit.carry);
        if (!read) continue;
        actor.model.updateMatrixWorld(true);
        const feet = new Line3(at('foot_L').lerp(at('toe_L'), .5).setY(0), at('foot_R').lerp(at('toe_R'), .5).setY(0));
        const hips = at('hips').setY(0), off = feet.closestPointToPoint(hips, true, new Vector3()).distanceTo(hips);
        assert.ok(off < .2, `hips ${(100 * off).toFixed(0)} cm outside the feet ${name}`);
        const right = legBars('R'), gap = Math.min(...legBars('L').flatMap(l => right.map(r => between(l, r))));
        assert.ok(gap > -.015, `legs ${(-100 * gap).toFixed(1)} cm into each other ${name}`);
        wide = Math.max(wide, off); close = Math.min(close, gap);
      }
    };
    advance(115, 0, true);
    assert.ok(c.active >= 0 && c.low && w.crouch > .95, 'never got behind the wall');
    advance(walk, first); advance(rest, 0);
    advance(44, -first, false, true); advance(40, 0, false, true);
    assert.ok(Math.abs(Math.sin(w.yaw)) > .9, 'never turned about ' + name);
  }
  t.diagnostic(`hips ${(100 * wide).toFixed(0)} cm off the feet, legs ${(100 * close).toFixed(1)} cm apart`);
});

test('a long gun coming off the back is soon in the hand', t => {
  for (const route of ['shotgun', 'rocket']) {
    let loose = 0, last = null;
    play(route, (w, tick, carry) => {
      // The second draw, standing still.
      if (tick < 79 || tick > 100) return;
      const { position, rotation } = actor.grip, hand = at('middle_01_R').sub(position);
      const along = new Vector3(0, 0, -1).applyQuaternion(rotation);
      const off = hand.addScaledVector(along, -Math.max(-.25, Math.min(.5, hand.dot(along)))).length();
      if (last && carry.draw > 0 && off > .14) loose += last.distanceTo(position);
      last = position.clone();
    });
    t.diagnostic(route + ' moves ' + (100 * loose).toFixed(0) + ' cm by itself');
    assert.ok(loose < (route === 'rocket' ? .25 : .2), route + ' moves ' + (100 * loose).toFixed(0) + ' cm before the hand has it');
  }
});

test('a fresh magazine comes from the hip at its full size', t => {
  const sizes = new Set();
  let low = Infinity, seen = 0;
  play('pistol', (w, tick) => {
    const size = actor.grip.tokenSize;
    if (tick < 210 || tick > 300 || !size) return;
    if (!seen++) low = at('hand_L').y - at('hips').y;
    sizes.add(size.toFixed(2));
  });
  t.diagnostic((100 * low).toFixed(0) + ' cm above the hips, sizes ' + [...sizes].join(' '));
  assert.ok(seen > 10, 'no magazine');
  assert.deepEqual([...sizes], ['1.00'], 'the magazine grows in the hand');
  assert.ok(low < .15, 'the hand is ' + (100 * low).toFixed(0) + ' cm above the hips when it appears');
});

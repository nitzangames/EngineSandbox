import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { addSleeves, driveSleeves, elbowRoll } from '../src/walking/sleeve.js';
import { replaceRunnerSkin } from '../src/walking/actor.js';
import { runnerFile } from '../src/walking/runner.js';

const load = file => loadWalkerRig({ path: 'public/characters/' + file, withMesh: true });
const skinOf = scene => scene.getObjectByName('studio-runner');
const turn = new Quaternion();

// Roll both forearms about their length and return where the skin is drawn.
function drawn(scene, degrees, rest, some) {
  const skin = skinOf(scene);
  for (const side of ['L', 'R']) {
    const forearm = scene.getObjectByName('forearm_' + side), shaft = scene.getObjectByName('hand_' + side).position.clone().normalize();
    forearm.quaternion.copy(rest[side]).multiply(turn.setFromAxisAngle(shaft, degrees * Math.PI / 180));
  }
  scene.updateMatrixWorld(true);
  skin.skeleton.update();
  const { count } = skin.geometry.attributes.position;
  return Array.from({ length: count }, (_, v) => !some || some[v] ? skin.getVertexPosition(v, new Vector3()) : null);
}
const restOf = scene => Object.fromEntries(['L', 'R'].map(side => [side, scene.getObjectByName('forearm_' + side).quaternion.clone()]));
const furthest = (a, b) => a.reduce((most, p, i) => p ? Math.max(most, p.distanceTo(b[i])) : most, 0);

// The mean distance of the skin just below the elbow from the forearm's line.
function girth(scene, points, ring) {
  const elbow = scene.getObjectByName('forearm_L').getWorldPosition(new Vector3());
  const along = scene.getObjectByName('hand_L').getWorldPosition(new Vector3()).sub(elbow).normalize();
  const off = new Vector3();
  return ring.reduce((sum, v) => { off.copy(points[v]).applyMatrix4(skinOf(scene).matrixWorld).sub(elbow);
    return sum + off.addScaledVector(along, -off.dot(along)).length(); }, 0) / ring.length;
}

test('the sleeve helpers leave ordinary arms and every hand as they were, and keep a rolled elbow full', async () => {
  const files = readdirSync('public/characters').filter(file => file.endsWith('.glb'));
  let people = 0;
  for (const file of files) {
    const plain = await load(file).catch(() => null);
    if (!plain || !skinOf(plain.scene)) continue;
    people++;
    const { scene } = await load(file), rest = restOf(scene);
    addSleeves(scene);
    driveSleeves(scene);
    const skin = skinOf(scene), { skinIndex, skinWeight } = skin.geometry.attributes, old = skinOf(plain.scene).geometry.attributes;
    const [forearm, other, upper] = ['forearm_L', 'forearm_R', 'upperarm_L'].map(name => skin.skeleton.bones.findIndex(bone => bone.name === name));
    for (let v = 0; v < skinWeight.count; v++) {
      const sum = [0, 1, 2, 3].reduce((all, k) => all + skinWeight.getComponent(v, k), 0);
      const was = [0, 1, 2, 3].reduce((all, k) => all + old.skinWeight.getComponent(v, k), 0);
      assert.ok(Math.abs(sum - was) < 1e-5, `${file} vertex ${v} weighs ${sum}`);
      // The shoes choose contact points from these numbers, so not even the
      // last digit may move outside the forearms.
      const arm = [0, 1, 2, 3].some(k => old.skinWeight.getComponent(v, k) && /^forearm/.test(skin.skeleton.bones[old.skinIndex.getComponent(v, k)].name));
      if (!arm) for (let k = 0; k < 4; k++) assert.ok(skinWeight.getComponent(v, k) === old.skinWeight.getComponent(v, k)
        && skinIndex.getComponent(v, k) === old.skinIndex.getComponent(v, k), `${file} vertex ${v} is not part of a sleeve`);
    }
    // The elbow's own ring, shared between the upper arm and the forearm.
    const ring = [], others = [];
    for (let v = 0; v < skinIndex.count; v++) {
      const weight = name => [0, 1, 2, 3].reduce((all, k) => all + (old.skinIndex.getComponent(v, k) === name ? old.skinWeight.getComponent(v, k) : 0), 0);
      if (weight(forearm) > .3 && weight(upper) > .3) ring.push(v);
      if (!weight(forearm) && !weight(other)) others.push(v);
    }
    assert.ok(ring.length > 8, file + ' has no elbow ring');
    // Both forearms whole, and a sample of everything else.
    const some = Array.from({ length: skinIndex.count }, () => true);
    others.forEach((v, i) => { some[v] = i % 12 === 0; });
    for (const degrees of [0, 40, -60]) assert.ok(furthest(drawn(scene, degrees, rest, some), drawn(plain.scene, degrees, rest, some)) < 2e-5,
      `${file} changed at ${degrees} degrees`);
    const full = girth(scene, drawn(plain.scene, 0, rest, some), ring);
    for (const degrees of [-175, 150]) {
      for (const part of [0, .5]) drawn(scene, degrees * part, rest, ring.slice(0, 0));
      const now = drawn(scene, degrees, rest, some), before = drawn(plain.scene, degrees, rest, some);
      const kept = girth(scene, now, ring) / full, wrung = girth(plain.scene, before, ring) / full;
      assert.ok(kept > .7 && kept > wrung, `${file} elbow keeps ${kept.toFixed(2)} of its girth at ${degrees} degrees, was ${wrung.toFixed(2)}`);
      assert.ok(others.every(v => !now[v] || now[v].distanceTo(before[v]) < 1e-5), `${file} moved more than the sleeve`);
    }
  }
  assert.ok(people >= 45, people + ' characters');
});

test('a forearm that rolls through a half turn does not flip the sleeve', async () => {
  const { scene } = await load(runnerFile), rest = restOf(scene);
  addSleeves(scene);
  driveSleeves(scene);
  let last = drawn(scene, 150, rest);
  for (let degrees = 152; degrees <= 220; degrees += 2) {
    const now = drawn(scene, degrees, rest), step = furthest(now, last);
    assert.ok(step < .012, `the sleeve jumps ${(step * 1000).toFixed(0)} mm at ${degrees} degrees`);
    last = now;
  }
  for (const degrees of [90, 110, 200]) assert.ok(Math.abs(elbowRoll(degrees * Math.PI / 180)) < Math.PI / 2 + .01);
});

test('a character with sleeve helpers can be cloned and swapped for another', async () => {
  const { scene } = await load(runnerFile), next = await load('hana.glb');
  addSleeves(scene);
  const ghost = clone(scene);
  driveSleeves(scene);
  driveSleeves(ghost);
  addSleeves(next.scene);
  assert.doesNotThrow(() => replaceRunnerSkin([scene, ghost], next.scene));
  const rest = restOf(ghost);
  assert.ok(furthest(drawn(scene, 170, restOf(scene)), drawn(ghost, 170, rest)) < 1e-5);
  // The ghost has helpers of its own.
  assert.notEqual(scene.getObjectByName('sleeve_L_0'), ghost.getObjectByName('sleeve_L_0'));
});

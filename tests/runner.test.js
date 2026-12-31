import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { Box3, Ray, SkinnedMesh, Quaternion, Vector3 } from 'three';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { createWalkerPose } from '../src/walking/pose.js';
import { createWalkerModels, replaceRunnerSkin } from '../src/walking/actor.js';
import { contactSamples, studioSoleSampler } from '../src/walking/shoes.js';
import { runnerManifest } from '../tools/runner/manifest.mjs';
import { bodyHeight } from '../src/walking/course.js';
import { runners, runnerFor, runnerFile } from '../src/walking/runner.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';

test('the roster has distinct URL ids, male and female runners and the original default', () => {
  assert.equal(runnerFile, 'breakwater.glb');
  assert.equal(runnerFor(null).id, 'breakwater');
  assert.equal(runnerFor('../invalid'), runners[0]);
  for (const runner of runners) assert.equal(runnerFor(runner.id), runner);
  assert.ok(runners.length >= 45);
  const mascots = runners.filter(r => r.theme);
  assert.equal(new Set(mascots.map(r => r.theme)).size, mascots.length);
  assert.ok(mascots.length >= 20);
  for (const gender of ['Male', 'Female']) assert.ok(runners.filter(r => r.gender === gender).length >= 12);
});

test('the roster has distinct silhouettes and shared hand and shoe reach', async () => {
  const builds = {};
  for (const { id } of runners) {
    const path = runnerManifest(id).files.runtimeModel;
    const { scene } = await loadWalkerRig({ path, withMesh: true });
    scene.updateMatrixWorld(true);
    const mesh = scene.getObjectByName('studio-runner');
    const p = new Vector3(), hands = new Box3(), shoes = new Box3(), thigh = new Box3();
    const { uv } = mesh.geometry.attributes;
    let shoulders = 0, waist = 0, hips = 0, chest = 0, ribs = 0;
    // Sample the bind pose with arms spread. Exclude sleeves from the
    // waist measurement and the cargo pockets from the thigh depth.
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      const x = Math.abs(p.x);
      if (x > .64) hands.expandByPoint(p);
      if (p.y < .12) shoes.expandByPoint(p);
      if (Math.abs(p.y - 1.43) < .012) shoulders = Math.max(shoulders, 2 * x);
      if (Math.abs(p.y - 1.15) < .012 && x < .24) waist = Math.max(waist, 2 * x);
      if (Math.abs(p.y - .87) < .012 && x < .24) hips = Math.max(hips, 2 * x);
      if (Math.abs(p.y - .65) < .012 && x > .05 && x < .125) thigh.expandByPoint(p);
      // Sample just the torso atlas panel, excluding cords, straps and pockets.
      if (x < .1 && uv.getX(i) * 2048 < 1296 && uv.getY(i) * 2048 < 934) {
        if (Math.abs(p.y - 1.31) < .025) chest = Math.max(chest, p.z);
        if (Math.abs(p.y - 1.2) < .015) ribs = Math.max(ribs, p.z);
      }
    }
    builds[id] = { hands, shoes, shoulders, waist, hips, depth: thigh.max.z - thigh.min.z, taper: chest - ribs };
  }
  const { breakwater: base, mira, hana, arlo, tomas, odell, sami } = builds;
  const silhouettes = new Set();
  for (const [id, build] of Object.entries(builds)) {
    assert.ok(base.hands.equals(build.hands) && base.shoes.equals(build.shoes), id);
    const dimensions = [build.shoulders, build.waist, build.hips, build.depth];
    const key = dimensions.map(m => Math.round(m * 100)).join('/');
    assert.ok(!silhouettes.has(key), id + ' repeats an existing build at centimetre precision');
    silhouettes.add(key);
  }
  assert.ok(mira.hips > base.hips * 1.05 && mira.depth > base.depth * 1.08);
  assert.ok(arlo.shoulders > base.shoulders * 1.05 && arlo.waist > base.waist * 1.1);
  assert.ok(odell.waist > base.waist * 1.08 && odell.depth > base.depth * 1.04);
  assert.ok(sami.shoulders < base.shoulders && sami.waist < base.waist * .95);
  assert.ok(hana.shoulders < base.shoulders * .9 && hana.depth < base.depth * .9);
  assert.ok(mira.shoulders > hana.shoulders && mira.hips > hana.hips);
  for (const cut of [mira, hana]) assert.ok(cut.waist < cut.hips * .72);
  assert.ok(hana.taper > .045 && mira.taper > hana.taper + .01,
    'The singlet should curve back to the ribs more closely than the hoodie');
  assert.ok(tomas.shoulders / tomas.waist > 1.1 * base.shoulders / base.waist);
  assert.ok(tomas.depth > base.depth * 1.05);
});

test('both singlet straps share a continuous skinned seam from front to back', async () => {
  for (const id of ['mira']) {
    const { scene } = await loadWalkerRig({ path: runnerManifest(id).files.runtimeModel, withMesh: true });
    scene.updateMatrixWorld(true);
    const mesh = scene.getObjectByName('studio-runner');
    const { uv, skinIndex, skinWeight } = mesh.geometry.attributes;
    // The upper edge of each fabric panel lies on atlas row 16. The
    // separate UVs must describe the same curve, even when the arm moves.
    const seams = [[], []];
    for (let i = 0; i < uv.count; ++i) {
      if (Math.abs(uv.getY(i) * 2048 - 16) > .02 || uv.getX(i) * 2048 > 1296) continue;
      const point = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
      seams[point.x < 0 ? 0 : 1].push({ point, back: uv.getX(i) * 2048 > 656, i });
    }
    for (const seam of seams) {
      const front = seam.filter(p => !p.back).sort((a, b) => a.point.x - b.point.x);
      const back = seam.filter(p => p.back).sort((a, b) => a.point.x - b.point.x);
      assert.ok(front.length > 1 && front.length === back.length, id);
      assert.ok(front.at(-1).point.x - front[0].point.x > .04, id + ' has a full-width strap');
      for (const [k, { point, i }] of front.entries()) {
        assert.ok(point.y > 1.48 && point.distanceTo(back[k].point) < 1e-6, id + ' meets over the shoulder');
        for (const attribute of [skinIndex, skinWeight]) {
          for (let j = 0; j < 4; ++j) {
            assert.equal(attribute.getComponent(i, j), attribute.getComponent(back[k].i, j), id);
          }
        }
      }
    }
  }
});

test('live switches preserve pose and seat rigs and refit the player and ghost contacts', async () => {
  const load = id => loadWalkerRig({ path: runnerManifest(id).files.runtimeModel, withMesh: true });
  const { scene, animations } = await load('breakwater');
  const { animations: walking } = await loadWalkerRig({ path: 'public/characters/walk.glb' });
  const roots = createWalkerModels(scene, 3);
  const [player, seat, ghost] = roots.map(root => root.getObjectByName('studio-runner'));
  const transparent = ghost.material = ghost.material.clone();
  const actor = createWalkerPose(scene, animations, walking);
  const sole = studioSoleSampler(scene);
  const state = createWalker(1.2);
  const head = scene.getObjectByName('head');
  for (const { id } of [...runners.slice(1), runners[0]]) {
    for (let i = 0; i < 30; i++) {
      stepWalker(state, 0, 1, STEP, 'jog');
      actor.pose(state, STEP);
    }
    const before = head.getWorldPosition(new Vector3());
    const next = await load(id);
    const skin = next.scene.getObjectByName('studio-runner');
    const last = contactSamples(player);
    replaceRunnerSkin(roots, next.scene);
    assert.ok(before.equals(head.getWorldPosition(new Vector3())));
    assert.equal(ghost.material, transparent);
    assert.equal(seat.material, skin.material);
    assert.equal(player.material, skin.material);
    for (const mesh of [player, seat, ghost]) assert.equal(mesh.geometry, skin.geometry);
    assert.notEqual(contactSamples(player), last);
    assert.equal(contactSamples(player), contactSamples(ghost));
    const { hull, shoes, soles } = contactSamples(player);
    assert.ok(hull.length && shoes.every(side => side.length) && soles.L.length && soles.R.length);
    assert.ok(Math.abs(sole()) < .08, id + ' refits both feet in the incoming bind pose');
  }
});

for (const runner of runners) describe(runner.name, () => {
  const path = 'public/characters/' + runner.id + '.glb';
  const manifest = runnerManifest(runner.id);

  test('the playable runner ships one finite, normalized skin and the recorded parkour actions', async () => {
    assert.equal(path, manifest.files.runtimeModel);
    const { scene, source, animations } = await loadWalkerRig({ path, withMesh: true });
    const mesh = scene.getObjectByName('studio-runner');
    assert.ok(mesh instanceof SkinnedMesh);
    const { geometry, skeleton } = mesh;
    const { skinWeight, skinIndex, position } = geometry.attributes;
    const budget = manifest.budget;
    assert.equal(source.materials[0].name, runner.name);
    assert.equal((await readFile(path)).length, manifest.measured.runtimeBytes);
    assert.equal(geometry.index.count / 3, manifest.measured.triangles);
    assert.equal(position.count, manifest.measured.vertices);
    assert.ok(manifest.measured.runtimeBytes <= budget.runtimeBytes);
    assert.ok(geometry.index.count / 3 <= budget.runtimeTriangles);
    assert.equal(source.meshes.length, 1);
    assert.equal(source.meshes[0].primitives.length, 1);
    assert.equal(source.skins.length, 1);
    assert.ok(source.materials.length <= budget.materials);
    assert.ok(source.images.length <= budget.textures);
    assert.equal(skeleton.bones.length, budget.bones);
    for (const { name } of manifest.rig.sockets) assert.ok(skeleton.getBoneByName(name), name);
    for (const attr of Object.values(geometry.attributes)) {
      assert.equal(attr.count, position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.equal(skinWeight.itemSize, 4);
    for (let i = 0; i < position.count; ++i) {
      let sum = 0;
      for (let j = 0; j < 4; ++j) {
        sum += skinWeight.getComponent(i, j);
        assert.ok(skinIndex.getComponent(i, j) < skeleton.bones.length);
      }
      assert.ok(Math.abs(1 - sum) < 1e-6);
    }
    const card = await readFile(manifest.files.catalogPng);
    assert.equal(card.toString('ascii', 1, 4), 'PNG');
    assert.equal(card.readUInt32BE(16), 900);
    assert.equal(card.readUInt32BE(20), 1080);
    assert.equal(card[25], 6, 'RGBA preview');
    const preview = await readFile('public/characters/cards/' + runner.id + '.webp');
    assert.equal(preview.toString('ascii', 8, 12), 'WEBP');
    assert.ok(preview.length < card.length, 'The picker should use the smaller preview');
    const roles = new Set();
    for (const action of manifest.actions) {
      const clips = action.file === path ? animations : (await loadWalkerRig({ path: action.file })).animations;
      const clip = clips.find((c) => c.name === action.clip);
      assert.ok(clip && Math.abs(clip.duration - action.durationSeconds) < 0.00001, action.id);
      assert.ok(!roles.has(action.role));
      roles.add(action.role);
    }
    for (const role of ['idle', 'walk', 'jog', 'run', 'jump', 'leap', 'backpedal', 'strafe-left', 'strafe-right']) {
      assert.ok(roles.has(role), role);
    }
  });

  test('the leg folds at the hip joint, not partway down the thigh', async () => {
    const { scene } = await loadWalkerRig({ path, withMesh: true });
    scene.updateMatrixWorld(true);
    const mesh = scene.getObjectByName('studio-runner'), { skinIndex, skinWeight } = mesh.geometry.attributes;
    const names = mesh.skeleton.bones.map(bone => bone.name), hip = scene.getObjectByName('thigh_L').getWorldPosition(new Vector3());
    const p = new Vector3(), sides = { front: [], outside: [] };
    for (let i = 0; i < skinIndex.count; i++) {
      let thigh = 0, body = 0;
      for (let k = 0; k < 4; k++) {
        const weight = skinWeight.getComponent(i, k), name = names[skinIndex.getComponent(i, k)];
        if (name === 'thigh_L') thigh += weight;
        else if (/^(hips|spine)/.test(name)) body += weight;
      }
      if (thigh + body < .98 || !thigh || !body) continue;
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).sub(hip);
      const reach = Math.hypot(p.x, p.z);
      if (reach < .05) continue;
      if (p.z / reach > .95) sides.front.push([p.y, thigh]);
      else if (p.x / reach > .95) sides.outside.push([p.y, thigh]);
    }
    for (const [side, points] of Object.entries(sides)) {
      // The height where thigh and body share the cloth evenly.
      const near = points.filter(([, thigh]) => Math.abs(thigh - .5) < .2);
      assert.ok(near.length, `${runner.name} has no ${side} fold`);
      const middle = near.reduce((sum, [y]) => sum + y, 0) / near.length;
      assert.ok(Math.abs(middle) < .03, `${runner.name} folds ${(middle * 1000).toFixed(0)} mm from the hip joint at the ${side}`);
    }
  });

  // A mascot's arms come out of openings in a stiff suit.
  if (!runner.theme) test('a raised arm spreads its pull over the armpit instead of hanging a bag', async () => {
    const { scene } = await loadWalkerRig({ path, withMesh: true });
    scene.updateMatrixWorld(true);
    const mesh = scene.getObjectByName('studio-runner'), { index, attributes: { skinIndex, skinWeight } } = mesh.geometry;
    const arm = scene.getObjectByName('upperarm_L'), top = arm.getWorldPosition(new Vector3());
    const moved = mesh.skeleton.bones.map(bone => /^(hips|spine|spine1|chest|shoulder_L|upperarm_L)$/.test(bone.name));
    const at = i => mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
    // The cloth from the armpit down the ribs and along the sleeve.
    const rest = Array.from({ length: skinIndex.count }, (_, i) => {
      const point = at(i), below = top.y - point.y;
      if (point.x < .06 || below < .04 || below > .24) return null;
      for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) && !moved[skinIndex.getComponent(i, k)]) return null;
      return point;
    });
    const parent = arm.parent.getWorldQuaternion(new Quaternion());
    const raise = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 2.2);
    arm.quaternion.premultiply(parent.clone().invert().multiply(raise).multiply(parent));
    scene.updateMatrixWorld(true);
    mesh.skeleton.update();
    let edges = 0, worst = 0;
    for (let i = 0; i < index.count; i++) {
      const a = index.getX(i), b = index.getX(i % 3 === 2 ? i - 2 : i + 1);
      if (!rest[a] || !rest[b]) continue;
      const length = rest[a].distanceTo(rest[b]);
      if (length < .004) continue;
      edges++;
      worst = Math.max(worst, at(a).distanceTo(at(b)) / length);
    }
    assert.ok(edges > 100, `${runner.name} has no cloth under the arm`);
    assert.ok(worst < 6, `${runner.name} stretches the cloth under a raised arm ${worst.toFixed(1)} times`);
  });

  test('hair stays inside the collider and the lower back stays covered while sinking into a crouch and walking low', async () => {
    const { scene, animations } = await loadWalkerRig({ path, withMesh: true });
    const walk = await loadWalkerRig({ path: 'public/characters/walk.glb' });
    const mesh = scene.getObjectByName('studio-runner');
    const hips = mesh.skeleton.getBoneByName('hips');
    scene.updateMatrixWorld(true);
    const bind = hips.matrixWorld.clone();
    // Only the rear fabric can close the seam. A ray hitting an arm or the
    // far side of the body would hide a missing section of the waistband.
    const vertices = new Map(), crown = [], point = new Vector3();
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const p = mesh.getVertexPosition(i, new Vector3());
      if (p.y > 1.55) crown.push(i);
      if (p.y > .72 && p.y < 1.12 && p.z < 0 && Math.abs(p.x) < .21) vertices.set(i, p);
    }
    const indices = mesh.geometry.index.array;
    const faces = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = vertices.get(indices[i]), b = vertices.get(indices[i + 1]), c = vertices.get(indices[i + 2]);
      if (a && b && c) faces.push([a, b, c]);
    }
    const actor = createWalkerPose(scene, animations, walk.animations);
    const state = createWalker(0);
    const ray = new Ray(new Vector3(), new Vector3(0, 0, 1)), hit = new Vector3();
    for (let frame = 0; frame < 120; frame++) {
      stepWalker(state, 0, frame < 40 ? 0 : 1, STEP, 'walk', false, 0, frame < 94);
      actor.pose(state, STEP);
      scene.updateMatrixWorld(true);
      let top = -Infinity;
      for (const id of crown) top = Math.max(top, mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld).y);
      assert.ok(top <= bodyHeight(state.crouch), 'Hair clears the beam throughout the crouch');
      if (state.crouch === 1) assert.ok(top < 1.28, runner.name + ' clears the low walking target');
      if (frame % 6) continue;
      const toBind = bind.clone().multiply(hips.matrixWorld.clone().invert()).multiply(mesh.matrixWorld);
      for (const [id, p] of vertices) mesh.getVertexPosition(id, p).applyMatrix4(toBind);
      for (let x = -105; x <= 105; x += 35) for (let y = 865; y <= 955; y += 10) {
        ray.origin.set(x / 1000, y / 1000, -.3);
        assert.ok(faces.some(([a, b, c]) => ray.intersectTriangle(a, b, c, true, hit) && hit.z < -.04),
          `Uncovered lower back at (${x}, ${y}) mm on frame ${frame}`);
      }
    }
  });

  test('a full blink closes both eyes, leaves the body fixed and reopens on the pose clock', async () => {
    const { scene, animations } = await loadWalkerRig({ path, withMesh: true });
    const mesh = scene.getObjectByName('studio-runner');
    const channel = mesh.morphTargetDictionary.blink;
    const influence = mesh.morphTargetInfluences;
    const point = new Vector3();
    const delta = mesh.geometry.morphAttributes.position[channel];
    assert.ok(delta.array.every(Number.isFinite));
    scene.updateMatrixWorld(true);
    influence[channel] = 1;
    // The baked iris tile identifies the visible cornea, including Rewind's display.
    // Every moving column must close onto one curve shared with both lid edges.
    const columns = new Map();
    const { uv } = mesh.geometry.attributes;
    let left = 0,
      right = 0;
    for (let i = 0; i < delta.count; ++i) {
      mesh.getVertexPosition(i, point);
      assert.ok(Number.isFinite(point.lengthSq()));
      const travel = Math.abs(delta.getY(i));
      // Movement tapers to a fraction of a millimetre at the corners.
      if (travel < (runner.theme ? 0.000001 : 0.001)) continue;
      // Mascot lenses span several times the width and height of human eyes.
      if (runner.theme) {
        const key = point.x.toFixed(5);
        if (!columns.has(key)) columns.set(key, { eye: [], top: [], bottom: [] });
        const column = columns.get(key);
        const u = uv.getX(i) * 2048, v = uv.getY(i) * 2048;
        const lens = u >= 1359 && u <= 1961 && v >= 1541 && v <= 1883;
        const row = lens ? column.eye : delta.getY(i) < 0 ? column.top : column.bottom;
        row.push(point.clone());
        assert.ok(travel < .065 && point.y > 1.53 && point.y < 1.74 && point.z > .035);
        assert.equal(mesh.geometry.attributes.skinIndex.getX(i), mesh.skeleton.bones.indexOf(mesh.skeleton.getBoneByName('head')));
        assert.equal(mesh.geometry.attributes.skinWeight.getX(i), 1);
      } else {
        assert.ok(travel < 0.014 && point.y > 1.62 && point.y < 1.71 && point.z > 0.044);
      }
      if (point.x > 0) left++;
      else right++;
    }
    assert.ok(left > 100 && right > 100);
    if (runner.theme) {
      let matched = 0;
      for (const { eye, top, bottom } of columns.values()) {
        if (!eye.length) continue;
        const meets = p => p.distanceTo(eye[0]) < .00001;
        assert.ok(eye.every(meets), 'The iris is still visible at full blink');
        assert.ok(top.some(meets) && bottom.some(meets), 'A lid separates from the closed eye');
        matched++;
      }
      assert.ok(matched >= 30, 'Expected samples across both eyes');
    }
    influence[channel] = 0;
    const walk = await loadWalkerRig({ path: 'public/characters/walk.glb' });
    const actor = createWalkerPose(scene, animations, walk.animations);
    const state = createWalker();
    let closed = 0;
    for (let i = 0; i < 180; i++) {
      actor.pose(state, STEP);
      if (influence[channel] > 0.85) closed++;
    }
    assert.ok(closed > 0 && closed < 9);
    assert.equal(influence[channel], 0);
  });
});

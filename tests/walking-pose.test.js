import { runnerFile } from '../src/walking/runner.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AnimationClip, AnimationMixer, Euler, Matrix4, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalkerPose } from '../src/walking/pose.js';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

async function loadCapture() {
  const bytes = await readFile(new URL('../public/characters/walking-07-01.glb', import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
}

test('the shipped walk bends through the spine and articulates both wrists and fingers', async () => {
  const gltf = await loadCapture();
  const clip = AnimationClip.findByName(gltf.animations, 'captured-walk');
  const mixer = new AnimationMixer(gltf.scene);
  mixer.clipAction(clip).play();
  const local = (joint) => gltf.scene.getObjectByName(joint).quaternion;
  const differences = new Map();
  const low = [Infinity, Infinity], high = [-Infinity, -Infinity];
  const first = new Map();
  for (let i = 0; i < 64; i++) {
    mixer.setTime(clip.duration * i / 64);
    // The animation-only GLB stores local rotations. Compose the three links
    // between pelvis and rib cage to measure bend independently of body travel.
    const ribs = local('spine').clone().multiply(local('spine1')).multiply(local('chest'));
    const {x: pitch, y: twist} = new Euler().setFromQuaternion(ribs, 'YXZ');
    for (const [index, value] of [pitch, twist].entries()) {
      low[index] = Math.min(low[index], value);
      high[index] = Math.max(high[index], value);
    }
    for (const name of ['hand_L','hand_R','ring_02_L','ring_02_R']) {
      if (i === 0) first.set(name, local(name).clone());
      const change = first.get(name).angleTo(local(name));
      differences.set(name, Math.max(differences.get(name) ?? 0, change));
    }
  }
  const rad = Math.PI / 180;
  assert.ok(high[0] - low[0] > 4 * rad, 'Ribs flex as weight lands');
  assert.ok(high[1] - low[1] > 23 * rad, 'Shoulder and hip rotation separate across the stride');
  for (const [name, angle] of differences) {
    assert.ok(angle > (name.startsWith('hand') ? 8 : 3) * rad, name + ' should articulate relative to its parent');
  }
});

test('the jaw follows head rotation without being dragged by the shoulders', async () => {
  const { scene } = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  scene.updateMatrixWorld(true);
  const mesh = scene.getObjectByName('casual-walker');
  const head = scene.getObjectByName('head');
  const chin = [];
  for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
    const world = mesh.getVertexPosition(id, new Vector3());
    if (Math.abs(world.x) < 0.02 && world.y > 1.565 && world.y < 1.58 && world.z > 0.08) {
      chin.push({ id, world, local: head.worldToLocal(world.clone()) });
    }
  }
  assert.ok(chin.length > 5, 'Sample the skin across the underside of the chin');
  scene.getObjectByName('shoulder_L').rotation.z += 0.22;
  scene.getObjectByName('shoulder_R').rotation.z -= 0.18;
  scene.updateMatrixWorld(true);
  for (const p of chin) assert.ok(mesh.getVertexPosition(p.id, new Vector3()).distanceTo(p.world) < 0.001);
  head.rotateY(0.4);
  scene.updateMatrixWorld(true);
  for (const p of chin) {
    const moved = mesh.getVertexPosition(p.id, new Vector3());
    assert.ok(head.worldToLocal(moved).distanceTo(p.local) < 0.002);
  }
});

test('the inner thigh panels stay on their own legs through the captured stride', async () => {
  const { scene } = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  scene.updateMatrixWorld(true);
  const mesh = scene.getObjectByName('casual-walker');
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const point = new Vector3();
  const thighs = ['L', 'R'].map((name, index) => {
    const bone = scene.getObjectByName('thigh_' + name);
    const joint = mesh.skeleton.bones.findIndex(b => b === bone);
    const side = index === 0 ? 1 : -1;
    const panel = [];
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, point);
      if (point.y < 0.62 || point.y > 0.709 || side * point.x > 0.055) continue;
      for (let k = 0; k < 4; k++) {
        if (skinIndex.getComponent(i,k) === joint && skinWeight.getComponent(i,k) > 0.5) panel.push(i);
      }
    }
    assert.ok(panel.length > 25, 'Sample the medial fabric of thigh ' + name);
    return { panel, bone, bind: bone.matrixWorld.clone(), side };
  });

  const motion = await loadCapture();
  const clip = AnimationClip.findByName(motion.animations, 'captured-walk');
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const toBind = new Matrix4();
  for (let frame = 0; frame < 32; frame++) {
    mixer.setTime(clip.duration * frame / 32);
    scene.updateMatrixWorld(true);
    for (const { panel, bone, bind, side } of thighs) {
      // Remove this thigh's rigid motion before measuring distance to the
      // bind centerline. Natural leg swing can cross the world centerline.
      toBind.copy(bone.matrixWorld).invert().premultiply(bind);
      for (const i of panel) {
        mesh.getVertexPosition(i, point).applyMatrix4(toBind);
        assert.ok(side * point.x > 0.003, `Inseam crossed its clearance at vertex ${i}, frame ${frame}`);
      }
    }
  }
});

test('the shoes and cuffs clear each other on the planted walk, turns and reversal', async () => {
  const { scene, animations } = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const capture = await loadCapture();
  const mesh = scene.getObjectByName('casual-walker');
  const point = new Vector3();
  const lowerLegs = [];
  scene.updateMatrixWorld(true);
  for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
    mesh.getVertexPosition(id, point);
    if (point.y < 0.40) lowerLegs.push({ id, left: point.x > 0, cuffOrShoe: point.y < 0.22 });
  }
  assert.ok(lowerLegs.length > 500, 'Sample the fitted mesh down to both soles');
  const actor = createWalkerPose(scene, animations, capture.animations);
  const walker = createWalker();
  walker.yaw = 0;
  const toModel = new Matrix4();
  for (const [dx, dz] of [[0,1], [1,0], [0,1], [0,-1], [0,0]]) {
    for (let frame = 0; frame < 120; frame++) {
      stepWalker(walker, dx, dz, STEP);
      actor.pose(walker, STEP);
      for (const foot of actor.feet) {
        if (!foot.planted || foot.influence < 0.97) continue;
        foot.toe.getWorldPosition(point);
        const slip = Math.hypot(point.x - foot.anchor.x, point.z - foot.anchor.z);
        assert.ok(slip < 0.02, `Supporting toe slid ${slip} metres`);
      }
      if (frame % 2) continue;
      scene.updateMatrixWorld(true);
      toModel.copy(scene.matrixWorld).invert().multiply(mesh.matrixWorld);
      const straight = Math.abs(walker.lookYaw) < 0.01 && frame > 65;
      const sections = new Map();
      for (const { id, left, cuffOrShoe } of lowerLegs) {
        if (!straight && !cuffOrShoe) continue;
        mesh.getVertexPosition(id, point).applyMatrix4(toModel);
        const height = Math.floor(point.y / 0.02);
        if (!sections.has(height)) sections.set(height, { left: Infinity, right: -Infinity });
        const slice = sections.get(height);
        if (left) slice.left = Math.min(slice.left, point.x);
        else slice.right = Math.max(slice.right, point.x);
      }
      for (const {left, right} of sections.values()) {
        assert.ok(left - right > 0.003, `Legs overlap at input (${dx}, ${dz}), phase ${walker.phase}`);
      }
    }
  }
});

test('knees bend forward through toe-off, turns and stops', async () => {
  const { scene, animations } = await loadWalkerRig({ path: 'public/characters/' + runnerFile });
  const capture = await loadCapture();
  const actor = createWalkerPose(scene, animations, capture.animations);
  const walker = createWalker();
  walker.phase = 0.04;
  walker.yaw = 0;
  const peakSwing = [0, 0];
  const lastDirection = [0, 0];
  for (const [x, z, frames] of [[0, 1, 150], [1, 0, 45], [-1, 0, 75], [0, 0, 45]]) {
    for (let i = 0; i < frames; i++) {
      stepWalker(walker, x, z, STEP);
      actor.pose(walker, STEP);
      for (const [side, foot] of actor.feet.entries()) {
        const [hip, knee, ankle] = [foot.hip, foot.knee, foot.ankle].map(
          joint => scene.worldToLocal(joint.getWorldPosition(new Vector3()))
        );
        const thigh = knee.clone().sub(hip);
        const axis = ankle.clone().sub(hip).normalize();
        const bend = thigh.clone().addScaledVector(axis, -thigh.dot(axis));
        const flex = thigh.angleTo(ankle.sub(knee)) * 180 / Math.PI;
        const direction = Math.atan2(bend.x, bend.z);
        assert.ok(Math.abs(direction) < Math.PI / 8, 'Knee swung sideways');
        if (i > 0) assert.ok(Math.abs(direction - lastDirection[side]) < 0.12, 'Knee bend direction snapped between frames');
        lastDirection[side] = direction;
        assert.ok(flex > 8, 'Knee locked during contact transfer');
        peakSwing[side] = Math.max(peakSwing[side], flex);
      }
    }
  }
  assert.ok(peakSwing.every(angle => angle > 55), 'Both legs still fold through swing');
});

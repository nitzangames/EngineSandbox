// Bake the comparison NPC from the same studio rig and performance that ship.
import { readFile, writeFile } from 'node:fs/promises';
import { createHumanoid, retargetClip } from 'anima3d';
import { AnimationClip, AnimationMixer, Bone, Quaternion, Vector3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { studioSoleSampler } from '../src/walking/shoes.js';
import { footRig, placeFoot } from '../src/walking/pose.js';
import { JUMP_TAKES } from '../src/walking/jump.js';
import { jogClearance } from '../src/walking/controller.js';
import { loadWalkerRig } from './walker-glb.mjs';

const source = await loadWalkerRig({ path: 'public/characters/studio-walker.glb', withMesh: true });
const sourceSoles = { Left: studioSoleSampler(source.scene, 'L'), Right: studioSoleSampler(source.scene, 'R') };
async function loadMotion(file, name) {
  const bytes = await readFile('public/characters/' + file);
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  return AnimationClip.findByName(gltf.animations, name);
}
const [capturedWalk, capturedJog, capturedRun, capturedJump, capturedLeap] = await Promise.all([
  loadMotion('walking-07-01.glb', 'captured-walk'), loadMotion('jogging-35-17.glb', 'captured-jog'),
  loadMotion('running-16-46.glb', 'captured-run'), loadMotion('jump-16-03.glb', 'captured-jump'),
  loadMotion('leap-127-25.glb', 'captured-leap')
]);
const directional = await Promise.all(['strafe-left', 'strafe-right', 'backpedal']
  .map(name => loadMotion(name + '.glb', 'captured-' + name)));
const rig = createHumanoid({
  seed: 7, height: 1.78, build: 1, bodyType: 'masculine', accessories: 'none',
  outfit: { top: 'shirt', bottom: 'pants', sleeves: 'long', collar: false, belt: false },
  hair: { style: 'side-part', color: 0x372b27 },
  colors: { skin: 0xbe886c, top: 0x618174, bottom: 0x343e50, boots: 0x493e38 }
});
const boneMap = { hips: 'Hips', spine: 'Spine', chest: 'Chest', neck: 'Neck', head: 'Head' };
const limbs = { shoulder: 'Shoulder', upperarm: 'Arm', forearm: 'ForeArm', hand: 'Hand',
  thigh: 'UpLeg', calf: 'Leg', foot: 'Foot' };
const options = { boneMap, fps: 60 };
for (const [side, prefix] of [['L', 'Left'], ['R', 'Right']]) {
  for (const [joint, name] of Object.entries(limbs)) boneMap[joint + '_' + side] = prefix + name;

  // The studio arms bind in an A-pose. Measure their rotation deltas from
  // the target T-pose so the hands hang by the thighs at mid-stance.
  const horizontal = new Vector3(side === 'L' ? 1 : -1, 0, 0);
  for (const [parent, child] of [['upperarm', 'forearm'], ['forearm', 'hand']]) {
    const joint = source.scene.getObjectByName(parent + '_' + side);
    const end = source.scene.getObjectByName(child + '_' + side);
    const direction = end.getWorldPosition(new Vector3()).sub(joint.getWorldPosition(new Vector3())).normalize();
    const desired = new Quaternion().setFromUnitVectors(direction, horizontal).multiply(joint.getWorldQuaternion(new Quaternion()));
    joint.quaternion.copy(joint.parent.getWorldQuaternion(new Quaternion()).invert().multiply(desired));
  }
}

const idle = retargetClip(rig, source.scene, AnimationClip.findByName(source.animations, 'idle'), options);
const walk = retargetClip(rig, source.scene, capturedWalk, options);
const jog = retargetClip(rig, source.scene, capturedJog, options);
const run = retargetClip(rig, source.scene, capturedRun, options);
const steps = directional.map(clip => {
  const step = retargetClip(rig, source.scene, clip, { ...options, inPlace: false });
  step.name = clip.name;
  return step;
});
const jump = retargetClip(rig, source.scene, capturedJump, options);
const leap = retargetClip(rig, source.scene, capturedLeap, options);
jump.name = 'captured-jump';
leap.name = 'captured-leap';
run.name = 'captured-run';
jog.name = 'captured-jog';
idle.name = 'idle';
walk.name = 'captured-walk';

// Read the rigid boot vertices from the generated mesh. Each retargeted body
// needs its own ground height as the supporting shoe rolls heel to toe.
const boots = [];
const { position, skinIndex } = rig.mesh.geometry.attributes;
for (const side of ['Left', 'Right']) {
  const foot = rig.bones[side + 'Foot'];
  const index = rig.skeleton.bones.indexOf(foot);
  const vertices = [];
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) === index) vertices.push(foot.worldToLocal(new Vector3().fromBufferAttribute(position, i)));
  }
  const minY = Math.min(...vertices.map(v => v.y));
  const sole = vertices.filter(v => v.y <= minY + 0.00001);

  const xs = sole.map(v => v.x), zs = sole.map(v => v.z);
  foot.userData.sole = { y: minY, left: Math.min(...xs), right: Math.max(...xs), heel: Math.min(...zs), toe: Math.max(...zs) };
  const toe = new Bone();
  toe.name = side + 'Toe';
  toe.position.set(0, minY, foot.userData.sole.toe);
  foot.add(toe);
  const chain = footRig(rig.object, ['UpLeg', 'Leg', 'Foot', 'Toe'].map(joint => side + joint));
  boots.push({ foot, sole, chain, sourceHeight: sourceSoles[side] });
}
const point = new Vector3();
for (const clip of [idle, walk, jog, jump, leap, ...steps]) {
  const mixer = new AnimationMixer(rig.object);
  const action = mixer.clipAction(clip).play();
  const hips = clip.tracks.find(track => track.name === 'Hips.position');
  // Collect first so the mixer always samples the unmodified clip.
  const lifts = Array.from(hips.times, time => {
    action.time = time;
    mixer.update(0);
    rig.object.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const { foot, sole } of boots) {
      for (const vertex of sole) lowest = Math.min(lowest, point.copy(vertex).applyMatrix4(foot.matrixWorld).y);
    }
    const phase = time / clip.duration;
    const clearance = clip === jog ? jogClearance(phase) : 0;
    return clearance - lowest;
  });
  mixer.stopAllAction();
  if (clip === jump || clip === leap) {
    const timing = clip === jump ? JUMP_TAKES.jump : JUMP_TAKES.leap;
    const sampleRate = (lifts.length - 1) / clip.duration;
    const start = Math.round((timing.launch - timing.first) / 120 * sampleRate);
    const end = Math.round((timing.land - timing.first) / 120 * sampleRate);
    for (let i = start + 1; i < end; i++) {
      lifts[i] = lifts[start] + (lifts[end] - lifts[start]) * (i - start) / (end - start);
    }
  }
  lifts.forEach((lift, i) => { hips.values[i * 3 + 1] += lift; });
}

// Fit the retargeted run against these rigid boots, retaining the source
// pelvis trajectory. Sample an immutable clip while writing the fitted tracks.
const sourceMixer = new AnimationMixer(source.scene);
const sourceAction = sourceMixer.clipAction(capturedRun).play();
const runMixer = new AnimationMixer(rig.object);
const runAction = runMixer.clipAction(run.clone()).play();
const legTracks = new Map(run.tracks.map(track => [track.name, track]));
const hipTrack = legTracks.get('Hips.position');
const joints = boots.flatMap(({ chain }) => [chain.hip, chain.knee, chain.ankle]);
const sampledRotations = joints.map(joint => joint.quaternion.clone());
// Leave knee flexion in reserve for the shorter legs at full reach.
const pelvisDrop = 0.018;
for (const [i, time] of hipTrack.times.entries()) {
  sourceAction.time = time;
  sourceMixer.update(0);
  runAction.time = time;
  runMixer.update(0);
  joints.forEach((joint, j) => sampledRotations[j].copy(joint.quaternion));
  for (const { foot, sole, chain, sourceHeight } of boots) {
    foot.updateWorldMatrix(true, false);
    const height = Math.min(...sole.map(v => point.copy(v).applyMatrix4(foot.matrixWorld).y));
    foot.getWorldPosition(chain.target);
    chain.target.y += sourceHeight() - height;
  }
  rig.bones.Hips.position.y -= pelvisDrop;
  hipTrack.values[i * 3 + 1] = rig.bones.Hips.position.y;
  for (const { chain } of boots) placeFoot(chain);
  joints.forEach((joint, j) => {
    joint.quaternion.toArray(legTracks.get(joint.name + '.quaternion').values, i * 4);
    joint.quaternion.copy(sampledRotations[j]);
  });
  rig.bones.Hips.position.y += pelvisDrop;
}
sourceMixer.stopAllAction();
runMixer.stopAllAction();

// The binary GLTFExporter path only needs the asynchronous ArrayBuffer reader.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const data = await new GLTFExporter().parseAsync(rig.object, { binary: true, animations: [idle, walk, jog, run, jump, leap, ...steps], trs: true });
await writeFile('public/characters/anima-walker.glb', Buffer.from(data));

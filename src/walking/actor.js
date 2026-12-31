import { MeshStandardMaterial } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mannequin } from '../art/mannequin.js';
import { finishRunner } from './runnerMaterial.js';
import { runners } from './runner.js';
import { createDummyPose, createWalkerPose } from './pose.js';
import { contactSamples } from './shoes.js';
import { addSleeves } from './sleeve.js';

export async function loadWalker(runner) {
  return (await loadWalkerCast(1, { runner }))[0];
}

function disposeSkin({ geometry, material }) {
  geometry.dispose();
  for (const texture of [material.map, material.normalMap, material.roughnessMap]) texture?.dispose();
  material.dispose();
}

// Keep the live mixer, bones, attachments and IK state. The player, seat rigs
// and ghost share geometry, but the ghost keeps its own translucent material.
export function replaceRunnerSkin(roots, source, retainOld = false) {
  const skins = roots.map(root => root.getObjectByName('studio-runner'));
  const skin = source.getObjectByName('studio-runner');
  const { geometry, material, skeleton } = skins[0];
  if (skin?.morphTargetDictionary?.blink !== skins[0].morphTargetDictionary?.blink ||
      skin.skeleton.bones.length !== skeleton.bones.length ||
      skeleton.bones.some((bone, i) => skin.skeleton.bones[i].name !== bone.name ||
        !skin.skeleton.boneInverses[i].equals(skeleton.boneInverses[i]))) {
    throw new Error('Incompatible runner rig');
  }
  source.updateMatrixWorld(true);
  contactSamples(skin);
  for (const target of skins) {
    target.geometry = skin.geometry;
    if (target.material === material) target.material = skin.material;
    target.boundingBox = target.boundingSphere = null;
  }
  if (!retainOld) disposeSkin({ geometry, material });
}

export function runnerSwitcher(roots, hasTraffic = false) {
  // Ambient drivers still wear the initial shared material after a swap.
  let retainOld = hasTraffic;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return async (runner, signal) => {
    const { scene } = await loader.loadAsync(import.meta.env.BASE_URL + 'characters/' + runner.id + '.glb');
    if (signal.aborted) return disposeSkin(scene.getObjectByName('studio-runner'));
    finishRunner(scene);
    addSleeves(scene);
    replaceRunnerSkin(roots, scene, retainOld);
    retainOld = false;
  };
}

// Clone before posing so each actor starts with an independent rest skeleton.
// The replay ghost shares the runner's mesh. Only NPCs use the practice skin.
export function createWalkerModels(player, count, { mannequinNPCs = false } = {}) {
  player.getObjectByName('studio-runner').castShadow = true;
  const models = [player];
  if (count > 1) {
    const extra = clone(player);
    if (mannequinNPCs) mannequin(extra);
    models.push(extra);
    while (models.length < count) models.push(clone(extra));
  }
  return models;
}

export async function loadWalkerCast(count, { runner = runners[0], mannequinNPCs = false, outfits } = {}) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const assetPath = import.meta.env.BASE_URL + 'characters/';
  const [skins, gltf, ...motions] = await Promise.all([
    outfits && Promise.all(outfits.map(id=>loader.loadAsync(assetPath + id + '.glb'))),
    loader.loadAsync(assetPath + runner.id + '.glb'),
    loader.loadAsync(assetPath + 'walk.glb'),
    loader.loadAsync(assetPath + 'jog.glb'),
    loader.loadAsync(assetPath + 'run.glb'), loader.loadAsync(assetPath + 'jump.glb'),
    loader.loadAsync(assetPath + 'leap.glb'), loader.loadAsync(assetPath + 'strafe-left.glb'),
    loader.loadAsync(assetPath + 'strafe-right.glb'), loader.loadAsync(assetPath + 'backpedal.glb')
  ]);
  finishRunner(gltf.scene);
  addSleeves(gltf.scene);
  const models = skins ? [gltf.scene] : createWalkerModels(gltf.scene, count, { mannequinNPCs });
  if(skins){
    for(const npc of skins) {
      finishRunner(npc.scene);
      addSleeves(npc.scene);
      models.push(npc.scene);
    }
    for(const model of models)model.getObjectByName('studio-runner').castShadow=true;
  }
  const clips = motions.flatMap(asset => asset.animations);
  return models.map(root => createWalkerPose(root, gltf.animations, clips));
}

export async function loadPracticeDummy() {
  const gltf = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'characters/practice-dummy.glb');
  const body = gltf.scene.getObjectByName('humanoid');
  body.material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  body.castShadow = true;
  return createDummyPose(gltf.scene, gltf.animations);
}

// Offline turntable only. Drive the same controller, mesh, and contact solver as gameplay.
import * as THREE from 'three';
import { loadWalker } from '../../src/walking/actor.js';
import { createWalker, stepWalker, STEP } from '../../src/walking/controller.js';

export async function createPreview(runner) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(900, 1080);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const actor = await loadWalker(runner);
  const camera = new THREE.PerspectiveCamera(26, 900 / 1080, 0.02, 90);
  const scene = new THREE.Scene();
  const bg = 0xb4c6ce;
  const haze = new THREE.FogExp2(bg, 0.059);
  const sun = new THREE.DirectionalLight(0xffefd9, 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00016;
  Object.assign(sun.shadow.camera, { left: -2.8, right: 2.8, bottom: -2.8, top: 2.8, near: 0.1, far: 16 });
  sun.shadow.camera.updateProjectionMatrix();
  const rim = new THREE.DirectionalLight(0xdbecff, 3.5);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshStandardMaterial({ color: 0x8e9da7 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const grid = new THREE.GridHelper(80, 160, 0x687885, 0x687885);
  grid.position.y = 0.002;
  grid.material.transparent = true;
  grid.material.opacity = 0.18;
  scene.add(
    ground,
    grid,
    sun,
    sun.target,
    rim,
    rim.target,
    new THREE.HemisphereLight(0xfffaff, 0xd5d7e1, 1.65),
    actor.model
  );
  const state = createWalker(0);
  let tick = 0;
  const aim = new THREE.Vector3();
  const color = new THREE.Color(bg);
  const mesh = actor.model.getObjectByName('studio-runner');
  return function render(frame, face) {
    const card = frame < 0;
    const t = Math.max(0, frame / 30);
    while (tick <= Math.max(0, frame * 2)) {
      const s = tick * STEP;
      const move = s >= 2.55 && s < 10.05;
      const pace = s < 4.3 ? 'walk' : s < 6.5 ? 'jog' : 'run';
      stepWalker(state, 0, move ? 1 : 0, STEP, pace, tick === 501, 0);
      actor.pose(state, STEP);
      tick++;
    }
    const wide = card ? 1 : THREE.MathUtils.smootherstep(t, 0.67, 3.38);
    const angle = face?.angle ?? (card ? -0.55 : -0.64 + 6.55 * THREE.MathUtils.smootherstep(t, -0.9, 12.4));
    const pitch = 0.062 + 0.085 * wide;
    const height = face ? .78 : 0.568 + wide * 1.52 + 0.29 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(t, 7.9, 9.89));
    const distance = (height * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    aim.set(state.x, 1.604 - 0.687 * wide + state.y * 0.72, state.z);
    camera.position
      .set(Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch))
      .multiplyScalar(distance)
      .add(aim);
    camera.lookAt(aim);
    sun.position.set(Math.sin(angle - 0.84) * 4, 5, Math.cos(angle - 0.84) * 4).add(aim);
    rim.position.set(Math.sin(angle + 2.42) * 4, 2.7, Math.cos(angle + 2.42) * 4).add(aim);
    sun.target.position.copy(aim);
    rim.target.position.copy(aim);
    ground.visible = grid.visible = !card;
    scene.background = card ? null : color;
    scene.fog = card ? null : haze;
    if (face) {
      // Keep the contact sheet independent of the idle clock and the turntable.
      const channel = mesh.morphTargetDictionary.blink;
      const previous = mesh.morphTargetInfluences[channel];
      mesh.morphTargetInfluences[channel] = face.blink;
      renderer.render(scene, camera);
      mesh.morphTargetInfluences[channel] = previous;
      return renderer.domElement;
    }
    renderer.render(scene, camera);
    const format = card ? 'image/png' : 'image/jpeg';
    return renderer.domElement.toDataURL(format, 0.953).split(',')[1];
  };
}

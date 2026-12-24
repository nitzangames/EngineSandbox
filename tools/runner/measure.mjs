// Refresh the manifest measurements from the actual compressed assets.
// Height is measured at idle frame zero, before fitting the soles.
import { stat, writeFile } from 'node:fs/promises';
import { AnimationMixer, Box3 } from 'three';
import { runners } from '../../src/walking/runner.js';
import { loadWalkerRig } from '../walker-glb.mjs';

const table = {};
for (const { id } of runners.slice(1)) {
  const path = 'public/characters/' + id + '.glb';
  const { scene, animations } = await loadWalkerRig({ path, withMesh: true });
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(animations.find(a => a.name === 'idle')).play();
  mixer.update(0);
  scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(scene, true);
  const mesh = scene.getObjectByName('casual-walker');
  table[id] = {
    height: Number((box.max.y - box.min.y).toFixed(3)),
    vertices: mesh.geometry.attributes.position.count,
    triangles: mesh.geometry.index.count / 3,
    runtimeBytes: (await stat(path)).size
  };
}
await writeFile(new URL('./measurements.json', import.meta.url), JSON.stringify(table, null, 2) + '\n');

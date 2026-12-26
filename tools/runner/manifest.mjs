// Expand the shared studio contract into one asset manifest per baked runner.
import { readFile } from 'node:fs/promises';
import { runners } from '../../src/walking/runner.js';

const profile = JSON.parse(await readFile(new URL('./character.json', import.meta.url)));
const measurements = JSON.parse(await readFile(new URL('./measurements.json', import.meta.url)));

export function runnerManifest(id) {
  const manifest = structuredClone(profile);
  if (!runners.some(r => r.id === id)) throw new Error('Unknown runner: ' + id);
  const { height, ...counts } = measurements[id];
  manifest.id = id;
  manifest.rig.actorHeightMeters = height;
  Object.assign(manifest.measured, counts);
  const { files, catalog, actions } = manifest;
  files.mainModel = files.runtimeModel = 'public/characters/' + id + '.glb';
  manifest.crowd = {
    model: 'public/characters/crowd/' + id + '.glb', idle: 'public/characters/crowd/idle.glb',
    triangleCaps: [2000, 520, 160], extension: 'MSFT_lod', textures: 0, review: '/crowd/'
  };
  actions.find(a => a.id === 'idle').file = files.runtimeModel;
  catalog.cardImage = files.catalogPng = 'public/characters/cards/' + id + '.png';
  if (id !== profile.id) catalog.inspectorRoute += '&character=' + id;
  if (id !== profile.id) manifest.verification.allActions = false;
  return manifest;
}

if (import.meta.main) console.log(JSON.stringify(runnerManifest(process.argv[2]), null, 2));

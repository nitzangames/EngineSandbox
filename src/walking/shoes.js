import { shoeSupport } from './ground.js';
import { SkinnedMesh, Vector3 } from 'three';

// Indices belong to a particular skin, even when every bone is identical.
// Sample an unposed model once and share the results with its replay clone.
const samples = new WeakMap();
const empty = { hull: [], shoes: [[], []] };
export function contactSamples(mesh) {
  if (!mesh?.isSkinnedMesh) return empty;
  const cached = samples.get(mesh.geometry);
  if (cached) return cached;
  const point = new Vector3();
  const cells = new Map(), occupied = new Set();
  const hull = [], shoes = [[], []];
  const sides = mesh.skeleton.bones.map(({ name }) =>
    ['foot_L','toe_L','LeftFoot','LeftToe'].includes(name) ? 0 :
    ['foot_R','toe_R','RightFoot','RightToe'].includes(name) ? 1 : -1);
  for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
    mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
    const side = sides[mesh.geometry.attributes.skinIndex.getX(id)];
    if (side >= 0) shoes[side].push(id);
    // Roll support can change from palm to shoulder to back to both heels.
    const code = Math.round(point.x * 50) * 65536 + Math.round(point.y * 50) * 256 + Math.round(point.z * 50);
    if (!occupied.has(code)) {
      occupied.add(code);
      hull.push(id);
    }
    if (point.y > 0.08) continue;
    // A rounded block boot needs samples along the toe bevel on stairs.
    const cell = mesh.name === 'humanoid' ? [point.x,point.y,point.z].join('/') : Math.floor(point.x / .022) + ',' + Math.floor(point.z / .022);
    if (point.y < (cells.get(cell)?.height ?? Infinity)) cells.set(cell, { id, height: point.y, left: point.x > 0 });
  }
  const soles = { both: [], L: [], R: [] };
  for (const { id, left } of cells.values()) {
    soles.both.push(id);
    soles[left ? 'L' : 'R'].push(id);
  }
  const result = { hull, shoes, soles };
  samples.set(mesh.geometry, result);
  return result;
}

// Track the rounded heel and the upturned tip during push-off.
export function studioSoleSampler(model, side = 'both') {
  const mesh = model.getObjectByName('studio-runner') ?? model.getObjectByName('humanoid');
  if (!(mesh instanceof SkinnedMesh)) return null;
  model.updateMatrixWorld(true);
  contactSamples(mesh);
  const point = new Vector3();
  return (surfaces, feather = 0, ceiling = Infinity, edge = 0) => {
    model.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const id of contactSamples(mesh).soles[side]) {
      mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
      lowest = Math.min(lowest, point.y - (surfaces ? shoeSupport(point.x, point.z, surfaces, feather, ceiling, edge) : 0));
    }
    return lowest;
  };
}

import { createSlingSampler } from './sling.js';
import { shoeSupport } from './ground.js';
import { SkinnedMesh, Vector3 } from 'three';

// Indices belong to a particular skin, even when every bone is identical.
// Sample an unposed model once and share the results with its replay clone.
const samples = new WeakMap();
const empty = { hull: [], shoes: [[], []], toeRoll: [[], []] };

// A kneeling shoe rolls from the heel onto the upper edge of the toe.
// Keep only the lowest vertices at a range of pitches and slight banks.
// At display time the actual skinned points determine floor clearance.
const rollDirections = [];
for (let n = -2; n <= 9; n++) {
  const angle = n * Math.PI / 12;
  for (const bank of [-.24, 0, .24]) rollDirections.push(new Vector3(bank, Math.cos(angle), -Math.sin(angle)));
}
export function contactSamples(mesh) {
  if (!mesh?.isSkinnedMesh) return empty;
  const cached = samples.get(mesh.geometry);
  if (cached) return cached;
  const point = new Vector3();
  const cells = new Map(), occupied = new Set();
  const sling = createSlingSampler(mesh);
  const hull = [], shoes = [[], []];
  const count = rollDirections.length;
  const depth = new Float64Array(2 * count).fill(Infinity);
  const tips = [new Uint32Array(count), new Uint32Array(count)];
  const sides = mesh.skeleton.bones.map(({ name }) =>
    ['foot_L','toe_L','LeftFoot','LeftToe'].includes(name) ? 0 :
    ['foot_R','toe_R','RightFoot','RightToe'].includes(name) ? 1 : -1);
  for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
    mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
    const bone = mesh.geometry.attributes.skinIndex.getX(id);
    sling.sample(bone, point);
    const side = sides[bone];
    if (side >= 0) {
      shoes[side].push(id);
      for (let i = 0; i < count; i++) {
        const d = point.dot(rollDirections[i]), index = side * count + i;
        if (d < depth[index]) {
          depth[index] = d;
          tips[side][i] = id;
        }
      }
    }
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
  const toeRoll = tips.map((indices,i) => shoes[i].length ? [...new Set(indices)] : []);
  const result = { hull, shoes, soles, toeRoll, sling: sling.finish() };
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
  const sample = (surfaces, feather = 0, ceiling = Infinity, edge = 0) => {
    model.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const id of contactSamples(mesh).soles[side]) {
      mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
      lowest = Math.min(lowest, point.y - (surfaces ? shoeSupport(point.x, point.z, surfaces, feather, ceiling, edge) : 0));
    }
    return lowest;
  };
  // How far along z the shoe has to move to stay out of the face of a tread
  // it has not stepped onto, once raised by `lift`. A point that has nearly
  // risen over the nosing asks for less, so the shoe slides on over it.
  const tips = contactSamples(mesh).toeRoll, toe = side === 'R' ? tips[1] : side === 'L' ? tips[0] : [];
  sample.clearRiser = (surfaces, ankleZ, lift) => {
    model.updateMatrixWorld(true);
    let most = 0;
    const sole = contactSamples(mesh).soles[side], count = sole.length + toe.length;
    for (let n = 0; n < count; n++) {
      mesh.getVertexPosition(n < sole.length ? sole[n] : toe[n - sole.length], point).applyMatrix4(mesh.matrixWorld);
      for (let i = 0; i < surfaces.length; i++) {
        const p = surfaces[i];
        if (p.kind !== 'tread' || Math.abs(point.x - p.x) > p.w / 2 || (ankleZ <= p.front && ankleZ >= p.back)) continue;
        const depth = p.frontY + RISER_CLEAR - point.y - lift;
        if (depth <= 0 || point.z > p.front + RISER_CLEAR || point.z < p.back - RISER_CLEAR) continue;
        const k = Math.min(1, depth / RISER_EASE);
        const move = (ankleZ > p.front ? p.front + RISER_CLEAR - point.z : p.back - RISER_CLEAR - point.z) * k * k * (3 - 2 * k);
        if (Math.abs(move) > Math.abs(most)) most = move;
      }
    }
    return most;
  };
  return sample;
}
const RISER_CLEAR = .014, RISER_EASE = .028;

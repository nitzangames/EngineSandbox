import { Vector3 } from 'three';
import { weapons, MACHINE_GUN, SHOTGUN, LAUNCHER } from './equipmentData.js';

// A slung receiver lies flat against the back, muzzle up. The offsets
// locate the trigger grip relative to the chest, mirrored for a left draw.
export const slingAngle = 2.41, slingScale = .86;
const rifle = { x: -.175, y: -.025, width: .075, rear: -.24, end: .41 };
export const slings = {
  [MACHINE_GUN]: rifle,
  [SHOTGUN]: rifle,
  [LAUNCHER]: { x: -.218, y: .035, width: .116, rear: -.32, end: weapons[LAUNCHER-1].tip-.09 }
};
// Test flat first so an equally good fit keeps the receiver upright.
const tilts = [0, -.10, .10, -.20, .20];
const pitch = tilts.map(angle => ({ angle, cos:Math.cos(angle), sin:Math.sin(angle) }));
const across = -Math.cos(slingAngle), rise = Math.sin(slingAngle);

// Measure the garment under each diagonal in the rest pose. A hood or
// a backpack can stand well clear of the spine. Each item has two depths,
// right shoulder first. The cached lengths include the receiver half-width.
export function createSlingSampler(mesh) {
  const { bones } = mesh.skeleton;
  const chest = bones.find(bone => bone.name === 'chest' || bone.name === 'Chest');
  const center = chest.getWorldPosition(new Vector3());
  const facing = mesh.name === 'humanoid' ? 1 : -1;
  const torso = bones.map(({ name }) => /^(chest|spine|neck|shoulder|head)/i.test(name));
  const depths = new Float32Array(2*(weapons.length+1));
  const angles = new Float32Array(depths.length);
  const clearance = new Float32Array(depths.length * pitch.length);
  function sample(bone, point) {
    const z = facing*(point.z-center.z);
    if (!torso[bone] || z <= 0) return;
    const x = facing*(point.x-center.x), y = point.y-center.y;
    for (let id = MACHINE_GUN; id <= LAUNCHER; ++id) {
      const sling = slings[id], radius = sling.width*slingScale/2;
      for (let hand = 0; hand < 2; ++hand) {
        const dx = (hand ? -x : x) - sling.x;
        const base = (2*id + hand)*pitch.length;
        for (let k = 0; k < pitch.length; ++k) {
          // On the inner face of the tilted receiver, recover the height
          // in its own plane before checking the diagonal footprint.
          const { cos, sin } = pitch[k];
          const dy = (y - radius*sin)/cos - sling.y;
          const along = rise*dx + across*dy;
          const offset = across*dx - rise*dy - weapons[id-1].height*slingScale;
          if (along < sling.rear*slingScale || along > sling.end*slingScale || Math.abs(offset) > radius) continue;
          clearance[base+k] = Math.max(clearance[base+k], (radius + z*cos - y*sin)/cos);
        }
      }
    }
  }
  // Minimize the distance to the upper back while clearing the entire
  // diagonal, including bulky clothing and gear below the shoulders.
  function finish() {
    for (let slot = 0; slot < depths.length; ++slot) {
      let best = Infinity;
      for (let k = 0; k < pitch.length; ++k) {
        const depth = clearance[slot*pitch.length+k];
        const score = depth + .05*Math.tan(pitch[k].angle);
        if (!depth || score >= best) continue;
        best = score;
        depths[slot] = depth;
        angles[slot] = pitch[k].angle;
      }
    }
    return { depths, angles };
  }
  return { sample, finish };
}

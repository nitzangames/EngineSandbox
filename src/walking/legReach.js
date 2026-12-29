import * as THREE from 'three';

const hip = new THREE.Vector3();

// Ease a foot target in over the last of the leg's reach. The knee settles at
// about nine degrees instead of locking, so it has no snap to make when the
// target comes back in. Call once the target is set, before the leg solve.
export function softReach(foot, weight = 1, give = .045) {
  const most = foot.thigh + foot.shin - .003, from = most - give;
  foot.hip.getWorldPosition(hip);
  const length = hip.distanceTo(foot.target);
  if (length <= from || !weight) return;
  const soft = from + give * (1 - Math.exp((from - length) / give));
  foot.target.lerp(hip, weight * (1 - soft / length));
}

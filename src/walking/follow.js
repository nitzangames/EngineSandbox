import * as THREE from 'three';
import { isBeam } from './ground.js';
import { JOG_SPEED, RUN_SPEED } from './controller.js';
import { VAULT_END } from './vault.js';

// Keep the upcoming foothold visible beside the runner. The shoulder
// offset fades with distance to the ends, independent of steering yaw.
export function createFollow() {
  let shoulder = 0, height = NaN, lift = 0, strength = 0;
  let sprint = 0, reveal = 0, descent = 0, compression = 0;
  function reset() {
    sprint = reveal = descent = compression = 0;
    shoulder = lift = strength = 0;
    height = NaN;
  }
  function frame(focus, w, surfaces, yaw, aspect,
    follow, dt, motion = 1) {
    const climbing = w.vaultTime < VAULT_END && (w.movingClimb || w.vaultOnto);
    const running = THREE.MathUtils.smoothstep(w.speed, JOG_SPEED, RUN_SPEED);
    sprint = THREE.MathUtils.damp(sprint, follow ? motion * running : 0, running > sprint ? 7 : 4, dt);
    reveal = THREE.MathUtils.damp(reveal, follow && climbing ? motion : 0, climbing ? 11 : 6, dt);
    // Use the incoming vertical velocity once on contact. Avoid oscillations
    // on stair treads and don't kick the lens when a catch arrests the fall.
    if (!w.y && !climbing && descent > 3)
      compression = Math.max(compression, motion * .095 * THREE.MathUtils.smoothstep(descent, 3, 10));
    descent = w.y && w.vaultTime === VAULT_END ? -w.verticalVelocity : 0;
    compression *= Math.exp(-8 * dt);
    let beam = 0;
    if (follow && w.groundY + w.y > .2) for (const p of surfaces) {
      if (!isBeam(p) || Math.abs(w.groundY + w.y - p.frontY) > .85) continue;
      const alongZ = p.w < p.front - p.back;
      const offsetZ = w.z - (p.front + p.back) * .5;
      const across = Math.abs(alongZ ? w.x - p.x : offsetZ);
      const along = alongZ ? offsetZ : w.x - p.x;
      const outside = Math.abs(along) - (alongZ ? p.front - p.back : p.w) / 2;
      const facing = alongZ ? Math.cos(yaw) : Math.sin(yaw);
      const entering = along * facing > 0;
      beam = Math.max(beam, (1 - THREE.MathUtils.smoothstep(outside, entering ? 5.2 : .2, entering ? 9 : 3.5))
        * (1 - THREE.MathUtils.smoothstep(across, .24, 1.15)) * Math.abs(facing));
    }
    shoulder = THREE.MathUtils.damp(shoulder, beam, 7, dt);
    strength = THREE.MathUtils.damp(strength, follow ? 1 : 0, 10, dt);
    const side = Math.min(.74, aspect * .45) * shoulder + .22 * reveal;
    focus.x += side * Math.cos(yaw);
    focus.z -= side * Math.sin(yaw);
    // A critically damped spring absorbs changes of support, including a
    // descending catch. Bound its lag so a fast climb never hides the hands.
    const target = focus.y + .045 * shoulder + .35 * reveal - compression;
    if (!Number.isFinite(height)) height = target;
    const delta = height - target, rate = 24, decay = Math.exp(-rate * dt);
    const drift = (lift + rate * delta) * dt;
    height = target + THREE.MathUtils.clamp((delta + drift) * decay, -.24, .31);
    lift = (lift - rate * drift) * decay;
    focus.y += (height - focus.y) * strength;
    return strength;
  }
  return { reset, frame, get sprint() { return sprint; }, get reveal() { return reveal; } };
}

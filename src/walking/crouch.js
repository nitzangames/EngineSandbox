import { slideReady, STEP } from './controller.js';
import { JUMP_END, JUMP_LAND } from './jump.js';
import { VAULT_END } from './vault.js';
import { HANG } from './traversal.js';

// Keyboard, touch and stick clicks all supply one press edge. The walker
// and race tape see the resolved stance, never the duration of a click.
export function createCrouchControl() {
  let active = false, sprinting = false, pending = 0;
  let downHeld = false, dropTicks = 0;
  const accelerationTicks = Math.ceil(.15 / STEP);
  const backJumpTicks = Math.ceil(.15 / STEP);
  return {
    get active() { return active; },
    reset() { active = sprinting = downHeld = false; pending = dropTicks = 0; },
    update(w, tap, sprint, jump, down = 0, side = 0) {
      // Resolve in input space before the camera turns or the tape is
      // written. One push drops one lip, even if the next grip catches
      // while the stick is still down. Ignore diagonals and stick drift.
      const pressed = down >= 1 && !downHeld;
      if (down <= .5) downHeld = false;
      else if (pressed) downHeld = true;
      if (w.action !== HANG || tap || jump || Math.abs(side) > .09) dropTicks = 0;
      else {
        // Leave time for Down + Jump. A quick tap drops on release.
        if (pressed) dropTicks = backJumpTicks;
        if (dropTicks) {
          dropTicks = downHeld ? dropTicks - 1 : 0;
          tap = dropTicks === 0;
        }
      }
      const startRun = sprint && !sprinting;
      sprinting = sprint;
      if (w.action || w.vaultTime < VAULT_END || w.y || w.slide) {
        active = false;
        pending = 0;
        return tap;
      }
      // During a sprint start or the receiving step of a running jump,
      // crouching immediately would brake the runner below slide speed.
      // Full-speed presses go straight through on the current tick.
      if (!sprint || jump || w.speed < 2 || w.impact) pending = 0;
      else if (tap && !active && !w.crouch && w.jumpTime >= JUMP_LAND && !slideReady(w)) {
        pending = Math.max(accelerationTicks, Math.ceil((JUMP_END-w.jumpTime)/STEP)+1);
        return false;
      }
      if (pending && (slideReady(w) || --pending === 0)) {
        pending = 0;
        tap = true;
      }
      // A run already held when crouching must not stand the player
      // back up every tick. Only a fresh sprint request cancels crouch.
      if (tap) active = !active;
      else if (startRun || jump) active = false;
      return active;
    },
    afterStep(w) {
      if (w.slideHeld || w.action || w.vaultTime < VAULT_END) active = false;
    }
  };
}

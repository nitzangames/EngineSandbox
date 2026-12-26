// The movement generator uses these contact windows and stride lengths.
// Drive the cycle by the distance actually walked.
export const STRIDE = 1.44;
export const WALK_CONTACT = { left: 0.12, right: 0.64, duration: 0.37 };
// Align left and right support across changes of gait.
export const JOG_CONTACT = { left: 0.075, right: 0.57, duration: 0.335 };
export const JOG_STRIDE = 2.07;
export const JOG_SPEED = 2.75;
export const RUN_CONTACT = { left: 0.115, right: 0.62, duration: 0.28 };
export const RUN_STRIDE = 2.52;
export const CAPTURE_SPEED = 4.15;
export const RUN_SPEED = 5.7;
export const SPRINT_STRIDE = 3.06;
// Beyond the animated run, lengthen the step as well as increasing cadence.
// The pose uses this same scale for the supporting foot's travel.
export function runStride(speed) {
  const t = Math.max(0, Math.min(1, (speed - CAPTURE_SPEED) / (RUN_SPEED - CAPTURE_SPEED)));
  return RUN_STRIDE + t * (SPRINT_STRIDE - RUN_STRIDE);
}
export const STEP_CONTACT = { left: 0.14, right: 0.64, duration: 0.33 };

// Sole clearance during the two short transfers between supporting feet.
function flightClearance(phase, contact, peak) {
  const t = (phase - contact.left + 1) % 1;
  const next = contact.right - contact.left;
  const support = t < next ? t : t - next;
  if (support <= contact.duration) return 0;
  const flight = (support - contact.duration) / ((t < next ? next : 1 - next) - contact.duration);
  return peak * Math.sin(Math.PI * flight) ** 2;
}
export const jogClearance = (phase) => flightClearance(phase, JOG_CONTACT, 0.028);
export const runClearance = (phase) => flightClearance(phase, RUN_CONTACT, 0.055);

export function mixGaits(walk, jog, run, jogWeight, runWeight) {
  return walk + (jog - walk) * jogWeight + (run - walk) * runWeight;
}

export function speedBlend(speed, low, high) {
  const t = Math.max(0, Math.min(1, (speed - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

export const WALK_SPEED = 1.32;
// Use complementary weights. If jog and run both approach one, mixing
// their contact windows can make the time to release a plant negative.
export function forwardGait(w, speed, walkLimit = WALK_SPEED) {
  const fast = speedBlend(speed, walkLimit, JOG_SPEED);
  w.run = speedBlend(speed, JOG_SPEED, CAPTURE_SPEED);
  w.jog = fast - w.run;
  return fast;
}

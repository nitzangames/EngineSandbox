// Mark the outside shoe before the body rotates. The contact is independent
// of view yaw and never pulls the collision body toward the anchor.
export function beginCut(w, x, z, angle, sprint, jog, dt) {
  if (w.cutFoot) {
    w.cutTime += dt;
    if (w.cutTime >= (w.cutSprint ? .36 : .30)) w.cutTime = w.cutFoot = 0;
  }
  const speed = w.speed, length = Math.hypot(x,z);
  if (w.cutFoot || length < .35 || speed < (sprint ? 3 : .82) ||
      w.vx*x + w.vz*z > -.68*speed*length) return;
  const sin=Math.sin(w.yaw), cos=Math.cos(w.yaw);
  const side=w.vx*cos-w.vz*sin;
  if (sprint ? Math.abs(angle)<1.8 : Math.abs(side)<.72*speed) return;
  aimCut(w,w,w.yaw,sprint ? -Math.sign(angle) : Math.sign(side),sprint,jog);
  w.cutTime=dt;
}

// Where the braking shoe lands: ahead of the body along its travel, partly
// turned into the corner. `yaw` is the heading the runner brakes from.
export function aimCut(cut, w, yaw, foot, sprint, jog) {
  const speed=w.speed, sin=Math.sin(yaw), cos=Math.cos(yaw);
  const travel=sprint ? speed*speed/(2*(24.6+speed*.79))+.19 : speed*speed/(jog ? 35.2 : 21.2);
  const width=foot*(sprint ? .135 : .265);
  cut.cutX=w.x+w.vx*travel/speed+width*cos;
  cut.cutZ=w.z+w.vz*travel/speed-width*sin;
  cut.cutYaw=yaw+(sprint ? -foot*.79 : foot*.16);
  cut.cutFoot=foot;
  cut.cutSprint=Number(sprint);
}

function clamp(x, limit = 1) {
  return Math.max(-limit, Math.min(x, limit));
}

function ease(value, target, rate, dt) {
  const next = value + (target - value) * (1 - Math.exp(-rate * dt));
  return Math.abs(next) < .0005 ? 0 : next;
}

// A change of direction can demand a hard push even at constant speed.
// Resolve that push in the new facing frame, separately from the camera.
export function transferWeight(w, oldX, oldZ, turn, dt) {
  const yaw = w.yaw + turn, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const ax = (w.vx - oldX) / dt, az = (w.vz - oldZ) / dt;
  const forward = clamp((ax * sin + az * cos) / 10);
  const lateral = clamp((ax * cos - az * sin) / 11);
  const braking = ax * oldX + az * oldZ < 0;
  const effort = Math.min(1, Math.hypot(forward, lateral));
  const load = effort * (braking ? 1 : .68);
  w.drive = ease(w.drive, forward, 14, dt);
  w.lateral = ease(w.lateral, lateral, 13, dt);
  w.load = ease(w.load, load, load > w.load ? 17 : 11, dt);
}

export function clearFootwork(w) {
  w.curveLean=w.cutTime=w.cutFoot=w.guard=0;
  w.drive = w.lateral = w.load = 0;
  clearPivot(w, STEPPED);
  clearPivot(w, SHOWN);
}

// Give the incoming crouch or jump anticipation time to take the load.
export function releaseFootwork(w, dt) {
  w.curveLean = ease(w.curveLean, 0, 14, dt);
  w.drive = ease(w.drive, 0, 16, dt);
  w.lateral = ease(w.lateral, 0, 16, dt);
  w.load = ease(w.load, 0, 16, dt);
  pivot(w, 0, 0, false, dt);
}

const STEP_TIME = .18;
const MAX_ARC = 1.05;
// The walker's turning steps, and the ones the pose shows. They part only
// while a drawn weapon turns, when the shown shoe is carried on after the body.
const STEPPED = { foot: 'pivotFoot', clock: 'pivotClock', start: 'pivotStart', end: 'pivotEnd',
  leftYaw: 'leftYaw', rightYaw: 'rightYaw', leftLift: 'leftLift', rightLift: 'rightLift' };
const SHOWN = { foot: 'shownPivotFoot', clock: 'shownPivotClock', start: 'shownPivotStart', end: 'shownPivotEnd',
  leftYaw: 'shownLeftYaw', rightYaw: 'shownRightYaw', leftLift: 'shownLeftLift', rightLift: 'shownRightLift' };

export function pivot(w, turn, remaining, stationary, dt) {
  stepPivot(w, STEPPED, turn, remaining, stationary, dt, false);
  stepPivot(w, SHOWN, turn, remaining, stationary, dt, w.guard);
}

function clearPivot(w, k) {
  w[k.foot] = w[k.clock] = w[k.start] = w[k.end] = 0;
  w[k.leftLift] = w[k.rightLift] = w[k.leftYaw] = w[k.rightYaw] = 0;
}

function stepPivot(w, k, turn, remaining, stationary, dt, carryOn) {
  if (!stationary) {
    w[k.foot] = w[k.clock] = w[k.start] = w[k.end] = 0;
    w[k.leftYaw] = ease(w[k.leftYaw], 0, 24, dt);
    w[k.rightYaw] = ease(w[k.rightYaw], 0, 24, dt);
    w[k.leftLift] = ease(w[k.leftLift], 0, 24, dt);
    w[k.rightLift] = ease(w[k.rightLift], 0, 24, dt);
    return;
  }

  w[k.leftYaw] -= turn;
  w[k.rightYaw] -= turn;
  if (!w[k.foot]) {
    w[k.leftLift] = w[k.rightLift] = 0;
    const left = remaining - w[k.leftYaw], right = remaining - w[k.rightYaw];
    if (Math.max(Math.abs(left), Math.abs(right)) < .12) {
      // A slow pan still accumulates a step. Only relax a small offset
      // once the camera has settled.
      if (!turn) {
        w[k.leftYaw] = ease(w[k.leftYaw], 0, 7, dt);
        w[k.rightYaw] = ease(w[k.rightYaw], 0, 7, dt);
      }
      return;
    }
    // Open the inside foot first. The trailing foot then catches up, or
    // steps past it if the turn continues.
    w[k.foot] = Math.abs(Math.abs(left) - Math.abs(right)) < .04 ?
      Math.sign(left + right) : Math.abs(left) > Math.abs(right) ? 1 : -1;
    w[k.start] = w.yaw + turn + (w[k.foot] > 0 ? w[k.leftYaw] : w[k.rightYaw]);
    w[k.end] = w.yaw + turn + clamp(remaining, MAX_ARC);
    w[k.clock] = 0;
  }
  const t = Math.min(1, (w[k.clock] += dt) / STEP_TIME);
  // An armed turn follows a quick pan. Carry the swinging shoe on to where
  // the body has got to, or the step lands behind it and does nothing.
  if (carryOn && t < .7) {
    const to = w.yaw + turn + clamp(remaining, MAX_ARC) - w[k.end];
    const on = Math.atan2(Math.sin(to), Math.cos(to));
    if (Math.abs(on) > .3) w[k.end] += on;
  }
  const arc = w[k.end] - w[k.start];
  const weight = Math.min(1, Math.abs(arc) * 1.55);
  const lift = weight * Math.sin(Math.PI * t) ** 2;
  const offset = w[k.start] + t * t * (3 - 2 * t) * arc - (w.yaw + turn);
  if (w[k.foot] > 0) {
    w[k.leftYaw] = offset;
    w[k.leftLift] = lift;
  } else {
    w[k.rightYaw] = offset;
    w[k.rightLift] = lift;
  }
  if (t === 1) {
    w[k.foot] = w[k.clock] = w[k.start] = w[k.end] = 0;
    w[k.leftLift] = w[k.rightLift] = 0;
  }
}

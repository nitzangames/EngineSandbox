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
  w.drive = w.lateral = w.load = w.pivotFoot = w.pivotClock = w.pivotStart = w.pivotEnd = 0;
  w.leftLift = w.rightLift = w.leftYaw = w.rightYaw = 0;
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

export function pivot(w, turn, remaining, stationary, dt) {
  if (!stationary) {
    w.pivotFoot = w.pivotClock = w.pivotStart = w.pivotEnd = 0;
    w.leftYaw = ease(w.leftYaw, 0, 24, dt);
    w.rightYaw = ease(w.rightYaw, 0, 24, dt);
    w.leftLift = ease(w.leftLift, 0, 24, dt);
    w.rightLift = ease(w.rightLift, 0, 24, dt);
    return;
  }

  w.leftYaw -= turn;
  w.rightYaw -= turn;
  if (!w.pivotFoot) {
    w.leftLift = w.rightLift = 0;
    const left = remaining - w.leftYaw, right = remaining - w.rightYaw;
    if (Math.max(Math.abs(left), Math.abs(right)) < .12) {
      // A slow pan still accumulates a step. Only relax a small offset
      // once the camera has settled.
      if (!turn) {
        w.leftYaw = ease(w.leftYaw, 0, 7, dt);
        w.rightYaw = ease(w.rightYaw, 0, 7, dt);
      }
      return;
    }
    // Open the inside foot first. The trailing foot then catches up, or
    // steps past it if the turn continues.
    w.pivotFoot = Math.abs(Math.abs(left) - Math.abs(right)) < .04 ?
      Math.sign(left + right) : Math.abs(left) > Math.abs(right) ? 1 : -1;
    w.pivotStart = w.yaw + turn + (w.pivotFoot > 0 ? w.leftYaw : w.rightYaw);
    w.pivotEnd = w.yaw + turn + clamp(remaining, MAX_ARC);
    w.pivotClock = 0;
  }
  const t = Math.min(1, (w.pivotClock += dt) / STEP_TIME);
  // An armed turn follows a quick pan. Carry the swinging shoe on to where
  // the body has got to, or the step lands behind it and does nothing.
  if (w.guard && t < .7) {
    const to = w.yaw + turn + clamp(remaining, MAX_ARC) - w.pivotEnd;
    const on = Math.atan2(Math.sin(to), Math.cos(to));
    if (Math.abs(on) > .3) w.pivotEnd += on;
  }
  const arc = w.pivotEnd - w.pivotStart;
  const weight = Math.min(1, Math.abs(arc) * 1.55);
  const lift = weight * Math.sin(Math.PI * t) ** 2;
  const offset = w.pivotStart + t * t * (3 - 2 * t) * arc - (w.yaw + turn);
  if (w.pivotFoot > 0) {
    w.leftYaw = offset;
    w.leftLift = lift;
  } else {
    w.rightYaw = offset;
    w.rightLift = lift;
  }
  if (t === 1) {
    w.pivotFoot = w.pivotClock = w.pivotStart = w.pivotEnd = 0;
    w.leftLift = w.rightLift = 0;
  }
}

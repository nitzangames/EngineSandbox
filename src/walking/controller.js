import { atWheelStop, tideGrip } from './tideworks.js';
import { stepPassage } from './passages.js';
import { CLIMB, atFirstGrip, stepExplorer } from './explorer.js';
import { walkerFields, vaultFields, shownFields } from './walkerData.js';
export { STEP, createWalker } from './walkerData.js';
import { approachingWallInJump, MAX_WALL_RISE, WALL_OFFSET, balancingAfterJump, clearPath, stepTraversal, keepGrip, land, runningRoll, floorInfo, GRIP_TIME, LOWER, LEDGE_JUMP, SWING, SOFT, PRECISION, ROLL, ROLL_DRAG, SHOULDER, HARD, DEEP, STUMBLE } from './traversal.js';
import { clearDeckFace, faceAt, flatGround, groundAt, isBeam, jumpSupportAhead, padContact, parapetAhead, sweepGround, uphillTakeoff } from './ground.js';
import { CROUCH_HEIGHT, HEAD_RADIUS, RADIUS, STANDING_HEIGHT, allowedTravel, barSupport, bodyHeight, crouchBlend, insidePart, roomToStand } from './course.js';
import { VAULT_END, VAULT_TOUCHDOWN, MIN_CLIMB_RISE, CLIMB_ONTO, CLIMB_OVER, climbDuration, climbPhase, vaultDuration, HAND_VAULT, RUNNING_PLANT, STEP_VAULT, STAIR_MANTLE, WALL_PULL, advanceVault, SPRINT_HURDLE, WINDOW_VAULT, checkWindowVault, startSprintHurdle, canCarryOntoDeck, checkVault, checkClimb, checkLedge } from './vault.js';
import { anticipateLanding, beginFlight, steerJump, sprintEdge, pushFromDeck, overheadReach, HIGH_JUMP_RISE, JUMP_END, JUMP_LOAD, JUMP_LAND, JUMP_FLIGHT, LANDING_LOOKAHEAD, REBOUND_CONTACT, REBOUND_LOAD, LANDING_BUFFER, RECEIVING_STEP, FROM_LANDING, FROM_STRIDE, COMBAT_LOAD, COMBAT_FLIGHT, EDGE_FLIGHT, EDGE_GRACE, ROLL_BUFFER, SLIDE_LOAD } from './jump.js';
import { beginCut, clearFootwork, pivot, releaseFootwork, transferWeight } from './footwork.js';
import { advanceHighClimb, checkHighClimb } from './highClimb.js';

import { STRIDE, JOG_STRIDE, RUN_STRIDE, SPRINT_STRIDE, WALK_SPEED, JOG_SPEED, CAPTURE_SPEED, RUN_SPEED,
  WALK_CONTACT, JOG_CONTACT, RUN_CONTACT, mixGaits, runStride, speedBlend, forwardGait } from './gait.js';
export { STRIDE, JOG_STRIDE, RUN_STRIDE, SPRINT_STRIDE, WALK_SPEED, JOG_SPEED, CAPTURE_SPEED, RUN_SPEED,
  WALK_CONTACT, JOG_CONTACT, RUN_CONTACT, STEP_CONTACT, mixGaits, runStride, jogClearance, runClearance } from './gait.js';

export const STEP_PUSH_SPEED = 2.15;
// Travel per directional cycle, in metres.
const LEFT_STRIDE = 0.82, RIGHT_STRIDE = 0.69, BACK_STRIDE = 0.97;
export const SLIDE_GLIDE = 0.72;
const SLIDE_DROP = 0.30, SLIDE_RISE = 0.36;
const emptyCourse = [];
const speeds = {
  crouch: { forward: 0.82, lateral: 0.66, backward: 0.68 },
  walk: { forward: WALK_SPEED, lateral: 1.05, backward: 1.13 },
  jog: { forward: JOG_SPEED, lateral: 1.38, backward: 1.52 },
  run: { forward: RUN_SPEED, lateral: 1.62, backward: 1.83 }
};
const previousRun = { ...speeds.run, forward: CAPTURE_SPEED };
const combatJog = { forward: JOG_SPEED, lateral: JOG_SPEED, backward: JOG_SPEED };

function acceleration(w, sprinting, braking, flying) {
  if (flying) return 0.65;
  if (braking) return w.traversalVersion >= 6 && w.speed > JOG_SPEED ? 9 : 5;
  return sprinting ? 7.4 : 3.7;
}

// The same planted walk covers the beam at three different cadences.
const beamSpeeds = {
  walk: { forward: 0.88, lateral: 0.70, backward: 0.75 },
  jog: speeds.walk,
  run: { forward: 1.85, lateral: 1.47, backward: 1.58 }
};

export function onBalanceBeam(w, surfaces) {
  const top = w.narrow ? surfaces[w.narrow - 1] : undefined;
  return !!top && isBeam(top);
}

// Catch a slightly crooked approach while there's still time to place the
// landing foot. Never create support outside the visible beam.
function guideBeam(w, surfaces, ix, iz) {
  if (w.traversalVersion < 9 || w.slide || w.verticalVelocity > 0 || w.jumpTime < JUMP_LOAD) return;
  if (w.narrow) return onBalanceBeam(w, surfaces) ? surfaces[w.narrow - 1] : undefined;
  if (w.groundY + w.y < .2 || w.verticalVelocity < -4.5) return;
  for (const p of surfaces) {
    const depth = p.front - p.back, alongZ = depth > p.w;
    if (!isBeam(p)) continue;
    const height = w.groundY + w.y - p.frontY;
    if (height < -.01 || height > (w.y ? .46 : .025)) continue;
    const offset = alongZ ? w.x - p.x : w.z - (p.front + p.back) * .5;
    const along = alongZ ? iz : ix, across = alongZ ? ix : iz;
    if (Math.abs(offset) > .44 || Math.abs(along) < .45 || Math.abs(across) > Math.abs(along) * .78) continue;
    const speed = (alongZ ? w.vz : w.vx) * Math.sign(along);
    if (speed < .2) continue;
    const pos = alongZ ? w.z - (p.front + p.back) * .5 : w.x - p.x;
    const half = Math.max(p.w, depth) * .5;
    const toStart = -half - pos * Math.sign(along);
    if (toStart > Math.max(.48, speed * .23) || toStart < (w.y ? -2 * half : -.09)) continue;
    return p;
  }
}

// Line up a nearly parallel approach before the leading corner. On
// level pavement, only guide a jump that would clip the near edge.
function guideWall(w, surfaces, ix, iz, flying) {
  if (w.traversalVersion < 15 || w.speed < 2 || w.slide || w.crouch || w.impact) return;
  const jumping = approachingWallInJump(w);
  const overDrop = !flying && !w.y && !!w.groundY;
  if (!overDrop && !jumping) return;
  const alongZ = Math.abs(iz)>Math.abs(ix);
  const along = alongZ ? iz : ix;
  if (Math.abs(along)<.75 || Math.abs(alongZ ? ix : iz)>.2) return;
  const dir = Math.sign(along);
  for (const p of surfaces) {
    if (p.orientation || p.kind!=='landing' || p.frontY<w.groundY+1.48 || (alongZ ? p.front-p.back : p.w)<2.5) continue;
    const ahead = alongZ ? ((dir<0 ? p.front : p.back)-w.z)*dir : (p.x-w.x)*dir-p.w/2;
    if (ahead<-.22 || ahead>2.35) continue;
    const offset = alongZ ? p.x-w.x : (p.front+p.back)*.5-w.z;
    const gap = Math.abs(offset)-(alongZ ? p.w : p.front-p.back)*.5;
    if (gap<.05 || gap>.96) continue;
    if (jumping && gap < WALL_OFFSET && p.frontY > w.groundY + w.y + 1.48 &&
        (alongZ ? w.vz : w.vx) * dir > 1.45) return p;
    const next = (ahead+1.45)*dir;
    if (overDrop && groundAt(w.x+(alongZ?0:next),w.z+(alongZ?next:0),surfaces) < w.groundY-.35) return p;
  }
}

const STEP_OFF_TIME = .4;

export function interpolateWalker(previous, current, alpha, display) {
  // A finished action clock must stay exactly at its endpoint between ticks.
  for (const key of walkerFields) display[key] = previous[key] + (current[key] - previous[key]) * alpha;
  // In the shown state the pose's own columns stand in for the walker's.
  for (let i = 0; i < shownFields.length; i++) display[shownFields[i][1]] = display[shownFields[i][0]];
  display.phase += display.shownLead;
  display.cutFoot=current.cutFoot;
  display.cutSprint=current.cutSprint;
  display.cutYaw=current.cutYaw;
  display.cutX=current.cutX;
  display.cutZ=current.cutZ;
  display.turnAsk=current.turnAsk;
  if (current.vaultTime < previous.vaultTime && current.action !== LOWER && previous.vaultTime === VAULT_END) {
    for (const key of vaultFields) display[key] = current[key];
    display.vaultTime = current.wallRise || previous.climbFace >= 0 || previous.action === CLIMB ? current.vaultTime : current.vaultTime * alpha;
  }
  if (previous.action === LEDGE_JUMP && current.action !== LEDGE_JUMP) {
    // The body moves continuously across contact. The grip belongs to
    // one face at a time, including the first frame of a held pull-up.
    for (const key of vaultFields) display[key] = current[key];
  }
  if (current.jumpTime < previous.jumpTime) {
    const start = current.rebound ? REBOUND_LOAD : 0;
    display.jumpTime = current.jumpTime < JUMP_LOAD ? start + (current.jumpTime - start) * alpha : current.jumpTime;
  }
  display.vaultStyle = current.vaultStyle;
  display.autoHurdle = current.autoHurdle;
  display.movingClimb = current.movingClimb;
  display.leap = current.leap;
  display.launchFoot = current.launchFoot;
  display.rebound = current.rebound;
  display.airSpeed = current.airSpeed;
  display.edgeLeap = current.edgeLeap;
  display.highJump = current.highJump;
  display.airDuration = current.airDuration;
  display.launchPad = current.launchPad;
  display.airX = current.airX;
  display.airZ = current.airZ;
  display.airYaw = current.airYaw;
  display.takeoffZ = current.takeoffZ;
  display.touchSurface = current.touchSurface;
  display.action = current.action;
  display.tideGrip=current.tideGrip;
  display.paddle=current.paddle;
  display.dropTarget=current.dropTarget;
  if(current.tideGrip!==previous.tideGrip)display.gripTravel=current.gripTravel;
  display.passage = current.passage;
  if(previous.passage!==current.passage)display.passageTravel=current.passageTravel;
  display.passageDir = current.passageDir;
  display.holdId = current.holdId;
  display.nextHold = current.nextHold;
  display.aimHold = current.aimHold;
  display.leadHand = current.leadHand;
  display.longReach = current.longReach;
  if (current.nextHold < 0) display.transfer = 0;
  display.jumpFace = current.jumpFace;
  display.jumpSide = current.jumpSide;
  display.gripFlight = current.gripFlight;
  display.gripX = current.gripX; display.gripZ = current.gripZ;
  display.wallArc = current.wallArc;
  display.wallTurn = current.wallTurn;
  display.turnFace = current.turnFace;
  display.turnOn = current.turnOn;
  display.turnOff = current.turnOff;
  if (current.wallTurn && previous.action !== current.action) {
    display.turnTravel = current.turnTravel;
    display.turnAngle = current.turnAngle;
  }
  display.wallRise = current.wallRise;
  display.climbFace = current.climbFace;
  if (current.climbFace >= 0) display.gripY = current.gripY;
  if (previous.climbFace >= 0 && current.climbFace < 0) display.wallBlend = 0;
  display.wallShift = current.wallShift;
  display.face = current.face;
  display.wallLean = current.wallLean;
  if (!current.wallTurn || current.action !== previous.action || current.face !== previous.face) {
    display.nx = current.nx;
    display.nz = current.nz;
  }
  display.moveSign = current.moveSign;
  display.impact = current.impact;
  // Descent speed is cleared on impact. Keep the brace through the last
  // airborne render fraction instead of blending back into a running step.
  if (previous.y > 0 && !current.y && display.y > 0) display.fall = previous.fall;
  display.narrow = current.narrow;
  display.barFlight = current.barFlight;
  display.reachBarY = current.reachBarY;
  display.reachBarZ = current.reachBarZ;
  if (previous.impact !== current.impact) {
    display.impactTime = current.impactTime;
    display.impactDuration = current.impactDuration;
  }
  if (current.action !== previous.action) {
    display.actionTime = current.actionTime;
    display.attachX = current.attachX; display.attachZ = current.attachZ; display.attachY = current.attachY;
    display.poleX = current.poleX; display.poleY = current.poleY; display.poleZ = current.poleZ; display.poleRadius = current.poleRadius;
    if (current.action === SWING) {
      // The previous release angle belongs to a different bar. Start
      // this grip on its own arc even at the first render fraction.
      display.swingAngle = current.swingAngle;
      display.swingRate = current.swingRate;
      display.swingPump = current.swingPump;
    }
  }
}

// Limit the change in the whole velocity vector, including reversals and air steering.
function moveRelative(w, inputX, inputZ, movementYaw, turn, pace, flying, dt, grounded, adventure) {
  const length = Math.hypot(inputX, inputZ);
  const scale = length > 1 ? 1 / length : 1;
  // A free runner can sprint at full speed in any camera-relative direction.
  // In strafe mode the shorter sideways and backward clips set the pace.
  const forward = adventure ? length : inputX * Math.sin(movementYaw) + inputZ * Math.cos(movementYaw);
  const side = adventure ? 0 : inputX * Math.cos(movementYaw) - inputZ * Math.sin(movementYaw);
  const oldX = w.vx, oldZ = w.vz;
  // Pressing a diagonal during the push used to turn a sprint into a
  // short strafe before the feet left the lip. Carry that last step.
  if (w.traversalVersion >= 13 && !flying && w.jumpTime <= JUMP_LOAD && w.leap > .5 &&
      !w.slideJump && w.speed > JOG_SPEED && forward > .35 && Math.abs(side) > .1 &&
      inputX * oldX + inputZ * oldZ > .5 * length * w.speed) {
    w.x += oldX * dt;
    w.z += oldZ * dt;
    return w.speed;
  }
  // A runner pushing forward steers momentum with the body. Keep the
  // turning arc bounded by the input heading, even when the camera reverses.
  if (!flying && forward > 0 && pace.forward > WALK_SPEED && w.speed > WALK_SPEED) {
    const heading = adventure ? movementYaw : w.yaw + turn + Math.atan2(side, forward);
    const hx = Math.sin(heading), hz = Math.cos(heading);
    const remaining = Math.atan2(hx * oldZ - hz * oldX, hx * oldX + hz * oldZ);
    const carry = speedBlend(w.speed, WALK_SPEED, JOG_SPEED) * (forward / length) ** 2;
    const cameraTurn = Math.max(0, turn * Math.sign(remaining));
    const catchUp = 2.4 * dt * Math.abs(Math.sin(remaining));
    // Carry a shallow turn, but brake into a sharp cut instead of running
    // a wide semicircle around the planted foot.
    const corner = grounded ? 1 - speedBlend(Math.abs(remaining), .46, 1.8) : 1;
    const steer = Math.sign(remaining) * Math.min(Math.abs(remaining), (0.85 * cameraTurn + catchUp) * carry * corner);
    w.vx = oldX * Math.cos(steer) + oldZ * Math.sin(steer);
    w.vz = oldZ * Math.cos(steer) - oldX * Math.sin(steer);
  }
  // The shorter side steps and backward walk cover less ground at each pace.
  const speed = length ? length / Math.hypot(side / pace.lateral, forward / (forward >= 0 ? pace.forward : pace.backward)) : 0;
  if (flying && (w.airSpeed >= 0 || w.launchPad)) {
    steerJump(w, inputX, inputZ, adventure ? w.airYaw : movementYaw, speed * Math.min(1, length), dt);
    w.x += (oldX + w.vx) * .5 * dt;
    w.z += (oldZ + w.vz) * .5 * dt;
    return Math.hypot(w.vx, w.vz);
  }
  const dx = inputX * scale * speed - w.vx, dz = inputZ * scale * speed - w.vz;
  const change = Math.hypot(dx, dz);
  const braking = w.vx * dx + w.vz * dz < 0;
  let rate = acceleration(w, pace === speeds.run && speed > JOG_SPEED, braking, flying);
  if (grounded && (pace !== speeds.walk || w.speed > WALK_SPEED)) {
    // Keep small stick corrections proportional. Ease the last fraction
    // of the speed change so the shoulders can settle over the new stance.
    const sprint = speedBlend(w.speed, 1.9, RUN_SPEED);
    // Finish the sideways step before applying full sprint acceleration.
    const across = oldX * Math.cos(movementYaw) - oldZ * Math.sin(movementYaw);
    const push = pace === speeds.run && speed > JOG_SPEED
      ? 10.4 - 3.4 * speedBlend(Math.abs(across), .1, .65) : 7.6;
    // Plant on a deliberate reversal so the hips finish turning just as
    // velocity changes sign. Letting go keeps the normal stopping distance.
    const opposition = (adventure || pace===combatJog) && w.speed && length
      ? -(oldX * inputX + oldZ * inputZ) / (w.speed * length) : 0;
    // Redirect the stride faster on a cut across the current path. A smooth
    // camera sweep keeps the full forward component of the sprint.
    const cut = adventure && length ? sprint * (1 - speedBlend(Math.abs(opposition), .12, .7)) : 0;
    const brake = 10.6 + 6.8 * sprint + 5.5 * cut + (adventure ? 14 : 7) * speedBlend(opposition, .3, .95);
    rate = (braking ? brake : push + 3 * cut) * (.55 + .45 * speedBlend(change, 0, 1.2));
  }
  const fraction = change > 0 ? Math.min(1, rate * dt / change) : 1;
  w.vx += dx * fraction;
  w.vz += dz * fraction;
  w.x += (oldX + w.vx) * 0.5 * dt;
  w.z += (oldZ + w.vz) * 0.5 * dt;
  return Math.hypot(w.vx, w.vz);
}

function directionalStride(w, frontStride, dt, adventure, intendedSide, coasting) {
  let side = w.vx * Math.cos(w.yaw) - w.vz * Math.sin(w.yaw);
  const forward = w.vx * Math.sin(w.yaw) + w.vz * Math.cos(w.yaw);
  // Lead the blend during braking. The planted leg takes the load while
  // the free leg opens toward the requested side. Keep phase distance-driven.
  const reversing = w.cutFoot && !w.cutSprint && intendedSide*side<0;
  if (reversing) side=intendedSide;
  // A diagonal blends two orthogonal foot paths. Their weighted vector must
  // cover the same displacement per cycle as the controller.
  const across = Math.abs(side) / (side > 0 ? LEFT_STRIDE : RIGHT_STRIDE);
  const along = Math.abs(forward) / (forward > 0 ? frontStride : BACK_STRIDE);
  const total = across + along;
  const inverse = !adventure && total > 1e-8 ? 1 / total : 0;
  const blend = 1 - Math.exp(-(reversing ? 21 : 14) * dt);
  w.leftStep += ((side > 0 ? across * inverse : 0) - w.leftStep) * blend;
  w.rightStep += ((side < 0 ? across * inverse : 0) - w.rightStep) * blend;
  w.backStep += ((forward < 0 ? along * inverse : 0) - w.backStep) * blend;
  // The pose keeps the gait it was stepping in while a released stick
  // coasts to a stop. Nothing in the simulation reads these shares.
  const shown = coasting ? 0 : blend;
  w.shownLeft += ((side > 0 ? across * inverse : 0) - w.shownLeft) * shown;
  w.shownRight += ((side < 0 ? across * inverse : 0) - w.shownRight) * shown;
  w.shownBack += ((forward < 0 ? along * inverse : 0) - w.shownBack) * shown;
  // Run the shared clip clock at the stride length actually being shown.
  // A new heading can arrive several ticks before its strafe clip takes over.
  return mixedStride(w.leftStep, w.rightStep, w.backStep, frontStride);
}

function mixedStride(left, right, back, frontStride) {
  const forwardShare = Math.max(0, 1 - left - right - back);
  return Math.hypot(left * LEFT_STRIDE + right * RIGHT_STRIDE, forwardShare * frontStride + back * BACK_STRIDE);
}

// Sweep the extended shoe ahead of the torso against low solids. As the
// leg unfolds, a nearby wall can stop the slide without pushing us back.
function slideFootTravel(start, end, cross, alongX, extension,
  feet, course, surfaces) {
  if ((end - start) * extension <= 0) return end;
  const toe = end + extension;
  const limit = sweepGround(start, allowedTravel(start, toe, cross, feet + 0.5, alongX, course),
    cross, alongX, feet + 0.21, RADIUS, surfaces);
  if (limit === toe) return end;
  return extension > 0 ? Math.max(start, limit - extension) : Math.min(start, limit - extension);
}

// Match the middle of the push to the nearest stance in the current gait.
function pushFoot(w, load) {
  const stride = mixGaits(STRIDE, JOG_STRIDE, runStride(w.speed), w.jog, w.run);
  const mid = mixGaits(WALK_CONTACT.left, JOG_CONTACT.left, RUN_CONTACT.left, w.jog, w.run)
    + .5 * mixGaits(WALK_CONTACT.duration, JOG_CONTACT.duration, RUN_CONTACT.duration, w.jog, w.run);
  const phase = w.phase + Math.max(0, load - .08) * w.speed / stride;
  return Math.cos((phase - mid) * 2 * Math.PI) >= 0 ? 1 : -1;
}

function prepareJump(w, rebound, receiving) {
  w.leap = speedBlend(w.speed, 0.45, 2.6) * Math.max(0, 1 - w.leftStep - w.rightStep - w.backStep);
  // After the first stance the runner may already have changed feet.
  w.rebound = rebound && w.leap > .5 ? (receiving ? FROM_LANDING : FROM_STRIDE) : 0;
  w.jumpTime = w.rebound ? REBOUND_LOAD : 0;
  w.launchFoot = w.traversalVersion < 11 || w.leap <= .5 ? 0 :
    w.rebound === FROM_LANDING ? -w.launchFoot : pushFoot(w, w.combatMoves && !w.rebound ? COMBAT_LOAD : JUMP_LOAD - w.jumpTime);
  w.touchIn = LANDING_LOOKAHEAD;
  w.touchSurface = 0;
}

export function landingPhase(w) {
  const side = w.launchFoot > 0 ? 'right' : 'left';
  return mixGaits(WALK_CONTACT[side], JOG_CONTACT[side], RUN_CONTACT[side], w.jog, w.run);
}

// Project intent onto the face the hands actually caught. This also
// handles sideways decks and catches made while the camera is turning.
function mantlePace(w, x, z, pace) {
  // A one-hand plant is offset to the side of the path.
  const hand = w.vaultOnto === HAND_VAULT;
  const nx = w.vaultEndX - (hand ? w.vaultStartX : w.vaultHandX);
  const nz = w.vaultEndZ - (hand ? w.vaultStartZ : w.vaultHandZ);
  // Stick magnitude sets the exit pace. Judge the approach angle
  // independently so a light forward push still completes the climb.
  const amount = Math.hypot(x,z);
  if (amount < .1 || x*nx + z*nz < .5 * amount * Math.hypot(nx,nz)) return 0;
  const speed = pace === 'run' ? RUN_SPEED : pace === 'jog' || pace === true ? JOG_SPEED : WALK_SPEED;
  return speed * Math.min(1, amount);
}

function setMantleExit(w, target) {
  w.vaultExitSpeed = target;
  // The left foot plants on a short ledge, leaving the right foot
  // free to take the first stride. A two-hand climb exits on the left.
  const side = w.vaultOnto === HAND_VAULT ? 'right' : 'left';
  const contact = target > JOG_SPEED ? RUN_CONTACT[side] : target > WALK_SPEED ? JOG_CONTACT[side] : WALK_CONTACT[side];
  const remaining = VAULT_END - w.vaultTime;
  const seconds = remaining * climbDuration(w) / VAULT_END;
  const cycles = seconds * target / (target > JOG_SPEED ? runStride(target) : target > WALK_SPEED ? JOG_STRIDE : STRIDE);
  const phase = Math.max(Math.ceil(w.phase-contact), Math.round(w.phase+cycles-contact)) + contact;
  w.vaultPhaseRate = (phase - w.phase) / remaining;
}

export function slideReady(w) {
  if (w.y || w.crouch || w.speed <= JOG_SPEED + .25) return false;
  return w.jumpTime === JUMP_END || (!!(w.forwardMantle || w.combatMoves) && !!w.launchFoot &&
    w.jumpTime >= JUMP_LAND && !w.narrow && (!w.impact || w.impact === SOFT));
}

function finishingMantle(w) {
  return w.forwardMantle && w.movingClimb && w.vaultExitSpeed > JOG_SPEED + .25 &&
    w.vaultTime < VAULT_END && (1-w.vaultTime/VAULT_END)*climbDuration(w) <= .18;
}

const LANDING_RELEASE = .79;
const BAR_RECOVERY_REACH = 2.6;

export function stepWalker(w, inputX, inputZ, dt, pace = 'walk', jumpPressed = false,
  facingYaw, stance = false, course = emptyCourse, surfaces = flatGround, vaultPressed = false, lower = false, jumpHeld = false,
  mode = 'strafe', allowCrouchJump = true, inCover = false) {
  if (dt <= 0) return;
  if (!w.adventureMoves) lower = false;
  const followingSprint = w.followingSprint;
  w.followingSprint = 0;
  if (w.vaultTime === VAULT_END || w.action) {
    w.movingClimb = 0;
    if (w.vaultStyle === SPRINT_HURDLE || w.vaultStyle === WINDOW_VAULT || w.vaultStyle === STAIR_MANTLE || w.vaultStyle === WALL_PULL) w.vaultStyle = 0;
  }
  if (w.action || w.vaultTime < VAULT_END) w.cornerStride = 0;
  if (!w.y || w.action || w.vaultTime < VAULT_END) w.airSpeed = -1;
  if (!w.y || w.action || w.vaultTime < VAULT_END) w.airDuration = w.edgeLeap = w.highJump = w.rollTap = 0;
  if (w.action || w.vaultTime < VAULT_END) clearFootwork(w);
  let crouchHeld = !!stance;
  const crouchPressed = crouchHeld && !w.crouchDown;
  const continuing = inputX*w.vx + inputZ*w.vz > 0;
  const forwardMantle = w.combatMoves || w.forwardMantle;
  // A late tap belongs to the incoming foot. Recheck the prediction on
  // every tick so missing the deck can't trigger a slide on a lower floor.
  const approachingFloor = forwardMantle && w.vaultTime === VAULT_END && w.y && w.launchFoot && w.verticalVelocity < 0 &&
    w.touchIn <= .15 && w.speed > JOG_SPEED + .25 && pace === 'run';
  const finishingHurdle = (w.vaultStyle === SPRINT_HURDLE || w.vaultStyle === WINDOW_VAULT) && (1 - w.vaultTime / VAULT_END) * vaultDuration(w) <= .15;
  const canQueueSlide = finishingMantle(w) || approachingFloor || finishingHurdle;
  if (jumpPressed || w.action || inCover || lower || !continuing || ((w.y || w.vaultTime < VAULT_END) && !canQueueSlide))
    w.slideQueued = 0;
  else if (crouchPressed && stance !== 'crouchOnly' && canQueueSlide) w.slideQueued = 1;
  if (crouchPressed || !w.slide || w.y || w.action || w.vaultTime < VAULT_END ||
      !continuing) w.slideJumpBuffer = 0;
  if (w.action || w.vaultTime < VAULT_END) w.rollPrep = 0;
  w.crouchDown = Number(crouchHeld);
  if (approachingFloor && w.slideQueued) crouchHeld = false;
  if (!crouchHeld) w.slideHeld = 0;
  if (w.action || w.vaultTime < VAULT_END || w.jumpTime === JUMP_END) {
    w.launchFoot = w.rebound = w.touchSurface = 0;
    w.touchIn = LANDING_LOOKAHEAD;
  }
  // At the lip keep the requested facing, but brake against the
  // permitted travel so pushing forward also stops a lateral run.
  const blockedZ=surfaces.tide && !jumpPressed && inputZ && atWheelStop(surfaces.tide,w,Math.sign(inputZ)) ? inputZ : 0;
  if(blockedZ){
    if(Math.abs(inputX)<Math.abs(blockedZ)*.2)inputX=0;
    inputZ=0;
  }
  const armed = mode==='aim' || mode==='combat' || mode==='sprint';
  const adventure = (mode === 'adventure' || mode==='sprint') && facingYaw !== undefined;
  const traversalYaw = adventure && !w.action ? w.yaw : facingYaw ?? w.yaw;
  // A fresh tap from the floor of a gap may arrive before the knees
  // recover. Keep it only while steering into the same high landing.
  // Pass it back through normal wall, grip and clearance checks.
  if (!forwardMantle || crouchHeld || lower || w.y || w.action || (w.impact !== DEEP && w.impact !== STUMBLE)) {
    w.queuedLedgeY = 0;
  } else if (w.queuedLedgeY || jumpPressed) {
    const amount = Math.hypot(inputX,inputZ);
    // A beam has open space underneath, so the floor query alone misses
    // it. Look one running step ahead during recovery only. The eventual
    // jump still has to reach the bar and pass the ordinary clearance test.
    const top = amount >= .1 ? groundAt(w.x + inputX / amount, w.z + inputZ / amount, surfaces) ||
      checkClimb(w,inputX,inputZ,course,false,surfaces,true,BAR_RECOVERY_REACH) : 0;
    const rise = top - w.groundY;
    if (rise >= MIN_CLIMB_RISE && rise <= MAX_WALL_RISE && (jumpPressed || top === w.queuedLedgeY)) {
      jumpPressed = w.impactTime + dt >= LANDING_RELEASE * w.impactDuration;
      w.queuedLedgeY = jumpPressed ? 0 : top;
      if (jumpPressed) w.impact = 0;
    } else w.queuedLedgeY = 0;
  }
  w.jumpBuffer = Math.max(0, w.jumpBuffer - dt);
  if (w.explorerMoves && surfaces.passages && !inCover &&
      stepPassage(w,inputX,inputZ,dt,pace,course,surfaces)) return;
  if (w.explorerMoves && surfaces.explorer && !inCover &&
      stepExplorer(w,inputX,inputZ,dt,jumpPressed,jumpHeld,crouchHeld || lower,course,surfaces)) return;
  if (w.climbFace >= 0) {
    advanceHighClimb(w,inputX,inputZ,dt,pace === 'run',jumpHeld,crouchHeld || lower,course,surfaces);
    return;
  }
  // Adventure advances its own release clock in stepTraversal.
  if (!w.adventureMoves && w.gripLock && (!w.y || !jumpHeld)) w.gripLock = Math.max(0, w.gripLock-dt);
  if (surfaces.tide && w.explorerMoves && w.z<=surfaces.tide.entry.front) {
    const {entry}=surfaces.tide;
    if (tideGrip(surfaces.tide,w,inputZ,dt,jumpPressed,crouchPressed,surfaces)) return;
    // Stepping off the marked descent starts the same lower as F. A
    // deliberate jump is still free. Keep forward from peeling the hands
    // off the wall during the short free fall between the two grips.
    if (!w.action && !w.y && !jumpPressed && w.vz<0 && inputZ<0 &&
        w.z>=entry.back && w.z+dt*w.vz<=entry.back+.04 && Math.abs(w.x-entry.x)<entry.w/2-.45) lower=true;
    if (w.dropTarget)inputX=inputZ=0;
  }
  if (w.adventureMoves && stepTraversal(w,inputX,inputZ,dt,traversalYaw,jumpPressed,crouchPressed,lower,course,surfaces,jumpHeld)) {
    if (forwardMantle && !w.action && w.wallRise && w.vaultTime < VAULT_END) {
      const target = mantlePace(w,inputX,inputZ,pace);
      if (target) {
        w.movingClimb = 1;
        setMantleExit(w,target);
      }
    }
    return;
  }
  if (w.vaultTime < VAULT_END) {
    const approachingGrip = w.vaultOnto === CLIMB_ONTO && w.vaultTime < GRIP_TIME;
    // Read live direction through the grip. Lock the finishing speed
    // before the final Hermite segment starts, to avoid moving its root.
    const target = w.movingClimb && !lower && !crouchHeld ? mantlePace(w,inputX,inputZ,pace) : 0;
    const release = w.vaultOnto === HAND_VAULT ? RUNNING_PLANT : .65;
    if (w.movingClimb && climbPhase(w) < release && w.vaultExitSpeed !== target)
      setMantleExit(w,target);
    // Earlier replays used forward movement as the pull-up input.
    if (w.traversalVersion < 16 && w.vaultOnto === CLIMB_ONTO && w.vaultTime < .15 && w.vaultTop - w.vaultStartY >= 1.62 &&
        (lower || (!w.vaultGapCatch && w.run > .5 && Math.hypot(inputX,inputZ) < .1))) keepGrip(w,surfaces,lower);
    if (finishingHurdle && crouchPressed) w.jumpBuffer = 0;
    else if (jumpPressed && (finishingHurdle || (!w.vaultOnto && w.vaultTime > VAULT_END - .16))) w.jumpBuffer = .19;
    advanceVault(w, dt);
    // A shifted grip can finish just one shoe inside the side edge.
    // Remember only a held diagonal that would turn straight back out.
    if (w.vaultTime === VAULT_END && w.movingClimb && w.vaultOnto === CLIMB_ONTO && w.speed > 4.1) {
      const acrossZ = Math.abs(w.vx) > Math.abs(w.vz);
      const shift = w.wallRise ? w.wallShift :
        acrossZ ? w.vaultEndZ-w.vaultStartZ : w.vaultEndX-w.vaultStartX;
      const side = acrossZ ? inputZ : inputX;
      if (shift*side < -.05 && inputX*w.vx + inputZ*w.vz > .65*w.speed)
        w.cornerStride = Math.atan2(inputX*w.vz-inputZ*w.vx, inputX*w.vx+inputZ*w.vz);
    }
    // Decide exactly once, as the hands take weight. A held jump never
    // generates another takeoff and can be released during the pull-up.
    if (w.traversalVersion >= 16 && approachingGrip && w.vaultTime >= GRIP_TIME &&
        ((!jumpHeld && !target) || lower || faceAt(surfaces,w.face)?.gripOnly) &&
        (w.vaultGapCatch || w.vaultTop - w.vaultStartY >= 1.54)) {
      keepGrip(w, surfaces, lower);
      if (w.action) return;
    }
    const highClimb = w.vaultOnto === CLIMB_ONTO || w.vaultOnto === CLIMB_OVER;
    if (highClimb || w.vaultOnto === HAND_VAULT) {
      const remaining = (1 - w.vaultTime / VAULT_END) * (highClimb ? climbDuration(w) : vaultDuration(w));
      if (crouchHeld) w.climbJumpQueued = 0;
      else if (jumpPressed && w.jumpTime === JUMP_END && remaining <= 0.22) w.climbJumpQueued = 1;
      // The planted finishing step can load the jump. Keep takeoff and
      // flight on the normal jump clock once the climb gives up the root.
      if (w.climbJumpQueued && w.y === 0 && remaining <= JUMP_LOAD / 2) {
        w.climbJumpQueued = 0;
        w.jumpTime = 0;
        w.leap = speedBlend(w.vaultExitSpeed, 0.45, 2.6);
      }
      if (w.jumpTime < JUMP_END) w.jumpTime = Math.min(JUMP_LOAD, w.jumpTime + dt);
      // The climb may have started in a sprint or a sidestep. Match its
      // finishing step to the forward exit speed before returning to input.
      if (w.vaultTime > 0.72 * VAULT_END) {
        const blend = 1 - Math.exp(-18 * dt);
        const exitRun = speedBlend(w.vaultExitSpeed, JOG_SPEED, CAPTURE_SPEED);
        const exitJog = speedBlend(w.vaultExitSpeed, WALK_SPEED, JOG_SPEED) - exitRun;
        w.run += (exitRun - w.run) * blend;
        w.jog += (exitJog - w.jog) * blend;
        w.leftStep *= 1 - blend; w.rightStep *= 1 - blend; w.backStep *= 1 - blend;
        w.shownLeft *= 1 - blend; w.shownRight *= 1 - blend; w.shownBack *= 1 - blend;
      }
    }
    return;
  }
  const airborne = w.y > 0;
  const rollDeck=surfaces.rollDeck;
  const timedRoll=rollDeck && w.z<=rollDeck.front && w.z>=rollDeck.back;
  if ((w.combatMoves || timedRoll) && airborne) {
    w.rollTap = jumpPressed && w.verticalVelocity < 0 && !w.edgeGrace ?
      (timedRoll?rollDeck.rollWindow:ROLL_BUFFER) : Math.max(0, w.rollTap - dt);
    if (crouchPressed) w.rollTap = 0;
  }
  const oldFeet = w.groundY + w.y;
  const previousSpeed = w.speed, oldVX = w.vx, oldVZ = w.vz;
  const recovery = w.impact ? (w.impactTime += dt) / w.impactDuration : 1;
  if (recovery >= 1) w.impact = 0;
  const responsive = w.traversalVersion >= 12;
  const landing = w.jumpTime >= JUMP_LAND && w.jumpTime < JUMP_END;
  const startSlide = (crouchPressed || w.slideQueued) && stance !== 'crouchOnly' && !inCover &&
    (!landing || continuing) && slideReady(w);
  if (startSlide && landing && w.impact === SOFT) w.impact = 0;
  // land() has already braked on small targets. A second press can use
  // that compression immediately. Rolls and heavy falls still need recovery.
  if (responsive && !airborne && !crouchHeld && (jumpPressed || (landing && w.jumpBuffer)) &&
      (w.impact === PRECISION || w.impact === SOFT)) w.impact = 0;
  const rolling = w.impact === ROLL || w.impact === SHOULDER;
  const recovering = !!w.impact && recovery < (rolling ? .94 : LANDING_RELEASE);
  if (jumpPressed && (recovering || airborne || landing)) {
    // A walk-off has no jump clock. Don't carry a missed edge press
    // through the recovery from a drop to the floor below.
    const descending = airborne && w.verticalVelocity < 0;
    w.jumpBuffer = w.traversalVersion >= 15 && w.wallKick ? .285 :
      responsive && descending && w.jumpTime < JUMP_LAND ? LANDING_BUFFER :
      descending && w.launchFoot ? .245 : .19;
  }
  if (crouchPressed) w.jumpBuffer = 0;
  const receiving = w.jumpTime < JUMP_LAND + RECEIVING_STEP;
  const rebound = !!w.launchFoot && !w.impact && !w.narrow && !crouchHeld && w.speed > 2 &&
    (responsive ? landing : receiving) && inputX * w.vx + inputZ * w.vz > .5 * w.speed;
  const contact = rebound ? REBOUND_CONTACT : responsive ? 0 : RECEIVING_STEP;
  if (!airborne && !recovering && w.jumpBuffer && w.jumpTime >= JUMP_LAND + contact) {
    jumpPressed = true; w.jumpBuffer = 0; w.jumpTime = JUMP_END;
  }
  if (recovering) {
    jumpPressed = crouchHeld = false;
    if (w.impact === PRECISION || w.impact === DEEP || w.impact === HARD || (w.impact === STUMBLE && recovery < .36)) inputX = inputZ = 0;
    if (rolling) {
      const carry = Math.max(.01,w.speed);
      inputX = w.vx/carry; inputZ = w.vz/carry; pace = 'run';
    }
  }
  // Use actual running speed so releasing Shift in the same tick as the
  // crouch press still carries momentum. Consume that press until release.
  if (startSlide && !recovering) {
    w.jumpTime = JUMP_END;
    w.slideRemaining = SLIDE_GLIDE;
    w.slideHeld = 1;
  }
  if (!approachingFloor) w.slideQueued = 0;
  if (w.slideHeld) crouchHeld = false;
  // Start loading a leap directly from the moving tuck if the rising head
  // will clear the entire launch. Under a beam the slide remains in charge.
  const fromCrouch = allowCrouchJump && w.crouch > 0 && !w.slide && !crouchHeld;
  // Allow a tap just before the trailing edge of a gate. Recheck headroom
  // every tick, and expire the press if the exit never opens.
  if (w.combatMoves && w.slide>0 && jumpPressed && w.speed>2 && continuing && !airborne)
    w.slideJumpBuffer = .14;
  else w.slideJumpBuffer = Math.max(0,w.slideJumpBuffer-dt);
  if ((jumpPressed || w.slideJumpBuffer) && (w.slide > .14 || fromCrouch) && !airborne && w.jumpTime === JUMP_END &&
      roomToStand(w.x,w.z,course,w.groundY) &&
      clearPath(w,w.vx*.44,w.vz*.44,STANDING_HEIGHT+.4,course,surfaces)) {
    w.slideRemaining = w.slideJumpBuffer = w.jumpBuffer = 0;
    // A regular crouch uses the jump anticipation to rise. Only a
    // moving slide gets the forward impulse at toe-off.
    w.slideJump = Number(!fromCrouch);
    if (w.combatMoves && w.slideJump) {
      // The left heel is out front. The tucked right leg drives the jump.
      w.launchFoot = -1;
      w.touchIn = LANDING_LOOKAHEAD;
      w.touchSurface = w.rebound = 0;
    }
    w.jumpTime = 0;
    w.leap = fromCrouch ? speedBlend(w.speed, .45, 2.6) : 1;
    jumpPressed = false;
  }
  const gliding = w.slideRemaining > 0 && !airborne;
  w.slideRemaining = gliding ? Math.max(0, w.slideRemaining - dt) : 0;
  const slideLoad = w.combatMoves && w.slideJump ? SLIDE_LOAD : JUMP_LOAD;
  w.slide = gliding ? Math.min(1, w.slide + dt / SLIDE_DROP) : Math.max(0, w.slide - dt / (w.slideJump ? slideLoad : SLIDE_RISE));
  // Sliding off a short deck leaves the hips low during edge grace.
  // Keep the jump available if the rising head clears the exit.
  const edgeSlide = jumpPressed && w.edgeGrace > 0 && w.combatMoves && w.slide > .14 &&
    continuing && roomToStand(w.x,w.z,course,w.groundY+w.y) &&
    clearPath(w,w.vx*.32,w.vz*.32,STANDING_HEIGHT+w.y+.4,course,surfaces);
  if (jumpPressed && w.edgeGrace > 0 && !crouchHeld && (w.crouch === 0 || edgeSlide) && w.jumpTime === JUMP_END) {
    if (edgeSlide) { w.slideJump = 1; w.launchFoot = -1; }
    if (responsive) w.jumpBuffer = 0;
    if (w.combatMoves && pace === 'run' && sprintEdge(w,surfaces,course)) {
      w.edgeLeap = 1;
      w.launchFoot = pushFoot(w,0);
    }
    w.jumpTime = JUMP_LOAD;
    w.leap = speedBlend(w.speed, 0.45, 2.6) * Math.max(0, 1 - w.leftStep - w.rightStep - w.backStep);
    w.edgeGrace = 0;
  }
  if (w.edgeGrace) {
    w.edgeGrace = Math.max(0, w.edgeGrace - dt);
    // A rounding remainder must not steal the next tap from a landing roll.
    if (w.traversalVersion >= 22 && w.edgeGrace < 1e-9) w.edgeGrace = 0;
  }
  let canStand = roomToStand(w.x, w.z, course, w.groundY);
  if (canStand && w.slide > 0 && !gliding) {
    // Check the rest of the rise so we don't start standing just before
    // travelling under a low beam.
    const ahead = SLIDE_RISE * w.slide;
    const x = w.x + w.vx * ahead, z = w.z + w.vz * ahead;
    canStand = allowedTravel(w.x, x, w.z, w.groundY + STANDING_HEIGHT, true, course) === x &&
      allowedTravel(w.z, z, x, w.groundY + STANDING_HEIGHT, false, course) === z;
  }
  const crouching = !airborne && (crouchHeld || (w.crouch > 0 && !canStand)) && w.jumpTime >= JUMP_END;
  const rise = w.slideJump || w.jumpTime < JUMP_LOAD ? slideLoad : w.slide > 0 ? SLIDE_RISE : inCover ? .24 : .50;
  w.crouch = Math.max(w.slide, crouching ? Math.min(1, w.crouch + dt / (inCover ? .23 : .42)) : Math.max(0, w.crouch - dt / rise));
  const canTakeOff = !airborne && !recovering && !crouching && w.crouch === 0 && w.jumpTime >= JUMP_END;
  const action = jumpPressed || vaultPressed;
  // A single jump press stays eligible through the load and reachable flight.
  // Let a released stick coast into a catch, but respect braking or steering away.
  const intent = Math.hypot(inputX, inputZ);
  const coast = airborne && intent < 0.1 && !surfaces.requireIntent;
  // A tap keeps reaching along its launch direction even after the
  // shoulder sweep has stopped the runner at the rim.
  const reachUp = w.highJump && intent < .1;
  const dx = reachUp ? w.airX : coast ? w.vx : inputX, dz = reachUp ? w.airZ : coast ? w.vz : inputZ;
  const approach = w.vx * dx + w.vz * dz;
  const headingLength = reachUp ? 1 : coast ? w.speed : intent;
  // A wall kick can meet a lip before the wall-to-wall timer ends.
  // Keep the departure lock and the ordinary reach and clearance tests.
  const offCorner = !!w.wallTurn && w.turnAngle > 0 && w.wallKick > 0 && w.verticalVelocity < 0;
  const overGap = airborne && w.jumpTime > JUMP_LOAD && w.jumpTime < JUMP_LAND && w.jumpOriginY > w.groundY + 0.21;
  // On a diagonal kick the runner can reach a moving lip while the
  // departure wall is still locked out. Never re-grab the wall itself.
  const toDeck = overGap && !offCorner && w.wallKick>0 && w.verticalVelocity<0 && !!surfaces.movingGrips;
  // The release lock prevents regrabbing the same bar. A different bar
  // already had priority in stepTraversal. Free the hands for a deck
  // only on the descending part of a swing across a gap.
  const carryOntoDeck = canCarryOntoDeck(w);
  const swingLanding = !!w.barFlight && carryOntoDeck && overGap && w.verticalVelocity < 0;
  const freeHands = !w.gripLock || swingLanding;
  const reaching = (!w.wallKick || offCorner || toDeck) && freeHands && !w.slideJump && !crouchHeld && w.jumpTime > 0 && w.jumpTime < JUMP_LAND &&
    approach > 0.35 * headingLength && approach >= (offCorner || toDeck ? .58 : .75) * w.speed * headingLength;
  // A near miss can stop forward speed at the face before the hands descend
  // to the lip. Continued input into that face still asks for the grip.
  // A glancing hit cancels just the inward component. The remaining
  // tangent can be fast, even while the stick still points into the lip.
  const glancing = carryOntoDeck && (overGap || (w.forwardMantle && airborne)) &&
    w.airSpeed < 0 && !w.slideJump && approach >= 0;
  const pushingFace = freeHands && (!w.wallKick || offCorner || toDeck) && intent > 0.1 &&
    (w.speed < 0.35 || glancing || (offCorner && Math.abs(approach) < .1)) && !crouchHeld;
  // A launch from a descending cable reaches the lip faster than a
  // level swing. The hand reach test still accounts for the full drop.
  const line = w.barFlight && surfaces.zipLine;
  const fromLine = line && w.poleZ <= line.startZ && w.poleZ >= line.endZ;
  const gapCatch = overGap && (reaching || pushingFace) && w.verticalVelocity < 0 &&
    w.verticalVelocity > (fromLine ? -8.4 : -6.8);
  const catching = !w.launchPad && reaching && !overGap && (airborne || w.jumpTime <= JUMP_LOAD) && w.verticalVelocity > -1.8;
  // A descending jump can still meet a solid face before touchdown.
  const meetFace = w.traversalVersion >= 17 && airborne && !overGap && !w.slideJump && !w.barFlight &&
    (!w.launchPad || w.verticalVelocity < 0) &&
    w.jumpTime > JUMP_LOAD && w.jumpTime < JUMP_LAND && (reaching || (pushingFace && w.airSpeed < 0));
  const ledgeCatch = catching || gapCatch || meetFace ||
    (reachUp && freeHands && !crouchHeld && !lower && w.verticalVelocity <= .8);
  const automatic = !!w.autoHurdle && canTakeOff && !action && adventure && pace === 'run' &&
    !lower && !inCover && !w.narrow && !w.impact && w.speed > CAPTURE_SPEED && intent >= .7 &&
    approach > .95 * w.speed * intent;
  const hurdle = automatic && startSprintHurdle(w, dx / intent, dz / intent, dt, course, surfaces);
  const probe = canTakeOff || catching, requested = (canTakeOff && action) || ledgeCatch;
  const windowVault = !!surfaces.windows && !hurdle && !lower && !inCover && !crouchHeld &&
    (canTakeOff || ledgeCatch) && checkWindowVault(w,dx,dz,course,surfaces,requested || automatic,automatic);
  const commit = requested || hurdle || (windowVault && automatic);
  const rail = windowVault || hurdle || (probe && checkVault(w, dx, dz, course, commit, surfaces));
  // A jump still travelling into a bar can catch it on the way down.
  // Leave ordinary falls, rails and blocked landings to collision.
  const lateBar = forwardMantle && !w.wallKick && !w.barFlight && !w.slideJump &&
    ((meetFace && reaching) || gapCatch);
  const climb = !rail && (probe || lateBar) && checkClimb(w, dx, dz, course, commit, surfaces, !probe);
  const runningPlant = carryOntoDeck && pace === 'run' && intent >= .65 && !lower && !crouchHeld && !w.wallKick;
  const ascent = (canTakeOff || ledgeCatch) && !rail && !climb
    ? checkLedge(w, dx, dz, course, surfaces, commit, canTakeOff && vaultPressed, ledgeCatch, gapCatch, runningPlant, toDeck) : 0;
  w.climbReady = Number(canTakeOff && ((windowVault && w.speed < .1) || climb || ascent === CLIMB_ONTO) && !action);
  w.vaultReady = Number(canTakeOff && !w.climbReady && (rail || ascent === HAND_VAULT) && !commit);
  w.stepVaultReady = Number(canTakeOff && ascent === STEP_VAULT && !action);
  if (w.explorerMoves && surfaces.explorer && canTakeOff && !inCover && !crouchHeld && !w.crouch &&
      atFirstGrip(w,surfaces.explorer.holds[0],inputX,inputZ,course)) w.climbReady=1;
  if (surfaces.climbs && !rail && !climb && !ascent && freeHands && !inCover && !crouchHeld &&
      !lower && !w.crouch && !w.slide && !w.impact && !w.launchPad && !w.barFlight && !w.wallKick &&
      w.verticalVelocity > -7) {
    const reach = action || jumpHeld || (intent > .1 && w.jumpTime < JUMP_LAND);
    if ((canTakeOff || reach) && checkHighClimb(w,inputX,inputZ,course,surfaces,reach)) {
      if (reach) {
        advanceHighClimb(w,inputX,inputZ,dt,pace === 'run',jumpHeld,false,course,surfaces);
        return;
      }
      w.climbReady = 1;
    }
  }
  if (commit) {
    if (rail || climb || ascent === CLIMB_ONTO || ascent === HAND_VAULT || (ascent === STEP_VAULT && w.vaultTime < VAULT_END)) {
      w.launchPad = 0;
      if (w.vaultOnto === HAND_VAULT && !w.movingClimb && w.speed > 2.65) w.vaultExitSpeed = w.speed * .87;
      if (offCorner || toDeck) w.wallKick = 0;
      if (swingLanding) w.barFlight = w.barReach = w.gripLock = w.fall = 0;
      w.vaultGapCatch = Number(gapCatch);
      w.impact = w.jumpBuffer = 0;
      if (ledgeCatch) {
        const travelX = w.vaultEndX - w.x, travelZ = w.vaultEndZ - w.z;
        w.vaultEntrySpeed = Math.max(0, (w.vx * travelX + w.vz * travelZ) / Math.hypot(travelX, travelZ));
        w.vaultJumpTime = w.jumpTime;
        w.vaultEntryHeight = oldFeet - w.vaultStartY;
        w.vaultEntryVerticalSpeed = w.verticalVelocity;
        w.jumpTime = JUMP_END;
        w.verticalVelocity = w.stepJumpTop = 0;
      }
      // The leading shoe accepts the landing shortly after its usual stride contact.
      const stride = mixGaits(STRIDE, JOG_STRIDE, runStride(w.speed), w.jog, w.run);
      const contact = mixGaits(WALK_CONTACT.left, JOG_CONTACT.left, RUN_CONTACT.left, w.jog, w.run) + 0.02;
      const travel = Math.hypot(w.vaultEndX - w.x, w.vaultEndZ - w.z);
      // A low hurdle lengthens a single step. Either foot can receive it.
      const next = hurdle && w.vaultOnto === STEP_VAULT
        ? Math.round((w.phase + .64 - contact) * 2) / 2 + contact
        : Math.round(w.phase + VAULT_TOUCHDOWN * travel / stride - contact) + contact;
      w.vaultPhaseRate = (next - w.phase) / (VAULT_TOUCHDOWN * VAULT_END);
      if (carryOntoDeck && (w.vaultOnto === CLIMB_ONTO || w.movingClimb) && !w.vaultFromWall &&
          !offCorner && !toDeck && !w.wallKick && !lower && !crouchHeld && !faceAt(surfaces,w.face)?.gripOnly) {
        const target = mantlePace(w,inputX,inputZ,pace);
        if (target || w.movingClimb) {
          w.movingClimb = 1;
          setMantleExit(w,target);
        }
      }
      advanceVault(w, dt);
      return;
    }
    if (canTakeOff && jumpPressed) prepareJump(w, rebound, receiving);
  }
  const oldTime = w.jumpTime;
  const quick = w.combatMoves && !w.launchPad && !w.rebound && !w.slideJump && !w.crouch;
  const loadRate = quick ? JUMP_LOAD / COMBAT_LOAD : JUMP_LOAD / slideLoad;
  const launch = oldTime <= JUMP_LOAD && oldTime + dt*loadRate > JUMP_LOAD;
  const airDt = launch ? (oldTime + dt * loadRate - JUMP_LOAD) / loadRate : dt;
  const rate = oldTime < JUMP_LOAD ? loadRate :
    oldTime < JUMP_LAND && w.airDuration ? JUMP_FLIGHT / w.airDuration : 1;
  w.jumpTime = Math.min(JUMP_END, oldTime + dt*rate);
  const flying = airborne || launch;
  const pad = w.launchPad ? surfaces.pads?.[w.launchPad-1] : undefined;
  const loading = w.forwardMantle && oldTime <= JUMP_LOAD && !airborne && !pad && !w.slideJump && !w.rebound;
  const aimX = loading && (intent >= .1 ? inputX/intent : Math.sin(facingYaw ?? w.yaw));
  const aimZ = loading && (intent >= .1 ? inputZ/intent : Math.cos(facingYaw ?? w.yaw));
  const overhead = loading && overheadReach(w,aimX,aimZ,course);
  if (launch && pad) {
    // The requested height determines the impulse. The normal sweep,
    // landing prediction and fall classification still own the flight.
    w.jumpOriginY = oldFeet;
    w.verticalVelocity = Math.sqrt(2 * w.gravity * pad.rise);
    w.airDuration = 2 * w.verticalVelocity / w.gravity;
    w.jumpTime = JUMP_LOAD + airDt * JUMP_FLIGHT / w.airDuration;
    beginFlight(w);
  } else if (launch) {
    w.jumpOriginY = oldFeet;
    if (w.slideJump) {
      const boost = Math.min(1.2, (w.traversalVersion >= 6 ? RUN_SPEED + 0.8 : 4.95) / Math.max(1,w.speed));
      w.vx *= boost; w.vz *= boost; w.speed *= boost;
    }
    // Running uphill needs the full arc. Reserve the short directed push
    // for slow approaches and individual steps, including side entries.
    const uphill = forwardMantle && intent && approach > STEP_PUSH_SPEED * intent &&
      uphillTakeoff(w.x, w.z, inputX / intent, inputZ / intent, w.speed * JUMP_LOAD / loadRate, surfaces);
    // Keep the push through a close jump even when the wall has already
    // stopped the approach. The ordinary sweep still blocks travel until
    // the feet clear the top and a reverse input cancels the push.
    const lip = forwardMantle && intent>=.5 && !w.slideJump
      ? parapetAhead(w.x,w.z,inputX/intent,inputZ/intent,oldFeet,surfaces,course) : 0;
    const ahead = intent && !uphill ? jumpSupportAhead(w.x, w.z, inputX / intent, inputZ / intent, surfaces, oldFeet) : 0;
    const rise = ahead - oldFeet;
    if (lip || (rise > 0.03 && rise <= 0.39 && intent)) {
      const dx = inputX / intent, dz = inputZ / intent;
      const speed = Math.max(w.vx * dx + w.vz * dz, (lip ? JOG_SPEED : STEP_PUSH_SPEED) * Math.min(1, intent));
      w.stepJumpX = speed * dx;
      w.stepJumpZ = speed * dz;
      w.stepJumpTop = lip || ahead;
      if (lip) w.edgeLeap = 1;
    }
    if (pace !== 'walk' && pushFromDeck(w,inputX,inputZ,surfaces,forwardMantle ? course : undefined)) w.edgeLeap=1;
    if (overhead && !w.stepJumpTop && !w.edgeLeap && !uphill) {
      w.highJump = 1;
      w.airDuration = 2 * Math.sqrt(2 * HIGH_JUMP_RISE / w.gravity);
      w.speed = Math.max(.45, (overhead - .48) / (w.airDuration * .5));
      w.vx = aimX * w.speed; w.vz = aimZ * w.speed;
      w.jumpTime = JUMP_LOAD + airDt * JUMP_FLIGHT / w.airDuration;
    } else if ((w.combatMoves || uphill || w.edgeLeap) && (!w.stepJumpTop || lip || surfaces.continuousStairs)) {
      if (w.combatMoves && !airborne && pace === 'run' && sprintEdge(w,surfaces,course)) w.edgeLeap = 1;
      w.airDuration = w.edgeLeap ? EDGE_FLIGHT : COMBAT_FLIGHT;
      if (w.edgeLeap) {
        const boost = Math.min(1.15, 6.55 / w.speed);
        w.vx *= boost; w.vz *= boost; w.speed *= boost;
      }
      w.jumpTime = JUMP_LOAD + airDt * JUMP_FLIGHT / w.airDuration;
    }
    w.verticalVelocity = w.gravity * (w.airDuration || JUMP_FLIGHT) / 2;
    // The stride is relative to the deck until toe-off. Capture the
    // resulting world velocity before establishing the steering axis.
    if(w.supportVZ || w.supportVY) {
      w.vz+=w.supportVZ;
      w.speed=Math.hypot(w.vx,w.vz);
      w.verticalVelocity+=w.supportVY;
      w.airDuration=2*w.verticalVelocity/w.gravity;
      w.jumpTime=JUMP_LOAD+airDt*JUMP_FLIGHT/w.airDuration;
      w.supportVZ=w.supportVY=0;
    }
    if (facingYaw !== undefined || w.highJump) beginFlight(w);
  }
  if (w.stepJumpTop > 0 && flying) {
    if (w.verticalVelocity <= 0 || inputX * w.stepJumpX + inputZ * w.stepJumpZ < -0.01) w.stepJumpTop = 0;
    else {
      const squared = w.stepJumpX ** 2 + w.stepJumpZ ** 2;
      const missing = Math.max(0, 1 - (w.vx * w.stepJumpX + w.vz * w.stepJumpZ) / squared);
      w.vx += missing * w.stepJumpX;
      w.vz += missing * w.stepJumpZ;
      w.speed = Math.hypot(w.vx, w.vz);
      if (oldFeet > w.stepJumpTop) w.stepJumpTop = 0;
    }
  }
  let nextFeet = flying ? oldFeet + airDt * (w.verticalVelocity - (.5*w.gravity) * airDt) : oldFeet;
  if (flying) w.verticalVelocity -= w.gravity * airDt;
  // The horizontal sweep stops entry into a low passage. Check upward
  // travel separately when the jump starts directly under an overhang.
  if (w.airDuration && nextFeet > oldFeet) {
    for (const p of course) {
      const limit = p.y - STANDING_HEIGHT;
      if (limit < oldFeet || limit >= nextFeet || !insidePart(p,w.x,w.z,RADIUS)) continue;
      // The shoulder envelope can overlap the lip before the head does.
      // Keep the horizontal sweep at full width while reaching up beside it.
      if (surfaces.faces && !insidePart(p,w.x,w.z,HEAD_RADIUS)) {
        let lip = false;
        for (const face of surfaces.faces) if (face.platform === p) { lip = true; break; }
        if (lip) continue;
      }
      nextFeet = limit;
      w.verticalVelocity = 0;
      w.jumpTime = JUMP_LOAD + JUMP_FLIGHT/2;
      w.airDuration = w.edgeLeap = w.highJump = 0;
    }
  }
  const guide = guideBeam(w, surfaces, inputX, inputZ);
  const alongZ = guide && guide.w < guide.front - guide.back;
  const across = alongZ ? inputX : inputZ, along = alongZ ? inputZ : inputX;
  const push = guide && w.narrow && Math.abs(across) > .65 && Math.abs(along) < .55 * Math.abs(across)
    ? Math.sign(across) : 0;
  // A brief correction or diagonal input shifts the weight. Only a
  // sustained side step commits to leaving. Jump always bypasses the hold.
  w.beamPush = push ? push * Math.min(STEP_OFF_TIME, Math.max(0, push * w.beamPush) + dt) : 0;
  const guided = guide && Math.abs(w.beamPush) < STEP_OFF_TIME;
  const leanInput = guided && w.narrow ? Math.max(-1, Math.min(1, across * (alongZ ? -Math.cos(w.yaw) : Math.sin(w.yaw)))) : 0;
  w.beamLean += (leanInput - w.beamLean) * (1 - Math.exp(-10 * dt));
  if (guided) {
    if (alongZ) inputX = 0;
    else inputZ = 0;
  }
  const amount = Math.min(1, Math.hypot(inputX, inputZ));
  // Look around at rest without pivoting. During a jump, face the actual
  // flight path so pulling back brakes the leap without spinning the body.
  let desired = facingYaw ?? w.yaw;
  if (adventure || facingYaw === undefined) {
    desired = amount || blockedZ ? Math.atan2(inputX, blockedZ || inputZ) : w.yaw;
    if (adventure && flying) desired = w.speed > .35 ? Math.atan2(w.vx, w.vz) : w.yaw;
  }
  if (w.cornerStride) {
    // Plant the first sprint step along the pull-up direction. A fresh
    // turn or jump gives control back immediately, including off the edge.
    const distance = Math.hypot(w.x-w.vaultEndX, w.z-w.vaultEndZ);
    const normal = Math.atan2(w.vaultEndX-w.vaultHandX, w.vaultEndZ-w.vaultHandZ);
    if (!adventure || pace !== 'run' || amount < .65 || w.speed < 4.1 || w.y || w.crouch || w.slide ||
        w.jumpTime !== JUMP_END || distance >= SPRINT_STRIDE*.5 ||
        Math.cos(desired-normal-w.cornerStride) < .995) w.cornerStride = 0;
    else {
      desired -= w.cornerStride * (1-speedBlend(distance, SPRINT_STRIDE*.25, SPRINT_STRIDE*.5));
      inputX = amount*Math.sin(desired);
      inputZ = amount*Math.cos(desired);
    }
  }
  const angle = Math.atan2(Math.sin(desired - w.yaw), Math.cos(desired - w.yaw));
  // A cover dash brakes into a short knee slide. Keep sprint steering
  // while lowering so the regular long slide cannot overrun the wall.
  const dash = inCover && adventure && pace === 'run';
  const grounded = w.traversalVersion >= 10 && facingYaw !== undefined && !flying && !guided && !w.narrow &&
    (!w.crouch || dash) && !w.slide && !w.impact && !w.balance && w.jumpTime === JUMP_END;
  // A held forward sprint follows the view around an arc. A change of
  // movement direction still plants the outside foot and brakes.
  if (w.cameraSprint && grounded && adventure && pace === 'run' && !inCover && !w.cutFoot &&
      amount > .9 && Math.cos(desired - facingYaw) > .999 && w.speed > JOG_SPEED &&
      (followingSprint || (Math.abs(angle) < .2 && w.vx*inputX + w.vz*inputZ > .9*w.speed))) {
    w.followingSprint = 1;
  }
  if (grounded && armed && !w.followingSprint) beginCut(w,inputX,inputZ,angle,adventure,mode==='combat',dt);
  else w.cutFoot=w.cutTime=0;
  const guard=grounded && armed && !adventure ? 1 : 0;
  w.guard+=Math.sign(guard-w.guard)*Math.min(Math.abs(guard-w.guard),dt*6);
  let turnRate;
  if (w.cutFoot && w.cutSprint && adventure)
    turnRate=3.4+10.6*speedBlend(w.cutTime,.055,.24);
  else if (adventure && !flying && !gliding && !rolling) turnRate = 13 - 4 * w.run;
  else if (armed && !gliding && !rolling && amount) turnRate=13;
  else if (grounded) turnRate = !amount && w.speed < .3 ? 5.4 : 8 - 2.5 * w.run;
  else if (rolling || gliding) turnRate = rolling ? .45 : 1.25;
  else if (facingYaw === undefined) turnRate = flying ? .85 : 3.5;
  else turnRate = flying ? 3.5 : 7 - 2.5 * w.run;
  const aim = facingYaw !== undefined && amount && !flying ? angle * (1 - Math.exp(-16 * dt)) : angle;
  const turn = Math.sign(aim) * Math.min(Math.abs(aim), turnRate * dt);
  // How much further the stick asks the body to turn. Only the pose reads
  // it, to plant an unarmed about-turn. Nothing in the simulation does.
  w.turnAsk = grounded && adventure && !armed && amount > .35 ? angle - turn : 0;
  const alignment = Math.max(0, Math.cos(angle));
  const balancing = !flying && ((w.narrow && w.jumpTime === JUMP_END) || balancingAfterJump(w));
  const selected = typeof pace === 'boolean' ? (pace ? 'jog' : 'walk') : pace;
  const beamPace = w.traversalVersion >= 5 ? beamSpeeds[selected] : speeds.walk;
  const balancePace = balancing && onBalanceBeam(w, surfaces) ? beamPace : speeds.walk;
  const freePace = selected === 'run' && w.traversalVersion < 6 ? previousRun :
    mode==='combat' && selected==='jog' ? combatJog : speeds[selected];
  // The low corner step stays tucked while covering a walking stride.
  const coverWalk = inCover && selected === 'walk';
  const velocity = crouching && !dash && !coverWalk ? speeds.crouch : balancing ? balancePace :
    guided && !flying && w.jumpTime === JUMP_END ? beamPace : freePace;
  const oldX = w.x, oldZ = w.z;
  let nextSpeed;
  if (rolling && recovering && !flying) {
    nextSpeed = w.speed * Math.exp(-ROLL_DRAG*dt);
    const scale = nextSpeed / Math.max(w.speed,.001);
    w.vx *= scale; w.vz *= scale;
    w.x += w.vx*dt; w.z += w.vz*dt;
  } else if (gliding) {
    // Carry the incoming momentum, with limited steering and stronger
    // braking when the player lets go or pulls back.
    const excess = w.traversalVersion >= 6 ? Math.max(0, w.speed - (w.combatMoves && approach > 0 ? RUN_SPEED : CAPTURE_SPEED)) : 0;
    const drag = (approach > 0 ? 1.65 : w.traversalVersion >= 6 ? 5.45 : 4.2) + 12 * excess;
    nextSpeed = Math.max(0, w.speed - drag * dt);
    const heading = Math.atan2(w.vx, w.vz) + turn;
    const vx = Math.sin(heading) * nextSpeed, vz = Math.cos(heading) * nextSpeed;
    w.x += (w.vx + vx) * 0.5 * dt;
    w.z += (w.vz + vz) * 0.5 * dt;
    w.vx = vx; w.vz = vz;
  } else if (facingYaw !== undefined) {
    // The view can turn instantly. Rotate the velocity target with the
    // hips so an abrupt camera sweep never commands a backward stride.
    if (w.followingSprint && Math.abs(angle) > Math.abs(turn)) {
      const heading = w.yaw + turn;
      nextSpeed = moveRelative(w, Math.sin(heading)*amount, Math.cos(heading)*amount, heading, turn, velocity, flying, dt, grounded, adventure);
    } else {
      nextSpeed = moveRelative(w, inputX, inputZ, desired, turn, velocity, flying, dt, grounded, adventure);
    }
  } else {
    const targetSpeed = velocity.forward * amount * (0.22 + 0.78 * alignment);
    const rate = acceleration(w, velocity === speeds.run, targetSpeed <= w.speed, flying);
    nextSpeed = w.speed + Math.sign(targetSpeed - w.speed) * Math.min(Math.abs(targetSpeed - w.speed), rate * dt);
    const travel = (nextSpeed + w.speed) * 0.5 * dt;
    const heading = w.yaw + turn * 0.5;
    w.x += Math.sin(heading) * travel;
    w.z += Math.cos(heading) * travel;
    w.vx = Math.sin(w.yaw + turn) * nextSpeed;
    w.vz = Math.cos(w.yaw + turn) * nextSpeed;
  }
  if (guided) {
    const center = alongZ ? guide.x : (guide.front + guide.back) * .5;
    const offset = (alongZ ? oldX : oldZ) - center;
    const target = w.narrow ? Math.max(-1, Math.min(1, across)) * (.032 + .06 * Math.abs(w.beamPush)) : 0;
    const rate = w.narrow ? 12 : 15;
    const step = Math.max(-2.4 * dt, Math.min(2.4 * dt, (target - offset) * (1 - Math.exp(-rate * dt))));
    const sideSpeed = Math.abs(step) < .00001 ? 0 : step / dt;
    if (alongZ) { w.x = oldX + step; w.vx = sideSpeed; }
    else { w.z = oldZ + step; w.vz = sideSpeed; }
    nextSpeed = Math.hypot(w.vx, w.vz);
  }
  const wall = w.adventureMoves && !guided && guideWall(w,surfaces,inputX,inputZ,flying);
  if (wall) {
    const alongZ = Math.abs(inputZ)>Math.abs(inputX);
    const offset = alongZ ? wall.x-oldX : (wall.front+wall.back)*.5-oldZ;
    const gap = Math.abs(offset)-(alongZ ? wall.w : wall.front-wall.back)*.5;
    const correction = Math.sign(offset)*Math.max(-1.45,Math.min(1.45, (gap-WALL_OFFSET)*13));
    if (alongZ) { w.x=oldX+correction*dt; w.vx=correction; }
    else { w.z=oldZ+correction*dt; w.vz=correction; }
    nextSpeed=Math.hypot(w.vx,w.vz);
  }
  let distance = (nextSpeed + w.speed) * 0.5 * dt;
  // A half tilt at jogging pace is already a full walking stride. Scale
  // below walking speed only, or the legs take tiny double-time steps.
  let movingAmount = adventure ? Math.min(1, amount * Math.max(1, velocity.forward / WALK_SPEED)) : amount;
  if (course.length || surfaces.length) {
    // While loading a jump, keep the head outside a reachable overhang.
    // Walking and crouching still use the full opening below the deck.
    const lifting = (surfaces.faces || w.highJump) && w.jumpTime < JUMP_LAND && (!flying || w.verticalVelocity>0);
    const apex = overhead ? HIGH_JUMP_RISE : lifting ? (flying ? w.verticalVelocity**2/(2*w.gravity) : w.gravity*COMBAT_FLIGHT**2/8) : 0;
    const top = nextFeet + bodyHeight(w.crouch) + apex;
    const reach = Math.max(oldFeet, nextFeet) + (flying ? 0.002 : 0.21);
    // A late slide may reach the beam before the head drops below it.
    // Clip the head's travel until clear, but only lose momentum on solids.
    const low = gliding ? nextFeet + CROUCH_HEIGHT : top;
    const extension = 0.52 * crouchBlend(w.slide);
    const descending = forwardMantle && flying && w.verticalVelocity < 0;
    const targetX = descending ? clearDeckFace(oldX, w.x, oldZ, true, nextFeet, RADIUS, surfaces) : w.x;
    const feet = forwardMantle ? Math.max(oldFeet, nextFeet) : -Infinity;
    let solidX = sweepGround(oldX, allowedTravel(oldX, targetX, oldZ, low, true, course, feet), oldZ, true, reach, RADIUS, surfaces, flying);
    if (extension) solidX = slideFootTravel(oldX, solidX, oldZ, true, extension * Math.sin(w.yaw), nextFeet, course, surfaces);
    const x = top > low ? allowedTravel(oldX, solidX, oldZ, top, true, course, feet) : solidX;
    const targetZ = descending ? clearDeckFace(oldZ, w.z, x, false, nextFeet, RADIUS, surfaces) : w.z;
    let solidZ = sweepGround(oldZ, allowedTravel(oldZ, targetZ, x, low, false, course, feet), x, false, reach, RADIUS, surfaces, flying);
    if (extension) solidZ = slideFootTravel(oldZ, solidZ, x, false, extension * Math.cos(w.yaw), nextFeet, course, surfaces);
    const z = top > low ? allowedTravel(oldZ, solidZ, x, top, false, course, feet) : solidZ;
    if (x !== w.x || z !== w.z) {
      if (!w.launchPad) w.airSpeed = -1;
      if (solidX !== w.x) w.vx = 0;
      if (solidZ !== w.z) w.vz = 0;
      w.x = x;
      w.z = z;
      nextSpeed = Math.hypot(w.vx, w.vz);
      distance = Math.hypot(x - oldX, z - oldZ);
      movingAmount = Math.min(movingAmount, nextSpeed / velocity.lateral);
    }
  }
  let support = groundAt(w.x, w.z, surfaces, !flying || surfaces.continuousStairs, 0.09, flying ? Math.max(oldFeet, nextFeet) + 0.002 : Infinity);
  if (forwardMantle && oldFeet > support && (nextFeet <= oldFeet || w.jumpOriginY > support))
    support = Math.max(support, barSupport(w.x, w.z, w.vx, w.vz, oldFeet, nextFeet, course, w.jumpOriginY));
  // The walk grade can put the pelvis a few centimetres below the tread at
  // toe-off. Keep climbing until the descending arc actually meets the top.
  // On a continuous grade the landing can be uphill of the apex.
  // Compare the two vertical rates so the runner meets the rising ground.
  if (flying && w.verticalVelocity > 0 && nextFeet <= support &&
      (!surfaces.continuousStairs || launch || nextFeet-oldFeet > support-w.groundY))
    support = Math.min(w.groundY, support);
  if (!flying && Math.abs(support - w.groundY) <= 0.21) {
    const riseLimit = (surfaces.gradeSpeed ?? (w.traversalVersion >= 6 ? 1.9 : 2.5)) * dt;
    support = w.groundY + Math.max(-riseLimit, Math.min(riseLimit, support - w.groundY));
  }
  const drop = w.groundY - support;
  if (!flying && drop > .21) {
    // A landing near the far edge can leave less than REBOUND_CONTACT
    // on the deck. Spend the buffered press on that last supported foot.
    if (w.traversalVersion >= 22 && rebound && w.jumpBuffer) {
      w.jumpBuffer = 0;
      prepareJump(w, rebound, receiving);
    }
    if (w.jumpTime < JUMP_LOAD) {
      // Finish the load as the supporting toe leaves the deck.
      if (w.combatMoves && pace === 'run' && drop > .45 && sprintEdge(w,surfaces,course)) w.edgeLeap = 1;
      w.jumpTime = JUMP_LOAD;
    } else if (w.jumpTime >= JUMP_LAND && (w.launchFoot || responsive)) {
      // Discard the old flight prediction before arming a walk-off jump.
      w.jumpTime = JUMP_END;
      w.launchFoot = w.rebound = w.touchSurface = 0;
      w.touchIn = LANDING_LOOKAHEAD;
    }
    if (w.jumpTime === JUMP_END) {
      if (w.traversalVersion >= 22) w.edgeGrace = EDGE_GRACE;
      else if (nextSpeed > WALK_SPEED) w.edgeGrace = responsive ? .10 : .08;
    }
  }
  if ((flying && nextFeet > support + 1e-7) || (!flying && drop > 0.21)) {
    w.y = Math.max(0, nextFeet - support);
    // Hold the last flight pose when the landing is below the takeoff point.
    if ((responsive ? w.jumpTime : oldTime) < JUMP_END) w.jumpTime = Math.min(w.jumpTime, JUMP_LAND - 0.001);
  } else {
    w.edgeGrace = 0;
    if (flying) w.jumpTime = Math.max(JUMP_LAND, w.jumpTime);
    w.y = w.verticalVelocity = w.stepJumpTop = 0;
    distance = Math.hypot(distance, flying ? 0 : drop);
  }
  const impactSpeed = flying && !w.y ? Math.sqrt(Math.max(0,2*w.gravity*(oldFeet-support) + (w.fall || 0)**2)) : 0;
  w.groundY = support;
  w.fall = w.y ? Math.max(0,-w.verticalVelocity) : 0;
  if (flying && !w.y) w.launchPad = 0;
  const bounce = surfaces.pads && !w.adventureMoves && !w.y && !w.launchPad && !inCover &&
    padContact(surfaces.pads,w.x,support,w.z);
  if ((w.launchFoot || w.airSpeed >= 0) && flying) {
    if (w.y) anticipateLanding(w, surfaces, forwardMantle ? course : emptyCourse);
    else w.touchIn = 0;
  }
  // A sprint out of a slide can take the same receiving step as a running
  // jump. Walk-offs still have no recorded push, and land() checks runway.
  const runningJump = !!forwardMantle && w.airSpeed > 2.1 && (!w.slideJump || pace === 'run');
  const runOut = runningJump && !crouchHeld && !lower && inputX*w.vx + inputZ*w.vz > .5*nextSpeed;
  const rollRequested = (!timedRoll && jumpHeld) || w.rollTap > 0;
  // Tip the torso into the upcoming roll before contact. Only land() can
  // commit the roll, after checking the actual drop and clear ground.
  if (w.combatMoves || timedRoll) {
    let prepare = false;
    if (w.y && w.verticalVelocity<0 && (rollRequested || runOut) && nextSpeed>2) {
      const fall = -w.verticalVelocity;
      const contact = w.airSpeed>=0 || w.launchFoot ? w.touchIn :
        (Math.sqrt(fall*fall+(2*w.gravity)*w.y)-fall)/w.gravity;
      const dropSquared = (fall+w.gravity*contact)**2 - ((.5*w.gravity)*w.airDuration)**2;
      prepare = contact<.18 && ((rollRequested && dropSquared>4.5**2 && dropSquared<=8.15**2) ||
        runningRoll(w,dropSquared,nextSpeed,runOut));
    }
    w.rollPrep = prepare ? Math.min(1,w.rollPrep+dt*7) : Math.max(0,w.rollPrep-dt*10);
  }
  floorInfo(w,surfaces,dt);
  const onBeam = onBalanceBeam(w, surfaces);
  if (flying && !w.y && !bounce) {
    w.slideJump = 0;
    // A higher takeoff alone must not turn a level jump into a drop.
    // Remove the launch energy before classifying the height lost.
    const duration = w.airDuration || (runningJump ? JUMP_FLIGHT : 0);
    const dropSpeed = duration ? Math.sqrt(Math.max(0, impactSpeed**2 - ((.5*w.gravity)*duration)**2)) : impactSpeed;
    // A beam has room for a full stride. Carry the landing foot straight
    // into the walk while short precision targets and large drops still brake.
    if (w.traversalVersion >= 4 && onBeam && dropSpeed <= 4.5) {
      const scale = beamPace.forward / Math.max(beamPace.forward, nextSpeed);
      w.vx *= scale;
      w.vz *= scale;
      nextSpeed *= scale;
    } else {
      w.speed = nextSpeed;
      land(w,dropSpeed,nextSpeed,surfaces,course,rollRequested,runOut,impactSpeed);
      if (w.combatMoves && w.impact && dropSpeed>4.5) {
        // A tap just before landing normally rolls. If the timber leaves
        // no runway, keep the tap for the same recovery as a grounded press.
        if (w.rollTap && !crouchHeld && (w.impact === STUMBLE || w.impact === DEEP) && intent >= .1)
          w.queuedLedgeY = checkClimb(w,inputX,inputZ,course,false,surfaces,true,BAR_RECOVERY_REACH);
        w.jumpBuffer = 0;
      }
      nextSpeed = w.speed;
    }
  }
  const lean = Math.max(-1,Math.min(1,turn / (dt*3))) * Math.min(1,nextSpeed / CAPTURE_SPEED);
  w.bank += (lean-w.bank)*(1-Math.exp(-10*dt));
  if (grounded && !w.y && !onBeam) {
    transferWeight(w, oldVX, oldVZ, turn, dt);
    // Bank into sustained turns. A planted reversal already has its own lean.
    const bend = adventure && !w.cutFoot ? Math.max(-1, Math.min(1, turn / (4 * dt))) *
      speedBlend(nextSpeed, 1.8, RUN_SPEED) : 0;
    w.curveLean += (bend - w.curveLean) * (1 - Math.exp(-(bend * w.curveLean < 0 ? 16 : 10) * dt));
    pivot(w, turn, angle - turn, !amount && nextSpeed < .02 && w.weight < .12, dt);
  } else if (!w.y && !onBeam && (w.crouch || w.jumpTime <= JUMP_LOAD)) {
    releaseFootwork(w, dt);
  } else clearFootwork(w);
  const accel = grounded ? w.drive : Math.max(-1,Math.min(1,(nextSpeed-previousSpeed)/(4*dt)));
  w.pitch += (accel-w.pitch)*(1-Math.exp(-8*dt));
  if (w.y > 0 || nextSpeed < 0.1) w.slideRemaining = 0;
  w.yaw += turn;
  // Look into the turn while the planted leg still governs body rotation.
  const lookTarget = Math.max(-0.65, Math.min(0.65, (angle - turn) * 0.72));
  w.lookYaw += (lookTarget - w.lookYaw) * (1 - Math.exp(-13 * dt));
  if (Math.abs(w.lookYaw) < 0.0001) w.lookYaw = 0;
  w.speed = nextSpeed;

  // Use shorter steps while starting and turning. Weight scales the authored
  // stride, so compensate its playback distance during the blend.
  // Keep the gait tied to actual speed through acceleration, braking and turns.
  // Fade the incoming sprint into a brisk walk without introducing jog flight.
  const beamWeight = w.traversalVersion >= 8 && !onBeam ? w.balance : Number(onBeam && w.traversalVersion >= 5);
  const walkLimit = WALK_SPEED + beamWeight * (beamSpeeds.run.forward - WALK_SPEED);
  const fast = forwardGait(w, nextSpeed, walkLimit);
  const turnWeight = grounded || facingYaw === undefined ? 0 : Math.min(0.45, Math.abs(turn) / dt * 0.09);
  const movingWeight = facingYaw !== undefined ? movingAmount : Math.max(w.run, 0.40 + 0.60 * alignment);
  // Blend a shorter forward walk on the flight. Its distance-driven clock
  // then advances by one half-cycle per tread, keeping heel strikes in order.
  let stepLength = 1;
  if (!flying && nextSpeed > 0) for (const p of surfaces) {
    if (p.kind !== 'tread' || Math.abs(w.x - p.x) > p.w / 2 || w.z < p.back || w.z > p.front) continue;
    const stride = 2 * Math.hypot(p.front - p.back, p.travelBack - p.travelFront);
    const forwardShare = Math.max(0, 1 - w.leftStep - w.rightStep - w.backStep);
    stepLength -= (1 - Math.min(1, stride / STRIDE)) * Math.abs(w.vz) / nextSpeed * forwardShare * (1 - fast);
    break;
  }
  if (Math.abs(w.bank) < .0001) w.bank = 0;
  if (Math.abs(w.pitch) < .003 && !accel) w.pitch = 0;
  // Keep taking steps while braking. Dropping to idle with residual
  // velocity makes the soles skate and overspeeds the last half stride.
  const brakingStep = forwardMantle && (w.impact === SOFT || w.impact === STUMBLE);
  const coastWeight = grounded || brakingStep ? Math.min(1, nextSpeed / 1.9) : fast;
  const targetWeight = Math.max(turnWeight, movingAmount ? movingWeight : coastWeight) * (1 - 0.40 * crouchBlend(w.crouch)) * stepLength;
  w.weight += Math.sign(targetWeight - w.weight) * Math.min(Math.abs(targetWeight - w.weight), dt * (amount ? 4.5 : 3.8));
  const frontStride = mixGaits(STRIDE, JOG_STRIDE, runStride(nextSpeed), w.jog, w.run);
  const intendedSide=w.cutFoot ? inputX*Math.cos(w.yaw)-inputZ*Math.sin(w.yaw) : 0;
  // A released stick leaves the facing mode while the body still travels.
  const coasting = adventure && !amount && w.weight > 0;
  const clipStride = facingYaw === undefined ? frontStride : directionalStride(w, frontStride, dt, adventure,intendedSide, coasting);
  // Extend the contact distance for a full-speed armed sidestep. Simply
  // speeding up the short walking cycle produced four cycles per second.
  const stride = armed ? Math.max(clipStride, Math.min(1.48,nextSpeed / 2.14)) : clipStride;
  const travel = grounded ? distance : Math.max(distance, Math.abs(turn) * 0.26);
  // A tucked pivot trades feet once. Feeding the full yaw arc into a
  // short, low-weight crouch stride can spin through several walk cycles.
  const rawStep = inCover && !adventure && !flying
    ? Math.min(dt * 1.85, Math.max(distance, Math.abs(turn) * .12) / Math.max(.58, stride * w.weight))
    : travel / (stride * Math.max(w.weight, 0.32));
  const phaseStep=armed && grounded ? Math.min(rawStep,dt*2.25) : rawStep;
  if (oldTime <= JUMP_LOAD && w.jumpTime > JUMP_LOAD) {
    // The free leg reaches for the next contact. Legacy tapes always used
    // the left leg for both ends of the animated jump.
    const contact = landingPhase(w);
    const duration = w.airDuration || JUMP_FLIGHT;
    const nextContact = Math.round(w.phase + phaseStep / dt * duration - contact) + contact;
    w.flightPhaseRate = Math.max(0, nextContact - w.phase) / duration;
  }
  w.phase += flying ? phaseStep * (1 - w.leap) + w.flightPhaseRate * (w.launchFoot ? airDt : dt) * w.leap : phaseStep;
  // A held gait keeps its own stride length. The shown clock runs apart by
  // the difference until he walks on, or nothing of the walk is left to see.
  if (!w.weight) w.shownLead = 0;
  else if (coasting && facingYaw !== undefined) {
    const held = mixedStride(w.shownLeft, w.shownRight, w.shownBack, frontStride);
    const length = armed ? Math.max(held, Math.min(1.48,nextSpeed / 2.14)) : held;
    let step = travel / (length * Math.max(w.weight, 0.32));
    if (armed && grounded) step = Math.min(step, dt*2.25);
    w.shownLead += (step - phaseStep) * (flying ? 1 - w.leap : 1);
  } else w.shownLead *= Math.exp(-6 * dt);
  if (w.launchFoot && flying && !w.y) {
    // A higher step or lower roof changes the duration of the flight.
    const contact = landingPhase(w);
    w.phase = Math.round(w.phase - contact) + contact;
    w.shownLead = 0;
  }
  if (bounce) {
    // Absorb the incoming fall, then spend the last part of the crouch
    // on the pad before toe-off. A held jump cannot add a second impulse.
    w.launchPad = bounce;
    w.impact = w.jumpBuffer = w.edgeGrace = w.stepJumpTop = w.rollTap = w.rollPrep = 0;
    w.slideRemaining = w.slideJumpBuffer = w.slideQueued = w.slideJump = 0;
    prepareJump(w,false,false);
    w.jumpTime = REBOUND_LOAD;
  }
}

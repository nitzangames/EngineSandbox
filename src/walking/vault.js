import { BAR_TOE_MARGIN, CROUCH_HEIGHT, HEAD_RADIUS, insidePart, partHit, projectTop, RADIUS, STANDING_HEIGHT, supportsFeet } from './course.js';
import { deckX, deckZ, deckHit, faceAt, faceCount, groundAt } from './ground.js';
import { rayBox } from '../rayBox.js';
import { JUMP_END, JUMP_FLIGHT, JUMP_LAND, JUMP_LOAD, JUMP_GRIP_HEIGHT } from './jump.js';
import { VAULT_END } from './walkerData.js';
export { VAULT_END } from './walkerData.js';
export const SPEED_VAULT = 1, KONG_VAULT = 2, LAZY_VAULT = 3, SPRINT_HURDLE = 4, WINDOW_VAULT = 5, STAIR_MANTLE = 6, WALL_PULL = 7;
export const RUNNING_PLANT = .46;
const RUN_STEP_DEPTH = 1.06, RUN_STEP_RISE = .48;
function clearsOnFoot(w) {
  return w.vaultJumpTime && w.vaultTop - w.vaultStartY - w.vaultEntryHeight <= RUN_STEP_RISE;
}
export function vaultDuration(w) {
  if (w.vaultStyle === WINDOW_VAULT) return windowDuration(w.vaultExitSpeed);
  if (w.vaultStyle === SPRINT_HURDLE)
    return Math.hypot(w.vaultEndX - w.vaultStartX, w.vaultEndZ - w.vaultStartZ) / w.vaultEntrySpeed;
  if (w.movingClimb && w.vaultOnto === HAND_VAULT) return clearsOnFoot(w) ? .30 : .35;
  if (w.combatMoves && w.vaultOnto === HAND_VAULT) return .62;
  if (w.vaultOnto) return MANTLE_DURATION;
  if (w.vaultStyle === SPEED_VAULT) return .74;
  if (w.vaultStyle === KONG_VAULT) return .75;
  if (w.vaultStyle === LAZY_VAULT) return .83;
  return VAULT_END;
}
export const MANTLE_DURATION = 1.12;
export const HAND_VAULT = 1, STEP_VAULT = 2, CLIMB_OVER = 3, CLIMB_ONTO = 4;
export const CLIMB_DURATION = 2.18;
// A moving crossing has a short pull, a fall from the supported peak and
// one receiving step. Keep the two hand plants and the shoe on their
// authored phases, even when the drop takes longer than the pull.
const BAR_PULL = .50, BAR_LAND = .08, BAR_PEAK = .71, BAR_CONTACT = .94;
function barFlight(w) {
  return Math.sqrt(2 * (w.vaultTop - w.vaultStartY - .06) / 9.81);
}
export function climbDuration(w) {
  if (w.vaultStyle === WALL_PULL) return 1.14;
  if (w.vaultOnto === HAND_VAULT) return vaultDuration(w);
  if (w.movingClimb && w.vaultOnto === CLIMB_OVER) return BAR_PULL + barFlight(w) + BAR_LAND;
  if (w.movingClimb) return w.wallRise ? .74 : .66;
  if (w.combatMoves && w.vaultOnto === CLIMB_ONTO) return w.wallRise ? .74 : .82;
  if (w.vaultFromWall) return 1.26 + .65*Math.max(0,w.vaultTop-w.vaultStartY-1);
  return w.wallRise ? 1.77 : CLIMB_DURATION;
}
export function climbPhase(w) {
  const u = w.vaultTime / VAULT_END;
  if (!w.movingClimb || w.vaultOnto !== CLIMB_OVER || u === 1) return u;
  const flight = barFlight(w);
  const time = u * (BAR_PULL + flight + BAR_LAND);
  if (time < BAR_PULL) return BAR_PEAK * time / BAR_PULL;
  if (time < BAR_PULL + flight) return BAR_PEAK + (BAR_CONTACT - BAR_PEAK) * (time - BAR_PULL) / flight;
  return BAR_CONTACT + (1 - BAR_CONTACT) * (time - BAR_PULL - flight) / BAR_LAND;
}
export const MIN_CLIMB_RISE = 1.15;
export const MAX_CLIMB_RISE = 1.82, WALL_REACH_DISTANCE = .68;
// Shooter can plant both hands just above head height on solid cover.
// Higher lips still require a real jump to bring the feet within reach.
const SHOOTER_MANTLE_RISE = 1.95;
export const CLIMB_GRIP_INSET = 0.07;
// Outside wrist + palm width. Move the grip inward within a shoulder's
// reach, leaving the runner's starting position unchanged.
export const GRIP_MARGIN = .42;
export function gripShift(tangent, low, high) {
  if (high - low < 2 * GRIP_MARGIN) return Infinity;
  return Math.max(low + GRIP_MARGIN, Math.min(high - GRIP_MARGIN, tangent)) - tangent;
}

// A sprint jump can gather just inside a corner while the shoulder still
// overlaps the face. Project the approach to body contact so a runner
// passing clear of the end never gets pulled back onto the wall.
export function canGatherCorner(w, nx, nz, gap, room, toward) {
  if (!(w.forwardMantle || w.combatMoves) || w.speed < 4.1 || toward < .75 || room < -.15 ||
      w.slideJump || w.wallKick || w.barFlight) return false;
  const closing = w.vx*nx + w.vz*nz;
  const along = Math.abs(w.vz*nx - w.vx*nz);
  return closing >= .75*w.speed && along * Math.max(0, gap-RADIUS) < (room+RADIUS)*closing;
}

const CLIMB_STANDOFF = 0.39, CLIMB_LANDING = 1.10;
const BOUND_HEIGHT = 0.30;
// Fractions of the action where ground support transfers to and from the rail.
export const VAULT_TOE_OFF = 0.10, VAULT_TOUCHDOWN = 0.89;
// Sweep a circular body against the rectangular part. The four rounded
// corners leave room to pass an upright on a diagonal.
function crossesPart(x, z, dx, dz, distance, p) {
  if(p.w<=0)return false;
  if(p.orientation){
    const {c,s}=p.orientation,u=x-p.x,v=z-p.z;
    x=p.x+c*u-s*v;z=p.z+s*u+c*v;
    const localX=c*dx-s*dz;
    dz=s*dx+c*dz;dx=localX;
  }
  if (rayBox(x, 0, z, dx, 0, dz, p.x, 0, p.z, p.w + 2 * RADIUS, 1, p.d) <= distance ||
      rayBox(x, 0, z, dx, 0, dz, p.x, 0, p.z, p.w, 1, p.d + 2 * RADIUS) <= distance) return true;
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
    const cx = p.x + i * p.w / 2 - x, cz = p.z + j * p.d / 2 - z;
    const t = Math.max(0, Math.min(distance, cx * dx + cz * dz));
    if ((cx - t * dx) ** 2 + (cz - t * dz) ** 2 <= RADIUS ** 2) return true;
  }
  return false;
}

function palmX(crossX, dx, dz) {
  return crossX - .43 * Math.sign(dz) - .12 * dx / Math.abs(dz);
}

// Cross the middle of the sill halfway through the motion. A late press
// shortens the approach, never the space reserved for the landing.
function windowDuration(speed) {
  return .72 - .12 * Math.min(1, speed / 5.7);
}

// Shift early enough to clear the elbows and finish with zero lateral
// speed before the hips cross the opening.
const WINDOW_ALIGN = .8;
function windowShift(offset, travel, cross) {
  const u = Math.min(1, travel / (WINDOW_ALIGN * cross));
  return offset * (1-u) ** 2;
}

function clearWindowPath(w, sill, course, ground, head,
  dx, dz, cross, length, offset) {
  let x = w.x, z = w.z;
  // Sweep short segments along the same curve used by advanceVault,
  // then a single straight segment through the landing.
  const steps = offset ? 5 : 0;
  for (let i = 1; i <= steps + 1; i++) {
    const along = i > steps ? length + .18 : WINDOW_ALIGN * cross * i / steps;
    const shift = windowShift(offset, along, cross) - offset;
    const nextX = w.x + dx*along + dz*shift, nextZ = w.z + dz*along - dx*shift;
    const distance = Math.hypot(nextX-x, nextZ-z);
    const ux = (nextX-x)/distance, uz = (nextZ-z)/distance;
    for (const p of course) {
      if (p === sill || p.y >= head || p.y+p.h <= w.groundY) continue;
      if (crossesPart(x,z,ux,uz,distance,p)) return false;
    }
    if (!clearGroundPath(x,z,ux,uz,distance,w.groundY+.02,ground)) return false;
    x = nextX; z = nextZ;
  }
  return true;
}

export function checkWindowVault(w, dx, dz, course,
  ground, start, automatic) {
  const intent = Math.hypot(dx,dz);
  if (!ground.windows || w.slideJump || w.wallKick || w.barFlight) return false;
  const idle = intent < .1;
  if (idle && (automatic || w.y || w.speed > .35)) return false;
  const inputX = idle ? Math.sin(w.yaw) : dx/intent, inputZ = idle ? Math.cos(w.yaw) : dz/intent;
  const approach = w.vx*inputX + w.vz*inputZ;
  if (inputX*Math.sin(w.yaw) + inputZ*Math.cos(w.yaw) < .45) return false;
  const exitSpeed = Math.max(1.6, approach);
  const stride = exitSpeed * windowDuration(exitSpeed) / 2;
  for (const sill of ground.windows) {
    const side = sill.w < sill.d, span = side ? sill.d : sill.w;
    let normal = side ? inputX : inputZ;
    if (Math.abs(normal) < .70) continue;
    const top = sill.y+sill.h, depth = side ? sill.w : sill.d;
    if (top-w.groundY < .70 || top-w.groundY > .95 || depth > .52 || w.groundY+w.y >= top) continue;
    let distance = (side ? sill.x-w.x : sill.z-w.z) / normal;
    const gap = distance*Math.abs(normal) - depth/2;
    if (gap < RADIUS-.001 || distance > Math.max(1.17,stride+.05) || (automatic && distance < stride-.12)) continue;
    // Collision removes inward velocity at the face, leaving only a
    // sideways component even when the stick points into the opening.
    const atSill = !automatic && !w.y && gap <= RADIUS+.2;
    if (idle && !atSill) continue;
    if (approach < .65*w.speed && !(atSill && (side ? w.vx : w.vz)*normal >= -.01)) continue;
    dx = inputX; dz = inputZ;
    let x = w.x+dx*distance, z = w.z+dz*distance;
    let offset = side ? z-sill.z : x-sill.x;
    let lateral = 0;
    if (span < 4*RADIUS) {
      // An automatic sprint needs a clear lane. With a deliberate press,
      // allow a short step across from either edge of the opening.
      if (Math.abs(offset) > span/2 - (automatic ? RADIUS+.04 : 0)) continue;
      distance *= Math.abs(normal);
      normal = Math.sign(normal);
      dx = side ? normal : 0; dz = side ? 0 : normal;
      x = sill.x; z = sill.z;
      lateral = (w.x-x)*dz - (w.z-z)*dx;
      if (Math.abs(lateral) > span/2-.20) continue;
      offset = 0;
    }
    // Reserve the elbow and the balancing arm through the full jamb depth.
    if (span/2-Math.abs(offset) < .54 + .5*depth*Math.abs((side ? dz : dx)/normal)) continue;
    const length = distance + Math.max(stride, 1.12/Math.abs(normal));
    const endX = x+dx*(length-distance), endZ = z+dz*(length-distance);
    const apex = w.y+Math.max(0,w.verticalVelocity)**2/(2*w.gravity);
    const head = w.groundY + STANDING_HEIGHT + Math.max(.60,apex);
    if (!clearWindowPath(w,sill,course,ground,head,dx,dz,distance,length,lateral)) continue;
    let blocked = false;
    for (let i=-1;i<=1;i+=2) for (let j=-1;j<=1;j+=2) {
      const shoe = groundAt(endX+dx*i*.2+dz*j*.18,endZ+dz*i*.2-dx*j*.18,ground,true);
      if (Math.abs(shoe-w.groundY)>.05) blocked = true;
    }
    if (blocked) continue;
    if (start) {
      commitAscent(w,0,dx,dz,length,distance,x,z,intent,ground,0,lateral);
      w.vaultStyle = WINDOW_VAULT;
      w.vaultTop = top;
      w.vaultEntrySpeed = Math.max(0,approach);
      w.vaultExitSpeed = exitSpeed;
      w.safety = 0;
    }
    return true;
  }
  return false;
}

// The support side and landing must be clear before committing. A thick
// block needs room for two palms and a square, moving approach.
export function checkVault(w, dx, dz, course, start, surfaces) {
  const length = Math.hypot(dx, dz);
  if (length < 0.1) return false;
  dx /= length; dz /= length;
  const normal = Math.abs(dz), side = Math.sign(dz);
  if (normal < 0.45 || dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw) < -0.01 ||
    side * Math.cos(w.yaw) < -0.1) return false;
  for (const rail of course) {
    const top = rail.y + rail.h;
    const height = top - w.groundY;
    if (rail.kind !== 'rail' || height < .64 || height > (rail.cargo ? .90 : .82)) continue;
    const modern = w.traversalVersion >= 14;
    const kong = rail.d > .26;
    if (kong && (!modern || normal < .94 || (rail.cargo ? rail.d > 1.1 : rail.d > .64 || w.speed < 2.1))) continue;
    // A side sweep needs lateral travel. A square sprint over the same low rail stays a speed vault.
    const lazy = modern && !kong && height < .71 && normal < .94 && w.speed > 1.4;
    const fast = modern && !kong && !lazy && normal >= .94 && w.speed > 3.7;
    if (w.y > 0 && top - (w.groundY + w.y) < 0.22) continue;
    const toRail = (rail.z - w.z) / dz;
    const toFace = (rail.z - w.z) * side - rail.d / 2;
    if (toFace < RADIUS - 0.001 || toFace > 1.04 || toRail > 1.45 + 0.08 * w.speed) continue;
    const crossX = w.x + dx * toRail;
    // Plant beside the body and slightly before its centre crosses the rail.
    // Test the actual palm and body against the usable span.
    const handX = kong ? crossX : palmX(crossX, dx, dz);
    const margin = kong ? .46 : lazy ? .72 : RADIUS;
    if (Math.abs(crossX - rail.x) > rail.w / 2 - margin) continue;
    if (Math.abs(handX - rail.x) > rail.w / 2 - 0.10) continue;
    const beyond = (rail.d / 2 + 0.84 + 0.10 * Math.max(0, w.speed - 1.32)) / normal;
    const travel = toRail + beyond;
    const clearance = w.groundY + STANDING_HEIGHT + Math.max(kong ? .58 : .45,
      w.y + Math.max(0, w.verticalVelocity) ** 2 / 19.62);
    let blocked = false;
    for (const p of course) {
      if (p !== rail && p.y < clearance && crossesPart(w.x, w.z, dx, dz, travel, p)) {
        blocked = true;
        break;
      }
    }
    if (Math.abs(groundAt(w.x+dx*travel,w.z+dz*travel,surfaces,true) - w.groundY) > .12) continue;
    if (blocked || !clearGroundPath(w.x, w.z, dx, dz, travel, w.groundY + 0.02, surfaces)) continue;
    if (!start) return true;
    w.vaultStyle = kong ? KONG_VAULT : lazy ? LAZY_VAULT : fast ? SPEED_VAULT : 0;
    w.safety = Number(w.speed < 2.05 && w.y === 0 && normal > .90 && rail.d >= .23);
    w.vaultJumpTime = 0; w.vaultOnto = 0;
    w.vaultCrossDistance = toRail;
    w.vaultTime = 0;
    w.vaultStartX = w.x; w.vaultStartZ = w.z;
    w.vaultStartY = w.groundY;
    w.vaultEndX = w.x + dx * travel; w.vaultEndZ = w.z + dz * travel;
    w.vaultHandX = handX;
    w.vaultHandZ = rail.z;
    w.vaultTop = top; w.vaultHandPitch = 0;
    w.vaultEntrySpeed = Math.min(w.vaultStyle ? 5.7 : 2.6, Math.max(0, (toFace - RADIUS) * (w.vaultStyle ? 6.8 : 4.0)), Math.max(0, w.vx * dx + w.vz * dz));
    w.vaultExitSpeed = Math.max(1.05, w.speed);
    return true;
  }
  return false;
}

// A gallery can end exactly at the open well. The runner leans into
// the opening before standing up. Keep full clearance over the landing.
function clearUnderLip(w, part, step, dx) {
  if (part.orientation || part.kind !== 'bar') return false;
  const sign = Math.sign(dx);
  const lip = step.x - sign * step.w/2;
  return Math.abs(part.x + sign * part.w/2 - lip) < .001 &&
    part.y >= Math.max(w.groundY + w.y + STANDING_HEIGHT,step.frontY + CROUCH_HEIGHT);
}

// The pull-up stays outside the lip until the feet clear it. A wall
// entirely under the roof is part of that face. Anything standing proud
// of the facade or above the slab still has to pass the sweep.
function withinRoof(p, roof) {
  // Neighbouring spans share the same lip at an inside corner. A shoulder
  // brushing the other span should not reject a grip on this one.
  if (roof?.roofBounds && p.roofBounds === roof.roofBounds) return true;
  roof=roof?.roofBounds ?? roof;
  if (!roof?.roof || roof.orientation || p.y+p.h > roof.y) return false;
  const c=Math.abs(p.orientation?.c ?? 1), s=Math.abs(p.orientation?.s ?? 0);
  const width=c*p.w+s*p.d, depth=s*p.w+c*p.d;
  const x=2*Math.abs(p.x-roof.x), z=2*Math.abs(p.z-roof.z);
  // A beam projecting into the opening is exposed even though it lies
  // completely inside the outer footprint of the building.
  if (roof.hatch && x < width+roof.hatch.w-1e-6 && z < depth+roof.hatch.d-1e-6) return false;
  return x+width <= roof.w+1e-6 && z+depth <= roof.d+1e-6;
}

// Use the stance for support and the full body radius for obstructions.
function clearLanding(w, dx, dz, distance, course, surfaces,
  minFeet = w.groundY, startX = w.x, startZ = w.z, target) {
  const platform = target?.platform;
  const tread = target?.kind === 'tread' ? target : undefined;
  const x = startX + dx * distance, z = startZ + dz * distance;
  const top = platform ? platform.y + platform.h : groundAt(x, z, surfaces);
  const stance = tread ? .145 : .19;
  for (let side = -1; side <= 1; side += 2) for (let end = -1; end <= 1; end += 2) {
    const sx = x + dx * end * .16 + dz * side * stance, sz = z + dz * end * .16 - dx * side * stance;
    if (platform) {
      if (!insidePart(platform,sx,sz)) return false;
      continue;
    }
    const shoe = groundAt(sx, sz, surfaces);
    if (shoe <= 0 || Math.abs(shoe - top) > 0.16) return false;
  }
  for (const p of course) {
    if (p === platform || p.y >= Math.max(top, w.groundY) + STANDING_HEIGHT + BOUND_HEIGHT || p.y + p.h <= minFeet) continue;
    if (withinRoof(p,platform)) continue;
    if (tread && clearUnderLip(w,p,tread,dx)) continue;
    if (partHit(p,startX,p.y,startZ,dx,0,dz,RADIUS,0) <= distance) return false;
  }
  return clearGroundPath(startX, startZ, dx, dz, distance, top + 0.16, surfaces, tread);
}

// Sweep the entry to the shifted grip as well as the crossing and both
// shoe placements. A nearby post must still block the gathering step.
export function clearAscent(w, p, nx, nz, x, z,
  depth, feet, course, surfaces, traverseRise = 0) {
  const gx = x - nx * CLIMB_STANDOFF, gz = z - nz * CLIMB_STANDOFF;
  const distance = Math.hypot(gx - w.x, gz - w.z);
  const dx = (gx - w.x) / Math.max(distance, 1e-8), dz = (gz - w.z) / Math.max(distance, 1e-8);
  for (const part of course) {
    if (p.kind === 'tread' && clearUnderLip(w,part,p,nx)) continue;
    if (part === p.platform || part.y + part.h <= feet || withinRoof(part,p.platform)) continue;
    if (traverseRise) {
      // The normal gather finishes before the lateral motion. Sweep a
      // padded strip covering both distances below the bridge. clearLanding
      // still sweeps the full height at the destination and across the lip.
      if (part.y >= feet + traverseRise + STANDING_HEIGHT + .12) continue;
      const normal = (gx-w.x)*nx + (gz-w.z)*nz, side = (gx-w.x)*nz - (gz-w.z)*nx;
      const direction = Math.sign(side);
      if (partHit(part,w.x+nx*normal/2,part.y,w.z+nz*normal/2,nz*direction,0,-nx*direction,
        RADIUS+Math.abs(normal)/2,0) <= Math.abs(side)) return false;
    } else if (part.y < p.frontY + STANDING_HEIGHT + BOUND_HEIGHT &&
        crossesPart(w.x, w.z, dx, dz, distance, part)) return false;
  }
  return clearGroundPath(w.x, w.z, dx, dz, distance, feet + .21, surfaces, p) &&
    clearGroundPath(gx, gz, nx, nz, CLIMB_STANDOFF, feet + .21, surfaces, p) &&
    clearLanding(w, nx, nz, CLIMB_STANDOFF + depth, course, surfaces, feet, gx, gz, p);
}

function clearGroundPath(x, z, dx, dz, distance, limit, surfaces, target) {
  // Clip a ramp to the interval where its top would obstruct the body.
  // Expanding this footprint also catches solids that only brush a shoulder.
  for (const p of surfaces) {
    if (p === target || Math.max(p.frontY, p.backY) <= limit) continue;
    // The shoulder spans a wider interval than the feet. The next
    // riser of this flight does not form a wall across the target step.
    if (target?.kind === 'tread' && p.kind === 'tread' && p.x === target.x && p.w === target.w &&
        Math.abs(p.frontY-target.frontY) <= .21 &&
        (Math.abs(p.front-target.back)<.001 || Math.abs(p.back-target.front)<.001)) continue;
    if(p.orientation){
      if(deckHit(p,x,z,dx,dz,RADIUS)<=distance)return false;
      continue;
    }
    let back = p.back, front = p.front;
    if (Math.min(p.frontY, p.backY) <= limit) {
      const cut = back + (front - back) * (limit - p.backY) / (p.frontY - p.backY);
      if (p.frontY > p.backY) back = cut;
      else front = cut;
    }
    // Turning sideways on stairs leaves a higher tread below the uphill
    // shoulder. Check the shoe width at the feet and the whole body above.
    const radius = target?.platform && p.kind === 'tread' && p.frontY <= limit + .18 ? .19 : RADIUS;
    if (rayBox(x, 0, z, dx, 0, dz, p.x, 0, (front + back)/2,
      p.w + 2*radius, 1, front - back + 2*radius) <= distance) return false;
  }
  return true;
}

// Cross the narrow dimension of a graspable top. The same box supplies its
// grip, foothold and far edge, including on the return trip. Return the
// candidate height so a recovery tap can track that same landing.
export function checkClimb(w, dx, dz, course, start,
  surfaces, barOnly = false, reach = w.y > 0 ? .92 : .78) {
  const input = Math.hypot(dx, dz);
  if (input < 0.1) { dx = Math.sin(w.yaw); dz = Math.cos(w.yaw); }
  else { dx /= input; dz /= input; }
  if (dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw) < -0.01) return 0;
  for (const part of course) {
    if (barOnly && part.kind !== 'bar') continue;
    const top = part.y + part.h, rise = top - w.groundY;
    if (rise < MIN_CLIMB_RISE || rise > MAX_CLIMB_RISE) continue;
    const alongX = part.w < part.d;
    const depth = alongX ? part.w : part.d, width = alongX ? part.d : part.w;
    const component = alongX ? dx : dz, normal = Math.sign(component);
    const fence = part.kind === 'wall' && !part.moving && (w.forwardMantle || w.combatMoves);
    if (depth < (fence ? .16 : .38) || depth > .95 || Math.abs(component) < .47) continue;
    const nx = alongX ? normal : 0, nz = alongX ? 0 : normal;
    if (nx * Math.sin(w.yaw) + nz * Math.cos(w.yaw) < -0.05) continue;
    const distance = (part.x - w.x) * nx + (part.z - w.z) * nz - depth / 2;
    // Stay in flight while the shoes clear the timber. A descending
    // toe may miss the top inside the usual standing clearance.
    const timber = part.kind === 'bar' && (w.forwardMantle || w.combatMoves);
    if (timber && w.y >= rise) continue;
    if (distance < (timber ? BAR_TOE_MARGIN : RADIUS) - .001 || distance > reach) continue;
    // Gather square to the edge. Keep the body's approach to the lip inside
    // reach even when the player is coming in diagonally.
    const lateral = Math.max(-0.30, Math.min(0.30, (dx * nz - dz * nx) * distance / Math.abs(component)));
    const edgeX = w.x + nx * distance + nz * lateral, edgeZ = w.z + nz * distance - nx * lateral;
    if (Math.abs((edgeX - part.x) * nz - (edgeZ - part.z) * nx) > width / 2 - 0.42) continue;
    // Leave a running stride for the dismount. Test that whole path
    // before committing the hands, including the extra landing distance.
    const movingBar = timber && input >= .1;
    const landing = CLIMB_LANDING + (movingBar ? .65 : 0);
    const endX = edgeX + nx * (depth + landing), endZ = edgeZ + nz * (depth + landing);
    // Sweep the gathering step and the straight crossing separately. This
    // keeps the end posts, overhead clearance, and the landing authoritative.
    const gatherX = edgeX - nx * CLIMB_STANDOFF, gatherZ = edgeZ - nz * CLIMB_STANDOFF;
    const gather = Math.hypot(gatherX - w.x, gatherZ - w.z);
    const ax = (gatherX - w.x) / Math.max(gather, 1e-9), az = (gatherZ - w.z) / Math.max(gather, 1e-9);
    const crossing = CLIMB_STANDOFF + depth + landing;
    let blocked = false;
    for (const p of course) {
      if (p === part || p.y >= top + STANDING_HEIGHT || p.y + p.h <= w.groundY) continue;
      if (crossesPart(w.x, w.z, ax, az, gather, p) || crossesPart(gatherX, gatherZ, nx, nz, crossing, p)) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    if (!clearGroundPath(w.x, w.z, ax, az, gather, w.groundY + 0.02, surfaces) ||
      !clearGroundPath(gatherX, gatherZ, nx, nz, crossing, w.groundY + 0.02, surfaces) ||
      Math.abs(groundAt(endX, endZ, surfaces) - w.groundY) > 0.02) continue;
    if (!start) return top;
    w.movingClimb = Number(movingBar);
    w.vaultOnto = CLIMB_OVER; w.vaultTime = w.vaultJumpTime = 0;
    w.vaultStartX = w.x; w.vaultStartZ = w.z; w.vaultStartY = w.groundY;
    w.vaultEndX = endX; w.vaultEndZ = endZ; w.vaultEndY = w.groundY;
    w.vaultHandX = edgeX + nx * CLIMB_GRIP_INSET; w.vaultHandZ = edgeZ + nz * CLIMB_GRIP_INSET;
    w.vaultTop = top; w.vaultHandPitch = 0; w.climbDepth = depth; w.vaultCrossDistance = distance;
    w.vaultEntryHeight = w.y; w.vaultEntryVerticalSpeed = w.verticalVelocity;
    w.vaultEntrySpeed = Math.min(w.speed, Math.max(0, (distance - RADIUS) * 5));
    w.vaultExitSpeed = input < 0.1 ? 0 : Math.min(1.65, Math.max(0.85, w.speed));
    return top;
  }
  return 0;
}

export function commitAscent(w, kind, dx, dz, length, crossing,
  handX, handZ, input, surfaces, handPitch = 0, windowOffset = 0) {
  w.vaultJumpTime = 0; w.vaultTime = 0; w.vaultOnto = kind;
  w.windowOffset = windowOffset;
  w.vaultStartX = w.x - dz * windowOffset; w.vaultStartZ = w.z + dx * windowOffset; w.vaultStartY = w.groundY;
  w.vaultEndX = w.vaultStartX + dx * length; w.vaultEndZ = w.vaultStartZ + dz * length;
  w.vaultEndY = groundAt(w.vaultEndX, w.vaultEndZ, surfaces, true);
  w.vaultHandPitch = handPitch; w.vaultHandX = handX; w.vaultHandZ = handZ; w.vaultTop = groundAt(handX, handZ, surfaces);
  w.vaultCrossDistance = crossing;
  w.vaultEntrySpeed = Math.max(0, Math.min(1.7, w.vx * dx + w.vz * dz));
  w.vaultExitSpeed = input < 0.1 ? 0 : Math.max(0.85, Math.min(w.speed, 1.65));
}

// Only authored crosspieces qualify. The low bound needs a longer approach
// for the trailing foot. The rail needs room beside the palm for both knees.
export function startSprintHurdle(w, dx, dz, dt,
  course, surfaces) {
  if (Math.abs(dz) < .94) return false;
  let rail, low;
  let crossing = Infinity;
  for (const p of course) {
    if (!p.hurdle || p.kind !== 'rail' || p.d > .26) continue;
    const height = p.y + p.h - w.groundY, distance = (p.z - w.z) / dz;
    if (height < .71 || height > .82 || distance < 1.1 || distance > 1.26 ||
        Math.abs(w.x + dx * distance - p.x) > p.w / 2 - .84) continue;
    rail = p;
    crossing = distance;
    break;
  }
  if (!rail) for (const p of surfaces) {
    if (!p.hurdle || p.kind !== 'landing' || p.front - p.back > .32 || p.frontY !== p.backY) continue;
    const height = p.frontY - w.groundY, distance = ((p.front + p.back) / 2 - w.z) / dz;
    if (height < .12 || height > .30 || distance < 1.5 || distance > 1.66 ||
        Math.abs(w.x + dx * distance - p.x) > p.w / 2 - .4) continue;
    low = p;
    crossing = distance;
    break;
  }
  if (!rail && !low) return false;
  // A whole number of fixed steps keeps the last tick at sprint speed.
  // Reserve space for the next stride on the far side.
  const step = w.speed * dt;
  const travel = Math.round(2 * crossing / step) * step;
  const exit = travel + RADIUS;
  for (const part of course) {
    if (part !== rail && part.y + part.h > w.groundY && part.y < w.groundY + STANDING_HEIGHT + .45 &&
        crossesPart(w.x, w.z, dx, dz, exit, part)) return false;
  }
  if (!clearGroundPath(w.x, w.z, dx, dz, exit, w.groundY + .02, surfaces, low)) return false;
  for (let i = -1; i <= 1; i++) {
    const d = travel + i * RADIUS;
    for (let side = -1; side <= 1; side++) {
      const ground = groundAt(w.x + dx*d + dz*side*.18, w.z + dz*d - dx*side*.18, surfaces, true);
      if (Math.abs(ground - w.groundY) > .02) return false;
    }
  }
  const x = w.x + dx * crossing;
  commitAscent(w, rail ? 0 : STEP_VAULT, dx, dz, travel, crossing,
    rail ? palmX(x, dx, dz) : x, w.z + dz * crossing, 1, surfaces);
  if (rail) w.vaultTop = rail.y + rail.h;
  w.vaultStyle = SPRINT_HURDLE;
  w.safety = w.vaultFromWall = 0;
  w.vaultEntrySpeed = w.vaultExitSpeed = w.speed;
  return true;
}

const STANDING_REACH = .78;
// At the top of a directed jump the runner can stretch both hands above
// the head. Keep ordinary mantles and the recorded race routes on their
// original timing. These distances are measured from the feet and hips.
const JUMP_REACH = .90;
// Before version 23 a short swing always ended in a stationary grip.
// Keep that timing for recorded runs, including the final bar of a chain.
export function canCarryOntoDeck(w) {
  return w.barFlight ? w.traversalVersion >= 23 : !!(w.forwardMantle || w.combatMoves);
}

// The capture clock is shorter than a combat jump. Convert it back to
// seconds before predicting where the runner will be at touchdown.
export function reachesFace(w, distance, closing, handReach = false) {
  if (w.verticalVelocity > -1.8) return true;
  const remaining = (JUMP_LAND - w.jumpTime) * (w.airDuration ? w.airDuration / JUMP_FLIGHT : 1);
  const reach = handReach ? (w.forwardMantle ? JUMP_REACH : STANDING_REACH) : RADIUS + .02;
  return distance <= reach + Math.max(0, closing) * remaining;
}

// Reuse one projection during the synchronous probe. Commit copies the
// contact coordinates, so a removed or moved box cannot leave a ghost lip.
const boxTop={kind:'landing',x:0,w:0,front:0,back:0,frontY:0,backY:0,travelFront:0,travelBack:0};

// Probe both axes for an exposed face. A seam between spans is a ledge
// only if the visible top actually rises across it.
export function checkLedge(w, dx, dz, course, surfaces, action, explicit, catching = false, gapCatch = false, sprint = false, movingOnly = false) {
  const count = faceCount(surfaces);
  const candidates = count + (w.forwardMantle || w.combatMoves ? course.length : 0);
  if (!candidates) return 0;
  const standingRise = w.adventureMoves ? MAX_CLIMB_RISE : SHOOTER_MANTLE_RISE;
  const input = Math.hypot(dx, dz);
  const stretch = w.forwardMantle && catching && input >= .1 && w.y > 0 &&
    w.verticalVelocity <= .8 && !w.launchPad && !w.wallKick && !w.barFlight && !w.slideJump;
  const handRise = stretch ? JUMP_GRIP_HEIGHT : MAX_CLIMB_RISE;
  if (input < 0.1) { dx = Math.sin(w.yaw); dz = Math.cos(w.yaw); }
  else { dx /= input; dz /= input; }
  if (dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw) < -0.05) return 0;
  for (let i = 0; i < candidates; i++) for (let axis = 0; axis < 2; axis++) {
    if (i >= count) {
      const part = course[i-count];
      if (!supportsFeet(part) || part.w < .38 || part.d < .38 ||
          part.y + part.h <= w.groundY || part.y + part.h > w.groundY + w.y + Math.max(standingRise,handRise) ||
          !insidePart(part,w.x,w.z,.93)) continue;
      projectTop(boxTop,part);
      boxTop.platform=part;
    }
    const p = i < count ? faceAt(surfaces,i) : boxTop;
    if (p.runWall || (movingOnly && !p.moving)) continue;
    const alongX = axis === 0, c=p.orientation?.c??1, s=p.orientation?.s??0;
    // Test the approach and grip in deck space, then perform the gather,
    // clearance and planted-hand motion in world space.
    const localX=deckX(p,w.x,w.z), localZ=deckZ(p,w.x,w.z);
    const component=alongX?dx*c-dz*s:dx*s+dz*c;
    const tx=alongX?s:c, tz=alongX?c:-s;
    if (Math.abs(component) < 0.65) continue;
    const sign = Math.sign(component), nx=sign*(alongX?c:s), nz=sign*(alongX?-s:c);
    const edge = alongX ? p.x - sign * p.w/2 : sign > 0 ? p.back : p.front;
    const crossing = (edge - (alongX ? localX : localZ)) * sign;
    if (crossing < (gapCatch ? 0 : 0.09) || crossing > 0.92) continue;
    const tangent = alongX ? localZ : localX;
    const low = alongX ? p.back : p.x - p.w/2, high = alongX ? p.front : p.x + p.w/2;
    // Gather onto the centre of a real tread instead of testing a wide
    // platform stance across two different elevations.
    const tread = alongX && p.kind === 'tread' && high-low >= .38 && high-low < 2*GRIP_MARGIN &&
      !!(surfaces.continuousStairs || w.forwardMantle || w.combatMoves);
    const deck = p.kind === 'landing' || tread;
    const assist = w.traversalVersion >= 9 && p.kind === 'landing';
    const room = Math.min(tangent-low, high-tangent);
    const gather = assist && sprint && catching && !gapCatch && room < GRIP_MARGIN &&
      high-low >= 2*GRIP_MARGIN && canGatherCorner(w,nx,nz,crossing,room,Math.abs(component));
    if ((!gather && room < (assist ? -.055 : 0)) || high - low < 0.28) continue;
    const shift = tread ? (high+low)/2 - tangent :
      assist && high - low >= 2 * GRIP_MARGIN ? gripShift(tangent, low, high) : 0;
    const runningCatch = gapCatch && canCarryOntoDeck(w) && !w.wallKick;
    // Accept a diagonal aimed into the deck while the body is over its
    // width. Keep the stricter check when steering out past the corner.
    const inward = runningCatch && tangent >= low && tangent <= high && Math.abs(component) >= .75;
    if (!tread && !inward && !gather && shift && (tx*dx+tz*dz) * Math.sign(shift) < -.5) continue;
    const x = w.x + nx * crossing + tx*shift;
    const z = w.z + nz * crossing + tz*shift;
    const top = p.platform ? p.frontY : groundAt(x + nx * 0.02, z + nz * 0.02, surfaces);
    const rise = top - w.groundY;
    const outside = groundAt(x - nx * .02, z - nz * .02, surfaces, !!p.platform);
    const step = (tread && rise > .21 && rise < .43) || (p === boxTop && rise > 0 && rise <= .39);
    if (!step && (p.platform ? rise <= .39 || top - outside <= .39 : rise < .43 || top - outside < .40)) continue;
    const depth = alongX ? p.w : p.front - p.back;
    const run = sprint && !p.moving && !p.gripOnly && p.kind === 'landing' && depth >= RUN_STEP_DEPTH + RADIUS && high - low >= 2 * GRIP_MARGIN;
    const shortfall = rise - w.y;
    // A descending shoe below a moving rim cannot wait for the normal
    // step allowance. The face could pass the hips before the catch.
    if (catching && shortfall < (p.moving && gapCatch ? .01 : .24) &&
        (!run || shortfall <= Math.max(0, w.verticalVelocity) ** 2 / 19.62 || (!gapCatch && rise > MIN_CLIMB_RISE))) continue;
    if (w.traversalVersion >= 17 && catching && !gapCatch) {
      // A runner landing within standing reach of a broad top can
      // already plant both hands. A wall step still needs foot contact.
      const hands = !!(w.combatMoves || w.forwardMantle) && deck &&
        rise >= MIN_CLIMB_RISE && (rise <= standingRise || (stretch && shortfall <= handRise)) && !w.wallKick && !w.barFlight;
      if (!reachesFace(w, crossing, w.vx * nx + w.vz * nz, hands)) continue;
    }
    // Across a gap, measure reach from the jumper's feet. The floor below
    // can be several metres lower than either deck.
    if (gapCatch) {
      // Allow the reach to begin a fraction of a stride earlier at a sprint.
      const lead = w.traversalVersion >= 6 ? Math.max(0, w.speed - 4.15) * .05 : 0;
      const closingSpeed = w.vx * nx + w.vz * nz;
      const atFace = w.speed < 0.35 || (runningCatch && w.airSpeed < 0 && closingSpeed < .35);
      const reach = atFace ? RADIUS + 0.02 : (stretch ? STANDING_REACH : .64) + lead;
      // Extend the arms as the chest closes the remaining distance.
      // Counting those times sequentially rejects reachable oblique jumps.
      const approachTime = Math.max(0, crossing - CLIMB_STANDOFF) / Math.max(0.35, closingSpeed);
      const reachTime = runningCatch ? Math.max(.09, approachTime) : .09 + approachTime;
      const dropToGrip = reachTime * (4.905 * reachTime - w.verticalVelocity);
      if (!deck || crossing > reach || shortfall + dropToGrip > handRise) continue;
    }
    // Once the jump lifts the hands into reach, take the lip directly.
    // The wall step uses the same threshold, measured from the current feet.
    const raisedGrip = w.traversalVersion >= 17 && catching && !gapCatch && rise > standingRise &&
      shortfall <= handRise && crossing <= (stretch ? JUMP_REACH : WALL_REACH_DISTANCE);
    const stepAcross = run && runningCatch && shortfall <= RUN_STEP_RISE && crossing >= .09;
    if (!stepAcross && deck && (gapCatch || raisedGrip || (rise >= MIN_CLIMB_RISE && rise <= standingRise))) {
      // A broad top supports the whole body after the two-hand pull-up.
      // Leave room for both palms along the lip and both feet on the deck.
      const standoff = p.platform && raisedGrip ? HEAD_RADIUS : RADIUS;
      if (depth < (p.platform ? .96 : 1.18) || (!gapCatch && crossing < standoff - .001) || crossing > (catching ? .92 : p.standingReach ?? STANDING_REACH) ||
        (!tread && (high - low < 2 * GRIP_MARGIN || (!assist && (tangent < low + .44 || tangent > high - .44)))) ||
        nx * Math.sin(w.yaw) + nz * Math.cos(w.yaw) < -0.05) continue;
      const length = crossing + Math.min(0.98, depth - RADIUS);
      const base = gapCatch ? Math.max(w.groundY, top - 1.70) :
        raisedGrip ? top - MAX_CLIMB_RISE : w.groundY;
      const startY = stretch ? Math.min(base, w.groundY + w.y) : base;
      if (shift ? !clearAscent(w, p, nx, nz, x, z, length - crossing, startY, course, surfaces) :
        !clearGroundPath(w.x, w.z, nx, nz, crossing, startY + 0.21, surfaces, p) ||
        !clearLanding(w, nx, nz, length, course, surfaces, startY, w.x, w.z, p)) continue;
      if (action) {
        commitAscent(w, CLIMB_ONTO, nx, nz, length, crossing, x + nx * CLIMB_GRIP_INSET, z + nz * CLIMB_GRIP_INSET, input, surfaces);
        // A transfer back to masonry must release the previous deck's
        // carry and grip rules as soon as the new catch starts.
        if (surfaces.movingGrips || p.moving || p.gripOnly) w.face = i < count ? i : -1;
        if (tread) w.vaultStyle = STAIR_MANTLE;
        if (p.platform) w.vaultTop = w.vaultEndY = top;
        if (shift) {
          w.vaultEndX = x + nx * (length - crossing);
          w.vaultEndZ = z + nz * (length - crossing);
          w.vaultEndY = top;
        }
        w.climbDepth = 0.64; // The first foothold stays near the lip on a broad deck.
        w.vaultStartY = startY;
        w.vaultEntryHeight = w.groundY + w.y - w.vaultStartY;
        w.vaultEntryVerticalSpeed = w.verticalVelocity;
      }
      return CLIMB_ONTO;
    }
    const handLimit = w.traversalVersion >= 17 && deck ? MIN_CLIMB_RISE : 1.05;
    if ((!stepAcross && rise > handLimit) || crossing > 0.83) continue;
    const hand = Math.max(low + 0.06, Math.min(high - 0.06, tangent + shift + (alongX ? sign : -sign) * 0.27)) - tangent - shift;
    if (depth < 0.42) continue;
    // A running step needs more deck beyond the palm. If that longer
    // path is blocked, try the original compact plant with its own sweep.
    const startY = stepAcross ? Math.max(w.groundY, top - .90) : w.groundY;
    if (stepAcross && !clearGroundPath(w.x, w.z, nx, nz, crossing, startY + .21, surfaces, p)) continue;
    const attempts = run && !stepAcross ? 2 : 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const moving = run && !attempt;
      const length = crossing + (moving ? RUN_STEP_DEPTH : Math.min(0.66, depth / 2));
      const travel = shift ? Math.hypot(length, shift) : length;
      const sx = (nx * length + tx*shift) / travel, sz = (nz * length + tz*shift) / travel;
      if (!clearLanding(w, sx, sz, travel, course, surfaces, startY, w.x, w.z, tread || p.platform ? p : undefined)) continue;
      if (step) {
        if (catching && w.y) continue;
        if (action) commitAscent(w, STEP_VAULT, sx, sz, travel, crossing, x, z, input, surfaces);
        if (action && p.platform) w.vaultTop = w.vaultEndY = top;
        return STEP_VAULT;
      }
      if (action) {
        commitAscent(w, HAND_VAULT, sx, sz, travel, crossing * travel / length,
          x + nx * .075 + tx*hand, z + nz * .075 + tz*hand, input, surfaces, Math.atan2(p.backY - p.frontY, p.front - p.back));
        if (p.platform) w.vaultTop = w.vaultEndY = top;
        w.movingClimb = Number(moving);
        w.vaultStartY = startY;
        if (moving) w.vaultEntrySpeed = Math.max(0, w.vx * sx + w.vz * sz);
      }
      return HAND_VAULT;
    }
  }

  // Look for a higher foothold along the requested direction. This also
  // works inside a continuous slope where there is no lip to grab.
  if (catching) return 0;
  const startTop = groundAt(w.x, w.z, surfaces);
  for (let distance = 1.16; distance >= 0.45; distance -= 0.09) {
    const x = w.x + dx * distance, z = w.z + dz * distance;
    const top = groundAt(x, z, surfaces), rise = top - startTop;
    if (rise < 0.025 || rise > 0.43 || !clearLanding(w, dx, dz, distance, course, surfaces)) continue;
    if (explicit) commitAscent(w, STEP_VAULT, dx, dz, distance, distance * 0.48, x, z, input, surfaces);
    return STEP_VAULT;
  }
  return 0;
}

// Cubic segments meet at the hand plant with the same forward velocity.
function travelAt(t, length, startRate, endRate) {
  return t * ((1 - t) * ((1 - t) * startRate - t * endRate) + length * t * (3 - 2 * t));
}

// The travelling capture loads one foot, clears the rise and takes weight on
// the other. Its clock follows the committed route even from a standing start.
function advanceBound(w, dt) {
  const duration = 0.87, launch = 0.20, land = 0.77;
  const oldX = w.x, oldZ = w.z, oldTime = w.vaultTime;
  w.vaultTime = Math.min(VAULT_END, oldTime + dt * VAULT_END / duration);
  const t = w.vaultTime / VAULT_END;
  const dx = w.vaultEndX - w.vaultStartX, dz = w.vaultEndZ - w.vaultStartZ;
  const length = Math.hypot(dx, dz);
  const flight = Math.min(1, Math.max(0, (t - launch) / (land - launch)));
  const blend = flight * flight * (3 - 2 * flight);
  const loadDistance = 0.5 * launch * duration * w.vaultEntrySpeed;
  const exitDistance = 0.5 * (1 - land) * duration * w.vaultExitSpeed;
  let distance = loadDistance + (length - loadDistance - exitDistance) * blend;
  if (t < launch) distance = loadDistance * (1 - (1 - t / launch) ** 2);
  if (t >= land) distance += exitDistance * ((t - land) / (1 - land)) ** 2;
  w.x = w.vaultStartX + dx * distance / length;
  w.z = w.vaultStartZ + dz * distance / length;
  w.vx = (w.x - oldX) / dt; w.vz = (w.z - oldZ) / dt;
  if (w.vaultTime === VAULT_END) {
    w.vx = dx / length * w.vaultExitSpeed; w.vz = dz / length * w.vaultExitSpeed;
  }
  w.speed = Math.hypot(w.vx, w.vz);
  const turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - w.yaw), Math.cos(Math.atan2(dx, dz) - w.yaw));
  w.yaw += Math.sign(turn) * Math.min(Math.abs(turn), 10 * dt);
  w.lookYaw *= Math.exp(-16 * dt);
  w.groundY = w.vaultStartY + (w.vaultEndY - w.vaultStartY) * blend;
  w.y = 4 * BOUND_HEIGHT * flight * (1 - flight);
  w.leap = 0.18 + 0.22 * w.vaultEntrySpeed;
  if (t < launch) w.jumpTime = JUMP_LOAD * t / launch;
  else if (t < land) w.jumpTime = JUMP_LOAD + (JUMP_LAND - JUMP_LOAD) * flight;
  else w.jumpTime = JUMP_LAND + (JUMP_END - JUMP_LAND) * ((t - land) / (1 - land));
  if (t === 1) w.jumpTime = JUMP_END;
  const targetWeight = w.vaultExitSpeed > 0 ? 1 : 0;
  w.weight += Math.sign(targetWeight - w.weight) * Math.min(Math.abs(targetWeight - w.weight), dt * 4.5);
  w.phase += (w.vaultTime - oldTime) * w.vaultPhaseRate;
}

// The first control point of the incoming cubic sits one third of
// the tangent from the feet. Keep it above the floor on a late catch.
function entrySlope(w, span) {
  const slope = w.vaultEntryVerticalSpeed * span;
  return w.traversalVersion >= 17 && (!w.vaultGapCatch || w.vaultOnto === CLIMB_OVER)
    ? Math.max(-3 * w.vaultEntryHeight, slope) : slope;
}

export function advanceClimb(w, dt, direction = 1) {
  const oldX = w.x, oldZ = w.z, oldTime = w.vaultTime;
  const duration = climbDuration(w);
  w.vaultTime = Math.min(VAULT_END, oldTime + direction * dt * VAULT_END / duration);
  const t = climbPhase(w);
  const over = w.movingClimb && w.vaultOnto === CLIMB_OVER;
  const pull = over ? BAR_PULL / BAR_PEAK : duration;
  // Parked vehicles can face any heading. Use a unit normal so the grip
  // stand-off, pull distance and exit speed remain in metres at every yaw.
  const dx=w.vaultEndX-w.vaultHandX,dz=w.vaultEndZ-w.vaultHandZ;
  const length=Math.hypot(dx,dz)||1, nx=dx/length, nz=dz/length;
  const edgeX = w.vaultHandX - nx * CLIMB_GRIP_INSET, edgeZ = w.vaultHandZ - nz * CLIMB_GRIP_INSET;
  const lateral = (w.vaultStartX - edgeX) * nz - (w.vaultStartZ - edgeZ) * nx;
  const gatherDistance = w.vaultCrossDistance - CLIMB_STANDOFF;
  const flyingCatch = w.vaultOnto === CLIMB_ONTO && (w.vaultGapCatch ||
    (w.traversalVersion >= 17 && w.vaultJumpTime > JUMP_LOAD));
  const gatherDuration = flyingCatch && gatherDistance > 0
    ? Math.min(0.22, Math.max(0.01, 2 * gatherDistance / (Math.max(0.1, w.vaultEntrySpeed) * duration))) : 0.22;
  const gatherTime = Math.min(1, t / gatherDuration);
  const gatherRate = gatherDistance > 0.001 ? Math.min(2, w.vaultEntrySpeed * pull * gatherDuration / gatherDistance) : 0;
  const gather = travelAt(gatherTime, 1, gatherRate, 0);
  // An airborne catch can exhaust the remaining forward clearance in a single
  // tick. Carry the lateral motion through the reach until both hands load.
  const align = w.traversalVersion >= 9 && w.vaultOnto === CLIMB_ONTO && lateral !== 0
    ? travelAt(Math.min(1, t / .17), 1, 0, 0) : gather;
  const side = lateral * (1 - align);
  // Gather at the lip, pull up outside it, then carry the hips past the planted shoe.
  const onto = w.vaultOnto === CLIMB_ONTO;
  const perch = w.climbDepth * 0.32, end = (w.vaultEndX - edgeX) * nx + (w.vaultEndZ - edgeZ) * nz;
  let along;
  if (t < 0.22) along = -w.vaultCrossDistance + gatherDistance * gather;
  else if (t < 0.44) along = -CLIMB_STANDOFF + travelAt((t - 0.22) / 0.22, 0.09, 0, 0.19);
  else if (t < 0.65) along = -0.30 + travelAt((t - 0.44) / 0.21, perch + 0.30, 0.18, 0.55);
  else if (over) {
    // The feet leave the timber before the fall. Follow real elapsed
    // time here so changing pose rate at the crest cannot brake the body.
    const left = duration - .65 * pull;
    const u = 1 - (1 - w.vaultTime / VAULT_END) * duration / left;
    along = perch + travelAt(u, end - perch, .55 * left / (.21 * pull), w.vaultExitSpeed * left);
  } else along = perch + travelAt((t - 0.65) / 0.35, end - perch, 0.92, w.vaultExitSpeed * duration * 0.35);
  w.x = edgeX + nx * along + nz * side; w.z = edgeZ + nz * along - nx * side;
  const rise = w.vaultTop - w.vaultStartY;
  // Get the hips above the lead heel during the pull. Start the drop after
  // the other knee has swung through and the planted leg has pushed off.
  const peak = rise - 0.06;
  const lowGrab = onto ? 0.16 + Math.max(0, rise - 1.68) : 0.16;
  // Keep the height already earned, absorbing some downward travel on
  // a late catch. Dropping to a standing reach creates a dip at the lip.
  const grabHeight = w.movingClimb
    ? Math.max(lowGrab, Math.min(peak*.68, w.vaultEntryHeight + .045*w.vaultEntryVerticalSpeed)) : lowGrab;
  if (t < 0.18) w.y = w.vaultEntryHeight + travelAt(t / 0.18, grabHeight - w.vaultEntryHeight, entrySlope(w, pull * 0.18), 0.19);
  else if (t < 0.465) w.y = grabHeight + travelAt((t - 0.18) / 0.285, peak * 0.79 - grabHeight, 0.30, 0.90);
  else if (t < 0.71) w.y = peak * 0.79 + travelAt((t - 0.465) / 0.245, peak * 0.21, 0.77, 0);
  else if (onto) w.y = peak + travelAt(Math.min(1, (t - 0.71) / 0.20), rise - peak, 0, 0);
  else if (t < BAR_CONTACT) w.y = peak * (1 - ((t - BAR_PEAK) / (BAR_CONTACT - BAR_PEAK)) ** 2);
  else w.y = 0;
  if (onto) {
    // A host with a full upright collision body needs its base above the
    // deck before the near side crosses the lip. Lead the hip transfer.
    if (w.bodyClearance && t>.18) {
      const finish = .44 - (w.bodyClearance - .30);
      const u = Math.min(1, Math.max(0, (t - .18) / (finish - .18)));
      w.y = Math.max(w.y, grabHeight + (rise - grabHeight) * (u*u*(3-2*u)));
    }
    const transfer = Math.min(1, Math.max(0, (t - 0.49) / 0.42));
    const supported = w.y * transfer * transfer * (3 - 2 * transfer);
    w.groundY = w.vaultStartY + supported;
    w.y -= supported;
  }
  const heading = Math.atan2(nx, nz), turn = Math.atan2(Math.sin(heading - w.yaw), Math.cos(heading - w.yaw));
  w.yaw += Math.sign(turn) * Math.min(Math.abs(turn), 6 * dt);
  w.lookYaw *= Math.exp(-14 * dt);
  w.vx = (w.x - oldX) / dt; w.vz = (w.z - oldZ) / dt;
  if (t === 1) { w.vx = nx * w.vaultExitSpeed; w.vz = nz * w.vaultExitSpeed; }
  w.speed = Math.hypot(w.vx, w.vz);
  const stride = t > 0.78 && w.vaultExitSpeed > 0 ? 1 : 0;
  const riseRate = w.movingClimb && stride ? 1 / (.20 * duration) : 4;
  w.weight += Math.sign(stride - w.weight) * Math.min(Math.abs(stride - w.weight), riseRate * dt);
  w.phase += (w.vaultTime - oldTime) * w.vaultPhaseRate;
}

export function advanceVault(w, dt) {
  if (w.vaultOnto === STEP_VAULT && w.vaultStyle !== SPRINT_HURDLE) { advanceBound(w, dt); return; }
  if (w.vaultOnto === CLIMB_OVER || w.vaultOnto === CLIMB_ONTO) { advanceClimb(w, dt); return; }
  const oldX = w.x, oldZ = w.z;
  const previousTime = w.vaultTime;
  const duration = vaultDuration(w);
  w.vaultTime = Math.min(VAULT_END, w.vaultTime + dt * (VAULT_END / duration));
  const sprint = w.vaultStyle === SPRINT_HURDLE;
  if (sprint && VAULT_END - w.vaultTime < 1e-9) w.vaultTime = VAULT_END;
  const t = w.vaultTime / VAULT_END;
  const dx = w.vaultEndX - w.vaultStartX, dz = w.vaultEndZ - w.vaultStartZ;
  const length = Math.hypot(dx, dz);
  const running = w.movingClimb && w.vaultOnto === HAND_VAULT;
  const throughWindow = w.vaultStyle === WINDOW_VAULT;
  const crossing = throughWindow ? .5 : running ? RUNNING_PLANT : w.vaultOnto ? .58 : .53;
  // With the knee already above the deck there is no hand contact
  // to wait for. Carry the body over the stepping foot at speed.
  const rail = running && clearsOnFoot(w) ? length * crossing : w.vaultCrossDistance;
  const normalSpeed = throughWindow ? Math.min(length/duration, 1.5*rail/(duration*crossing)) :
    running ? rail / (duration * crossing) :
    w.vaultOnto ? 1.5 : w.vaultStyle === KONG_VAULT ? 3.6 : w.vaultStyle === SPEED_VAULT ? 2.8 : 2.1;
  // Bound the incoming tangent on a very late press so the cubic
  // always advances, even with only a body radius left to the lip.
  const entry = throughWindow ? Math.min(w.vaultEntrySpeed,1.5*rail/(duration*crossing)) :
    running ? Math.min(w.vaultEntrySpeed, 1.5 * normalSpeed) : w.vaultEntrySpeed;
  const rate = (w.vaultOnto || throughWindow ? normalSpeed : normalSpeed * length / Math.abs(dz)) * duration;
  const distance = sprint ? t * length : t <= crossing
    ? travelAt(t / crossing, rail, entry * duration * crossing, rate * crossing)
    : rail + travelAt((t - crossing) / (1 - crossing), length - rail, rate * (1 - crossing), w.vaultExitSpeed * duration * (1 - crossing));
  w.x = w.vaultStartX + dx * distance / length;
  w.z = w.vaultStartZ + dz * distance / length;
  if (throughWindow && w.windowOffset) {
    const shift = windowShift(w.windowOffset, distance, rail);
    w.x += dz * shift / length;
    w.z -= dx * shift / length;
  }
  const travelYaw = Math.atan2(dx, dz);
  // Turn the shoulders across the rail to take weight on the hand, then
  // unwind into the continuing direction of travel after releasing it.
  const release = Math.min(1, Math.max(0, (t - 0.60) / 0.35));
  const square = w.vaultOnto || throughWindow ? 0 : 1 - release * release * (3 - 2 * release);
  const railYaw = dz < 0 ? Math.PI : 0;
  const heading = travelYaw + square * Math.atan2(Math.sin(railYaw - travelYaw), Math.cos(railYaw - travelYaw));
  const turn = Math.atan2(Math.sin(heading - w.yaw), Math.cos(heading - w.yaw));
  const gather = Math.min(1, t / 0.12);
  // Square up before the near hand reaches the lip on a close entry.
  const turnRate = w.vaultOnto || throughWindow ? 11 : 7 * gather * gather * (3 - 2 * gather);
  w.yaw += Math.sign(turn) * Math.min(Math.abs(turn), turnRate * dt);
  w.lookYaw *= Math.exp(-16 * dt);
  w.vx = (w.x - oldX) / dt; w.vz = (w.z - oldZ) / dt;
  if (w.vaultTime === VAULT_END) {
    w.vx = dx / length * w.vaultExitSpeed;
    w.vz = dz / length * w.vaultExitSpeed;
  }
  w.speed = Math.hypot(w.vx, w.vz);
  // A vault from the collision stop starts idle but exits moving. Bring the
  // forward stride up while the legs are tucked so it can take the landing.
  if (t > 0.40 && (!w.vaultOnto || w.vaultExitSpeed)) {
    w.weight = Math.min(1, w.weight + dt * 4.5);
    w.leftStep = Math.max(0, w.leftStep - dt * 4.5);
    w.rightStep = Math.max(0, w.rightStep - dt * 4.5);
    w.backStep = Math.max(0, w.backStep - dt * 4.5);
    w.shownLeft = Math.max(0, w.shownLeft - dt * 4.5);
    w.shownRight = Math.max(0, w.shownRight - dt * 4.5);
    w.shownBack = Math.max(0, w.shownBack - dt * 4.5);
  }
  // A late window jump needs the leading knee above the lip much earlier
  // than a rail vault. Keep the peak at the same handoff from a running leap.
  const flight = throughWindow ? Math.max(0, (t - .025) / .93)
    : Math.min(1, Math.max(0, (t - VAULT_TOE_OFF) / .78));
  const crest = throughWindow ? .60 : !w.vaultOnto && w.vaultStyle === KONG_VAULT ? .52 : .32;
  w.y = t >= (throughWindow ? .955 : .88) ? 0 : crest * Math.sin(Math.PI * flight) ** 2;
  if (w.vaultOnto === STEP_VAULT) {
    w.y = 4 * .36 * flight * (1 - flight);
  } else if (w.vaultOnto) {
    const lift = Math.min(1, Math.max(0, (t - (running ? .015 : .105)) / 0.60));
    w.groundY = w.vaultStartY + (w.vaultEndY - w.vaultStartY) * lift * lift * (3 - 2 * lift);
    w.y *= 0.38;
    if (running && w.vaultJumpTime) w.y += w.vaultEntryHeight * (1 - lift * lift * (3 - 2 * lift));
    if (!w.vaultExitSpeed && t > 0.66) w.weight = Math.max(0, w.weight - 4.5 * dt);
  }
  if (w.vaultJumpTime && w.vaultEntryHeight > 0) {
    if (!w.vaultOnto && t < 0.49) {
      // Join the rail arc at its crest, carrying both height and vertical speed.
      const span = 0.49 * duration;
      w.y = w.vaultEntryHeight + travelAt(t / 0.49, crest - w.vaultEntryHeight, w.vaultEntryVerticalSpeed * span, 0);
    } else if (w.vaultOnto && !running && t < 0.30) {
      // The rising ledge supplies support as the incoming jump unloads.
      const u = t / 0.30;
      w.y += (1 - u) ** 2 * ((1 + 2 * u) * w.vaultEntryHeight + u * entrySlope(w, 0.30 * duration));
    }
  }
  w.phase += (w.vaultTime - previousTime) * w.vaultPhaseRate;
}

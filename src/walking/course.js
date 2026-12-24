import { studioGround, surfaceHit } from './ground.js';
import { rayBox } from '../rayBox.js';

// Envelopes include the high point of the Studio walker's hair during the
// transition from a full run, including the last jogging stride.
export const STANDING_HEIGHT = 1.88;
export const CROUCH_HEIGHT = 1.30;
export const RADIUS = 0.37;
export const HEAD_RADIUS = .24;
export const beam = { x: 0, z: -4.4, width: 4.4, underside: 1.49, height: 0.19, depth: 0.64 };
// Rotated panels use the same yaw convention as walkable decks.
export const vaultRail = { x: -3.85, y: 0.62, z: beam.z, w: 2.9, h: 0.14, d: 0.20, kind: 'rail', hurdle: true };
// Y marks the underside. The same parts supply the meshes, body sweep and camera boom.
export const courseParts = [
  { x: beam.x, y: beam.underside, z: beam.z, w: beam.width, h: beam.height, d: beam.depth, kind: 'bar' },
  ...[-1, 1].flatMap(side => {
    const x = beam.x + side * (beam.width / 2 - 0.15);
    return [
      { x, y: 0, z: beam.z, w: 0.28, h: 0.045, d: beam.depth, kind: 'base', supportsBar: true },
      { x, y: 0.045, z: beam.z, w: 0.17, h: beam.underside - 0.045, d: 0.48, kind: 'post', supportsBar: true }
    ];
  }),
  vaultRail,
  ...[-1, 1].flatMap(side => {
    const x = vaultRail.x + side * (vaultRail.w / 2 - 0.14);
    return [
      { x, y: 0, z: vaultRail.z, w: 0.24, h: 0.045, d: 0.46, kind: 'base' },
      { x, y: 0.045, z: vaultRail.z, w: 0.12, h: vaultRail.y - 0.045, d: 0.14, kind: 'post' }
    ];
  })
];

export const crouchBlend = (t) => t * t * (3 - 2 * t);
export const bodyHeight = (crouch) => STANDING_HEIGHT + (CROUCH_HEIGHT - STANDING_HEIGHT) * crouchBlend(crouch);

// Work in the part's frame so a swinging door presents the same edge to
// the body, the camera boom and the shooter's rays at every opening angle.
export function insidePart(p,x,z,pad=0) {
  if (p.w<=0) return false;
  const a=p.orientation,hx=p.w/2+pad,hz=p.d/2+pad;
  // Use the exact endpoints returned by allowedTravel for a flush contact.
  if (!a) return x>p.x-hx && x<p.x+hx && z>p.z-hz && z<p.z+hz;
  const u=x-p.x,v=z-p.z;
  return Math.abs(a.c*u-a.s*v)<hx && Math.abs(a.s*u+a.c*v)<hz;
}

export function partHit(p,x,y,z,dx,dy,dz,pad=0,vertical=pad) {
  if(p.w<=0)return Infinity;
  const a=p.orientation,w=p.w+2*pad,h=p.h+2*vertical,d=p.d+2*pad;
  if(!a)return rayBox(x,y,z,dx,dy,dz,p.x,p.y-vertical,p.z,w,h,d);
  const u=x-p.x,v=z-p.z;
  return rayBox(a.c*u-a.s*v,y,a.s*u+a.c*v,
    a.c*dx-a.s*dz,dy,a.s*dx+a.c*dz,0,p.y-vertical,0,w,h,d);
}

export function roomToStand(x, z, parts, feet = 0) {
  for (const p of parts) {
    if (p.y + p.h > feet && p.y < STANDING_HEIGHT + feet && insidePart(p,x,z,RADIUS)) return false;
  }
  return true;
}

// A static box with room for a stance can carry a runner, irrespective
// of its material or use as cover. Keep the existing thin bar supports.
export function supportsFeet(p) {
  return !p.moving && (p.kind === 'bar' || (p.w >= .38 && p.d >= .38 && p.h > 0));
}

// Project from live collision dimensions. Keeping this out of groundAt
// leaves the passage under an elevated deck open.
export function projectTop(top, p) {
  top.x = p.x; top.w = p.w;
  top.front = p.z + p.d/2; top.back = p.z - p.d/2;
  top.frontY = top.backY = top.travelFront = top.travelBack = p.y + p.h;
  top.orientation = p.orientation;
  return top;
}
export function barTop(p) {
  return projectTop({kind:'landing',x:0,w:0,front:0,back:0,frontY:0,backY:0,travelFront:0,travelBack:0},p);
}

// Stable indices shared by the fixed-step contact probe and both rig views.
export function climbFaces(parts) {
  return parts.filter(p => p.highClimb).map(p => Object.assign(barTop(p), { platform: p }));
}

// Let the leading shoe take the landing just before the hips get there.
// Never extend support behind the runner or beyond the body radius.
export const BAR_TOE_MARGIN = .09;
export function onBarTop(p, x, z, vx, vz) {
  if (p.orientation) return insidePart(p,x,z,BAR_TOE_MARGIN) ||
    (insidePart(p,x,z,RADIUS) && insidePart(p,x+vx*.07,z+vz*.07,BAR_TOE_MARGIN));
  const dx = Math.abs(x - p.x) - p.w / 2, dz = Math.abs(z - p.z) - p.d / 2;
  if (dx <= BAR_TOE_MARGIN && dz <= BAR_TOE_MARGIN) return true;
  return dx <= RADIUS && dz <= RADIUS &&
    Math.abs(x + vx * .07 - p.x) <= p.w / 2 + BAR_TOE_MARGIN &&
    Math.abs(z + vz * .07 - p.z) <= p.d / 2 + BAR_TOE_MARGIN;
}

export function barSupport(x, z, vx, vz, oldFeet, nextFeet, parts, takeoff = 0) {
  let floor = 0;
  for (const p of parts) {
    const top = p.y + p.h;
    if (oldFeet < top || top <= floor || !supportsFeet(p)) continue;
    // A jump above its own platform is still approaching a nearby step.
    // Only switch to a gap catch after actually leaving the platform.
    if (nextFeet > top ? Math.abs(takeoff-top)<.001 && insidePart(p,x,z) : onBarTop(p,x,z,vx,vz)) floor = top;
  }
  return floor;
}

// Sweep one horizontal axis against expanded boxes. Resolving the tangent axis
// separately lets a diagonal step slide along a post or a low ceiling edge.
export function allowedTravel(start, end, cross, top, alongX, parts, feet = -Infinity) {
  for (const p of parts) {
    if (top <= p.y) continue;
    if (feet >= p.y + p.h && (supportsFeet(p) || p.supportsBar || p.kind === 'wall')) continue;
    if (p.w<=0) continue;
    if (p.orientation) {
      const sign=Math.sign(end-start);
      if (!sign) return start;
      // Keep a tiny separation so the next sweep can leave the face.
      const hit=partHit(p,alongX?start:cross,p.y,alongX?cross:start,
        alongX?sign:0,0,alongX?0:sign,RADIUS,0);
      if(hit<Math.abs(end-start))end=start+sign*Math.max(0,hit-1e-7);
      continue;
    }
    const center = alongX ? p.x : p.z;
    const extent = (alongX ? p.w : p.d) / 2 + RADIUS;
    if (Math.abs(cross - (alongX ? p.z : p.x)) >= (alongX ? p.d : p.w) / 2 + RADIUS) continue;
    // A descending runner can already be inside the body margin when
    // their shoes miss the lip. Don't let the next step enter the wood.
    if (start <= center - extent && end > center - extent) end = center - extent;
    if (start >= center + extent && end < center + extent) end = center + extent;
    if (feet > -Infinity && supportsFeet(p) && Math.abs(start - center) > extent - RADIUS &&
        Math.abs(start - center) < extent && (end - start) * (center - start) > 0) end = start;
  }
  return end;
}

export function cameraHit(p, x, y, z, dx, dy, dz) {
  return partHit(p,x,y,z,dx,dy,dz,.06);
}

// A thin upright can sit between the subject and an unobstructed camera.
// Retract only if the near plane itself would enter the solid.
export function viewDistance(x, y, z, dx, dy, dz, desired,
  parts = courseParts, surfaces = studioGround, enclosed = false) {
  let distance = desired;
  for (const p of parts) {
    // A ladder's backing or the connecting deck can hide the runner
    // even when the camera itself clears the far side of the solid.
    if(enclosed || p.highClimb || p.kind==='walkway'){
      distance=Math.min(distance,cameraHit(p,x,y,z,dx,dy,dz)-.08);
      continue;
    }
    const ex = x + dx * distance, ey = y + dy * distance, ez = z + dz * distance;
    if (!insidePart(p,ex,ez,.06)
      || ey <= p.y - 0.06 || ey >= p.y + p.h + 0.06) continue;
    distance = cameraHit(p, x, y, z, dx, dy, dz) - 0.04;
  }
  for (const p of surfaces) distance = Math.min(distance, surfaceHit(p, x, y, z, dx, dy, dz) - 0.015);
  return Math.max(0.1, distance);
}

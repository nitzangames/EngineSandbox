import { rayBox } from '../rayBox.js';

// Front is the +Z edge. The controller follows the line joining tread
// centres, while shoe contacts and meshes use the actual horizontal tops.
// Attachment faces reference the actual box so a balcony stays open below.
// A flat landing may rotate about its centre. Positive yaw turns +Z toward +X.

// Return coordinates in the unrotated rectangle, keeping its centre fixed.
export function deckX(p,x,z) {
  const a=p.orientation;
  return a?p.x+a.c*(x-p.x)-a.s*(z-(p.front+p.back)/2):x;
}
export function deckZ(p,x,z) {
  const a=p.orientation, mid=(p.front+p.back)/2;
  return a?mid+a.s*(x-p.x)+a.c*(z-mid):z;
}
export function deckHit(p,x,z,dx,dz,margin=0) {
  const a=p.orientation;
  return rayBox(deckX(p,x,z),0,deckZ(p,x,z),a?a.c*dx-a.s*dz:dx,0,a?a.s*dx+a.c*dz:dz,
    p.x,0,(p.front+p.back)/2,p.w+2*margin,1,p.front-p.back+2*margin);
}

// A balance walk needs a full stride along the long dimension.
export function isBeam(p) {
  const depth = p.front - p.back;
  return !p.orientation && p.kind === 'landing' && Math.min(p.w, depth) < .69 && Math.max(p.w, depth) >= 1.44;
}
export const stairCourse = { x: 8.2, w: 2.8, front: -2.4, count: 6, going: 0.52, rise: 0.15, deck: 2.25, ramp: 4.8 };
function buildGround() {
  const { x, w, front, count, going, rise, deck, ramp } = stairCourse;
  const height = count * rise, top = front - count * going, crest = top - deck;
  const surfaces = [];
  for (let i = 0; i < count; i++) {
    surfaces.push({ kind: 'tread', x, w, front: front - i * going, back: front - (i + 1) * going,
      frontY: (i + 1) * rise, backY: (i + 1) * rise, travelFront: i === 0 ? 0 : (i + 0.5) * rise, travelBack: Math.min(count, i + 1.5) * rise });
  }
  surfaces.push({ kind: 'landing', x, w, front: top, back: crest, frontY: height, backY: height, travelFront: height, travelBack: height },
    { kind: 'ramp', x, w, front: crest, back: crest - ramp, frontY: height, backY: 0, travelFront: height, travelBack: 0 });
  return surfaces;
}
export const stairFlight = buildGround();
export const studioRamp = stairFlight[stairFlight.length - 1];
const hurdleHeight = 0.25;
export const jumpHurdle = {
  kind: 'landing', hurdle: true, x: -7.5, w: 2.1, front: -7, back: -7.22,
  frontY: hurdleHeight, backY: hurdleHeight, travelFront: hurdleHeight, travelBack: hurdleHeight, runMark: 2.85
};
const platformHeight = 1.75;
export const mantleLineInset = 2.55;
export const tallPlatform = {
  kind: 'landing', x: 3.1, w: 4.2, front: -9.2, back: -13.7,
  frontY: platformHeight, backY: platformHeight, travelFront: platformHeight, travelBack: platformHeight
};
function nextDeck(from, gap, depth, rise) {
  const front = from.back - gap, height = from.backY + rise;
  return { kind: 'landing', x: from.x, w: from.w, front, back: front - depth,
    frontY: height, backY: height, travelFront: height, travelBack: height };
}
const middleDeck = nextDeck(tallPlatform, 1.65, 5.8, -0.12);
const farDeck = nextDeck(middleDeck, 4.4, 5.0, 0.35);
export const jumpDecks = [tallPlatform, middleDeck, farDeck];
export const jumpLineInset = 0.55;
export const studioGround = [...stairFlight, jumpHurdle, ...jumpDecks];
export const flatGround = [];

function profile(p, z, smooth) {
  const t = Math.max(0, Math.min(1, (p.front - z) / (p.front - p.back)));
  return smooth ? p.travelFront + (p.travelBack - p.travelFront) * t : p.frontY + (p.backY - p.frontY) * t;
}

// A flush tread or ramp continues into the landing. The exposed part of
// the same face still blocks a jumper coming from the side or a gap.
function joinsGrade(x, p, atBack, surfaces) {
  for (const q of surfaces) {
    if ((q.kind === 'landing' && p.kind === 'landing') || x < q.x - q.w / 2 || x > q.x + q.w / 2) continue;
    if (atBack ? Math.abs(q.front - p.back) < .001 && Math.abs(q.travelFront - p.travelBack) < .002
               : Math.abs(q.back - p.front) < .001 && Math.abs(q.travelBack - p.travelFront) < .002) return true;
  }
  return false;
}

// Outdoor courses supply the terrain underneath their authored decks.

// Only the actual top launches. The ordinary shoe margin at a deck edge
// can support a foot, but it must not turn a near miss into a bounce.
export function padContact(pads, x, feet, z) {
  for (let i=0;i<pads.length;i++) {
    const p=pads[i];
    if (Math.abs(feet-p.frontY)<.001 && Math.abs(x-p.x)<=p.w/2 && z>=p.back && z<=p.front) return i+1;
  }
  return 0;
}

// Static attachments come first so adding or removing a vehicle deck
// can't change the index of a wall or ledge in the middle of a move.
export function faceCount(g) { return (g.faces?.length ?? 0) + g.length; }
export function faceAt(g, index) {
  if (!g.faces) return g[index];
  return index < g.faces.length ? g.faces[index] : g[index-g.faces.length];
}
export function groundAt(x, z, surfaces, smooth = false, margin = 0, deckCeiling = Infinity) {
  let height = surfaces.terrain?.(x,z) ?? 0;
  for (const p of surfaces) {
    if(p.orientation){
      const localZ=deckZ(p,x,z);
      if(p.frontY<=deckCeiling && Math.abs(deckX(p,x,z)-p.x)<=p.w/2+margin &&
        localZ>=p.back-margin && localZ<=p.front+margin)height=Math.max(height,p.frontY);
      continue;
    }
    // A toe can land just over the lip, provided it approaches from above.
    // Keep the exact riser positions for the stair gait.
    const endMargin = p.kind === 'landing' && !p.moving ? margin : 0;
    const sideMargin = Math.min(margin, p.sideSupport ?? margin);
    if (Math.abs(x - p.x) > p.w / 2 + sideMargin || z < p.back - endMargin || z > p.front + endMargin) continue;
    // A suspended deck can swing into a falling runner's footprint.
    // Only a crossing from above can land on its top.
    if (p.oneWay && p.frontY > deckCeiling) continue;
    if (p.kind === 'landing' && p.frontY > deckCeiling) {
      if (p.frontY - deckCeiling > .21 || Math.abs(x - p.x) > p.w / 2 || z < p.back || z > p.front ||
          !joinsGrade(x, p, z - p.back < p.front - z, surfaces)) continue;
    }
    height = Math.max(height, profile(p, z, smooth));
  }
  return height;
}

// First descending contact for a cosmetic casing. Intersect the
// parabola with each actual top plane, then check its finite footprint.
// This lets brass fall past the edge of the shooter's current platform.
export function casingFlight(x,y,z,vx,vy,vz,surfaces){
  let flight=(vy+Math.sqrt(vy*vy+19.6*Math.max(0,y)))/9.8;
  for(const p of surfaces){
    const slope=(p.frontY-p.backY)/(p.front-p.back);
    const speed=vy-slope*vz;
    const disc=speed*speed+19.6*(y-p.backY-(z-p.back)*slope);
    if(disc<0)continue;
    const t=(speed+Math.sqrt(disc))/9.8;
    if(t<0 || t>flight || Math.abs(deckX(p,x+vx*t,z+vz*t)-p.x)>p.w/2)continue;
    const atZ=deckZ(p,x+vx*t,z+vz*t);
    if(atZ>=p.back && atZ<=p.front)flight=t;
  }
  return flight;
}

const STEP_PROBE = .88;

// Include the loading stride so a press just below the crest still
// launches uphill even when the pushing foot is already on the landing.
export function uphillTakeoff(x, z, dx, dz, load, surfaces) {
  if (surfaces.terrain && surfaces.terrain(x+dx*STEP_PROBE,z+dz*STEP_PROBE) > surfaces.terrain(x,z)+.03)
    return true;
  if (Math.abs(dz) <= .5) return false;
  const start = z - load * dz, end = z + STEP_PROBE * dz;
  for (const p of surfaces) {
    if (p.kind === 'landing' || (p.travelFront - p.travelBack) * dz <= 0) continue;
    if (Math.abs(x - p.x) > p.w / 2 || Math.abs(x + STEP_PROBE * dx - p.x) > p.w / 2) continue;
    if (Math.max(start, end) >= p.back && Math.min(start, end) <= p.front) return true;
  }
  return false;
}

// Check the actual lip in the direction of takeoff. A roof jump can start
// on a stair landing as well as on a suspended slab.
export function parapetAhead(x,z,dx,dz,feet,ground,parts) {
  if (ground.parapets) for (const p of ground.parapets) {
    if (Math.abs(p.y-feet)>.04 || p.h>.65 || Math.abs(p.w<p.d ? dx : dz)<.35) continue;
    if (rayBox(x,p.y,z,dx,0,dz,p.x,p.y,p.z,p.w,p.h,p.d)<=1.65) return p.y+p.h;
  }
  // A low, thin wall has no room for a stance. Carry the jump across
  // its thickness even when the approach has already hit the face.
  if (parts) for (const p of parts) {
    if (p.kind !== 'wall' || p.moving || p.orientation || Math.abs(p.y-feet)>.04 ||
        p.h > .95 || Math.min(p.w,p.d) >= .38 || Math.abs(p.w<p.d ? dx : dz)<.35) continue;
    if (rayBox(x,p.y,z,dx,0,dz,p.x,p.y,p.z,p.w,p.h,p.d)<=1.65) return p.y+p.h;
  }
  return 0;
}

// A thin obstacle can fall between the toes and the point ahead of takeoff.
export function jumpSupportAhead(x, z, dx, dz, surfaces, feet=0) {
  const reach = STEP_PROBE;
  const endX = x + reach * dx, endZ = z + reach * dz;
  if (surfaces.faces) for (const p of surfaces.faces) {
    // Carry a short step over a low lip even when the wall sweep stopped
    // the runner on the preceding tick. Higher decks need a full jump.
    if (p.platform && p.frontY>feet+.03 && p.frontY<=feet+.39 &&
        Math.abs(endX-p.x)<=p.w/2 && endZ>=p.back && endZ<=p.front) return p.frontY;
  }
  const ahead = groundAt(endX, endZ, surfaces, surfaces.continuousStairs);
  if (ahead > 0) return ahead;
  let nearest = reach, height = 0;
  for (const p of surfaces) {
    const distance = deckHit(p,x,z,dx,dz);
    if (distance <= 0 || distance >= nearest) continue;
    nearest = distance;
    height = profile(p, z + dz * distance, false);
  }
  return height;
}

// A swinging toe starts lifting shortly before a riser. The planted sole
// samples the exact tread, including either side of a nosing.
export function shoeSupport(x, z, surfaces, feather, ceiling, edge = 0) {
  let height = surfaces.terrain?.(x,z) ?? 0;
  for (let i = 0; i < surfaces.length; i++) {
    const p = surfaces[i];
    if(p.orientation){
      const localZ=deckZ(p,x,z);
      if(p.frontY<=ceiling && Math.abs(deckX(p,x,z)-p.x)<=p.w/2+edge &&
        localZ>=p.back-edge && localZ<=p.front+edge)height=Math.max(height,p.frontY);
      continue;
    }
    const sideGap = Math.max(0, Math.abs(x - p.x) - p.w / 2);
    if (sideGap > edge) continue;
    const gap = Math.max(0, z - p.front, p.back - z);
    if (gap && (gap >= Math.max(feather, edge) || (!edge && p.kind !== 'tread'))) continue;
    let top = profile(p, z, false);
    if (top > ceiling) continue;
    if (edge) {
      // Anticipate the vertical face for a moving shoe. The small inner
      // margin includes the rounded toe between sampled sole vertices.
      const width = Math.max(0.001, edge - 0.014);
      const side = Math.min(1, Math.max(0, (sideGap - 0.014) / width));
      const end = Math.min(1, Math.max(0, (gap - 0.014) / width));
      if (gap) {
        const nearX = Math.max(p.x - p.w / 2, Math.min(p.x + p.w / 2, x));
        const beyond = z > p.front ? p.front + 0.001 : p.back - 0.001;
        const base = Math.min(top, groundAt(nearX, beyond, surfaces));
        top -= (top - base) * end*end*(3 - 2*end);
      }
      top *= 1 - side*side*(3 - 2*side);
    } else if (gap) {
      const t = gap / feather;
      top -= (p.frontY - (surfaces[i - 1]?.backY ?? 0)) * t*t*(3 - 2*t);
    }
    height = Math.max(height, top);
  }
  return height;
}

const TOE_RADIUS = .14, TOE_HEIGHT = .4;

// A falling shoe can get closer to a lip than the hips. If it misses,
// restore standing clearance as the body descends past that face. Feed
// the correction through the same sweeps as any other movement.
export function clearDeckFace(start, end, cross, alongX, feet, radius, surfaces) {
  for (const p of surfaces) {
    const below = p.frontY - feet;
    if (p.orientation || p.kind !== 'landing' || below <= TOE_HEIGHT) continue;
    if (alongX ? cross < p.back || cross > p.front : Math.abs(cross - p.x) > p.w / 2) continue;
    const lo = alongX ? p.x - p.w / 2 : p.back, hi = alongX ? p.x + p.w / 2 : p.front;
    const clearance = Math.min(radius, TOE_RADIUS + .4 * (below - TOE_HEIGHT));
    if (start < lo && start > lo - clearance) end = Math.min(end, lo - clearance);
    if (start > hi && start < hi + clearance) end = Math.max(end, hi + clearance);
  }
  return end;
}

// Sweep against the portion of each solid above step reach. Clipping the
// interval in Z lets the low end of the wedge be approached from the side.
export function sweepGround(start, end, cross, alongX, reach, radius, surfaces, flying = false) {
  if (start === end) return end;
  for (const p of surfaces) {
    // Use the continuous run of a steep stair flight for body collision.
    // Landing on a riser must not kill forward speed at the next nosing.
    const grade = surfaces.continuousStairs && p.kind==='tread';
    const frontY = flying && !grade ? p.frontY : p.travelFront, backY = flying && !grade ? p.backY : p.travelBack;
    const skin = flying && Math.max(frontY, backY) - reach < TOE_HEIGHT ? TOE_RADIUS : radius;
    if (reach >= Math.max(frontY, backY)) continue;
    if(p.orientation){
      const gap=p.frontY-reach;
      const clearance=flying?Math.min(radius,TOE_RADIUS+.4*Math.max(0,gap-TOE_HEIGHT)):radius;
      const dir=Math.sign(end-start),x=alongX?start:cross,z=alongX?cross:start;
      const at=deckHit(p,x,z,alongX?dir:0,alongX?0:dir,clearance-1e-6);
      if(at===0){
        // Stepping off the roof can put the hips inside the clearance
        // margin. Resolve out along the nearest face while allowing escape.
        const {c,s}=p.orientation;
        const u=deckX(p,x,z)-p.x,v=deckZ(p,x,z)-(p.front+p.back)/2;
        const du=p.w/2+clearance-Math.abs(u),dv=(p.front-p.back)/2+clearance-Math.abs(v);
        const push=du<dv?Math.sign(u)*du*(alongX?c:-s):Math.sign(v)*dv*(alongX?s:c);
        if(push>0)end=Math.max(end,start+push);
        if(push<0)end=Math.min(end,start+push);
      }else if(at<Math.abs(end-start))end=start+dir*Math.max(0,at-1e-6);
      continue;
    }
    let back = p.back, front = p.front;
    if (reach >= Math.min(frontY, backY)) {
      const edge = back + (front - back) * (reach - backY) / (frontY - backY);
      if (frontY > backY) back = edge;
      else front = edge;
    }
    const left = p.x - p.w / 2, right = p.x + p.w / 2;
    if (cross <= (alongX ? back : left) - skin || cross >= (alongX ? front : right) + skin) continue;
    const lo = (alongX ? left : back) - skin, hi = (alongX ? right : front) + skin;
    const towardFront = end > start;
    if (towardFront ? start >= lo + skin || end <= lo : start <= hi - skin || end >= hi) continue;
    // Leaving a grade diagonally can put the body outside its width but
    // still inside the collision margin. An interior seam has no end wall.
    if (!alongX && (cross < left || cross > right)) {
      if (p.kind !== 'landing' && start >= p.back && start <= p.front) continue;
      if (joinsGrade(Math.max(left, Math.min(right, cross)), p, towardFront, surfaces)) continue;
    }
    // The toe reaches a walkable riser before the hips cross it. Let
    // vertical support resolve a grade and its flush join to a landing.
    // Keep the side walls and the full height of isolated obstacles.
    if (!alongX && cross >= left && cross <= right && (flying || surfaces.continuousStairs)) {
      const entry = towardFront ? p.travelBack : p.travelFront;
      if (p.kind === 'ramp' && (entry <= reach || (start >= p.back && start <= p.front))) continue;
      if (p.kind === 'tread' && (frontY - reach <= .21 || (grade && entry <= reach+.3))) continue;
      if (p.kind === 'landing' && entry - reach <= .21 && joinsGrade(cross, p, towardFront, surfaces)) continue;
    }
    end = towardFront ? Math.max(start, lo) : Math.min(start, hi);
    if (start === end) break;
  }
  return end;
}

export const surfacePadding=.055;
export function surfaceHit(p, x, y, z, dx, dy, dz) {
  const pad = surfacePadding;
  if(p.orientation){
    const {c,s}=p.orientation;
    return rayBox(deckX(p,x,z),y,deckZ(p,x,z),c*dx-s*dz,dy,s*dx+c*dz,p.x,-pad,
      (p.front+p.back)/2,p.w+2*pad,p.frontY+2*pad,p.front-p.back+2*pad);
  }
  const near = rayBox(x, y, z, dx, dy, dz, p.x, -pad, (p.front + p.back) / 2, p.w + 2*pad,
    Math.max(p.frontY, p.backY) + 2*pad, p.front - p.back + 2*pad);
  if (!Number.isFinite(near) || p.kind !== 'ramp') return near;
  const slope = (p.frontY - p.backY) / (p.front - p.back);
  const gap = y + dy*near - (p.backY + (z + dz*near - p.back) * slope + pad);
  if (gap <= 0) return near;
  const closing = dz*slope - dy;
  if (closing <= 0) return Infinity;
  const hit = near + gap / closing, hitZ = z + hit*dz;
  return Math.abs(x + hit*dx - p.x) <= p.w/2 + pad && hitZ >= p.back - pad && hitZ <= p.front + pad ? hit : Infinity;
}

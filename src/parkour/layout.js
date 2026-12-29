import { TRAVERSAL_VERSION } from '../walking/traversal.js';

// Route distance s increases toward -Z. Everything, including the optional
// detours, is a physical deck, wall or part in the controller's units.
export function deck(x, width, begin, end, h) {
  return { kind: 'landing', x, w: width, front: -begin, back: -end, frontY: h, backY: h, travelFront: h, travelBack: h };
}
export function crossbar(parts, x, s, y, type, width = 4.2) {
  const h = type === 'pole' ? 0.085 : type === 'rail' ? 0.16 : 0.19;
  const depth = type === 'pole' ? h : type === 'rail' ? 0.25 : 0.64;
  const bottom = type === 'pole' ? 2.185 : type === 'rail' ? 0.6 : 1.49;
  parts.push({ kind: type, x, z: -s, y: y + bottom, h, w: width, d: depth });
  for (const dir of [-1, 1]) {
    const base = type === 'pole' ? 0 : y;
    parts.push({ kind: 'post', x: x + dir * (width / 2 - 0.1), z: -s, y: base, h: y + bottom - base,
      w: 0.16, d: depth, supportsBar: type === 'bar' });
  }
}

export const swingLine = { count: 3, spacing: 4.35, entry: 1.68, exit: 2.82 };
const swingGap = swingLine.entry + (swingLine.count - 1) * swingLine.spacing + swingLine.exit;
const chainLip = 3;
export const chainLanding = chainLip + swingGap;
export function swingIndex(poleZ, lip = chainLip) {
  return 1 + Math.round((-poleZ - lip - swingLine.entry) / swingLine.spacing);
}
function addSwings(parts, x, lip, y, width) {
  for (let i = 0; i < swingLine.count; i++)
    crossbar(parts, x, lip + swingLine.entry + i * swingLine.spacing, y, 'pole', width);
}

export const beamWidth = .23;
function balanceBeam(x, begin, end, height) {
  // Allow a shoe to overlap the side slightly while stepping along the rail.
  return { ...deck(x, beamWidth, begin, end, height), sideSupport: .032 };
}

// Offsets from the takeoff lip. The two flights cross a 3.17 m opening.
// The landing is within running distance of the last face.
export const wallGap = 12.1;
export const wallLip = 3;
export const reboundFinish = 9.55;
export const jumpDrills = {
  rebound: { start: 5.45, lip: 7.6, finish: reboundFinish },
  precision: { start: 6.03, lip: 6.90, finish: 7.58 }
};

// Each stripe is measured back from the actual lip. The two diagonal
// jumps alternate, then a short jump ends on a two-foot precision target.
const gardenX = 164;
export const gardenStripe = 1.24;
export const gardenDecks = [
  deck(gardenX, 3.6, -4, 3, 2),
  deck(gardenX + 1.03, 1.62, 5.28, 10.3, 2.14),
  deck(gardenX, 1.74, 12.65, 18.2, 2),
  deck(gardenX, 1.36, 20.25, 20.92, 2),
  deck(gardenX, 3.6, 21.68, 30, 2)
];

// A ledge rescue can bypass the short target. Only credit a landing on
// each successive top, even if the runner makes it to the finish another way.
export function advanceGardens(cleared, x, z, height) {
  const next = gardenDecks[cleared + 1];
  if (next && height === next.frontY && Math.abs(x - next.x) <= next.w / 2 + .09 &&
      z <= next.front + .09 && z >= next.back - .09) return cleared + 1;
  return cleared;
}
// Keep the planting beds and tree trunks outside the four jump lines.
export const gardenBeds = [], gardenTrunks = [];
for (const side of [-1, 1]) {
  for (let i = 0; i < 6; i++) {
    const x = gardenX + side * (5.7 + .62 * Math.sin(i * 3.7 + side));
    const z = 2 - i * 6.65 + side * 1.5;
    const h = 1.15 + .28 * Math.sin(i * 4.2 + side);
    gardenBeds.push({ x, z, y: 0, h, w: 2.55, d: 6.25, kind: 'base' });
    gardenTrunks.push({ x, z: z + Math.cos(i * 1.6) * 1.6, y: h, w: .32, d: .32, h: 2.5 + .4 * Math.cos(i * 3 + side), kind: 'post' });
  }
}
export const wallHeight = 3.6;
const wallEntryX = 134;
export const entryWall = deck(wallEntryX + 1.16, .84, 2.8, 12.2, wallHeight);
export const wallJumpStripe = entryWall.front + 1.8;
const rightFace = .47, leftFace = -2.70;
export const wallCenter = (rightFace + leftFace) / 2;
export const wallLine = [
  { side: 1, start: -1.1, end: 2.65 },
  { side: -1, start: 1.8, end: 7.45 },
  { side: 1, start: 5.05, end: wallGap + .32 }
];
// Display metadata only. The controller accepts ordinary unmarked faces.
export function isWallPanel(surface) {
  return !!surface && 'panel' in surface;
}
export function wallCue(panel, touch) {
  if (panel === 2) return touch ? '3 / 3   ·   Keep pushing forward' : '3 / 3   ·   Hold W to land';
  return (panel + 1) + ' / 3   ·   ' + (touch ? 'Jump' : 'Space') + (panel ? ' to kick right' : ' to kick left');
}
export function addWallLine(surfaces, x, lip, y, version = TRAVERSAL_VERSION) {
  for (const [panel, wall] of wallLine.entries()) {
    const face = wall.side === 1 ? rightFace : leftFace;
    const end = version >= 15 && panel < 2 ? (panel ? 9.6 : 3.98) :
      wall.end + (version >= 14 && panel === 1 ? .92 : 0);
    const surface = deck(x + face + wall.side * .38, .76, lip + wall.start, lip + end, y + wallHeight);
    surfaces.push(Object.assign(surface, { panel }));
  }
}

// The Canyon opens onto a continuous practice yard. Each landing spans
// all three lanes so the runner can change lines in the middle of a lap.
export const yardX = 226, canyonBase = 2.6, yardHeight = 4.54, yardLane = 6, yardLip = 37;
export const canyonWalls = [
  deck(yardX + rightFace + .38, .76, 1.90, 7.1, canyonBase + 4),
  deck(yardX + leftFace - .38, .76, 3.45, 13.05, canyonBase + 4.35),
  deck(yardX + rightFace + .38, .76, 7.42, 15.59, canyonBase + 4.6)
];
// Run north along the right-hand wall, plant across the inside
// corner, then run west and kick south toward the two lips.
export const turnX = -130, turnBase = 2.6;
export const turnWall = deck(turnX+1.17,1.4,1.9,6.15,turnBase+4.5);
export const turnExit = deck(turnX-2.33,5.6,6.15,7.25,turnBase+4.5);
export const kickStart = 1.20, kickEnd = 2.95;
export const turnLips = [
  deck(turnX-7.09,4,2.66,4.78,4.03),
  deck(turnX-7.96,5.74,-.09,2.21,4.69)
];
export const turnStart = deck(turnX,3.1,-4,3,turnBase);
// The Ascent shares the Canyon's three approach walls. The four lips
// beyond them are ordinary solids, including the return-facing summit.
export const ascentX = -88;
export const ascentWalls = canyonWalls.map((p, panel) => ({
  ...p, x: p.x - yardX + ascentX, panel
}));
export const ascentLedges = [
  deck(ascentX, 2.2, 15.65, 20, yardHeight),
  deck(ascentX - 2.65, 1.9, 15.65, 20, 5.05),
  deck(ascentX - 5.28, 1.9, 15.65, 20, 5.60),
  deck(ascentX - 5.28, 2.34, 6.5, 12.2, 6.15)
];
export const ascentSurfaces = [deck(ascentX, 4, -4, wallLip, canyonBase), ...ascentWalls, ...ascentLedges];
export const yardExit = yardLip + swingGap;
export const yardPlaza = deck(yardX, 17, 15.65, 23.5, yardHeight);
const east = yardX + yardLane, west = yardX - yardLane;
export const yardGaps = [yardLip, 44.3];
const returnSlope = { ...deck(yardX + 10, 3, -1, 15.65, 0),
  kind: 'ramp', backY: yardHeight, travelBack: yardHeight };
// Sprint down the right side of the landing and cut left at the stripe.
// The low rail and its approach are shared by the yard and Skyline Run.
export const lazyLine = { shift:2.85, stripe:41.5, begin:40, end:46.5, rail:43 };
export function lazyDeck(x, end=lazyLine.end) {
  return deck(x-lazyLine.shift/2, 5.05, lazyLine.begin, end, yardHeight);
}
export const yardSurfaces = [
  deck(yardX, 4, -4, wallLip, canyonBase), ...canyonWalls, yardPlaza,
  deck(yardX, 4.3, 23.5, 30.7, yardHeight),
  balanceBeam(west, 23.5, 30.7, yardHeight),
  deck(east, 4.3, 23.5, 30.7, yardHeight),
  deck(yardX, 17, 30.7, yardLip, yardHeight),
  deck(yardX, 4.3, yardLip, lazyLine.begin, yardHeight), lazyDeck(yardX, yardExit),
  deck(east, 3.6, yardGaps[0]+2.32, yardGaps[1], yardHeight),
  deck(east, 3.6, yardGaps[1]+2.54, yardExit, yardHeight),
  deck(yardX, 17, yardExit, yardExit+7, yardHeight),
  // A continuous way back on foot, including a way up from a missed jump.
  returnSlope, deck(returnSlope.x, returnSlope.w, 15.65, yardExit+7, yardHeight)
];
// Tiered sandstone along the outside of the training ground. The upper
// tiers recede from the path and the full footprint stays solid.
export const canyonRim = [];
for (const sign of [-1, 1]) for (let i = 0; i < 9; i++) {
  const s = i*11 - 13, inset = 2 * Math.sin(i*4.32 + sign) + (sign > 0 ? 18 : 15);
  const h = 6 + 3*Math.cos(4*i+sign) + 7*Math.sin(i*2+sign)**2;
  const x = yardX + sign*(inset+5);
  canyonRim.push(deck(x, 10, s, s+10.96, h*.38), deck(x+sign*1.25, 7.5, s+.6, s+10.62, h*.74),
    deck(x+sign*2.6, 4.8, s+2, s+8.4, h));
}
// A second outcrop beyond the finish leaves a walkable return valley.
for (let i=-3; i<=3; i++) {
  const x=yardX+i*8.5, s=73+5*Math.cos(i*4.2), h=6+6*Math.abs(i)+2*Math.sin(i*5.6+1.7);
  canyonRim.push(deck(x,8.48,s,s+11,h*.43), deck(x+.66,6.78,s+1.4,s+10.9,h*.83),
    deck(x+.33,5.4,s+3.2,s+9.9,h));
}
yardSurfaces.push(...canyonRim);
export const yardRails = [
  { kind: 'rail', x: yardX, z: -27, y: yardHeight+.60, h: .16, w: 3.8, d: .16 },
  { kind: 'rail', x: yardX-lazyLine.shift/2, z: -lazyLine.rail, y: yardHeight+.50, h: .16, w: 4.92, d: .22 }
];
export const yardFinish = yardExit + 2;
export const yardGantry = {kind:'bar', x:yardX, z:-yardFinish, y:yardHeight+3.3, w:16.8, h:.58, d:.28};
// Palms mark the outside of the yard, leaving the return path clear.
export const yardPalms = [];
for (let i=0; i<22; i++) {
  const side=i%2 ? -1 : 1;
  const x=i<16 ? side*(side>0 ? 13.55 : 11.25) + .76*Math.sin(i*3.19) : (i-18.6)*4.53;
  const s=i<16 ? 4.6+7.43*Math.floor(i/2)+1.65*Math.sin(i*1.19) : 61+2.28*Math.cos(i*1.76);
  yardPalms.push({ kind:'post',x:yardX+x,y:0,z:-s,w:.37,d:.37,h:6.84+2.25*Math.sin(i*4.13) });
}
export const yardVaultParts = [...yardRails];
for (const rail of yardRails) if (rail.y > yardHeight) for (const sign of [-1, 1]) {
  yardVaultParts.push({ kind: 'post', x: rail.x + sign*(rail.w/2-.1), z: rail.z, y: yardHeight,
    h: rail.y - yardHeight, w: .18, d: rail.d });
}
export const yardParts = [...yardVaultParts, yardGantry, ...yardPalms];
for (const dx of [-8.25,-4.39,3,8.25]) yardParts.push({kind:'post', x:yardX+dx, z:yardGantry.z,
  y:yardHeight, w:.24, h:yardGantry.y-yardHeight, d:yardGantry.d});
crossbar(yardParts, east, 27, yardHeight, 'bar', 4);
// Leave a full shoulder of clearance along the diagonal landing.
addSwings(yardParts, west, yardLip, yardHeight, 3.24);
// A two-sided ladder and a solid wall share a narrow walkable link.
// The collision box spans the outside of the rails and both sets of rungs.
const ladder = { kind: 'ladder', x: -304, y: 0, z: -3, w: 1.5, h: 6.6, d: .84,
  rungs: 19, rungHeight: .05, railWidth: .14, highClimb: true };
ladder.rungStep = ladder.h / (ladder.rungs + 1);
// Centre a stopped pull-up on the walkway at either end.
const highWall = { kind: 'wall', x: ladder.x + 8, y: 0, z: ladder.z+.84-1.9, w: 3.8, h: ladder.h, d: 3.8, highClimb: true };
const bridgeStart = ladder.x + ladder.w/2, bridgeEnd = highWall.x - highWall.w/2;
const link = { kind: 'walkway', x: (bridgeStart+bridgeEnd)/2, y: ladder.h-.24, z: ladder.z,
  w: bridgeEnd-bridgeStart, h: .24, d: ladder.d };
export const climbParts = [ladder, link, highWall];

// The middle lane ends under a walkable span. Both shoulders of the
// tower have enough exposed lip for the same two-handed pull-up.
const tower = { ...highWall, x:-324, z:-5, w:7.2, d:4, h:7.5 };
const span = { kind:'walkway', x:tower.x, z:tower.z+tower.d/2+6,
  y:tower.h-.27, w:3.1, d:12, h:.27 };
export const bridgeParts = [tower, span,
  { kind:'wall', x:span.x, z:span.z+span.d/2+.8, y:0, w:span.w, d:1.6, h:tower.h }];
const dropDeck = deck(-358, 6, -5, 3, 38);

export const drills = {
  footwork: { name: 'Footwork', x: -42, y: 0, z: 12, hint: 'Sprint and release to brake. Hold Q to strafe. Drag to pivot.' },
  rebound: { name: 'Linked jumps', x: 112, y: 1.8, z: 2, hint: 'Hold Shift + W. Tap Space at the stripe, then again on the way down or on landing.' },
  canyon: { name: 'The Canyon', x: yardX, y: canyonBase, z: 2, hint: 'Hold W. Tap Space on wall 1. Hold Space on wall 2 to climb.' },
  playground: { name: 'Rooftop Yard', x: yardX, y: yardHeight, z: -18.6, hint: 'Left • balance and swing     Centre • vaults     Right • slide and jumps' },
  gardens: { name: 'Precision Gardens', x: gardenX, y: gardenDecks[0].frontY, z: 2, hint: 'Hold Shift + W. Jump at the gold stripe, then steer right with D.' },
  roll: { name: 'Landing roll', x: 16, y: 1.85, z: 2, hint: 'Sprint off the edge to roll. Walk off for a deep landing.' },
  hard: { name: 'High drop', x: 24, y: 4.15, z: 2, hint: 'Sprint and jump to roll on open ground. Near a wall, land and tap Jump again.' },
  hang: {
    name: 'Ledge',
    x: 32,
    y: 0,
    z: 2,
    hint: 'Tap Space and keep W to climb · Release both to hang · A / D to shimmy'
  },
  lower: {
    name: 'Lower down',
    x: 32,
    y: 1.77,
    z: -7.5,
    hint: 'F to lower · A / D to shimmy · Space to climb · C to drop'
  },
  vertical: {
    name: 'Wall climb',
    x: 40,
    y: 0,
    z: 2,
    hint: 'Hold forward to climb. Release at the lip to hang.'
  },
  ladder: { name: 'Ladder', x: ladder.x, y: 0, z: ladder.z+ladder.d/2+3.8, hint: 'Walk to the ladder and hold Space.' },
  'high-wall': { name: 'High wall', x: highWall.x, y: 0, z: highWall.z+highWall.d/2+3.8, hint: 'Walk to the blue wall and hold Space.' },
  bridge: { name:'Bridge climb', x:tower.x+.16, y:0, z:tower.z+tower.d/2+3.8,
    hint:'Walk under the bridge and hold Space at the wall.' },
  'armed-drop': { name:'Armed drop', x:dropDeck.x, y:dropDeck.frontY, z:2,
    hint:'Hold Q to aim. Release and run off the gold edge to practise drawing in free fall.' },
  corner: { name: 'Inside wall run', x: turnX, y: turnBase, z: 2,
    hint: 'Hold W through the turn · Jump at the gold stripe' },
  ledges: { name: 'Ledge jumps', x: ascentX, y: yardHeight, z: ascentLedges[0].front,
    hint: 'A + Space to jump left · Tap to catch, hold to climb' },
  ascent: { name: 'The Ascent', x: ascentX, y: canyonBase, z: 2,
    hint: 'Hold W. Tap Space on the first two walls. Release Space to hang on the third.' },
  'jump-wall': {
    name: 'Jump into wall run',
    x: wallEntryX,
    y: 0,
    z: 3,
    hint: 'Hold W and jump at the gold stripe. Press Space again to kick off.'
  },
  wall: {
    name: 'Wall run',
    x: 48,
    y: 2.6,
    z: 2,
    hint: 'Sprint alongside the wall. Space kicks across to the other wall.'
  },
  walls: {
    name: 'Wall jumps',
    x: 106,
    y: 2.6,
    z: 2,
    hint: 'Hold Shift + W   ·   Tap Space on walls 1 and 2'
  },
  balance: {
    name: 'Balance',
    x: 56,
    y: 2.1,
    z: 2,
    hint: 'Walk onto the beam or jump at the stripe.'
  },
  swing: {
    name: 'Bar swing',
    x: 64,
    y: 2.6,
    z: 2,
    hint: 'Sprint and jump at the stripe. Swing with W / S and press Space to release.'
  },
  chain: {
    name: 'Swing chain',
    x: 96,
    y: 2.6,
    z: 2,
    hint: 'Hold Shift + W. Jump at the stripe, then tap Space on each forward upswing.'
  },
  safety: {
    name: 'Safety vault',
    x: 72,
    y: 0,
    z: 2,
    hint: 'Walk up to the wide rail and press Space. Try again at a sprint.'
  },
  shoulder: { name: 'Shoulder roll', x: 80, y: 2.7, z: 2, hint: 'Sprint off the edge for a diagonal shoulder roll.' },
  precision: {
    name: 'Precision',
    x: 88,
    y: 2.1,
    z: 2,
    hint: 'Sprint and jump at the stripe. Tap again on the way down or from the block.'
  }
};
export const scrambleDeck = deck(drills.vertical.x, 4, 3.2, 8, 2.69);
// Distances are marks on the lane. Only the deck and gate provide collision.
export const momentumDeck = deck(-240, 4.8, 2.8, 13.45, 1.75);
export const momentumStart = { name:'Momentum run', x:momentumDeck.x, y:0, z:momentumDeck.front+7, hint:'' };
export const momentumGate = [];
crossbar(momentumGate, momentumDeck.x, -momentumDeck.back-2.45, momentumDeck.frontY, 'bar', 4.22);
export const momentumMarks = {
  jump: momentumDeck.front+2.55, slide: momentumGate[0].z+2.24, launch: momentumDeck.back+1.35
};
export const practiceSurfaces = [
  deck(16, 5, -4, 3, 1.85),
  deck(24, 5, -4, 3, 4.15),
  deck(32, 4, 3.2, 8, 1.77),
  scrambleDeck,
  deck(48, 4, -4, 3, 2.6),
  deck(48, 4, 7, 14, 2.6),
  deck(48.97, 1, 1.9, 7.3, 6.5),
  deck(45.86, 1, 2.2, 7.3, 6.5),
  deck(56, 4, -4, 3, 2.1),
  balanceBeam(56, 3, 10, 2.1),
  deck(56, 4, 10, 16, 2.1),
  deck(64, 4, -4, 3, 2.6),
  deck(64, 4, 7.5, 15, 2.6),
  deck(80, 5, -4, 3, 2.7),
  deck(88, 4, -4, 3, 2.1),
  deck(88, 0.64, jumpDrills.precision.start, jumpDrills.precision.lip, 2.1),
  deck(88, 4, jumpDrills.precision.finish, 15, 2.1),
  deck(drills.chain.x, 4, -4, chainLip, drills.chain.y),
  deck(drills.chain.x, 4, chainLanding, chainLanding + 10, drills.chain.y),
  deck(drills.walls.x, 4, -4, wallLip, drills.walls.y),
  deck(drills.walls.x, 4, wallLip + wallGap, wallLip + wallGap + 12, drills.walls.y),
  deck(drills.rebound.x, 4, -4, 3, drills.rebound.y),
  deck(drills.rebound.x, 2.4, jumpDrills.rebound.start, jumpDrills.rebound.lip, drills.rebound.y),
  deck(drills.rebound.x, 4, reboundFinish, 20, drills.rebound.y),
  momentumDeck
];
addWallLine(practiceSurfaces, drills.walls.x, wallLip, drills.walls.y);
practiceSurfaces.push(...gardenDecks, ...yardSurfaces, entryWall, ...ascentSurfaces, turnStart, turnWall, turnExit, ...turnLips);
practiceSurfaces.push(dropDeck);
export const practiceParts = [];
crossbar(practiceParts, 64, 4.68, 2.6, 'pole');
crossbar(practiceParts, 72, 3.2, 0, 'rail');
addSwings(practiceParts, drills.chain.x, chainLip, drills.chain.y);
practiceParts.push(...gardenBeds, ...gardenTrunks, ...yardParts);
practiceParts.push(...momentumGate);
practiceParts.push(...climbParts, ...bridgeParts);

export const moveNames = ['Gap', 'Vault', 'Slide', 'Balance', 'Wall run', 'Swing', 'Climb', 'Drop', 'Finish'];
export const cues = [
  'Jump at the stripe',
  'Space near the rail',
  'C at the stripe',
  'Keep straight on the beam',
  'Run alongside the wall',
  'Jump at the stripe to swing',
  'Run straight into the wall',
  'Run off the lip',
  'Cross the finish'
];
export const GAP = 0,
  RAIL = 1,
  SLIDE = 2,
  BEAM = 3,
  WALL = 4,
  POLE = 5,
  RISE = 6,
  DROP = 7,
  FINISH = 8;

export function makeRoute(seed = 0, version = TRAVERSAL_VERSION, walls = false) {
  const surfaces = [],
    parts = [],
    legs = [];
  const order = [GAP, RAIL, SLIDE, BEAM, WALL, POLE, RISE, DROP];
  let key = seed;
  const random = () => (key = (Math.imul(key, 1664525) + 1013904223) >>> 0) / 4294967296;
  if (seed)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1)),
        a = order[i];
      order[i] = order[j];
      order[j] = a;
    }
  let start = 0,
    h = 9;
  for (const type of [...order, FINISH]) {
    const previous = legs.at(-1)?.type;
    // After the off-centre ring, leave room for a sprinting drop, the full
    // roll and a cut back to the centre before the next take-off stripe.
    const inset = type === SLIDE || type === RAIL ? 3.7 : 0;
    let runway = 10;
    if (inset && (previous === DROP || previous === POLE)) runway = version >= 6 ? 16 : 13.5;
    if ((version >= 6 && previous === DROP) || (walls && previous === WALL)) runway = 15 + inset;
    const lip = start + (type === FINISH ? 8 : runway + (seed ? Math.floor(random() * 3) : 0));
    const gap =
      type === GAP
        ? 1.62 + (seed ? random() * 0.29 : 0)
        : type === BEAM
          ? 6
          : type === WALL
            ? walls ? wallGap : 3.92
            : type === POLE
              ? version >= 6 ? swingGap : 4.5
              : 0;
    const next = lip + gap;
    surfaces.push(deck(0, 9.6, start ? start : -5, lip + (type === FINISH ? 6 : 0), h));
    const obstacle = lip - inset;
    const mark = obstacle - (type === SLIDE ? 2.3 : type === RAIL ? 0.93 : type === GAP || type === POLE ? 1.24 : 1.6);
    if (type === RAIL || type === SLIDE) crossbar(parts, 0, obstacle, h, type === RAIL ? 'rail' : 'bar', 5.2);
    if (type === POLE) {
      if (version >= 6) addSwings(parts, 0, lip, h);
      else crossbar(parts, 0, lip + 1.68, h, 'pole');
    }
    if (type === BEAM) surfaces.push(version >= 8 ? balanceBeam(0, lip, next, h) : deck(0, .46, lip, next, h));
    const crossing = walls && type === WALL;
    if (crossing) addWallLine(surfaces, 0, lip, h, version);
    else if (type === WALL) surfaces.push(deck(1.21, 1.48, lip - 1.03, next + 0.32, h + 3.6));
    // The west scaffold trades a longer crossing for a broad, continuous path.
    if (gap) surfaces.push(crossing ? deck(-4.13, 1.28, lip, next, h) : deck(-3.78, 1.78, lip, next, h));
    const token = crossing ? lip + .15 : type === POLE ? lip + 2.14 : gap ? lip + gap * 0.5 : obstacle - 1.55;
    const tokenY = h + (type === POLE ? 1.38 : type === GAP ? 1.22 : type === SLIDE ? 0.55 : 1.04);
    legs.push({ type, start, h, lip: obstacle, mark, next, token, tokenX: type === DROP ? 1.35 : 0, tokenY });
    start = next;
    if (type === RISE) h += 2.62;
    if (type === DROP) h -= 2.1;
  }
  return { seed, version, surfaces, parts, legs, length: start };
}

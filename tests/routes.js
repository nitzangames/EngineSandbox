// Play the keyboard routes of tools/animation-review.mjs without a browser:
// the same drill, the same keys on the same ticks, the same fixed step.
import { ascentLedges, drills, practiceParts, practiceSurfaces } from '../src/parkour/layout.js';
import { createWalker, interpolateWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { barTop, beam as gate, climbFaces, courseParts, supportsFeet, vaultRail } from '../src/walking/course.js';
import { jumpHurdle, stairCourse, studioGround, studioRamp, tallPlatform } from '../src/walking/ground.js';
import { forwardAxis } from '../src/walking/jump.js';
import { createCrouchControl } from '../src/walking/crouch.js';
import { createEquipment, equipmentInput, stepEquipment } from '../src/walking/equipment.js';
import { cliffsideRuins, stepRuins } from '../src/walking/ruins.js';
import { climbingStart, climbingWall } from '../src/walking/climbingWall.js';
import { hangAt, HANG, LOWER } from '../src/walking/traversal.js';
import { LEDGE_JUMP } from '../src/walking/ledgeJump.js';
import { wallSteering } from '../src/walking/wallTurn.js';
import { CLIMB } from '../src/walking/explorer.js';
import { adventureDrill } from '../src/walking/academy.js';
import { passageCourse, passageStart } from '../src/walking/passages.js';
import { quay, quaySpawn } from '../src/walking/showcase/quay.js';

// name: [drill, { tick: keys }, last tick]
export const routes = {
  hang: ['hang', { 0: '+Shift +w', 65: '-w -Shift', 66: 'Space', 99: '+d', 120: '-d', 132: '+a', 149: '-a', 162: 'Space' }, 213],
  ledges: ['ledges', { 1: '+a +Space', 2: '-a -Space', 68: '+a +Space', 70: '-a -Space', 138: '+s +Space', 140: '-s -Space', 213: 'Space' }, 318],
  wallrun: ['wall', { 0: '+Shift +w', 77: 'Space', 278: '-w -Shift' }, 300],
  'wall-jumps': ['walls', { 0: '+Shift +w', 71: 'Space', 119: 'Space', 275: '-w -Shift' }, 248],
  'wall-kick': ['jump-wall', { 0: '+Shift +w', 51: '+Space', 101: '-Space', 103: 'Space', 184: '-w -Shift' }, 192],
  corner: ['corner', { 0: '+Shift +w', 123: 'Space', 179: '-w -Shift', 198: '+a +Space', 200: '-a', 352: '-Space' }, 350],
  'kick-shaft': ['ruins&stage=shaft&finish=bell', { 0: '+Shift +w', 85: 'Space', 136: 'Space', 187: 'Space', 294: '-w -Shift' }, 264],
  'jump-armed': ['footwork&gear=1', { 0: '2', 40: 'Space', 96: '+Shift +w', 140: 'Space', 196: '-w -Shift' }, 206],
  'backpedal-walk': ['footwork', { 0: '+Alt +q +s', 96: '-s -q -Alt' }, 120],
  'backpedal-jog': ['footwork', { 0: '+q +s', 88: '-s -q' }, 116],
  roll: ['shoulder&gear=1', { 0: '+Shift +w', 104: '+Space', 118: '-Space', 170: '-w -Shift' }, 180],
  'roll-long': ['shoulder', { 0: '+Shift +w', 104: '+Space', 118: '-Space', 190: '-w -Shift' }, 180],
  'ledge-roll': ['roll', { 0: '+w', 220: '-w' }, 210],
  balance: ['balance', { 0: '+w', 194: '+d', 225: '-w', 239: '-d', 270: '+w', 331: '-w' }, 340],
  'balance-stand': ['balance', { 0: '+w', 120: '-w' }, 420],
  'precision-stand': ['precision', { 0: '+Shift +w', 56: 'Space', 92: '-w -Shift' }, 260],
  'beam-jump': ['balance', { 0: '+Shift +w', 57: 'Space', 148: '-w -Shift' }, 154],
  'high-wall': ['high-wall', { 0: '+w', 77: '+Space', 79: '-w', 169: '+Shift', 334: '-Space -Shift' }, 344],
  bridge: ['bridge', { 30: '+w', 109: '+Space', 110: '-w', 448: '-Space' }, 460],
  'climb-top': ['climbing&wall=compact', { 30: '+w', 90: '-w', 92: 'Space', 125: '+w', 157: '+Space', 600: '-w -Space' }, 600],
  'tower-climb': ['ruins&stage=tower', { 0: '+w', 112: '+Space', 672: '-Space' }, 672],
  rope: ['ruins&stage=rope', { 0: '+Shift +w', 62: 'Space', 107: 'Space', 214: '-w -Shift' }, 214],
  hoist: ['ruins&stage=hoist', { 0: '+Shift +w', 67: 'Space', 228: 'Space', 283: '-w -Shift' }, 300],
  wheel: ['ruins&stage=wheel', { 0: '+Shift +w', 93: 'Space', 274: 'Space', 355: '-w -Shift' }, 355],
  stumble: ['ruins&stage=bell&finish=bell', { 0: '+Shift +w', 289: '-w -Shift' }, 285],
  'vault-angle': ['vault-angle', { 0: '+Shift +w', 48: 'Space', 109: '-w -Shift' }, 112],
  // Other catches that share the climb's shoe correction.
  'wall-pull': ['vertical', { 0: '+Shift +w', 136: '-w -Shift' }, 140],
  'climb-hang': ['vertical', { 0: '+w', 110: '-w', 181: '+w Space', 219: '-w' }, 225],
  'ledge-lower': ['lower', { 10: 'f', 174: '+d', 476: '-d', 507: 'Space' }, 600],
  ladder: ['ladder', { 0: '+w', 77: '+Space', 79: '-w', 159: '+Shift', 289: '-Space -Shift' }, 296],
  'climb-over': ['climb', { 0: '+w', 59: 'Space', 210: '-w' }, 132],
  // The stair flight from its foot, and over the ramp and down it.
  'stairs-up': ['stairs', { 0: '+w', 157: '-w' }, 170],
  'stairs-down': ['ramp', { 0: '+w', 320: '-w' }, 300],
  // Take-off, and a walk on from a step.
  step: ['step', { 0: '+w', 16: 'Space', 97: '-w' }, 105],
  // Flights: standing, side and drop jumps, pads, bars and lines.
  jump: ['footwork', { 10: 'Space', 95: '+w +Shift', 154: 'Space', 198: '-w -Shift' }, 210],
  'jump-side': ['footwork', { 0: '+d', 30: 'Space', 90: '-d +s', 120: 'Space', 190: '-s' }, 182],
  'soft-landing': ['platform', { 0: '+w', 20: 'Space', 200: '-w' }, 200],
  drop: ['hard', { 0: '+w', 190: '-w' }, 258],
  hard: ['hard', { 0: '+Shift +w', 96: '-w -Shift' }, 225],
  precision: ['precision', { 0: '+Shift +w', 56: 'Space', 92: '-w -Shift' }, 138],
  rebound: ['rebound', { 0: '+Shift +w', 56: 'Space', 96: 'Space', 181: '-w -Shift' }, 180],
  swing: ['swing', { 0: '+Shift +w', 57: 'Space', 103: '-w -Shift', 173: '+s', 193: '-s +w', 202: 'Space', 226: '-w' }, 240],
  chain: ['chain', { 0: '+Shift +w', 56: 'Space', 98: 'Space', 158: 'Space', 216: 'Space', 306: '-w -Shift' }, 310],
  momentum: ['momentum', { 0: '+Shift +w', 64: 'Space', 162: 'c', 216: 'Space', 297: '-w -Shift' }, 320],
  zip: ['ruins&stage=zip&finish=bell', { 0: '+Shift +w', 71: 'Space', 249: 'Space', 339: '-w -Shift' }, 340],
  'deep-landing': ['roll', { 0: '+Alt +w', 341: '-w -Alt' }, 330],
  'jump-run': ['footwork', { 0: '+Shift +w', 45: 'Space', 130: '-w -Shift' }, 122],
  // Ground transitions. 'pan:n' is a camera drag of n pixels a tick, 'c' the crouch key.
  walk: ['footwork', { 0: '+Alt +w', 96: '-w -Alt' }, 130],
  jog: ['footwork', { 0: '+w', 88: '-w' }, 116],
  sprint: ['footwork', { 0: '+Shift +w', 91: '-w -Shift' }, 130],
  cut: ['footwork', { 0: '+Shift +w', 59: '-w +s', 99: '-s -Shift' }, 135],
  strafe: ['footwork', { 0: '+q +d', 50: '-d +a', 88: '-a +s', 132: '-s -q' }, 143],
  starts: ['footwork', { 8: '+w', 34: '-w', 72: '+Shift +w', 130: '-w -Shift', 184: '+Shift +w', 226: '-w +d', 262: '-d -Shift' }, 272],
  stops: ['footwork', { 0: '+Shift +w', 60: '-w -Shift' }, 140],
  turns: ['footwork', { 4: '+q +look', 10: 'pan:13', 24: 'pan:0', 60: 'pan:-13', 88: 'pan:0', 120: '-look -q +Shift +w', 160: '+look pan:3', 210: 'pan:-3', 260: 'pan:0 -look -w -Shift' }, 280],
  carve: ['passages&stage=slide', { 0: '+Alt +w', 99: '+d', 129: '-w +s', 214: '-s +w', 337: '-w -d -Alt' }, 346],
  crouch: ['footwork', { 0: 'c', 33: '+w', 88: '-w', 104: 'c' }, 134],
  'crouch-strafe': ['footwork', { 0: 'c', 30: '+q +d', 80: '-d +a', 130: '-a +s', 180: '-s -q', 200: 'c' }, 212],
  'tall-platform': ['tall-platform', { 0: '+Shift +w', 58: 'Space', 105: '-w -Shift' }, 108],
  'gap-catch': ['platforms', { 0: '+Shift +w', 57: 'Space', 136: 'Space', 220: '-w -Shift' }, 218],
  // Vaults, the sprint hurdle and the hand mantle.
  vault: ['vault', { 0: '+Shift +w', 72: 'Space', 130: '-w -Shift' }, 134],
  'vault-run': ['vault', { 0: '+Shift +w', 51: 'Space', 110: '-w -Shift' }, 104],
  'vault-safety': ['safety', { 0: '+Alt +w', 216: 'Space', 300: '-w -Alt' }, 290],
  'vault-kong': ['drop&line=vault', { 0: '+Shift +w', 70: 'Space', 164: 'Space', 225: '-w -Shift' }, 210],
  hurdle: ['hurdle&autoHurdle=1', { 0: '+Shift +w', 96: '-w -Shift' }, 96],
  platform: ['platform', { 0: '+w', 20: 'Space', 111: '-w' }, 96],
  // Armed footwork: holster, redraw, aim, fire, reload and run. 'h' stows.
  pistol: ['footwork&gear=1', armed('1'), 420],
  shotgun: ['footwork&gear=1', armed('3'), 420],
  rocket: ['footwork&gear=1', armed('4'), 420],
  'sprint-armed': ['footwork&gear=1', { 0: '+Shift +w', 90: '-w -Shift' }, 120],
  'turn-armed': ['footwork&gear=1', { 4: '+q', 10: 'pan:13', 24: 'pan:0', 60: 'pan:-13', 88: 'pan:0', 120: '-q' }, 126],
  'reverse-armed': ['footwork&gear=1', { 12: '3', 44: '+w', 74: '-w +s', 104: '-s +w', 122: '-w' }, 150],
  // Through the four narrow passages.
  squeeze: ['passages&stage=squeeze', { 0: '+w', 380: '-w' }, 396],
  sidle: ['passages&stage=ledge', { 0: '+w', 171: '-w', 202: '+s', 253: '-s +w', 534: '-w' }, 540],
  crawl: ['passages&stage=crawl', { 0: '+w', 268: '-w', 310: '+s', 345: '-s +w', 715: '-w' }, 730],
  duck: ['passages&stage=duck', { 0: '+w', 183: '-w', 229: '+s', 261: '-s +w', 441: '-w' }, 445]
};
function armed(slot) {
  return { 12: slot, 50: 'h', 80: 'h', 110: '+aim', 140: '+fire', 142: '-fire', 190: '+fire', 192: '-fire',
    210: 'r', 310: '-aim', 326: '+Shift +w', 390: '-w -Shift' };
}

// Ticks the capture tool lets pass before the first key.
const SETTLE = 12;
const PISTOL_KEYS = /^[1-5]$/;

// Calls seen(tick, walker, surfaces, carry) after every tick. The caller poses
// and returns false to stop. nudge moves the start along z, in metres. The two
// steps the walker was blended from follow, for a caller that draws its own frames.
export function playRoute(name, seen, nudge = 0) {
  const [query, events, last] = routes[name];
  const params = new URLSearchParams('start=' + query);
  const entry = params.get('start');
  const ruins = entry === 'ruins' ? cliffsideRuins(params.get('stage'), params.get('finish')) : undefined;
  const climbing = entry === 'climbing' ? climbingWall({ layout: params.get('wall') }) : undefined;
  const passages = entry === 'passages' ? passageCourse() : ruins?.path;
  const profile = climbing || passages ? 'explorer' : adventureDrill(entry) ? 'adventure' : 'shooter';
  const drop = entry === 'drop';
  const surfaces = passages ? passages.surfaces : climbing ? climbing.surfaces : drop ? [...quay.surfaces] : [...studioGround, ...practiceSurfaces];
  const parts = ruins ? ruins.parts : passages ? passages.parts : climbing ? climbing.parts : drop ? quay.parts : [...courseParts, ...practiceParts];
  const shoes = [...surfaces, ...parts.filter(supportsFeet).map(barTop)];
  if (!ruins && !climbing) shoes.climbs = surfaces.climbs = climbFaces(parts);
  if (passages) shoes.passages = surfaces.passages;
  if (surfaces.explorer) shoes.explorer = surfaces.explorer;
  shoes.bars = parts.filter(p => p.kind === 'pole');
  if (surfaces.tide) shoes.tide = surfaces.tide;

  let steering = entry === 'vault-angle' ? -Math.PI / 4 : entry === 'step' || entry === 'platform' ? -Math.PI / 2 :
    entry === 'ramp' ? Math.PI : 0;
  const w = createWalker(steering + Math.PI, { profile, autoHurdle: !!ruins || params.get('autoHurdle') === '1' });
  Object.assign(w, { cameraSprint: 1, forwardMantle: 1 });
  // The first passage starts from the course's own start.
  if (entry === 'passages') w.z = params.get('stage') === 'squeeze' ? passageStart.z :
    passages.stages.find(x => x.id === params.get('stage')).front + 3.1;
  // The rail and hurdle lanes start where the app's own drills put them.
  const lane = entry === 'vault' ? { x: vaultRail.x, z: vaultRail.z + 4.4, y: 0 } :
    entry === 'hurdle' ? { x: jumpHurdle.x, z: jumpHurdle.front + 5.5, y: 0 } : undefined;
  const drill = climbing ? climbingStart : passages && !ruins ? undefined : lane ?? drills[entry];
  if (entry === 'step' || entry === 'platform') {
    const target = entry === 'step' ? studioGround[1] : studioGround.find(p => p.kind === 'landing');
    Object.assign(w, { x: target.x - target.w / 2 - 1.45, z: (target.front + target.back) / 2 });
  }
  if (entry === 'stairs' || entry === 'ramp')
    Object.assign(w, { x: stairCourse.x, z: entry === 'stairs' ? stairCourse.front + 1.6 : studioRamp.back - 1.6 });
  if (drill) Object.assign(w, { x: drill.x, z: drill.z, groundY: drill.y });
  if (ruins) {
    const start = ruins.checkpoints[ruins.first];
    Object.assign(w, { x: start.x ?? 0, z: start.z, groundY: start.y });
  }
  if (drop) Object.assign(w, { x: quaySpawn.x, z: quaySpawn.z });
  if (entry === 'climb') Object.assign(w, { x: gate.x, z: gate.z + 3.2 });
  if (entry === 'tall-platform') Object.assign(w, { x: tallPlatform.x, z: tallPlatform.front + 4.6 });
  if (entry === 'platforms')
    Object.assign(w, { x: tallPlatform.x, z: tallPlatform.front - .42, groundY: tallPlatform.frontY });
  if (entry === 'vault-angle')
    Object.assign(w, { x: vaultRail.x + Math.sin(steering) * 4.4, z: vaultRail.z + Math.cos(steering) * 4.4 });
  if (entry === 'ledges') {
    const lip = ascentLedges[0];
    hangAt(w, surfaces.indexOf(lip), lip.x, lip.front, 0, -1, lip.frontY);
  }
  w.z += nudge;
  const kit = params.get('gear') === '1' ? createEquipment(false, true) : undefined;
  const input = equipmentInput();
  w.combatMoves = Number(!!kit || drop);
  const crouch = createCrouchControl();
  const previous = { ...w }, display = { ...w };
  const keys = new Set();
  let tap = false, crouchTap = false, lowerTap = false, pan = 0;
  for (let tick = -SETTLE; tick <= last; tick++) {
    for (const key of events[tick]?.split(' ') ?? []) {
      if (key[0] === '-') {
        keys.delete(key.slice(1));
        if (key === '-aim') input.focus = false;
        if (key === '-fire') input.held = false;
        continue;
      }
      const down = key[0] === '+' ? key.slice(1) : key;
      if (key[0] === '+') keys.add(down);
      if (down === 'Space') tap = true;
      if (down === 'c') crouchTap = true;
      if (down === 'f') lowerTap = true;
      if (down.startsWith('pan:')) pan = Number(down.slice(4));
      if (PISTOL_KEYS.test(down)) input.slot = Number(down);
      if (down === 'h') input.toggle = true;
      if (down === 'r') input.reload = true;
      if (down === 'aim') input.focus = true;
      if (down === 'fire') input.held = input.fire = true;
    }
    const held = k => Number(keys.has(k));
    const side = held('d') - held('a');
    const forward = forwardAxis(w, held('w'), held('s'));
    let pace = keys.has('Alt') ? 'walk' : keys.has('Shift') ? 'run' : 'jog';
    const strafe = keys.has('q');
    const armed = !!kit?.selected && !kit.holstered;
    const mode = armed ? (strafe ? 'aim' : pace !== 'run' ? 'combat' : 'sprint') : strafe ? 'strafe' : 'adventure';
    steering -= pan * .008;
    const angle = w.action === CLIMB ? w.yaw - Math.PI : steering;
    const x = side * Math.cos(angle) - forward * Math.sin(angle);
    const z = -side * Math.sin(angle) - forward * Math.cos(angle);
    Object.assign(previous, w);
    const low = crouch.update(w, crouchTap, pace === 'run', tap, -forward, side);
    stepWalker(w, x, z, STEP, pace, tap, angle + Math.PI, low, parts, surfaces, false, lowerTap, keys.has('Space'), mode);
    if (ruins) stepRuins(ruins, w, STEP);
    // The camera follows a wall round its corner, and the keys follow the camera.
    steering += wallSteering(previous, w) + (kit?.pan ?? 0);
    if (w.action === CLIMB || w.action === LOWER || w.action === HANG ||
        previous.action === LEDGE_JUMP && w.action !== LEDGE_JUMP) steering = w.yaw - Math.PI;
    crouch.afterStep(w);
    if (kit) {
      input.yaw = angle;
      stepEquipment(kit, w, input, STEP, parts, surfaces);
      // A press lasts one step, as in the app.
      input.fire = input.toggle = input.reload = false;
      input.slot = 0;
    }
    tap = crouchTap = lowerTap = false;
    // The app shows a blend of the last two steps, which also carries its rules for the joins.
    interpolateWalker(previous, w, .999, display);
    if (seen(tick, display, shoes, kit?.carry, previous, w) === false) break;
  }
}

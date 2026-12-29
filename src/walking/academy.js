import { ruinsStart } from './ruins.js';
import { passageStart } from './passages.js';
import { climbingStart } from './climbingWall.js';
import { CLIMB } from './explorer.js';
import {blockDrills} from './block.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { practiceSurfaces, practiceParts, drills, scrambleDeck, momentumDeck, momentumGate, momentumMarks, momentumStart, chainLanding, swingLine, swingIndex, isWallPanel, wallCue, wallLip, wallGap,
  turnLips, turnWall, turnExit, turnStart, kickStart, kickEnd, canyonWalls, ascentLedges, ascentWalls, canyonBase, yardX, yardLane, yardHeight, lazyLine, yardLip, yardGaps, yardFinish, yardParts, yardPlaza, yardRails, yardPalms, yardSurfaces,
  jumpDrills, entryWall, wallJumpStripe, gardenDecks, gardenBeds, gardenTrunks, gardenStripe } from '../parkour/layout.js';
import { paintWall } from '../parkour/wallPaint.js';
import { coverSpawn, rivalSpawn } from './rivalYard.js';
import { labSpawn } from './equipment.js';
import { TURN_END } from './wallTurn.js';
import { ascentPaint, cornerPaint, turnSign } from './ascentPaint.js';
import { applyGrid } from './floor.js';
import { GRIP_TIME, HANG, LEDGE_JUMP, LOWER, UP, WALL, SWING, ROLL, SHOULDER, onUpswing } from './traversal.js';
import { onBalanceBeam } from './controller.js';
import { faceAt, jumpHurdle } from './ground.js';
import { vaultRail } from './course.js';
import { JUMP_LAND, REBOUND_CONTACT } from './jump.js';
import { WALL_STEP } from './highClimb.js';
import { buildYard } from './yard.js';
import { CLIMB_ONTO, VAULT_END, LAZY_VAULT, SPEED_VAULT } from './vault.js';
import { buildGardens } from './gardens.js';

export const impactLabels = [
  '',
  'Soft landing',
  'Deep landing',
  'Forward roll',
  'Shoulder roll',
  'Hard landing',
  'Precision landing',
  'Stumble'
];
function gardenStep(w) {
  const from = w.y && w.airSpeed >= 0 ? w.takeoffZ : w.z;
  for (let i = 0; i < gardenDecks.length - 1; i++) {
    // Stay on the current instruction until the shoes reach the new top.
    if (from > gardenDecks[i+1].front + .09) return i;
  }
  return gardenDecks.length - 1;
}

export function linkCue(w, entry, approachX=yardX) {
  if ((entry==='traversal' || entry==='vertical') && w.combatMoves && !w.action && !w.y && w.vaultTime===VAULT_END) {
    const dz = w.z - (w.groundY ? scrambleDeck.back : scrambleDeck.front);
    return dz>0 && dz<(w.groundY ? 1.03 : 1.5) ? 'ready' : '';
  }
  if ((entry === 'canyon' || entry === 'playground') && !w.action && !w.y && w.vaultTime === VAULT_END &&
      w.groundY === yardHeight && w.jumpTime >= JUMP_LAND && w.vz < -3.75 && !w.slide) {
    const s=-w.z, x=w.x-approachX;
    if (Math.abs(x)<1.31) {
      for (const p of yardRails) {
        const toFace = -p.z-s-p.d*.5;
        if (toFace>.38 && toFace<1.93) return 'ready';
      }
    } else if (Math.abs(x-yardLane)<1.55) {
      if (s>24.25 && s<25.76) return 'ready';
      for (const lip of yardGaps) if (s>lip-1.56 && s<lip) return 'ready';
    } else if (Math.abs(x+yardLane)<1.55 && s>yardLip-1.56 && s<yardLip) return 'ready';
    return '';
  }
  if (entry === 'corner' && w.action===WALL && w.wallTurn &&
      w.turnTravel >= TURN_END+kickStart && w.turnTravel < TURN_END+kickEnd) return 'ready';
  if (entry === 'jump-wall' && !w.action && !w.y && w.jumpTime >= JUMP_LAND && w.vz < -1.45 &&
      w.z <= wallJumpStripe + .25 && w.z - entryWall.front < -w.vz * JUMP_LAND - .12 &&
      w.z >= entryWall.back + 1.8) return 'ready';
  if (entry === 'gardens') {
    if (w.y || !w.groundY || w.jumpTime < JUMP_LAND) return '';
    const i = gardenStep(w);
    return i === 3 || (i < 3 && w.z <= gardenDecks[i].back + gardenStripe + .26) ? 'ready' : '';
  }
  if (entry !== 'rebound' && entry !== 'precision') return '';
  const { start, lip, finish } = jumpDrills[entry];
  const distance = -w.z;
  if (w.rebound || distance >= finish) return '';
  if (w.edgeGrace && distance >= start) return 'ready';
  const descending = w.y > 0 && w.verticalVelocity < 0 && w.jumpTime < JUMP_LAND && distance <= lip;
  const planted = !w.y && w.groundY === drills[entry].y && distance >= start && w.jumpTime >= JUMP_LAND;
  if (!descending && !planted) return '';
  // An early tap on the way up can expire before the foot plants.
  return w.jumpBuffer && w.jumpTime + w.jumpBuffer >= JUMP_LAND + REBOUND_CONTACT ? 'queued' : 'ready';
}

export function instruction(w, fallback, surfaces, touch = false, entry, cue = linkCue(w, entry), cleared = 0) {
  if (entry === 'climbing') {
    if (w.action===CLIMB) {
      const hold=surfaces.explorer.holds[w.holdId];
      if (hold.part.roof) return touch ? 'Up + Climb to pull up' : 'W + Space to pull up';
      if (hold.fork) return touch ? 'Up for gold · Right for teal · Hold Climb' :
        'W for gold · D for teal · Hold Space to climb';
      if (hold.route===2 && (!hold.side || hold.bare)) return touch ? 'Right + Climb to traverse' :
        'D + Space to traverse · C to drop';
      if (hold.jump) return touch ? 'Up + Climb to leap' : 'W + Space to leap for the gold hold';
      return touch ? 'Point to reach · Hold Climb to move · Crouch to drop' :
        'W / S to reach · Hold Space to climb · C to drop';
    }
    if (w.vaultTime<VAULT_END) return touch ? 'Release the stick' : 'Release W to stand on top';
    if (w.y) return '';
    if (w.groundY>0) return touch ? 'Summit · Tap to retry' : w.combatMoves ? 'Summit · Backspace to retry' : 'Summit · R to retry';
    if (w.climbReady) return touch ? 'Tap Climb to grab' : 'Space to grab the first hold';
    return touch ? 'Move to the orange holds · Tap Jump to grab' : fallback;
  }
  if (entry === 'armed-drop') {
    if (w.y) return '';
    if (!w.groundY) return touch ? 'Tap to retry' : 'Backspace to retry';
    return touch ? 'Tap Aim to steady the weapon · Run off the gold edge' : fallback;
  }
  if (entry === 'ladder' || entry === 'high-wall' || entry === 'bridge') {
    if (entry === 'bridge' && w.groundY > 0 && !w.y && w.vaultTime === VAULT_END)
      return touch ? 'Tap to retry' : w.combatMoves ? 'Backspace to retry' : 'R to retry';
    if (w.climbFace >= 0) return touch ? 'Hold Climb · Run to speed up · Crouch to drop' :
      'Hold Space · Shift to speed up · C to drop';
    if (w.vaultTime < VAULT_END) return touch ? 'Release the stick to stand on top' : 'Release W to stand on top';
    if (w.y) return '';
    if (w.groundY > 0) return touch ? 'Follow the gold edge across the walkway' :
      w.combatMoves ? 'A / D to cross the walkway · Backspace to retry' : 'A / D to cross the walkway · R to retry';
    if (w.climbReady) return touch ? 'Hold Climb' : 'Hold Space to climb';
    return touch ? 'Move to the ladder or blue wall and hold Jump' : fallback;
  }
  if (entry === 'vault' || entry === 'hurdle') {
    const centre = entry === 'vault' ? vaultRail.z : jumpHurdle.back;
    if (w.z < centre - .85) return touch ? 'Tap to retry' : w.combatMoves ? 'Backspace to retry' : 'R to retry';
    if (w.autoHurdle) return touch ? 'Sprint straight ahead to clear the obstacle automatically.' : fallback;
    if (entry === 'vault') return touch ? 'Tap Jump near the rail to vault.' : 'Hold Shift + W. Tap Space near the rail to vault.';
    return touch ? 'Sprint and tap Jump at the stripe.' : 'Hold Shift + W. Tap Space at the stripe.';
  }
  if (w.combatMoves && (entry==='traversal' || entry==='vertical' || entry==='roll' || entry==='shoulder')) {
    const wall = entry==='traversal' || entry==='vertical';
    if (w.action === HANG) return touch ? 'Jump to climb' : 'Space to climb';
    if (w.action === UP) return touch ? 'Keep forward to climb · Jump to kick off' : 'Keep moving to climb · Space to kick off';
    if (w.vaultTime < VAULT_END || w.action) return '';
    if (wall && w.z > scrambleDeck.front && !w.groundY) return touch ? 'Sprint to the wall and tap Jump' : 'Shift + W to sprint · Space at the wall';
    if (w.impact === ROLL || w.impact === SHOULDER) return 'Roll landing';
    if (w.y > 0) return touch ? 'Hold Jump to roll on landing' : 'Hold Space or tap just before landing to roll';
    if (w.groundY > 0 && wall) return touch ? 'Hold Jump at the stripe to leap and roll' : 'Hold Space at the stripe to leap and roll';
    if (w.groundY > 0) return touch ? 'Run off the edge · Tap Jump before landing' : 'Run off the edge · Tap Space before landing';
    return touch ? 'Tap to retry' : 'Backspace to retry';
  }
  if (w.action === LEDGE_JUMP) return touch ? 'Hold Jump to climb · Release to hang' : 'Hold Space to climb · Release to hang';
  if (entry === 'corner') {
    if (w.action===HANG && faceAt(surfaces,w.face)===turnLips[0] && w.nx===-1)
      return touch ? 'Stick left + Jump · Hold to climb' : 'A + Space to leap left · Hold Space to climb';
    if (w.action===HANG && faceAt(surfaces,w.face)===turnLips[1]) return touch ? 'Jump to finish' : 'Space to finish';
    if (w.action===WALL) {
      if (cue==='ready') return touch ? 'Jump now · Release to hang' : 'Tap Space now · Release to hang';
      return touch ? 'Keep pushing forward · Jump on gold' : 'Hold W around the corner · Tap Space on gold';
    }
    if (!w.action) {
      if (w.vaultTime<VAULT_END) return '';
      if (!w.y && w.groundY===turnLips[1].frontY) return touch ? 'Finish · Tap to replay' : 'Corner complete! · R to replay';
      if (!w.y && w.groundY===turnLips[0].frontY) return touch ? 'Lower at the edge to hang' : 'F at the edge to lower back down';
      if (w.wallKick) return touch ? 'Release Jump to hang' : 'Release Space to hang';
      if (!w.groundY && !w.y) return touch ? 'Tap to retry' : 'R to retry';
      if (touch) return 'Stick forward through the turn · Jump on gold';
    }
  }
  if (entry === 'ledges' || entry === 'ascent') {
    const face = faceAt(surfaces,w.face);
    const lip = ascentLedges.indexOf(face);
    if (!w.action && !w.y && w.vaultTime === VAULT_END) {
      if (!w.groundY) return touch ? 'Tap to retry' : 'R to retry';
      if (w.groundY === ascentLedges[3].frontY) return touch ? 'Summit reached · Tap to replay' : 'Summit reached!   ·   R to replay';
      if (w.groundY >= ascentLedges[0].frontY) return touch ? 'Lower at the edge to keep climbing' : 'F at the edge to lower back down';
    }
    if (w.action === HANG && !w.cornerDir && lip >= 0) {
      if (lip < 2) return touch ? 'Stick left + Jump · Release to hang' : 'A + Space to leap left   ·   Release Space to hang';
      if (lip === 2) return touch ? 'Stick down + Jump · Hold to climb' : 'S + Space to jump back   ·   Hold Space to climb';
      return touch ? 'Jump to climb onto the roof' : 'Space to climb onto the roof';
    }
    if (w.action === WALL && isWallPanel(face) && face.panel === 2) return touch ?
      'Keep moving · Release Jump to hang' : 'Keep holding W   ·   Release Space to hang';
    if (w.wallKick > 0) return 'Keep moving toward the next wall';
    if (w.vaultTime < VAULT_END && w.action !== HANG) return '';
    if (touch) fallback = 'Run forward. Tap Jump on walls 1 and 2.';
  }
  if (w.action === HANG) {
    if (touch) return 'Stick sideways to shimmy · Climb to pull up · Fully down to drop';
    return (w.cornerDir ? 'A / D   Turn corner' : 'A / D   Shimmy') + '   ·   Space   Climb   ·   S or C   Drop';
  }
  if (w.action === LOWER) return 'Lowering to the lip';
  const platform = entry === 'tall-platform' || entry === 'hang';
  if (platform && !w.groundY && !w.y && w.vaultTime === VAULT_END) {
    if (w.climbReady && !w.adventureMoves) return touch ? 'Tap Jump to climb' : 'Tap Space to climb';
    if (entry === 'hang' || w.climbReady)
      return touch ? 'Tap Jump · Keep forward to climb · Release both to hang' :
        'Tap Space   ·   Keep W to climb   ·   Release both to hang';
    return touch ? 'Run · Tap Jump at the stripe · Keep moving forward' :
      'Shift + W   ·   Tap Space at the stripe   ·   Keep W held';
  }
  if (w.adventureMoves && !w.action && ((w.vaultOnto === CLIMB_ONTO && w.vaultTime < GRIP_TIME && !w.vaultFromWall) ||
      (platform && !w.groundY && w.vaultTime === VAULT_END)))
    return touch ? 'Keep forward to climb · Release both to hang' : 'Keep W to climb   ·   Release W and Space to hang';
  if (platform && w.vaultTime < VAULT_END) return '';
  if (entry === 'platforms' && w.climbReady)
    return touch ? 'Tap Climb   ·   Keep moving forward' : 'Tap Space to climb   ·   Hold Shift + W to keep running';
  if (entry === 'platforms' && w.vaultTime === VAULT_END)
    return touch ? 'Jump at the stripes · Keep moving to climb' :
      'Shift + W   ·   Jump at each stripe   ·   Keep W held to climb';
  if (entry === 'gardens') {
    if (!w.y && !w.groundY) return touch ? 'Missed   ·   Tap to retry' : 'Missed   ·   R to restart';
    const i = gardenStep(w);
    if (i === 4) {
      if (cleared < 4) return touch ? 'Missed a target   ·   Tap to retry' : 'Missed a target   ·   R to retry';
      return touch ? '4 / 4   ·   Tap to retry' : 'Gardens complete!   4 / 4   ·   R to retry';
    }
    if (i === 3) return w.y || w.jumpTime < JUMP_LAND ? 'Keep moving' :
      touch ? 'Push forward and jump' : 'W + Space   ·   Jump to finish';
    if (w.y || w.jumpTime < JUMP_LAND) {
      if (i === 2) return touch ? 'Pull back to land short' : 'Hold S in the air   ·   Land short';
      if (i === 0) return touch ? 'Steer right in the air' : 'D   ·   Steer right in the air';
      return touch ? 'Steer left in the air' : 'A   ·   Steer left in the air';
    }
    if (cue === 'ready') return touch ? 'Jump now' : 'Space   ·   Jump now';
    if (i === 0) return touch ? 'Run to the gold stripe, jump and steer right' : fallback;
    if (i === 1) return touch ? 'Jump at gold, then steer left' : 'Jump at gold, then steer left with A';
    return touch ? 'Jump at gold, then pull back' : 'Jump at gold, then hold S to land short';
  }
  if (touch && entry === 'footwork') return 'Tap Strafe to sidestep. Drag to look around.';
  if (entry === 'rebound' || entry === 'precision') {
    const { start, finish } = jumpDrills[entry];
    if (!w.y && w.groundY === 0) return touch ? 'Try the drill again' : 'R to try again';
    if (!w.y && -w.z >= finish) return touch ? 'Across!' : 'Across!   ·   R to try again';
    if (cue === 'ready') return touch ? 'Tap Jump again' : 'Space   ·   Jump again';
    if (cue === 'queued') return 'Jump queued   ·   Keep sprinting';
    if (w.rebound || -w.z >= start) return 'Keep sprinting';
    if (w.y > 0) return 'Jump again on the way down or on landing';
    if (touch) fallback = 'Sprint and jump at the stripe. Tap Jump again on the way down or on landing.';
  }
  if (entry === 'canyon' || entry === 'playground') {
    const jump = touch ? (w.vaultReady ? 'Vault' : 'Jump') : 'Space', distance = -w.z, x = w.x - yardX;
    const forward = Math.cos(w.yaw) < 0;
    if (!w.groundY && !w.y && !w.action && w.vaultTime === VAULT_END)
      return touch ? 'Tap to restart' : 'R to restart   ·   Ramp on the right';
    const panel = canyonWalls.indexOf(faceAt(surfaces,w.face));
    if (w.action === WALL && panel >= 0) return panel === 2
      ? '3 / 3   ·   Hold ' + jump + ' to climb or release to hang' : wallCue(panel, touch);
    if (w.wallKick > 0) return w.nx > 0 ? 'Next wall   ·   Left' : 'Next wall   ·   Right';
    if (distance < -yardPlaza.front && x < 6) {
      fallback = touch ? 'Jump on walls 1 and 2. Hold the second jump to climb.' : drills.canyon.hint;
      if (w.vaultTime < VAULT_END) return 'Pulling up onto the roof';
    } else {
      fallback = drills.playground.hint;
      if (w.vaultFromWall) return 'Choose a lane on the roof';
      if (w.vaultTime < VAULT_END && !w.vaultOnto) {
        if (w.vaultStyle === SPEED_VAULT) return 'Speed vault';
        if (w.vaultStyle === LAZY_VAULT) return touch ? 'Lazy vault   ·   Push forward' : 'Lazy vault   ·   Release A and keep running';
        return 'Rail vault';
      }
      if (forward && distance>30.7 && distance<lazyLine.rail && Math.abs(x)<2.3) {
        if (cue==='ready') return touch ? 'Up-left + '+jump+' now' : 'W + A + Space now';
        return touch ? 'Sprint forward   ·   Up-left + Jump at gold' : 'Lazy vault   ·   Shift + W   ·   Add A + Space at gold';
      }
      if (cue==='ready') {
        if (x>4 && distance<27) return touch ? 'Crouch to slide' : 'C   ·   Slide';
        if (Math.abs(x)<2) return touch ? 'Tap '+jump+' now' : 'Space   ·   Vault';
        return touch ? 'Jump now' : 'Space   ·   Jump now';
      }
      if (w.slide) return 'Keep moving through the gate';
      if (!forward || x > 8.5) fallback = 'Return lane   ·   Cross over at any plaza';
      else if (distance >= yardFinish && w.groundY === yardHeight)
        fallback = touch ? 'Finished   ·   Tap here to restart' : 'Across!   ·   Turn around or take the return lane';
      else if (distance > 21 && x < 2.3 && x > (distance>=lazyLine.rail ? -4 : -2.3)) {
        if (distance < -yardRails[0].z) fallback = 'Speed vault   ·   Sprint and tap ' + jump + ' at the stripe';
        else fallback = distance<lazyLine.rail ? 'Keep running to the gold stripe' : 'Run through the finish';
      } else if (x < -yardLane + 2 && distance < yardLip)
        fallback = distance < 29 ? 'Stay centred on the beam' : jump + ' at the stripe   ·   Release on each upswing';
      else if (Math.abs(x - yardLane) < 2.35) fallback = distance < 27.5
        ? (touch ? 'Sprint and crouch to slide' : 'Shift + W   ·   Tap C to slide under the gate')
        : distance < yardGaps[1] ? jump + ' at each stripe' : 'Run through the finish';
    }
  }
  if (entry === 'jump-wall') {
    if (w.action === WALL) return touch ? 'Keep moving · Jump again to kick off' : 'Hold W to stay on · Space to kick off';
    if (w.wallKick) return 'Wall kick';
    if (w.wallId >= 0 || w.z < entryWall.back + 1.8) return touch ? 'Run back to try again' : 'R to try again';
    if (w.jumpTime < JUMP_LAND) return touch ? 'Keep pushing forward' : 'Keep holding W';
    if (cue === 'ready') return touch ? 'Jump now' : 'Space to jump onto the wall';
    if (touch) return 'Run forward and jump at the gold stripe.';
  }
  if (entry === 'walls') {
    if (!w.y && !w.action && w.groundY === drills.walls.y && -w.z > wallLip + wallGap)
      return touch ? 'Across!' : 'Across!   ·   R to try again';
    if (!w.y && w.groundY === 0) return touch ? 'Try the drill again' : 'R to try again';
    const last = faceAt(surfaces,w.wallId);
    if (!w.action && w.y && isWallPanel(last) && last.panel === 2) return 'Keep moving';
    if (w.wallKick > 0) return w.nx > 0 ? 'Next wall   ·   Left' : 'Next wall   ·   Right';
    if (touch) fallback = 'Run forward. Tap Jump on the right wall, then on the left.';
  }
  if (entry === 'chain') {
    if (w.action === SWING) {
      const label = 'Bar ' + swingIndex(w.poleZ) + ' / ' + swingLine.count + '   ·   ';
      if (onUpswing(w)) return label + (touch ? 'Jump now' : 'Space to release');
      return label + (touch ? 'Stick up / down to swing' : 'W / S to swing');
    }
    if (!w.y && !w.action && w.groundY === drills.chain.y && -w.z > chainLanding)
      return touch ? 'Across!' : 'Across!   ·   R to try again';
    if (!w.y && w.groundY === 0) return touch ? 'Try the drill again' : 'R to try again';
    if (touch) fallback = 'Run and jump at the stripe. Tap Jump on each upswing.';
  }
  if (w.action === UP) return 'Keep moving to climb     ·     Space    Kick off';
  if (w.action === WALL) {
    const face = faceAt(surfaces,w.face);
    return isWallPanel(face) ? wallCue(face.panel, touch) : 'Keep moving    Stay on wall     ·     Space    Kick off';
  }
  if (onUpswing(w)) return touch ? 'Jump to release now' : 'Space    Release now';
  if (w.action === SWING)
    return touch ? 'Stick up / down to swing · Jump to release' : 'W / S    Swing     ·     Space    Release     ·     C    Drop';
  if (w.barFlight && w.y) return 'Keep moving';
  if (w.impact) return impactLabels[w.impact];
  if (onBalanceBeam(w, surfaces))
    return touch ? 'Hold the stick sideways to step off' : 'Shift faster · Alt slower · Hold A or D alone to step off';
  if (w.narrow) return 'Balance     ·     Space    Jump';
  return fallback;
}

// Paint height ticks, a grip line and a direction mark into the surface.
// The painted lip follows the same top that the hands reach for.
function wallSkin(height, seams = false) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = Math.round(256 * height);
  const g = c.getContext('2d'), h = c.height;
  const paint = g.createLinearGradient(0,0,0,h);
  paint.addColorStop(0, '#357acc'); paint.addColorStop(.68, '#23509c'); paint.addColorStop(1, '#142d60');
  g.fillStyle = paint; g.fillRect(0,0,c.width,h);
  // The reveal between panels marks each hand and toe placement.
  if (seams) for (let i=1; i*WALL_STEP<height-.15; i++) {
    const y = Math.round(i*WALL_STEP*h/height);
    g.fillStyle = '#102e5c'; g.fillRect(0,y-6,c.width,7);
    g.fillStyle = '#659dde'; g.fillRect(0,y+1,c.width,3);
  }
  g.fillStyle = '#163862'; g.fillRect(0,0,1024,48);
  g.fillStyle = '#ffc147'; g.fillRect(0,4,1024,31);
  g.fillStyle = '#badeff';
  for (let y = h - 64; y > 49; y -= 64) {
    const w = (h - y) % 256 === 0 ? 60 : 25;
    g.fillRect(22,y,w,4); g.fillRect(1002-w,y,w,4);
  }
  g.fillStyle = '#f0f7ff';
  g.font = 'italic 900 53px Arial';
  g.fillText(height.toFixed(2) + ' m', 103, 122);
  for (const x of [154, 870]) for (let i = 0; i < 2; i++) {
    const y = h * .51 + i * 50;
    g.fillStyle = i === 0 ? '#f6fbff' : '#81caff';
    g.beginPath();
    g.moveTo(x-54,y+36);g.lineTo(x,y);g.lineTo(x+54,y+36);
    g.lineTo(x+54,y+63);g.lineTo(x,y+27);g.lineTo(x-54,y+63);g.fill();
  }
  g.fillStyle = '#163969';
  g.fillRect(0,h-38,1024,38);
  g.fillStyle = '#82bcfc';
  for (let i=0;i<16;i++) g.fillRect(i*64+14,h-22,36,5);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

export function buildAcademy(grid, profile) {
  const group = new THREE.Group();
  const gardens = buildGardens(grid);
  let yard;
  group.add(gardens);
  const concrete = applyGrid(new THREE.MeshStandardMaterial({ color: 0x718fb8 }), grid);
  const wall = applyGrid(new THREE.MeshStandardMaterial({ color: 0x234b86 }), grid);
  const deck = applyGrid(new THREE.MeshStandardMaterial({ color: 0x99b6d7 }), grid);
  const beam = new THREE.MeshStandardMaterial({ color: 0xffb22a });
  const grip = new THREE.MeshStandardMaterial({ color: 0xffb329, emissive: 0x451800 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x182d51 });
  const chalk = new THREE.MeshStandardMaterial({ color: 0xf3fbff });
  const cyan = new THREE.MeshStandardMaterial({ color:0x0098db, emissive:0x003754 });
  const gatePaint = new THREE.MeshStandardMaterial({color:0x0784b8,transparent:true});
  const posts = [];
  function block(x, y, z, w, h, d,
    material, radius = 0) {
    const geometry = radius ? new RoundedBoxGeometry(w,h,d,2,radius) : new THREE.BoxGeometry(w, h, d);
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x, y, z);
    obj.receiveShadow = true;
    obj.castShadow = h > .02;
    group.add(obj);
    return obj;
  }
  for (const p of practiceSurfaces) {
    if (gardenDecks.includes(p) || yardSurfaces.includes(p)) continue;
    const h = p.frontY,
      z = (p.front + p.back) * 0.5;
    const depth = p.front - p.back;
    const climb = p===momentumDeck || p.x === drills.vertical.x || p.x === drills.hang.x;
    const stage = ascentLedges.indexOf(p);
    const corner = turnLips.indexOf(p);
    // These structures still block a player exploring from a nearby drill.
    // Show the painted wall routes only to runners who can follow them.
    if (profile === 'shooter' && (isWallPanel(p) || p === entryWall || p === turnWall ||
        p === turnExit || p === turnStart || p === scrambleDeck || stage !== -1 || corner !== -1)) {
      block(p.x,h/2,z,p.w,h,depth,[wall,wall,deck,steel,wall,wall],.02);
      continue;
    }
    if (p===turnWall) {
      block(p.x,h/2,z,p.w,h,depth,[wall,cornerPaint(false),deck,steel,turnSign(),wall],.016);
    } else if (p===turnExit) {
      block(p.x,h/2,z,p.w,h,depth,[wall,wall,deck,steel,cornerPaint(true),wall],.016);
    } else if (corner!==-1) {
      const skin=ascentPaint(group,p,corner,true);
      block(p.x,h/2,z,p.w,h,depth,[skin,wall,deck,steel,wall,wall],.024);
    } else if (stage !== -1) {
      const skin = ascentPaint(group,p,stage);
      block(p.x,h/2,z,p.w,h,depth,[wall,wall,deck,steel,skin,skin],.025);
      for (const sign of [-1,1]) block(p.x+sign*(p.w/2-.002),h-.066,z,.008,.105,depth-.035,grip);
    } else if (climb) {
      const skin = applyGrid(new THREE.MeshStandardMaterial({map:wallSkin(h)}), grid);
      block(p.x,h/2,z,p.w,h,depth,[skin,skin,deck,steel,skin,skin],.024);
      if (p===scrambleDeck) {
        // The last sprint step starts here. The supported lip itself
        // and the paint share the same deck dimensions.
        block(p.x,h+.002,p.back+.73,p.w-.12,.004,.18,grip);
        for (const side of [-1,1]) {
          block(p.x+side*(p.w/2-.11),h+.002,z,.085,.004,depth-.14,steel);
          for (let n=0;n<3;n++) {
            const mark = block(p.x+side*.95,h+.003,p.back+1.3+n*.44,.58,.005,.11,chalk);
            mark.rotation.y = -side*.45;
          }
        }
      }
    } else if (p.sideSupport !== undefined) {
      block(p.x,h/2,z,p.w,h,depth,[steel,steel,beam,steel,steel,steel],.009);
      for (const side of [-1,1]) block(p.x+side*p.w/2,h-.055,z,.003,.06,depth,grip);
      for (let i = 1; i < depth; i++) block(p.x,h+.001,p.front-i,p.w * .74,.002,.035,steel);
    } else {
      const side = isWallPanel(p) || p === entryWall ? wall : p.w < .7 ? beam : concrete;
      block(p.x,h/2,z,p.w,h,depth,[side,side,p.w < .7 ? beam : deck,steel,side,side],.02);
    }
    if (isWallPanel(p)) paintWall(group, p, ascentWalls.includes(p) ? h - canyonBase : undefined);
    if (p === entryWall) {
      paintWall(group, { ...p, panel: 0 });
      const x = drills['jump-wall'].x;
      block(x, .004, wallJumpStripe, 1.35, .008, .14, grip);
      for (const side of [-1, 1]) block(x + side * .65, .003, wallJumpStripe + 1.25, .04, .006, 2.28, chalk);
    }
    if (p===turnStart) {
      for(let i=0;i<4;i++) for(const sign of [-1,1]) {
        block(p.x+sign*.165,h+.006,.9-i*.73,.42,.008,.087,chalk).rotation.y=-sign*.56;
      }
    }
    if (p.w >= 1.6) {
      block(p.x, h + 0.003, p.back + .068, p.w - .04, .005, .095, grip);
      for (const side of [-1,1]) {
        const edge = p.x + side * (p.w/2 - .115);
        block(edge,h+.002,z,.055,.003,depth-.26,chalk);
        block(edge-side*.088,h+.002,z,.065,.003,depth-.26,wall);
      }
      if (!climb && stage === -1 && p!==turnExit) {
        block(p.x,h-.11,p.front+.001,p.w-.04,.2,.003,wall);
        block(p.x,h-.05,p.front+.004,p.w-.04,.055,.003,grip);
      }
    }
    if (p.back === -3 && p.x >= 56 && p.x !== 80 && p.x !== drills.walls.x)
      block(p.x, h + 0.004, -1.76, p.w - 0.14, 0.006, 0.11, grip);
  }
  // Keep the timing stripes on the same coordinates used by the drill cues.
  const laneX=momentumDeck.x, laneY=momentumDeck.frontY;
  for (const mark of [momentumMarks.jump,momentumMarks.slide,momentumMarks.launch]) {
    const height=mark===momentumMarks.jump ? 0 : laneY;
    const paint=mark===momentumMarks.slide ? cyan : grip;
    block(laneX,height+.004,mark,4.1,.008,.22,paint);
    for (const side of [-1,1]) {
      block(laneX+side*1.98,height+.004,mark+.37,.14,.008,.62,paint);
      for(let i=0;i<2;i++)
        block(laneX+side*1.35,height+.005,mark+.53+i*.35,.47,.009,.096,chalk).rotation.y=-side*.48;
    }
  }
  for(const sign of [-1,1]){
    const x=laneX+sign*1.99, start=momentumDeck.back-.16;
    block(x,.003,start-5.6,.084,.006,11.2,wall);
    for(let i=0;i<10;i++)block(x,.006,start-i*1.16,.19,.008,.30,chalk);
    block(laneX+sign*1.09,.005,start-10.22,1.72,.008,.16,cyan);
  }
  for (const p of practiceParts) {
    if (gardenBeds.includes(p) || gardenTrunks.includes(p)) continue;
    if (yardPalms.includes(p) || (yardParts.includes(p) && p.kind === 'rail')) continue;
    if (p===momentumGate[0]) {
      block(p.x,p.y+p.h/2,p.z,p.w,p.h,p.d,gatePaint,.035);
      continue;
    }
    if (p.kind === 'ladder') {
      const {x,y,z,w,d,h,railWidth,rungHeight} = p;
      const wide = w > d, span = Math.max(w,d), depth = Math.min(w,d);
      const panel = (side, height, offset, width, size, thickness, material) =>
        block(x + (wide ? side : offset), y+height, z + (wide ? offset : side),
          wide ? width : thickness, size, wide ? thickness : width, material, .009);
      panel(0,(h-.11)/2,0,span-2*railWidth,h-.11,depth-.32,steel);
      for (const sign of [-1,1]) {
        panel(sign*(span-railWidth)/2,h/2,0,railWidth,h,depth,grip);
        for (let j=1; j<=p.rungs; j++) {
          panel(0,j*p.rungStep,sign*(depth-rungHeight)/2,span-2*railWidth,rungHeight,rungHeight,chalk);
        }
      }
      panel(0,h-.055,0,span-2*railWidth,.11,depth,cyan);
    } else if (p.highClimb) {
      const skin = applyGrid(new THREE.MeshStandardMaterial({map:wallSkin(p.h,true)}), grid);
      block(p.x,p.y+p.h/2,p.z,p.w,p.h,p.d,[skin,skin,deck,steel,skin,skin],.018);
    } else if (p.kind === 'walkway') {
      block(p.x,p.y+p.h/2,p.z,p.w,p.h,p.d,deck);
      for (const sign of [-1,1]) {
        if (p.w > p.d) block(p.x,p.y+p.h+.002,p.z+sign*(p.d/2-.06),p.w,.004,.09,grip);
        else {
          block(p.x+sign*(p.w/2-.06),p.y+p.h+.002,p.z,.09,.004,p.d,grip);
          block(p.x+sign*p.w/2,p.y+p.h/2,p.z,.005,.09,p.d,grip);
        }
      }
    } else if (p.kind === 'pole') {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(p.h / 2, p.h / 2, p.w, 18), grip);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(p.x, p.y + p.h / 2, p.z);
      bar.castShadow = true;
      group.add(bar);
    } else {
      const material = p.kind === 'rail' ? grip : steel.clone();
      if (p.kind === 'post') {
        material.transparent = true;
        posts.push({ x: p.x, z: p.z, material });
      }
      block(p.x, p.y + p.h / 2, p.z, p.w, p.h, p.d, material);
    }
  }
  function updateView(w, camera) {
    const gate=momentumGate[0];
    // Fade the crossbar only while the follow camera passes through it.
    const crossing=(gate.z-w.z)*(camera.z-gate.z)>0;
    const fade=crossing ? THREE.MathUtils.smoothstep(Math.min(Math.abs(gate.z-w.z),Math.abs(camera.z-gate.z)),0,.54) : 0;
    gatePaint.opacity=1-.94*fade;
    gatePaint.depthWrite=!fade;
    const nearYard = Math.abs(w.x - yardX) < 54;
    if (nearYard && !yard) { yard = buildYard(grid); group.add(yard); }
    if (yard) yard.visible = nearYard;
    gardens.visible = Math.abs(w.x - drills.gardens.x) < 48;
    // Clear the foreground support before it sweeps past the hands at speed.
    const x = camera.x - w.x, z = camera.z - w.z;
    const length = Math.max(.01, Math.hypot(x, z));
    for (const post of posts) {
      const dx = post.x - w.x, dz = post.z - w.z;
      const along = (dx * x + dz * z) / length;
      const side = Math.abs(dx * z - dz * x) / length;
      const alpha = along > 0 && along < length ? THREE.MathUtils.smoothstep(side, .4, 1.15) : 1;
      post.material.opacity = .08 + .92 * alpha;
      post.material.depthWrite = alpha === 1;
    }
  }
  return { group, updateView };
}

const sprintRail = { x: vaultRail.x, z: vaultRail.z + 4.4, y: 0,
  hint: 'Hold Shift + W straight at the rail to vault automatically.' };
const sprintHurdle = { name: 'Low hurdle', x: jumpHurdle.x, z: jumpHurdle.front + 5.5, y: 0,
  hint: 'Hold Shift + W to clear the hurdle, or jump at the stripe.' };

// Only these routes need wall, ledge or bar attachments to finish.
const adventureDrills = new Set([
  'canyon', 'playground', 'hang', 'lower', 'vertical', 'traversal', 'corner',
  'ledges', 'ascent', 'jump-wall', 'wall', 'walls', 'swing', 'chain'
]);
export function adventureDrill(entry) {
  return entry !== null && adventureDrills.has(entry);
}

export function installDrills(entry) {
  const select = document.querySelector('#drill');
  for (const [key, d] of Object.entries(drills)) select.add(new Option(d.name, key));
  select.add(new Option(labSpawn.name,'equipment'),5);
  select.add(new Option('Rooftop moves','traversal'),6);
  select.add(new Option('Running mantle','tall-platform'),7);
  select.add(new Option(momentumStart.name,'momentum'),8);
  select.add(new Option(sprintHurdle.name,'hurdle'),9);
  select.add(new Option('Cars','cars'),1);
  select.add(new Option('Car collisions','collisions'),2);
  select.add(new Option('Car jumps','ramps'),3);
  select.add(new Option('Car rollover','rollover'),4);
  select.add(new Option('Airplane','airplane'),5);
  select.add(new Option('Aerobatics','aerobatics'),6);
  select.add(new Option('Helicopter','helicopter'),7);
  select.add(new Option('Motor park','motor-park'),1);
  select.add(new Option('Doors & buildings','doors'),1);
  for(let i=0;i<blockDrills.length;i++)select.add(new Option(blockDrills[i][1],blockDrills[i][0]),1+i);
  select.add(new Option('Free roam','world'),1);
  select.add(new Option('Harbour drop','drop'),1);
  const shooter = document.createElement('optgroup'), adventure = document.createElement('optgroup');
  shooter.label = 'Shooter';
  adventure.label = 'Adventure';
  for (const option of Array.from(select.options))
    (adventureDrill(option.value) ? adventure : shooter).append(option);
  const explorer = document.createElement('optgroup');
  explorer.label = 'Explorer';
  explorer.append(new Option(ruinsStart.name,'ruins'),new Option(climbingStart.name,'climbing'),new Option(passageStart.name,'passages'));
  const cover = document.createElement('optgroup');
  cover.label = 'Cover';
  cover.append(new Option(coverSpawn.name,'cover'),new Option(rivalSpawn.name,'rival'),new Option('Squad · 1v3','squad'));
  const rendering = document.createElement('optgroup');
  rendering.label = 'Rendering';
  rendering.append(new Option('Crowd LOD','crowd-lod'));
  select.append(shooter, cover, explorer, adventure, rendering);
  select.value = entry ?? '';
  if (select.selectedIndex < 0) select.selectedIndex = 0;
  select.onchange = () => {
    if (select.value === 'crowd-lod') {
      location.href = import.meta.env.BASE_URL + 'crowd/';
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete('profile');
    url.searchParams.delete('line');
    url.searchParams.delete('move');
    url.searchParams.delete('play');
    if (entry==='climbing') url.searchParams.delete('wall');
    if (entry==='passages' || entry==='ruins') url.searchParams.delete('stage');
    if (select.value) url.searchParams.set('start', select.value);
    else url.searchParams.delete('start');
    location.href = url.href;
  };
  if(entry==='ruins') return ruinsStart;
  if(entry==='climbing') return climbingStart;
  if(entry==='passages') return passageStart;
  if(entry==='vault') return sprintRail;
  if(entry==='hurdle') return sprintHurdle;
  if(entry==='momentum') return momentumStart;
  if(entry==='equipment') return labSpawn;
  if(entry==='cover') return coverSpawn;
  if(entry==='traversal') return drills.vertical;
  if(entry==='rival' || entry==='squad') return rivalSpawn;
  return entry && Object.hasOwn(drills, entry) ? drills[entry] : undefined;
}

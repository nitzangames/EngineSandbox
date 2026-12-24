import { momentumDeck as deck, momentumGate, momentumMarks as marks } from '../parkour/layout.js';
import { HANG, SHOULDER, SOFT } from './traversal.js';
import { VAULT_END } from './vault.js';

// Observe actual contacts. The markers teach the timing but never move the
// runner, enable a jump or request a roll on the player's behalf.
export const READY=0, JUMP=1, CLIMB=2, RUN=3, SLIDE=4, LEAP=5, ROLL=6, FINISH=7, MISS=-1;
export function momentumStep(stage, w) {
  if (stage===FINISH || stage===MISS) return stage;
  if (Math.abs(w.x-deck.x)>deck.w/2 || w.action===HANG) return MISS;
  switch(stage) {
    case READY:
      if (w.vaultTime<VAULT_END) return MISS;
      if (w.y>0 && w.vz < -4) return JUMP;
      break;
    case JUMP:
      if (w.movingClimb && w.vaultTime<VAULT_END) return CLIMB;
      if (!w.y) return MISS;
      break;
    case CLIMB:
      if (w.vaultTime===VAULT_END) return w.groundY===deck.frontY && w.vz < -5 ? RUN : MISS;
      break;
    case RUN:
      if (w.slide>0) return SLIDE;
      if (w.z<momentumGate[0].z || w.y || w.speed<3) return MISS;
      break;
    case SLIDE:
      if (w.slideJump && w.y>0) return w.z<momentumGate[0].z ? LEAP : MISS;
      if ((!w.slideJump && (!w.slide || w.y)) || w.speed<2) return MISS;
      break;
    case LEAP:
      if (!w.y) {
        if (w.groundY) return MISS;
        if (w.impact===SHOULDER) return ROLL;
        return w.impact===SOFT && w.vz < -5 ? FINISH : MISS;
      }
      break;
    case ROLL:
      if (!w.impact) return w.vz < -4 ? FINISH : MISS;
  }
  return stage;
}

export function momentumCue(stage, touch) {
  switch(stage) {
    case READY: return touch ? 'Sprint · Jump at the gold stripe' : 'Shift + W   ·   Tap Space at the gold stripe';
    case JUMP: return touch ? 'Keep forward to climb' : 'Keep W held to climb';
    case CLIMB:
    case RUN: return touch ? 'Tap Crouch at the blue stripe' : 'Tap C at the blue stripe';
    case SLIDE: return touch ? 'Jump on gold · Hold to roll' : 'Space on gold   ·   Hold to roll';
    case LEAP: return touch ? 'Keep sprinting · Hold Jump to roll' : 'Keep sprinting   ·   Hold Space to roll';
    case ROLL: return 'Shoulder roll   ·   Keep sprinting';
    case FINISH: return touch ? 'Run complete · Tap to repeat' : 'Run complete   ·   Backspace to repeat';
    default: return touch ? 'Missed the sequence · Tap to retry' : 'Missed the sequence   ·   Backspace to retry';
  }
}
export function atMomentumMark(stage,z) {
  if (stage===READY) return z<marks.jump+.6;
  if (stage===RUN) return z<marks.slide+.7;
  return stage===SLIDE && z<marks.launch+.63;
}

// Exercise the live fixed step from spawn. Send one-tick taps and movement
// inputs only. No rewinds, position corrections, or scripted action changes.
import assert from 'node:assert/strict';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { WALL, SWING } from '../src/walking/traversal.js';
import { CLIMB_ONTO, SPEED_VAULT, LAZY_VAULT, VAULT_END } from '../src/walking/vault.js';
import { practiceParts, practiceSurfaces, drills, yardHeight, yardX, yardExit, yardRails, yardLip, yardGaps, canyonWalls } from '../src/parkour/layout.js';

import { createYardRun, advanceYardRun } from '../src/parkour/yardRun.js';

export function yardLine(seed) {
  // Spread neighbouring case numbers across the timing range.
  let bits = Math.imul(seed ^ 0xa51bb9cd,0x9e3779b1) >>> 0;
  const between = (lo, hi) => {
    bits = (Math.imul(bits,1664525) + 1013904223) >>> 0;
    return lo + (hi-lo)*bits/4294967296;
  };
  const lane = seed % 3 - 1;
  const canyon = !(seed & 1);
  const {x,y,z} = canyon ? drills.canyon : drills.playground;
  const w = Object.assign(createWalker(Math.PI,{profile:'adventure'}),{x,z,groundY:y});
  const kickTimes = [between(.17,.51),between(.18,.5)];
  const aims = [between(-.38,.38),between(-.38,.38)];
  const releases = [between(.34,.51), between(.34,.51), between(.34,.51)];
  const strafe = between(5.29,5.64), slideAt = between(24.85,25.58);
  const jumps = lane === 0 ? yardRails.map(r => -r.z - between(.84,2.32)) :
    lane < 0 ? [yardLip - between(.69,1.54)] : yardGaps.map(edge => edge - between(.62,1.55));
  let kicks=0, walls=0, grabs=0, poles=0, released=0, tap=0, vaults=0, balanced=false, slid=false;
  let across = !canyon, inLane = lane === 0, landingCount=0;
  const trial=createYardRun(), previous=createWalker();
  let signature=0;
  for (let tick=0; tick<1350; tick++) {
    const s=-w.z, oldAction=w.action, oldVault=w.vaultTime, oldY=w.y;
    let ix=0, iz=-1, jump=false, crouch=false;
    if (!across && s>=18.55 && !w.y && w.groundY===yardHeight) across=true;
    if (!across) {
      if (w.action===WALL && w.actionTime>=kickTimes[kicks]) {
        ix=-w.nx*aims[kicks++];
        jump=true;
      }
    } else {
      if (!inLane && lane*(w.x-yardX)>=strafe) inLane=true;
      if (!inLane) { ix=lane; iz=0; }
      if (lane===1 && !slid && s>=slideAt) crouch=true;
      if (!lane && s>=jumps[1] && s<-yardRails[1].z) ix=-1;
      if (s>=jumps[tap]) { jump=true; tap++; }
      if (w.action===SWING && w.swingRate>0 && w.swingAngle>=releases[released]) { jump=true; released++; }
    }
    Object.assign(previous,w);
    stepWalker(w,ix,iz,STEP,'run',jump,Math.PI,crouch,practiceParts,practiceSurfaces,false,false,kicks === 2 && !across,
      across && !inLane ? 'strafe' : 'adventure');
    advanceYardRun(trial,previous,w);
    assert.ok(Number.isFinite(w.x+w.y+w.z+w.speed+w.phase+w.groundY+w.verticalVelocity),'Non-finite motion');
    if (w.action===WALL && oldAction!==WALL) {
      assert.equal(practiceSurfaces[w.face],canyonWalls[walls++],'Unexpected wall');
    }
    if (w.vaultTime < oldVault) {
      if (w.vaultOnto===CLIMB_ONTO) { assert.ok(w.vaultGapCatch); grabs++; }
      else {
        assert.equal(w.vaultStyle,[SPEED_VAULT,LAZY_VAULT][vaults],'Unexpected vault');
        vaults++;
      }
    }
    if (w.action===SWING && oldAction!==SWING) poles++;
    if (w.action!==SWING && oldAction===SWING) assert.ok(jump,'Uncommanded release');
    if (lane===1 && oldY && !w.y && s>yardLip) landingCount++;
    balanced ||= w.balance>.98;
    slid ||= w.slide>.62;
    signature = (Math.imul(signature,31) + Math.round((w.x+3*w.y+5*w.z+w.speed)*10000)+w.action) | 0;
    if (!w.y && !w.groundY && !w.action && w.vaultTime===VAULT_END) assert.fail('Fell at '+s.toFixed(2)+' m');
    if (-w.z >= yardExit+2 && !w.action && !w.y) {
      assert.equal(w.groundY,yardHeight);
      assert.ok(w.speed>4,'No running exit');
      if (canyon) assert.deepEqual([walls,kicks,grabs],[3,2,1]);
      if (!lane) assert.equal(vaults,yardRails.length);
      if (lane<0) assert.deepEqual([balanced,poles,released],[true,3,3]);
      if (lane>0) assert.deepEqual([slid,landingCount],[true,2]);
      assert.deepEqual([trial.finished,trial.first,trial.second],[true,lane+1,lane+1]);
      return { lane, canyon, ticks:tick+1, signature };
    }
  }
  assert.fail('Stopped at '+(-w.z).toFixed(2)+' m, '+(w.x-yardX).toFixed(2)+' m lateral');
}

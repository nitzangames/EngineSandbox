import { smooth } from '../balance.js';
import { doorway, stepDoors } from '../shops.js';
import { STEP, stepWalker, WALK_SPEED } from './controller.js';
import { RADIUS } from './course.js';
import { VAULT_END } from './vault.js';

export function createDoorAction() {
  return { index:-1, side:1, opening:false, nearTips:false, x:0, z:0, elapsed:0,
    stage:'idle', weight:0, previous:0 };
}

export function useDoor(a,d,index,w) {
  if(a.stage==='move'){
    // Rewind along the same arc, including the hand contact.
    d.target[a.index]^=1;
    return;
  }
  if(a.stage!=='idle' && a.stage!=='release')return;
  if(w.action || w.y || w.slide || w.impact || w.vaultTime<VAULT_END)return;
  const e=d.entries[index];
  a.index=index;
  a.side=Math.sign(w.z-e.z) || -Math.sign(w.vz || Math.cos(w.yaw)) || e.normal;
  a.opening=!d.target[index];
  a.nearTips=!a.opening && e.kind!=='slide' && d.direction[index]===a.side;
  // The moving collision box is padded in both local axes. Clear its
  // furthest corner for the entire sweep, even when starting between leaves.
  const leaf=e.opening/e.count;
  a.x=e.x+(e.kind==='single' ? (a.opening ? .095 : -.145) : 0);
  const lateral=e.opening/2-Math.abs(a.x-e.x);
  const sweep=Math.sqrt((leaf+RADIUS)**2+(RADIUS+doorway.depth/2)**2-lateral**2);
  const setback=a.nearTips ? sweep+.085 : a.opening ? .64 : e.count===1 ? .54 : .485;
  a.z=e.z+a.side*setback;
  a.elapsed=0;a.stage='align';
}

// One fixed tick owns both the runner and the hinges. Return true when
// we supplied the walk input, leaving held controls intact for the exit.
export function stepDoorAction(a,d,w,parts,ground,occupants) {
  a.previous=a.weight;
  if(a.stage==='release'){
    a.weight=Math.max(0,a.weight-STEP/.24);
    if(!a.weight)a.stage='idle';
  }
  const guiding=a.stage!=='idle' && a.stage!=='release';
  if(guiding){
    const dx=a.x-w.x,dz=a.z-w.z,dist=Math.hypot(dx,dz);
    const yaw=a.side>0?Math.PI:0;
    // Keep the normal braking, pivot, backpedal, stride and wall sweeps.
    // A sprint has a longer stopping distance than a walk. Decelerate on
    // approach and keep the last plant clear of the door plane.
    if(w.speed>WALK_SPEED){
      const remaining=(w.vx*dx+w.vz*dz)/w.speed;
      const brake=Math.min(1,Math.sqrt(20*Math.max(.08,remaining))/w.speed);
      w.vx*=brake;w.vz*=brake;w.speed*=brake;
    }
    const guidingFeet=a.stage==='align' || a.stage==='reach';
    const brisk=dz*a.side>=0 || w.speed>WALK_SPEED || Math.abs(dx)>.25;
    const gain=guidingFeet && dist>.016 ? Math.min(brisk?4:6,1/dist) : 0;
    stepWalker(w,dx*gain,dz*gain,STEP,brisk?'jog':'walk',false,yaw,false,parts,ground);
    a.elapsed+=STEP;
    if(a.stage==='align'){
      a.weight=Math.max(0,a.weight-STEP/.2);
      if(dist<.14 && w.speed<1.16 && Math.cos(w.yaw-yaw)>.98 && !w.crouch){
        a.stage='reach';a.elapsed=0;
      }
    }else if(a.stage==='reach'){
      a.weight=smooth(0,.28,a.elapsed);
      if(a.weight===1 && dist<.046 && w.speed<.3){
        d.target[a.index]=Number(a.opening);
        a.stage='move';
      }
    }
    // Release control if unrelated scenery prevents the final step.
    if(a.elapsed>2.6 && (occupants || a.stage!=='move'))a.stage='release';
  }
  stepDoors(d,w.x,w.groundY+w.y,w.z,STEP,occupants);
  if(a.stage==='move'){
    const i=a.index,progress=a.opening?d.phase[i]:1-d.phase[i];
    a.weight=1-smooth(.22,.83,progress);
    if(d.phase[i]===d.target[i])a.stage=a.weight?'release':'idle';
  }
  return guiding;
}

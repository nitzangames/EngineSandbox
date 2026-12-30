import { walkerFields as walkerKeys, shownFields, STEP } from './walkerData.js';
import { createCarry } from './equipment.js';

const carryKeys = Object.keys(createCarry());
const hz = Math.round(1 / STEP);
const capacity = hz * 10;

// The input row is reused for each fixed step. Only game actions are sampled.
export function movementTrace() {
  const input = {
    side:0, forward:0, shift:0, pace:0, mode:0, jumpTap:0, jumpHeld:0, crouchTap:0,
    low:0, lower:0, vault:0, pad:0, steering:0, pitchInput:0, selected:0, holstered:0,
    aimInput:0, coverInput:0
  };
  const keys = Object.keys(input);
  const columns = {};
  const poseKeys = ['hipHeight','headHeight','gunVisible','gunX','gunY','gunZ','rendered'];
  const names = [...keys,...walkerKeys,...carryKeys.map(k=>'gun_'+k),...poseKeys];
  for (const key of names) columns[key] = new Float64Array(capacity);
  const gear = carryKeys.map(k=>columns['gun_'+k]);
  let ticks=0, due=0;
  function sample(previous, w, carry) {
    const i=ticks++ % capacity;
    for (const k of keys) columns[k][i]=input[k];
    for (const k of walkerKeys) columns[k][i]=w[k];
    if (carry) for (let j=0;j<carryKeys.length;j++) gear[j][i]=Number(carry[carryKeys[j]]);
    for(const k of poseKeys) columns[k][i]=0;
    // Preserve the recovery as well as the landing. Don't postpone a save
    // indefinitely when the player chains several jumps together.
    if (!due && previous.y>0 && !w.y && !w.action) due=ticks+Math.round(1.25*hz);
    if (ticks!==due) return false;
    due=0;
    return true;
  }
  function pose(hips,head,visible,x,y,z) {
    if(!ticks) return;
    const i=(ticks-1)%capacity;
    columns.rendered[i]=1;
    columns.hipHeight[i]=hips;
    columns.headHeight[i]=head;
    columns.gunVisible[i]=visible;
    columns.gunX[i]=x; columns.gunY[i]=y; columns.gunZ[i]=z;
  }
  // Materialise chronological arrays only at save time.
  function snapshot(session,drill,reason) {
    const count=Math.min(ticks,capacity), start=ticks-count;
    const rows={};
    for (const key of names) {
      const a=columns[key], out=rows[key]=new Array(count);
      for(let j=0;j<count;j++) out[j]=a[(start+j)%capacity];
    }
    return {session,drill,reason,hz,count,ticks,columns:rows};
  }
  return {input,sample,pose,snapshot,get ticks(){return ticks;},get pending(){return due!==0;}};
}

export function readMovement(take, frame, w, carry) {
  // Older recordings predate the first stride assist after a corner grip.
  for (const k of walkerKeys) w[k]=take.columns[k]?.[frame] ?? 0;
  // Before the pose had step columns of its own, it showed the walker's.
  for (const [shown, kept] of shownFields) if (!take.columns[shown]) w[shown]=w[kept];
  // Recordings made before profiles always used the full traversal set.
  if (!take.columns.adventureMoves) w.adventureMoves=1;
  if (!take.columns.climbFace) w.climbFace=-1;
  if (!take.columns.holdId) w.holdId=w.aimHold=w.nextHold=-1;
  if (carry) for (const k of carryKeys) {
    const value=take.columns['gun_'+k][frame];
    if(k==='sight') carry.sight=!!value;
    else carry[k]=value;
  }
}

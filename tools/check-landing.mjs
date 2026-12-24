// Replay free movement across each recorded landing with today's controller.
// The browser replay always shows saved poses. Neither path rewrites the take.
import { readFile } from 'node:fs/promises';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { readMovement } from '../src/walking/movementTrace.js';
import { studioGround } from '../src/walking/ground.js';
import { climbFaces, courseParts } from '../src/walking/course.js';
import { practiceParts, practiceSurfaces } from '../src/parkour/layout.js';
import { SOFT, DEEP, ROLL, SHOULDER, HARD, PRECISION, STUMBLE } from '../src/walking/traversal.js';

const impacts = {0:'stride', [SOFT]:'soft', [DEEP]:'deep', [ROLL]:'roll', [SHOULDER]:'shoulder',
  [HARD]:'hard', [PRECISION]:'precision', [STUMBLE]:'stumble'};
const paces = ['walk','jog','run'], modes = ['adventure','strafe','combat','aim','sprint'];
const parts = [...courseParts,...practiceParts], surfaces = [...studioGround,...practiceSurfaces];
surfaces.climbs = climbFaces(parts);

if (!process.argv[2]) throw new Error('Pass a saved JSON file from artifacts/walking/movements');
for (const file of process.argv.slice(2)) {
  const take = JSON.parse(await readFile(file,'utf8'));
  const {columns:c, count, ticks, drill, hz} = take;
  console.log(file, drill, take.reason);
  if (hz!==Math.round(1/STEP) || ['equipment','rival','squad'].includes(drill)) {
    console.log('Use the studio replay for this recording.');
    continue;
  }
  for (let i=1;i<count;i++) {
    if (!c.y[i-1] || c.y[i] || c.action[i]) continue;
    // Branch on the ground before jump load. Restart for each landing
    // so a change to one recovery cannot move the next takeoff point.
    let start=i-1;
    while (start>0 && c.y[start]) start--;
    const earliest=Math.max(0,start-Math.ceil(.3*hz));
    while (start>earliest && !c.y[start-1]) start--;
    const end=Math.min(count,i+hz);
    if (c.coverInput.slice(start,end).includes(1)) {
      console.log('Cover movement at tick',ticks-count+i,'requires studio replay.');
      continue;
    }
    const w=createWalker();
    readMovement(take,start,w);
    let contact=-1, kind=0, minimum=Infinity, drift=0;
    for (let j=start+1;j<end;j++) {
      const a=c.steering[j], x=c.side[j]*Math.cos(a)-c.forward[j]*Math.sin(a);
      const z=-c.side[j]*Math.sin(a)-c.forward[j]*Math.cos(a);
      const airborne=w.y>0;
      stepWalker(w,x,z,STEP,paces[c.pace[j]],!!c.jumpTap[j],a+Math.PI,!!c.low[j],
        parts,surfaces,!!c.vault[j],!!c.lower[j],!!c.jumpHeld[j],modes[c.mode[j]]);
      if (j<i) drift=Math.max(drift,Math.hypot(w.x-c.x[j],w.z-c.z[j],w.y+w.groundY-c.y[j]-c.groundY[j]));
      if (contact<0 && airborne && !w.y && !w.action) {
        contact=j;
        kind=w.impact;
      }
      if (contact>=0) minimum=Math.min(minimum,w.speed);
    }
    console.log({
      tick:ticks-count+i, heightLost:c.y[start]?null:c.groundY[start]-c.groundY[i], forward:c.forward[i],
      jumpTaps:c.jumpTap.slice(start+1,i+1).filter(Boolean).length, crouch:c.crouch[i],
      saved:impacts[c.impact[i]], savedMin:Math.min(...c.speed.slice(i,end)),
      current:contact<0?'no contact':impacts[kind], currentMin:contact<0?null:minimum,
      contactShiftTicks:contact<0?null:contact-i, maxPreContactDrift:drift
    });
  }
}

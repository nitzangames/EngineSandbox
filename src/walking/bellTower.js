import { deck, crossbar, swingLine } from '../parkour/layout.js';
import { SWING, HANG, WALL, ROLL, SHOULDER, STUMBLE } from './traversal.js';
import { VAULT_END } from './walkerData.js';

export const TAKEOFF=1.38;
const ROLL_WINDOW=.38;
const GUARD_LENGTH=4.7;

// Distances advance down -Z from the arch at the end of the aqueduct.
// Every practice start is also a safe retry point on the continuous route.
export function bellTower(surfaces,parts,gate) {
  const x=gate.x, h=gate.frontY, start=-gate.back;
  const approach=deck(x,4.2,start,start+17,h);
  const rails=[];
  for(const distance of [6.1,11.35]){
    const rail=parts.length;
    crossbar(parts,x,start+distance,h,'rail',approach.w);
    rails.push(parts[rail]);
    parts[rail].hurdle=true;
  }
  const low=h-2.82;
  const court=deck(x,4.2,-approach.back,-approach.back+17,low);
  court.rollWindow=ROLL_WINDOW;
  surfaces.rollDeck=court;
  const bars=[];
  for(let i=0;i<swingLine.count;i++){
    const at=-court.back+swingLine.entry+i*swingLine.spacing;
    const index=parts.length;
    crossbar(parts,x,at,low,'pole',4.4);
    bars.push(parts[index]);
  }
  const bank=-bars.at(-1).z+swingLine.exit;
  const lane=deck(x,4.2,bank,bank+10,low);
  const lip=-lane.back, climb=5.45, high=low+climb;
  const right=x+.86,left=right-3.08;
  const walls=[deck(right+.8,1.6,lip-1.1,lip+14.4,high+3.7),
    deck(left-.8,1.6,lip-1.1,lip+14.4,high+3.7)];
  for(const wall of walls)wall.kickRise=5.35;
  const top=deck((left+right)/2,right-left,lip+14.4,lip+25,high);
  // A late third kick can clear the end of the high wall in flight.
  // Continue the faces as solid parapets until the landing stride.
  walls[1].runoutHeight=high-.8;
  const guards=[-1,1].map(side=>({kind:'wall',w:.4,d:GUARD_LENGTH,h:1.65,
    x:top.x+side*(top.w/2+.2),y:high-.2,z:top.front-GUARD_LENGTH/2}));
  parts.push(...guards);
  const lineX=left+.55, length=19.6, slope=.235;
  const startZ=top.back-swingLine.entry,startY=high+2.23;
  const cable={kind:'pole',moving:true,x:lineX,w:2.6,h:.084,d:.084,startZ,startY,suspension:2.02,
    endZ:startZ-length,releaseZ:startZ-length+3.4,slope,z:startZ,y:startY-.042};
  parts.push(cable);
  surfaces.zipLine=cable;
  const finish=deck(lineX,5.6,-cable.endZ+2.55,-cable.endZ+14,high-length*slope-.44);
  surfaces.push(approach,court,lane,...walls,top,finish);
  const stages=[
    {id:'bell',label:'Bell Tower',deck:approach,z:approach.front-1.3},
    {id:'roll',label:'Landing roll',deck:approach,z:approach.back+3.7,trigger:approach.back+3.7},
    {id:'bars',label:'Swing chain',deck:court,z:court.back+6.25},
    {id:'shaft',label:'Tower shaft',deck:lane,z:lane.back+5.75},
    {id:'zip',label:'Zip line',deck:top,z:top.back+6.5,x:lineX}
  ];
  for(const s of stages){s.x??=s.deck.x;s.y=s.deck.frontY;}
  return {approach,rails,court,bars,lane,walls,guards,top,cable,finish,stages};
}

export function resetLine(p) {
  p.prevZ=p.z=p.startZ;
  p.prevY=p.y=p.startY-p.h/2;
  p.speed=0;
  p.attached=false;
  p.releasedFor=-1;
}

// A released carriage runs on to its stop independently of the player.
export function stepLine(p,w,dt) {
  p.prevZ=p.z;p.prevY=p.y;
  if(w.zipSpeed || p.attached){
    p.attached=!!w.zipSpeed;
    p.z=w.poleZ;
    if(p.attached)p.speed=w.zipSpeed;
    else p.releasedFor=0;
  }else if(p.speed){
    p.z=Math.max(p.endZ,p.z-p.speed*dt);
    if(p.z===p.endZ)p.speed=0;
  }
  // The unloaded grip retracts on a damped spring. Leave room for the
  // runner to jump up under the cable without crossing the handle.
  if(p.releasedFor>=0)p.releasedFor=Math.min(1,p.releasedFor+dt);
  const t=Math.max(0,p.releasedFor)*15;
  const lift=(p.suspension-.24)*(1-(1+t)*Math.exp(-t));
  p.y=p.startY+(p.z-p.startZ)*p.slope-p.h/2+lift;
}

export function barReady(w) {
  return w.action===SWING && !w.zipSpeed && w.swingRate>1.35 && w.swingAngle>.19 && w.swingAngle<.69;
}

export function rollReady(w) {
  return w.y>0 && w.verticalVelocity<0 && w.y+w.verticalVelocity*ROLL_WINDOW<=.5*w.gravity*ROLL_WINDOW**2;
}

export function bellReady(b,w) {
  if(w.zipSpeed)return w.poleZ<=b.cable.releaseZ;
  if(w.action===WALL)return w.actionTime>=.22 && w.attachY<b.walls[1].runoutHeight;
  if(w.z<=b.court.front && w.z>b.court.back+6.8)return rollReady(w);
  return barReady(w);
}

export function bellHint(b,w,touch) {
  const {approach,court,bars,lane,top,cable}=b;
  const jump=touch?'Jump':'Space',run=touch?'Run + Up':'Shift + W',go=touch?'Up':'W';
  if(w.action===HANG)return touch?'Climb onto the landing':'Space to pull up';
  if(w.zipSpeed)return w.poleZ<=cable.releaseZ?jump+' now · Launch to the bell':'Ride the line · '+jump+' at the green flags';
  if(w.action===SWING){
    const n=bars.findIndex(p=>p.z===w.poleZ)+1;
    return 'Bar '+n+' / '+bars.length+' · '+(barReady(w)?jump+' now':Math.abs(w.swingRate)<.6?(touch?'Pump up and down':'Pump W / S'):jump+' on the upswing');
  }
  const exit='Hold '+go+' · No more jumps';
  if(w.action===WALL){
    if(w.attachY>=b.walls[1].runoutHeight)return exit;
    const kick=w.nx<0?2:w.wallId<0?1:3;
    return 'Kick '+kick+'/3 · '+jump+(w.actionTime>=.22?' now':' on gold')+(kick===2?' · Right':' · Left');
  }
  if(w.z>approach.back+4.3)return 'Bell Tower · '+run+' to vault both rails';
  if(w.z>approach.back)return 'Run off the edge · Tap '+jump+' just before landing';
  if(w.z>court.back+6.8){
    if(w.impact===ROLL || w.impact===SHOULDER)return 'Roll · Keep running';
    if(w.impact===STUMBLE)return 'Late landing · Keep running';
    if(w.y)return rollReady(w)?jump+' now · Roll':'Tap '+jump+' just before landing';
    return run+' towards the bars';
  }
  if(w.z>lane.front)return w.barFlight?'Reach for the next grip':run+' · '+jump+' at the stripe';
  // The last jump starts on the upper panel. Give the exit cue in
  // flight, before the runner can queue another kick on the left wall.
  const lastCrossing=w.z<lane.back && w.attachY>(lane.frontY+top.frontY)/2;
  if(w.z>top.front-GUARD_LENGTH && (lastCrossing || w.z<=top.front))return exit;
  if(w.z>top.front)return w.wallKick?'Land on the opposite wall':w.vaultTime<VAULT_END?'Pull up onto the balcony':
    'Tower shaft · Hold '+go+' and tap '+jump+' three times on gold';
  return w.z>top.back?run+' · '+jump+' at the stripe to grab the zip line':'Reach the bell platform';
}

import { recordHit } from './impacts.js';
import { approach as damp, smooth } from '../balance.js';
import { crouchBlend, partHit, RADIUS } from './course.js';
import { lowCoverHeight } from './cover.js';
import { surfaceHit } from './ground.js';
import { ROLL, SHOULDER, SOFT } from './traversal.js';
import { VAULT_END } from './vault.js';
import { rayBox } from '../rayBox.js';
import { carRay, rocketCars, shootCar } from '../carShots.js';
import { allocateEquipment, resetCarry, weapons, fullKit, shoulder, wallReach, labX, recovery, drawSpeed,
  PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER, fanCount, shotDamage } from './equipmentData.js';
export { createCarry, equipmentInput, weapons, targets, fullKit, shoulder, wallReach, labX, labSpawn, labDeck, labParts,
  PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER, UZI, fanCount, shotDamage } from './equipmentData.js';

const FRIEND = -2;

// Lift the view just over the crown while crossing the center line.
const lift=(side)=>.34*(1-side*side)**2;
export const focusHeight = (w,side=1) => w.groundY+w.y+1.55-.51*crouchBlend(w.crouch)-.25*crouchBlend(w.slide)+lift(side);
export const focusPitch = (elevation) => Math.max(-.74,Math.min(.78,elevation-.18));

export function interpolateCarry(out,a,b,t) {
  out.item=b.item;
  out.draw=a.draw+(b.draw-a.draw)*t;
  out.put=b.put;
  out.focus=a.focus+(b.focus-a.focus)*t;
  out.ready=a.ready+(b.ready-a.ready)*t;
  out.hip=a.hip+(b.hip-a.hip)*t;
  out.signal=a.signal+(b.signal-a.signal)*t;
  out.pitch=a.pitch+(b.pitch-a.pitch)*t;
  out.flash=b.flash>a.flash ? b.flash : a.flash+(b.flash-a.flash)*t;
  out.shotAge=b.shotAge<a.shotAge || a.item!==b.item ? b.shotAge : a.shotAge+(b.shotAge-a.shotAge)*t;
  out.recoil=a.item!==b.item ? 0 : a.recoil+(b.recoil-a.recoil)*t;
  out.loading=a.loading+(b.loading-a.loading)*t;
  out.cycle=a.cycle+(b.cycle-a.cycle)*t;
  out.side=a.side+(b.side-a.side)*t;
  out.time=a.time+(b.time-a.time)*t;
  out.sprint=a.sprint+(b.sprint-a.sprint)*t;
  out.motion=a.motion+(b.motion-a.motion)*t;
  out.turn=a.turn+(b.turn-a.turn)*t;
  out.wallRoom=a.wallRoom+(b.wallRoom-a.wallRoom)*t;
  out.brace=a.brace+(b.brace-a.brace)*t;
  out.over=a.over+(b.over-a.over)*t;
  const turn=b.wallYaw-a.wallYaw;
  out.wallYaw=a.wallYaw+Math.atan2(Math.sin(turn),Math.cos(turn))*t;
  out.corner=a.corner+(b.corner-a.corner)*t;
  out.peek=a.peek+(b.peek-a.peek)*t;
  out.dash=a.dash+(b.dash-a.dash)*t;
  out.skid=a.skid+(b.skid-a.skid)*t;
  out.sight=b.sight;
  const blend=a.sight ? t : 1;
  out.sightX=a.sightX+(b.sightX-a.sightX)*blend;
  out.sightY=a.sightY+(b.sightY-a.sightY)*blend;
  out.sightZ=a.sightZ+(b.sightZ-a.sightZ)*blend;
  out.blind=a.blind+(b.blind-a.blind)*t;
  out.blindX=a.blindX+(b.blindX-a.blindX)*t;
  out.blindY=a.blindY+(b.blindY-a.blindY)*t;
  out.blindZ=a.blindZ+(b.blindZ-a.blindZ)*t;
  out.blindYaw=a.blindYaw+(b.blindYaw-a.blindYaw)*t;
  out.blindPitch=a.blindPitch+(b.blindPitch-a.blindPitch)*t;
}

// The mounted round extends beyond the launcher tube until fired.
export const muzzleDepth=(item)=>item===LAUNCHER ? .253 : weapons[item-1].tip;
function stroke(t,lo,hi){
  const u=Math.max(0,Math.min(1,(t-lo)/(hi-lo)));
  return u*u*(3-2*u);
}
export function pumpTravel(t){
  return .068*stroke(t,.104,.25)*(1-stroke(t,.273,.446));
}
export function slideTravel(t){
  return .035*stroke(t,0,.032)*(1-stroke(t,.038,.114));
}

export function createEquipment(lab,packed=false,stowed=false,plates) {
  const kit=allocateEquipment(lab,plates);
  resetEquipment(kit,packed,stowed);
  return kit;
}

export function resetEquipment(k,packed=false,stowed=false) {
  k.cover?.reset();
  k.inventory=packed ? fullKit : 0;
  k.selected=packed ? PISTOL : 0;
  k.holstered=stowed; k.busy=false;
  k.side=k.shift=1; k.pan=0; k.range=k.pivot=10;
  k.near=k.lab && !packed;
  k.time=k.cleared=k.request=k.cooldown=k.shots=k.score=k.hits=k.hitTime=k.reload=0;
  k.rocket=k.flight=k.blast=k.burst=k.source=0;
  k.damage=0;k.enemies?.damage.fill(0);k.target=-1;
  k.blindTime=k.blindRequest=k.sightDepth=0;k.blocked=false;
  k.impacts.total=0;
  k.lit.fill(0); k.age.fill(10);
  for (const r of weapons) k.ammo[r.id]=r.capacity;
  for (let i=0;i<k.x.length;i++) k.oldX[i]=k.x[i]=k.targets[i].x;
  resetCarry(k.carry,k.selected,packed && !stowed ? 1 : 0);
  Object.assign(k.previous,k.carry);
}

// Traversal has priority over carrying, including the approach to a bar.
// Never consume a parkour input or change the walker's contact state.
export function needsHands(w) {
  return !!(w.action || w.vaultTime<VAULT_END || w.wallBlend || w.swingBlend || w.barReach ||
    w.balance>.15 || w.impact===ROLL || w.impact===SHOULDER);
}
export function atRack(k,w) {
  return k.lab && !k.inventory && !needsHands(w) && w.groundY+w.y<.45 &&
    Math.abs(w.x-labX)<3.75 && Math.abs(w.z-2.45)<2.15;
}
export function obstruction(x,y,z,dx,dy,dz,limit,
  parts,surfaces,fleet) {
  let d=limit;
  if(dy<0) d=Math.min(d,-y/dy);
  for (const p of parts) d=Math.min(d,partHit(p,x,y,z,dx,dy,dz));
  for (const p of surfaces) if(!fleet || !p.orientation)d=Math.min(d,surfaceHit(p,x,y,z,dx,dy,dz));
  return fleet?carRay(fleet,x,y,z,dx,dy,dz,d):d;
}

// A shoulder pressed against cover has less lateral room. Keep the center
// of the follow camera and its aiming ray on the same side of that cover.
export function clearOffset(x,y,z,yaw,offset,
  parts,surfaces) {
  // Leave room for the near plane when looking along a wall.
  const side=Math.sign(offset), margin=.19;
  const room=obstruction(x,y,z,side*Math.cos(yaw),0,-side*Math.sin(yaw),Math.abs(offset)+margin,parts,surfaces);
  return side*Math.max(0,room-margin);
}

function runnerDistance(other,x,y,z,dx,dy,dz){
  const base=other.groundY+other.y,h=focusHeight(other)-base;
  return Math.min(
    rayBox(x,y,z,dx,dy,dz,other.x,base+h-.09,other.z,.36,.36,.36),
    rayBox(x,y,z,dx,dy,dz,other.x,base+.43*h,other.z,.62,.57*h,.55),
    rayBox(x,y,z,dx,dy,dz,other.x,base,other.z,.45,.44*h,.45));
}

// Trace through the virtual camera's shoulder point. Its boom can
// retract without changing the reticle. Check cover at the actor too.
function trace(k,w,yaw,pitch,index,
    parts,surfaces,blind=false) {
  const c=Math.cos(yaw),s=Math.sin(yaw),flat=Math.cos(pitch);
  const y=blind ? k.carry.blindY : focusHeight(w,k.carry.side),desired=k.sightOffset*k.carry.side;
  const offset=blind ? 0 : clearOffset(w.x,y,w.z,yaw,desired,parts,surfaces);
  const x=w.x+(blind?k.carry.blindX:c*offset),z=w.z+(blind?k.carry.blindZ:-s*offset);
  const dx=-s*flat,dy=-Math.sin(pitch),dz=-c*flat;
  const fleet=k.fleet;
  let d=obstruction(x,y,z,dx,dy,dz,42,parts,surfaces,fleet), hit=-1;
  for(let i=0;i<k.x.length;i++) {
    const r=k.targets[i],rx=k.x[i]-x,ry=r.y-y,rz=r.z-z;
    const along=rx*dx+ry*dy+rz*dz;
    if(along<.48 || along>d || rx*rx+ry*ry+rz*rz-along*along>.595**2) continue;
    d=along; hit=i;
  }
  // Dynamic targets share the reticle ray and the scenery checks.
  if(k.opponent) {
    const dist=runnerDistance(k.opponent,x,y,z,dx,dy,dz);
    if(dist<d) { d=dist; hit=k.runnerBase; }
  }
  const rivals=k.enemies,allies=k.allies;
  if(rivals)for(let i=0;i<rivals.actors.length;i++){
    if(!rivals.health[i])continue;
    const distance=runnerDistance(rivals.actors[i],x,y,z,dx,dy,dz);
    if(distance<d){d=distance;hit=k.runnerBase+i;}
  }
  if(allies)for(let i=0;i<allies.actors.length;i++){
    if(!allies.health[i] || allies.actors[i]===w)continue;
    const distance=runnerDistance(allies.actors[i],x,y,z,dx,dy,dz);
    if(distance<d){d=distance;hit=FRIEND;}
  }
  const ex=x+d*dx,ey=y+d*dy,ez=z+d*dz;
  if(blind){
    // The path to this firing point has already been swept. All pellets
    // still terminate at the first solid, including our own cover.
    k.endX[index]=ex;k.endY[index]=ey;k.endZ[index]=ez;
    return hit;
  }
  const origin=focusHeight(w);
  const aimed=fleet?.rayCar;
  const extent=obstruction(w.x,origin,w.z,ex-w.x,ey-origin,ez-w.z,1,parts,surfaces,fleet);
  if(fleet && fleet.rayCar<0 && extent>=.999 && hit===-1)fleet.rayCar=aimed;
  // At arm's length there is no distant target for a shoulder swap to
  // orbit. Preserve the player's facing as the camera crosses the body.
  if(index<0) k.range=hit===-1 && d<wallReach ? 0 : Math.max(2,Math.hypot(offset,d*flat));
  if(index>=0) {
    k.endX[index]=w.x+extent*(ex-w.x);
    k.endY[index]=origin+extent*(ey-origin);
    k.endZ[index]=w.z+extent*(ez-w.z);
  }
  return extent<.999 ? -1 : hit;
}

function scoreHit(k,i) {
  if(!k.lit[i]) { k.lit[i]=1; k.cleared++; }
  k.age[i]=0;
  k.hits++; k.hitTime=.145; k.score+=100;
}

function tag(k,points,slot=0) {
  if(k.enemies)k.enemies.damage[slot]+=points;
  if(!k.damage) k.hits++;
  k.hitTime=.145;
  k.damage+=points;
}

const blastRadius=5;
// Only the low crate actually struck can transmit a partial blast. A
// second crate, a high wall, or the ground still stops it completely.
function blastExposure(k,x,y,z,dx,dy,dz,parts,surfaces){
  for(const p of parts)if(partHit(p,x,y,z,dx,dy,dz)<.999)return 0;
  let exposure=1;
  for(const p of surfaces){
    const t=surfaceHit(p,x,y,z,dx,dy,dz);
    if(t>=.999)continue;
    if(exposure<1 || p.kind!=='landing' || p.frontY>lowCoverHeight ||
      surfaceHit(p,k.toX,k.toY,k.toZ,dx,dy,dz)>.0001)return 0;
    exposure=.55;
  }
  return exposure;
}

export function advanceRocket(k,dt,parts,surfaces) {
  k.blast=Math.max(0,k.blast-dt);
  if(!k.rocket) return;
  k.rocket=Math.max(0,k.rocket-dt);
  if(k.rocket) return;
  k.impactX=k.toX;k.impactY=k.toY;k.impactZ=k.toZ;
  k.blast=.53;
  if(k.fleet)rocketCars(k.fleet,k.toX,k.toY,k.toZ);
  const roster=k.enemies;
  const count=roster ? roster.actors.length : k.opponent ? 1 : 0;
  // Start just outside the struck surface, on the incoming side.
  const x=k.toX+.002*(k.fromX-k.toX),y=k.toY+.002*(k.fromY-k.toY),z=k.toZ+.002*(k.fromZ-k.toZ);
  for(let i=0;i<count;i++){
    if(roster && !roster.health[i])continue;
    const other=roster ? roster.actors[i] : k.opponent;
    const dx=other.x-x,dy=focusHeight(other)-.52-y,dz=other.z-z,distance=Math.hypot(dx,dy,dz);
    if(distance>=blastRadius)continue;
    const exposure=blastExposure(k,x,y,z,dx,dy,dz,parts,surfaces);
    if(exposure)tag(k,Math.ceil(exposure*Math.min(100,(blastRadius-distance)*25)),i);
  }
  for(let i=0;i<k.x.length;i++) {
    const x=k.x[i]-k.toX,y=k.targets[i].y-k.toY,z=k.targets[i].z-k.toZ;
    if(x*x+y*y+z*z<blastRadius**2 &&
      obstruction(k.toX,k.toY,k.toZ,x,y,z,1,parts,surfaces)>=.999) scoreHit(k,i);
  }
}

function fire(k,w,input,parts,surfaces,blind=false) {
  const id=k.selected, r=weapons[id-1];
  k.request=0; k.shots++; k.cooldown=r.interval; k.carry.flash=1; k.ammo[id]--;
  k.source=id;
  k.carry.shotAge=0;
  // Velocity impulse, with a little carry-over for automatic bursts.
  k.carry.recoilSpeed=Math.max(0,k.carry.recoilSpeed)+r.kick*recovery[id]*2.4;
  k.burst=id===SHOTGUN ? fanCount : 1;
  // A deterministic cone keeps replays stable. Offset the whole
  // shotgun pattern together, then apply its normal pellet spread.
  const scatter=blind ? .061*Math.sqrt((k.shots*.618034)%1) : 0;
  const yaw=blind ? k.carry.blindYaw+Math.cos(k.shots*2.4)*scatter : input.yaw+k.pan;
  const pitch=blind ? k.carry.blindPitch+Math.sin(k.shots*2.4)*scatter : k.carry.pitch;
  let hitMask=0;
  for(let j=0;j<k.burst;j++) {
    const angle=(j-1)*Math.PI/4+k.shots*.57;
    const radius=j ? .086 : 0;
    const hit=trace(k,w,yaw+Math.cos(angle)*radius,pitch+Math.sin(angle)*radius,j,parts,surfaces,blind);
    if(hit===FRIEND)continue;
    if(hit>=k.runnerBase) {
      if(id!==LAUNCHER) tag(k,shotDamage[id],hit-k.runnerBase);
    }
    else if(id!==LAUNCHER) {
      if(hit>=0) hitMask|=1<<hit;
      const car=!!k.fleet && k.fleet.rayCar>=0;
      if(car){
        shootCar(k.fleet,id,k.endX[j],k.endY[j],k.endZ[j]);
        k.hitTime=.145;k.hits++;
      }
      recordHit(k.impacts,k.time,k.endX[j],k.endY[j],k.endZ[j],hit>=0 || car,parts,surfaces);
    }
  }
  if(id===LAUNCHER) {
    const offset=.25*k.carry.side;
    k.fromX=w.x+(blind?k.carry.blindX:Math.cos(yaw)*offset);
    k.fromY=blind ? k.carry.blindY : focusHeight(w);
    k.fromZ=w.z+(blind?k.carry.blindZ:-Math.sin(yaw)*offset);
    k.toX=k.endX[0]; k.toY=k.endY[0]; k.toZ=k.endZ[0];
    k.rocket=k.flight=Math.max(.12,Math.hypot(k.toX-k.fromX,k.toY-k.fromY,k.toZ-k.fromZ)/23);
  } else {
    for(let i=0;i<k.x.length;i++) if(hitMask&(1<<i)) scoreHit(k,i);
  }
}

// One wall-relative barrel position drives both the shot and the arm
// targets. Keep the runner's visibility and damage capsule in the tuck.
function blindFire(k,w,c,input,dt,parts,surfaces){
  const a=k.carry,r=weapons[k.selected-1],f=c.faces[c.active];
  const u=(w.x-f.x)*f.nz-(w.z-f.z)*f.nx;
  const pistol=r.id===PISTOL;
  // Raise the pistol on the firing side. A gun held in both hands goes up
  // beside the head, never over it, where the arms would have to cross the face.
  const lowReach=pistol ? c.facing*.036+a.side*.214 : a.side*.23;
  const reach=c.low ? lowReach : c.edge*.54;
  const yaw=input.yaw,pitch=input.pitch;
  const flat=Math.cos(pitch),dx=-Math.sin(yaw)*flat,dz=-Math.cos(yaw)*flat,dy=-Math.sin(pitch);
  // Rotate long fore-ends around the hand on the guard when shooting
  // over a wall. The free end can swing without pulling that arm straight.
  const pivot=c.low && (r.id===MACHINE_GUN || r.id===SHOTGUN) ? .17 : 0;
  const depth=c.low ? (pistol?.39:.315)+pivot : .18;
  const rx=f.nz*reach-f.nx*depth-dx*pivot,rz=-f.nx*reach-f.nz*depth-dz*pivot;
  const y=c.low ? f.height+(r.id===LAUNCHER?.185:.145)-dy*pivot : 1.36-.41*crouchBlend(w.crouch);
  // Preview the same unscattered ray even with the weapon lowered. On
  // tall walls the shot will start at the selected end after shuffling.
  const atEdge=f.half-c.edge*u<RADIUS+.037;
  const slide=c.low || atEdge ? 0 : c.edge*(f.half-RADIUS)-u;
  const ox=w.x+f.nz*slide,oz=w.z-f.nx*slide;
  const x=ox+rx,z=oz+rz;
  const room=obstruction(x,y,z,dx,dy,dz,8,parts,surfaces);
  const aligned=c.low ? w.crouch>.95 : atEdge && a.side===c.edge;
  const canReach=aligned && Math.abs(a.side)===1 && w.speed<.85 && Math.cos(w.yaw-c.yaw)>.94;
  const blocked=Math.cos(yaw-a.wallYaw)<.48 || pitch<-.48 || pitch>.45 ||
    obstruction(ox,focusHeight(w),oz,rx,y-focusHeight(w),rz,1,parts,surfaces)<1 || room<r.tip+.05;
  k.blocked=blocked || k.busy;
  // Correct close-range parallax along the ray. Ease only the depth
  // as the ray crosses an edge, without steering or locking on.
  let contact=k.opponent ? runnerDistance(k.opponent,x,y,z,dx,dy,dz) : Infinity;
  if(k.enemies)for(let i=0;i<k.enemies.actors.length;i++)if(k.enemies.health[i])
    contact=Math.min(contact,runnerDistance(k.enemies.actors[i],x,y,z,dx,dy,dz));
  const distance=blocked ? 8 : Math.min(room,contact);
  k.sightDepth+=(distance-k.sightDepth)*(k.previous.sight ? 1-Math.exp(-24*dt) : 1);
  a.sightX=x+k.sightDepth*dx;a.sightY=y+k.sightDepth*dy;a.sightZ=z+k.sightDepth*dz;
  if(!k.blindTime){
    a.blind=approach(a.blind,0,dt*5.5);
    return;
  }
  a.blindX=rx;a.blindY=y;a.blindZ=rz;
  if(blocked && canReach && k.blindRequest){
    k.blindRequest=0;
    k.blindTime=.46;
  }
  if(!blocked){
    a.blindYaw=yaw;
    a.blindPitch=pitch;
  }
  a.blind=approach(a.blind,canReach && !blocked ? 1 : 0,dt*4.6);
  if(a.blind===1 && (k.blindRequest>0 || (input.held && r.automatic)) && !k.cooldown && a.draw===1 && k.ammo[r.id] && !(r.id===LAUNCHER && k.rocket)){
    fire(k,w,input,parts,surfaces,true);
    k.blindRequest=0;
    k.blindTime=.19;
  }
}

const approach=(x,goal,step)=>x+Math.max(-step,Math.min(step,goal-x));
// Preserve the point under the reticle through the shoulder change.
// Capture its distance once so a moving plate never drags the camera.
function stepShoulder(k,input,dt) {
  const a=k.carry, old=a.side;
  const corner=k.cover && k.cover.active>=0 && !k.cover.low;
  if(corner)k.side=k.cover.edge;
  else if(input.swap && k.selected && !k.holstered && !k.busy) k.side=-k.side;
  if(Math.abs(k.shift)===1 && k.shift!==k.side) k.pivot=a.focus>.6 ? k.range : 10;
  // Finish the hand gesture before exchanging the supporting wrist.
  if(!k.reload || Math.abs(k.shift)<1) k.shift=approach(k.shift,k.side,dt*5.5);
  a.side=k.shift*(1.5-.5*k.shift*k.shift);
  if(!k.pivot){k.pan=0;a.pitch=input.pitch;return;}
  k.pan=(input.focus || input.held) && a.focus>.6 ?
    Math.asin(shoulder*a.side/k.pivot)-Math.asin(shoulder*old/k.pivot) : 0;
  const depth=Math.sqrt(k.pivot*k.pivot-shoulder*shoulder);
  a.pitch=Math.abs(a.side)===1 ? input.pitch :
    Math.atan2(Math.tan(input.pitch)*depth+lift(a.side),Math.sqrt(k.pivot*k.pivot-(a.side*shoulder)**2));
}

export function advanceWeaponClock(k,dt){
  const a=k.carry;
  k.time+=dt;
  a.time=k.time;
  a.shotAge=Math.min(2,a.shotAge+dt);
  // Analytic underdamped spring, including the small return past rest.
  const rate=recovery[a.item];
  if(rate && (a.recoilSpeed || a.recoil)){
    const decay=rate*.77,s=Math.sin(rate*dt),c=Math.cos(rate*dt),loss=Math.exp(-decay*dt);
    const v=(a.recoilSpeed+decay*a.recoil)/rate;
    a.recoilSpeed=loss*rate*(v*c-a.recoil*s);
    a.recoil=loss*(a.recoil*c+v*s);
    a.recoilSpeed-=decay*a.recoil;
    if(a.shotAge>1)a.recoilSpeed=a.recoil=0;
  }
}

// The dive straightens at 21 m. Free the hands only after the last
// riser has gone slack, then respect the weapon's ordinary draw rate.
export const DIVE_END = 21;
export function descentDraw(height, fill) {
  return fill > 0 ? 0 : 1 - smooth(12,DIVE_END,height);
}

export function stepEquipment(k,w,input,dt,
  parts,surfaces,reserves,handsBusy=false,drawLimit) {
  const a=k.carry;
  Object.assign(k.previous,a);
  k.damage=0;k.enemies?.damage.fill(0);
  advanceWeaponClock(k,dt);
  a.sprint=approach(a.sprint,w.slide ? 0 : w.run,dt*5);
  a.motion=approach(a.motion,w.weight,dt*6);
  k.hitTime=Math.max(0,k.hitTime-dt);
  for(let i=0;i<k.x.length;i++) {
    k.oldX[i]=k.x[i];
    k.x[i]=k.targets[i].x+k.targets[i].drift*Math.sin(k.time*1.32);
    k.age[i]+=dt;
  }
  advanceRocket(k,dt,parts,surfaces);
  k.near=atRack(k,w);
  const valid=input.slot>=1 && input.slot<=weapons.length && Number.isInteger(input.slot);
  const old=k.selected;
  if(k.near && (input.take || valid)) {
    k.inventory=fullKit; k.selected=valid ? input.slot : PISTOL; k.near=false;
  } else if(valid && (k.inventory & (1<<(input.slot-1)))) {
    k.selected=input.slot; k.holstered=false;
  } else if(input.toggle && k.selected) k.holstered=!k.holstered;
  const cover=k.cover && k.cover.active>=0 ? k.cover : undefined;
  const atWall=cover && !cover.approach && !cover.leaving;
  a.brace=approach(a.brace,atWall ? 1 : 0,dt*6);
  a.over=approach(a.over,atWall && cover.low ? 1 : 0,dt*6);
  // Start looking out ahead of the weapon. The shot still waits for
  // physical clearance. Keep the wall frame during the exit blend.
  a.corner=atWall && cover.turn ? Math.sin(cover.phase*Math.PI) : 0;
  if(atWall){
    const f=cover.faces[cover.active];
    a.wallYaw=Math.atan2(f.nx,f.nz)+cover.turn*cover.phase*Math.PI/2;
  }
  a.peek=approach(a.peek,atWall && cover.aiming ? 1 : 0,dt*6);
  a.dash=approach(a.dash,cover?.dashing ? 1 : 0,dt*6);
  a.skid=approach(a.skid,cover?.skid ? 1 : 0,dt*6);
  k.busy=handsBusy || drawLimit===0 || needsHands(w);
  const allowed=!!k.selected && !k.holstered && !k.busy;
  if(!allowed || old!==k.selected)k.reload=0;
  if(old!==k.selected || (!allowed && !cover))k.request=0;
  const r=weapons[k.selected-1];
  const repeat=input.held && r?.automatic;
  if(a.item!==k.selected && !a.draw) { a.item=k.selected; a.flash=a.loading=a.cycle=a.recoil=a.recoilSpeed=0; a.shotAge=2; }
  // Let both arms balance a long leap. A trigger press can still interrupt
  // it and draw the weapon in flight. Keep a tapped shot through the draw.
  // Keep the arms free through the receiving step on a running drop.
  // A deliberate shot, aim or reload can still draw immediately.
  const drop = w.run>.5 && w.airSpeed>2.1 && w.verticalVelocity<0 && !w.touchSurface &&
    w.jumpOriginY-w.groundY>1 && w.touchIn<.26;
  // A fresh jump can spend the receiving step before it finishes.
  // Keep a tucked weapon down through that push and the rising reach.
  const receiving = w.run>.5 && a.draw<.1 &&
    ((w.impact===SOFT && w.impactTime<.19) || (w.rebound && w.verticalVelocity>=0));
  const balancing = drawLimit===undefined && (receiving || w.y && (w.rollPrep || drop || w.edgeLeap && w.touchIn>.1)) &&
    !input.focus && !input.fire && !input.held && !k.request && !k.reload && !input.reload && a.shotAge>.25;
  const drawing=allowed && !balancing && a.item===k.selected;
  a.draw=approach(a.draw,drawing ? drawLimit ?? 1 : 0,dt*(k.busy ? 10 : drawing ? drawSpeed[a.item] : 6.5));
  // A plain holster, not a swap or a grab, lets the shown gun take its time.
  a.put=Number(!!k.holstered && !k.busy);
  k.cooldown=Math.max(0,k.cooldown-dt);
  a.flash=Math.max(0,a.flash-dt/.155);
  if(drawing && !k.reload && (!reserves || reserves[r.id]) && k.ammo[r.id]<r.capacity &&
      (input.reload || (!k.ammo[r.id] && a.flash===0))) {
    k.reload=r.reload; k.request=0;
  }
  if(k.reload) {
    k.reload=Math.max(0,k.reload-dt);
    if(!k.reload) {
      const count=Math.min(r.capacity-k.ammo[r.id],reserves ? reserves[r.id] : r.capacity);
      k.ammo[r.id]+=count;
      if(reserves)reserves[r.id]-=count;
    }
  }
  if(k.reload) a.cycle=1-k.reload/r.reload;
  else if(a.loading===0) a.cycle=0;
  a.loading=approach(a.loading,k.reload ? 1 : 0,dt*10);
  // Aimed peeks and tucked shots have independent tap buffers. Dropping
  // aim or leaving cover must never turn one into the other.
  const tucked=atWall && !cover.aiming && !input.focus;
  const blind=tucked && !cover.turn && !cover.hold && !input.swap && drawing && !k.reload && !input.reload;
  k.blocked=false;
  k.blindRequest=blind ? input.fire ? 1.35 : Math.max(0,k.blindRequest-dt) : 0;
  k.blindTime=blind ? (k.blindRequest || input.held ? .19 : Math.max(0,k.blindTime-dt)) : 0;
  k.request=!tucked && !cover?.turn && (allowed || (cover && !k.holstered)) && !k.reload ?
    input.fire ? cover ? 1.25 : .48 : Math.max(0,k.request-dt) : 0;
  const clear=!cover || cover.ready;
  // Focus is the sight zoom. Keep a separate weapon pose for open fire,
  // including the recoil after a short tap and the release of the aim trigger.
  const focusing=allowed && (clear || (cover?.aiming && cover.low && w.crouch<.44)) && input.focus;
  const ready=allowed && !cover;
  const hip=ready && (input.held || k.request>0 || a.shotAge<.22);
  a.ready=approach(a.ready,ready ? 1 : 0,dt*7);
  a.hip=approach(a.hip,hip ? 1 : 0,dt*(hip ? 19 : 6));
  a.focus=approach(a.focus,focusing ? 1 : 0,dt*(focusing ? 6.8 : 5.4));
  stepShoulder(k,input,dt);
  const yaw=input.yaw+k.pan;
  a.sight=!!(tucked && !cover.turn && k.selected && !k.holstered);
  if(cover && a.sight)blindFire(k,w,cover,input,dt,parts,surfaces);
  else a.blind=approach(a.blind,0,dt*5.5);
  const delta=yaw+Math.PI-w.yaw;
  a.turn=approach(a.turn,Math.max(-.66,Math.min(.66,Math.atan2(Math.sin(delta),Math.cos(delta)))),dt*10);
  // Follow the hands up from low ready so raising the sights over a
  // sill restores the normal aim. The brace takes over on reaching cover.
  const heading=w.yaw+a.turn;
  const handY=focusHeight(w)-.24*(1-Math.max(a.focus,a.hip));
  const room=drawing && (!cover || (!cover.low && a.brace<1)) ?
    obstruction(w.x,handY,w.z,Math.sin(heading),0,Math.cos(heading),wallReach,parts,surfaces) : wallReach;
  a.wallRoom=damp(a.wallRoom,room,26,dt);
  k.target=clear && (ready || (focusing && a.focus>=.65)) ? trace(k,w,yaw,a.pitch,-1,parts,surfaces) : -1;
  if(clear && (k.request || repeat) && !k.reload && k.cooldown<1e-6 && a.draw===1 && (!cover || a.focus===1) && drawing && k.ammo[r.id] &&
    !(r.id===LAUNCHER && k.rocket) && Math.cos(w.yaw-yaw-Math.PI)>.90)
    fire(k,w,input,parts,surfaces);
}

import { allocateFlight, idleTransfer, packedChute, parkedPlane } from './flightData.js';
import { launchPlane, pivotHeight, stepPlane } from './aerodynamics.js';
import { breakAircraft, clearWreck, stepWreck } from './aircraftWreck.js';
import { stepHelicopter } from './helicopter.js';
export { takeoffSpeed } from './aerodynamics.js';
import { aircraft, HELI, PLANE, fieldBuildings, lanes, runway, padX, padZ, padRadius } from '../aircraft.js';
import { queryGrid } from '../spatialGrid.js';
import { clamp, smooth } from '../balance.js';
import { STEP, stepWalker } from './controller.js';
import { barTop, partHit, roomToStand } from './course.js';
import { JUMP_LAND, JUMP_LOAD, JUMP_FLIGHT, JUMP_END } from './jump.js';
import { beginFall, clearImpact, SETTLED, stepImpact } from './reaction.js';
import { VAULT_END } from './vault.js';

export { HELI, PLANE };
export { runway, padX, padZ, padRadius, lanes, fieldBuildings } from '../aircraft.js';

// Give the pilot the same roof contact heights as the airframe. The final
// flare and the space available for an impact depend on the surface below.
const fieldRoofs=fieldBuildings.map(barTop);

function snapshot(to,from,i) {
  to.fx[i]=from.fx[i];to.fy[i]=from.fy[i];to.fz[i]=from.fz[i];
  to.qx[i]=from.qx[i];to.qy[i]=from.qy[i];to.qz[i]=from.qz[i];to.qw[i]=from.qw[i];
  to.power[i]=from.power[i];to.load[i]=from.load[i];
  to.aileron[i]=from.aileron[i];to.elevator[i]=from.elevator[i];to.rudder[i]=from.rudder[i];
  to.x[i]=from.x[i];to.y[i]=from.y[i];to.z[i]=from.z[i];
  to.yaw[i]=from.yaw[i];to.pitch[i]=from.pitch[i];to.roll[i]=from.roll[i];
  to.rotor[i]=from.rotor[i];to.wheel[i]=from.wheel[i];
  to.speed[i]=from.speed[i];to.rpm[i]=from.rpm[i];
}

export function createFlight(airStart=false, field) {
  const f=allocateFlight(airStart, field);
  resetFlight(f);
  return f;
}

// A parked plane or helicopter contributes oriented solids to the walk,
// camera and shot queries. The pilot's own shell is excluded from the boom.
function project(f,i) {
  const d=f.current,c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
  const hull=aircraft[i].hull;
  for(let k=0;k<hull.length;k++) {
    const p=f.parts[f.first[i]+k],b=hull[k];
    p.x=d.x[i]+c*b.x+s*b.z;p.z=d.z[i]+c*b.z-s*b.x;
    p.orientation.c=c;p.orientation.s=s;
    p.w=i===f.pilot || (f.transfer.index===i && !f.transfer.approach) ? 0 : b.w;
  }
}
export function resetFlight(f) {
  Object.assign(f.plane,parkedPlane);
  Object.assign(f.transfer,idleTransfer);
  for(const wreck of f.wrecks)clearWreck(wreck,f.parts);
  f.bailed=false;f.hoverAssist=true;
  Object.assign(f.parachute,packedChute);f.dead=false;clearImpact(f.fatal);
  f.pilot=-1;f.impact=false;f.notice='';f.noticeTime=0;f.side=1;
  const d=f.current;
  for(let i=0;i<aircraft.length;i++) {
    d.fx[i]=d.fy[i]=0;d.fz[i]=-1;
    d.qx[i]=d.qy[i]=d.qz[i]=d.power[i]=0;d.qw[i]=1;
    d.aileron[i]=d.elevator[i]=d.rudder[i]=d.load[i]=0;
    d.x[i]=lanes[i].x+(f.field?.x ?? 0);
    d.y[i]=d.z[i]=d.speed[i]=d.rpm[i]=d.rotor[i]=d.wheel[i]=0;
    d.yaw[i]=d.pitch[i]=d.roll[i]=f.vy[i]=f.gate[i]=f.complete[i]=0;
    if(f.field)d.z[i]=f.field.z;
    if(i===PLANE && f.airStart)launchPlane(f);
    snapshot(f.previous,d,i);
    project(f,i);
  }
}

export function nearestAircraft(f,w) {
  if(f.transfer.index>=0 || f.pilot>=0 || f.dead || f.bailed || w.action || w.y || w.groundY || w.slide || w.jumpTime<JUMP_LAND || w.vaultTime<VAULT_END)return -1;
  let near=-1,best=2.7**2;
  const d=f.current;
  for(let i=0;i<aircraft.length;i++) {
    if(f.wrecks[i].active || d.y[i]>0 || (i===PLANE && !f.plane.grounded))continue;
    const dx=w.x-d.x[i],dz=w.z-d.z[i],c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
    const a=aircraft[i],side=Math.abs(c*dx-s*dz);
    const gap=(side-a.doorX)**2+(s*dx+c*dz-a.doorZ)**2;
    if(side>.48 && gap<best) { best=gap;near=i; }
  }
  return near;
}
function notify(f,message) {
  f.notice=message;f.noticeTime=2;
}
export function canBail(f){
  const i=f.pilot;
  return i>=0 && f.transfer.index<0 && !f.wrecks[i].active &&
    (i===PLANE?!f.plane.grounded:f.current.y[i]>0);
}
export function canExit(f) {
  if(f.transfer.index>=0)return false;
  const i=f.pilot,d=f.current;
  return canBail(f) || (i>=0 && !f.impact && !d.y[i] && Math.abs(d.speed[i])<.25);
}

// Transform the side exit from fuselage space, including bank and inversion.
// The walker inherits airspeed plus a push away from the door. The occupied
// hull stays masked while the empty aircraft carries on under its own momentum.
function bail(f,w){
  const d=f.current,i=f.pilot,a=aircraft[i];
  const x=d.qx[i],y=d.qy[i],z=d.qz[i],q=d.qw[i];
  const rx=1-2*(y*y+z*z),ry=2*(x*y+q*z),rz=2*(x*z-q*y);
  const bx=2*(x*z+q*y),by=2*(y*z-q*x),bz=1-2*(x*x+y*y);
  for(let attempt=0;attempt<2;attempt++){
    const side=f.side*(attempt?-1:1);
    const wx=d.x[i]+side*a.doorX*rx+a.doorZ*bx;
    const wz=d.z[i]+side*a.doorX*rz+a.doorZ*bz;
    const feet=d.y[i]+pivotHeight+side*a.doorX*ry+a.doorZ*by-1.14;
    if(feet<=0 || !roomToStand(wx,wz,f.contacts,feet))continue;
    f.pilot=-1;f.bailed=true;f.noticeTime=0;
    Object.assign(f.parachute,packedChute);
    w.x=wx;w.z=wz;w.groundY=0;w.y=w.jumpOriginY=feet;
    w.vx=d.speed[i]*d.fx[i]+side*rx*5;
    w.vz=d.speed[i]*d.fz[i]+side*rz*5;
    w.verticalVelocity=f.vy[i]+side*ry*5+.8;
    w.fall=Math.max(0,-w.verticalVelocity);
    w.speed=Math.hypot(w.vx,w.vz);w.yaw=Math.atan2(w.vx,w.vz);
    w.jumpTime=JUMP_LOAD+JUMP_FLIGHT/2;w.airSpeed=-1;
    return true;
  }
  notify(f,'Both exits blocked');
  return false;
}

// One edge toggles the canopy. Inflation controls effective area, so the
// pilot sheds speed over time and can cut and redeploy on the same descent.
export function stepBailout(f,w,toggle=false,turn=0,glide=0){
  if(f.dead){
    stepImpact(f.fatal);
    const hit=f.fatal.current;
    hit.fall=Math.min(SETTLED,hit.fall+STEP);
    return;
  }
  if(!f.bailed)return;
  const chute=f.parachute;
  chute.previousFill=chute.fill;chute.previousBank=chute.bank;
  if(toggle)chute.open=!chute.open;
  chute.fill=approach(chute.fill,chute.open?1:0, chute.open?1.9:4);
  const area=smooth(0,1,chute.fill);
  turn=clamp(turn,-1,1);glide=clamp(glide,-1,1);
  chute.bank+=(turn*area-chute.bank)*(1-Math.exp(-5*STEP));
  const yaw=w.yaw-chute.bank*1.42*area*STEP;
  const flare=smooth(0,8,w.y);
  const sink=3.65+flare*(1.9+glide*1.9+Math.abs(chute.bank)*.9);
  const speed=2.2+flare*(5.3+glide*4);
  const drag=1/(1+STEP*.062*Math.max(0,w.speed-3)*(1-area));
  const pull=1-Math.exp(-3.8*area*STEP);
  w.vx=w.vx*drag*(1-pull)+Math.sin(yaw)*speed*pull;
  w.vz=w.vz*drag*(1-pull)+Math.cos(yaw)*speed*pull;
  w.speed=Math.hypot(w.vx,w.vz);
  w.verticalVelocity/=1+STEP*Math.abs(w.verticalVelocity)*(.0035+area*w.gravity/(sink*sink));
  const descent=w.gravity*STEP-w.verticalVelocity;

  // Keep the walker's ground sweep and landing animation. A deployment
  // press must never queue a jump, ledge catch or automatic landing roll.
  const ground=f.field?.ground ?? fieldRoofs;
  stepWalker(w,0,0,STEP,'jog',false,yaw,false,f.parts,ground,false,false,false,'strafe');
  if(w.y>0)return;
  f.bailed=false;
  f.dead=!chute.open || descent>10;
  chute.open=false;
  if(f.dead){
    w.speed=w.vx=w.vz=w.impact=w.impactTime=w.impactDuration=0;
    w.jumpTime=JUMP_END;
    beginFall(f.fatal.current,w,f.parts,ground);
    f.fatal.current.fall=STEP;
  }else notify(f,'Landed safely');
}

// Check the landing and the path from the sill. During an exit the
// occupied hull is masked, so explicitly exclude only this airframe.
function clearDoor(f,i,side) {
  const d=f.current,a=aircraft[i],c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
  const x=d.x[i]+c*side*a.doorX+s*a.doorZ,z=d.z[i]+c*a.doorZ-s*side*a.doorX;
  for(let j=0;j<f.contacts.length;j++){
    if(j>=f.first[i] && j<f.first[i+1])continue;
    const p=f.contacts[j];
    if(p.y>=2.2 || p.y+p.h<=0 || !p.w)continue;
    if(partHit(p,x,p.y,z,-side*c,0,side*s,.37,0)<=a.doorX-a.entry.x)return false;
  }
  return true;
}

function finishTransfer(f,w){
  const t=f.transfer,i=t.index;
  f.side=t.side;
  if(t.exiting){
    f.pilot=-1;
    w.x=t.x;w.z=t.z;w.yaw=f.current.yaw[i]-t.side*Math.PI/2;
  }else{
    f.pilot=i;f.impact=f.bailed=false;
  }
  Object.assign(t,idleTransfer);
  project(f,i);
}

// The walking controller requests the timed interaction. Direct simulation
// setups can still seat a pilot immediately with the same clearance checks.
export function useAircraft(f,w,animated=false) {
  const d=f.current,t=f.transfer;
  if(t.index>=0)return false;
  if(canBail(f))return bail(f,w);
  const exiting=f.pilot>=0,i=exiting?f.pilot:nearestAircraft(f,w);
  if(i<0)return false;
  if(exiting && !canExit(f)){notify(f,'Land and stop before exiting');return false;}
  const a=aircraft[i],c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
  let side=exiting?f.side:Math.sign((w.x-d.x[i])*c-(w.z-d.z[i])*s);
  if(!clearDoor(f,i,side)){
    if(!exiting || !clearDoor(f,i,-side)){
      notify(f,exiting?'Both exits blocked':'Cockpit access blocked');return false;
    }
    side=-side;
  }
  t.index=i;t.side=side;t.exiting=exiting;
  t.x=d.x[i]+c*side*a.doorX+s*a.doorZ;
  t.z=d.z[i]+c*a.doorZ-s*side*a.doorX;
  t.approach=exiting?0:150;
  t.previous=t.tick=exiting?a.entry.ticks:0;
  f.noticeTime=0;
  if(exiting){
    d.speed[i]=0;
    if(i===PLANE)f.plane.throttle=d.power[i]=0;
  }
  if(!animated)finishTransfer(f,w);
  return true;
}

// Approach with the ordinary walking sweep. Once aligned, one reversible
// clock owns the door, step, seat and control handoff on both sides.
export function stepAircraftTransfer(f,w,surfaces) {
  const t=f.transfer,i=t.index;
  if(i<0)return;
  if(t.approach){
    const dx=t.x-w.x,dz=t.z-w.z,r=Math.hypot(dx,dz),scale=1/Math.max(r,.36);
    const face=f.current.yaw[i]-t.side*Math.PI/2;
    stepWalker(w,dx*scale,dz*scale,STEP,'jog',false,r<.55?face:Math.atan2(dx,dz),false,f.parts,surfaces);
    if(r<.065 && Math.cos(w.yaw-face)>.985 && clearDoor(f,i,t.side)){
      w.x=t.x;w.z=t.z;w.yaw=face;
      w.vx=w.vz=w.speed=0;
      t.approach=0;
      project(f,i);
    }else if(!--t.approach){
      Object.assign(t,idleTransfer);
      notify(f,'Move closer to the cockpit');
    }
    return;
  }
  t.previous=t.tick;
  // An arriving car may close the selected exit after the door opened.
  if(t.exiting && !clearDoor(f,i,t.side)){
    t.exiting=false;
    notify(f,'Exit blocked');
  }
  t.tick+=t.exiting?-1:1;
  if(t.tick<=0 || t.tick>=aircraft[i].entry.ticks)finishTransfer(f,w);
}

// Separating axes of the two footprints. Project the pitched and banked
// local box onto the aircraft's yaw frame before testing parked solids.
function contact(f,i) {
  const d=f.current,c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
  const cp=Math.cos(d.pitch[i]),sp=Math.sin(d.pitch[i]),cr=Math.cos(d.roll[i]),sr=Math.sin(d.roll[i]);
  const n=f.grid ? queryGrid(f.grid,d.x[i],d.z[i],9) : f.contacts.length;
  for(const b of aircraft[i].hull) {
    const pivot=pivotHeight;
    const y=b.y+b.h/2-pivot,up=sr*b.x+cr*y,along=sp*up+cp*b.z,across=cr*b.x-sr*y;
    const cx=d.x[i]+c*across+s*along,cz=d.z[i]+c*along-s*across,cy=d.y[i]+pivot+cp*up-sp*b.z;
    const hw=(Math.abs(cr)*b.w+Math.abs(sr)*b.h)/2,hy=(Math.abs(sr)*b.w+Math.abs(cr)*b.h)/2;
    const hd=Math.abs(sp)*hy+cp*b.d/2,hh=cp*hy+Math.abs(sp)*b.d/2;
    for(let j=0;j<n;j++) {
      const p=f.contacts[f.grid?f.grid.nearby[j]:j];
      if(!p.w || cy-hh>=p.y+p.h || cy+hh<=p.y)continue;
      const dx=cx-p.x,dz=cz-p.z;
      const u=p.orientation?.c??1,v=p.orientation?.s??0;
      const cos=Math.abs(c*u+s*v),sin=Math.abs(s*u-c*v);
      if(Math.abs(c*dx-s*dz)<hw+(cos*p.w+sin*p.d)/2 &&
         Math.abs(s*dx+c*dz)<hd+(sin*p.w+cos*p.d)/2 &&
         Math.abs(u*dx-v*dz)<p.w/2+cos*hw+sin*hd &&
         Math.abs(v*dx+u*dz)<p.d/2+sin*hw+cos*hd)return true;
    }
  }
  return false;
}

function course(f,i) {
  const lane=lanes[i],d=f.current,p=f.previous,g=lane.gates[f.gate[i]];
  if(g && p.z[i]>g[0] && d.z[i]<=g[0]) {
    const t=(p.z[i]-g[0])/(p.z[i]-d.z[i]);
    const dx=p.x[i]+(d.x[i]-p.x[i])*t-lane.x;
    const dy=p.y[i]+(d.y[i]-p.y[i])*t+1.4-g[1];
    if(d.y[i]>0 && dx*dx+dy*dy<lane.radius**2)f.gate[i]++;
    else notify(f,'Missed ring · Circle back or reset');
  }
  if(!g && !d.y[i] && Math.abs(d.speed[i])<.25) {
    const atTarget=i===PLANE ?
      Math.abs(d.x[i])<runway.width/2 && d.z[i]<lane.gates[lane.gates.length-1][0] && d.z[i]>runway.back :
      (d.x[i]-padX)**2+(d.z[i]-padZ)**2<padRadius**2;
    if(atTarget)f.complete[i]=1;
  }
}

function approach(value,target,rate) {
  return value+clamp(target-value,-rate*STEP,rate*STEP);
}

// A wreck belongs to its own airframe. Crashing an abandoned aircraft
// cannot steal the controls from the pilot of the other one.
function crash(f,i){
  breakAircraft(f,i);
  const d=f.current;
  snapshot(d,f.previous,i);
  f.vy[i]=d.speed[i]=0;
  if(i===PLANE){
    f.plane.throttle=d.power[i]=f.plane.load=d.load[i]=0;
    f.plane.stall=false;
  }
  if(f.pilot===i)f.impact=true;
}

export function stepFlight(f,forward,turn,lift,lateral=0,toggleAssist=false) {
  const d=f.current,i=f.transfer.index>=0?-1:f.pilot;
  if(!f.bailed){
    const chute=f.parachute;
    chute.previousFill=chute.fill;chute.previousBank=chute.bank;
    chute.fill=approach(chute.fill,0,4);
    chute.bank=approach(chute.bank,0,5);
  }
  f.noticeTime=Math.max(0,f.noticeTime-STEP);
  for(let j=0;j<aircraft.length;j++) {
    snapshot(f.previous,d,j);
    const rpm=j!==i || f.impact?0:j===HELI?1:.22+.78*f.plane.throttle;
    d.rpm[j]=approach(d.rpm[j],rpm,j===HELI?.84:1.8);
    d.rotor[j]+=STEP*d.rpm[j]*(j===HELI?24:88);
    stepWreck(f.wrecks[j],f.parts,STEP);
  }
  forward=clamp(forward,-1,1);turn=clamp(turn,-1,1);
  lift=clamp(lift,-1,1);lateral=clamp(lateral,-1,1);
  if(!f.wreck.active && (i===PLANE || !f.plane.grounded)){
    const hit=i===PLANE?stepPlane(f,forward,turn,lift,lateral,STEP):stepPlane(f,-1,0,-.5,0,STEP);
    if(hit || contact(f,PLANE))crash(f,PLANE);
    else if(i===PLANE && !f.airStart && !f.field)course(f,i);
  }
  if(!f.wrecks[HELI].active && (i===HELI || d.y[HELI]>0)){
    if(i===HELI && toggleAssist)f.hoverAssist=!f.hoverAssist;
    const hit=stepHelicopter(f,forward,turn,lift,lateral,STEP);
    if(hit || contact(f,HELI))crash(f,HELI);
    else if(i===HELI && !f.field)course(f,i);
  }
}

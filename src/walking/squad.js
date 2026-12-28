import { equipmentInput, clearEquipmentInput } from './equipmentData.js';
import { insidePart } from './course.js';
import { createBlockRoutes,requestPassage } from './blockRoutes.js';
import {createWalker,stepWalker,STEP} from './controller.js';
import {createEquipment,focusHeight,needsHands,resetEquipment,stepEquipment,
  shotDamage,weapons,SHOTGUN} from './equipment.js';
import {createCover,moveInCover,coverGap} from './cover.js';
import {clearImpact,createImpact,stepImpact,strike} from './reaction.js';
import {canSee,finish,open,separate,yardSpace} from './rival.js';
import {barriers,createRoutePlanner,patrolX as yardPatrolX,patrolZ as yardPatrolZ,yardX} from './rivalYard.js';
import {groundAt} from './ground.js';
import {UP} from './traversal.js';
import {VAULT_END} from './vault.js';
import { squadRoles, initialSquad, squadColumns, PATROL, SIGNAL, ADVANCE, FLANK, SEARCH,
  ENGAGE, COVER, PEEK, RELOAD, DOWN } from './squadData.js';
export { squadRoles } from './squadData.js';

const count=squadRoles.length;
export function createSquad(player,kit,block,roam=false,arena){
  const space=block??arena??yardSpace;
  const patrolX=block?[0,4.35,-.5,0,-4.45,0]:arena?.patrolX??yardPatrolX;
  const patrolZ=block?[-9,-10,-16,-27,-19,-22]:arena?.patrolZ??yardPatrolZ;
  const actors=squadRoles.map((r,i)=>Object.assign(createWalker(0),
    block?{x:[0,4.35,0][i],z:[-10.4,-17.6,-27][i],forwardMantle:1}:{x:yardX+(arena?.spawns[i][0]??r.x),z:arena?.spawns[i][1]??r.z}));
  const obstacles=block?[...block.cover,...block.solids.filter(p=>p.kind==='wall' && p.y<.4)]:arena?.obstacles.filter(p=>!p.y)??barriers;
  const coverDecks=block?[]:space.surfaces;
  const start=actors.map(w=>({...w})),previous=actors.map(w=>({...w}));
  const roster={actors,health:new Uint8Array(count),damage:new Uint16Array(count)};
  kit.enemies=roster;
  if(!arena || arena.cover){
    kit.cover=createCover(obstacles,coverDecks,arena?.playerBlocks ?? block?.cover.length);
    if(arena?.cover)kit.cover.sequence=true;
  }
  const guns=squadRoles.map(()=>{
    const k=createEquipment(false,true);
    k.sightOffset=.17;k.opponent=player;k.allies=roster;
    k.cover=createCover(obstacles,coverDecks,block?.cover.length);
    return k;
  });
  const columns=squadColumns();
  const buffers=Object.values(columns);
  const s={...initialSquad,...columns,...roster,start,previous,guns,playerHit:createImpact(),
    impacts:squadRoles.map(()=>createImpact()),inputs:squadRoles.map(()=>equipmentInput()),
    space,block,arena,roam,patrolX,patrolZ,plan:block?createBlockRoutes(block):createRoutePlanner(arena)};
  function reset(){
    Object.assign(s,initialSquad);
    for(const a of buffers)a.fill(0);
    clearImpact(s.playerHit);resetEquipment(kit,true);
    for(let i=0;i<count;i++){
      Object.assign(actors[i],start[i]);Object.assign(previous[i],start[i]);
      clearImpact(s.impacts[i]);clearEquipmentInput(s.inputs[i]);
      const k=guns[i],slot=squadRoles[i].slot;
      resetEquipment(k,true);
      k.selected=k.carry.item=k.previous.item=slot;
      s.health[i]=100;s.side[i]=i===0?1:-1;s.face[i]=-1;
      s.strafe[i]=1.28+i*.3;s.patrol[i]=(i+1)%patrolX.length;
      s.intent[i]=PATROL;
      if(arena?.cover){
        const w=actors[i];
        w.crouch=1;
        moveInCover(k.cover,w,k,space.parts,space.surfaces,Math.PI,0,0,false,true,false,false,false,false);
        s.face[i]=k.cover.active;s.tuck[i]=.35+.71*i;s.intent[i]=COVER;
        Object.assign(previous[i],w);
      }
    }
  }
  reset();
  return Object.assign(s,{reset});
}

const tick=(t)=>Math.max(0,t-STEP);
function remember(s,i,x,y,z,ttl){
  s.lastX[i]=x;s.lastY[i]=y;s.lastZ[i]=z;
  s.memory[i]=ttl;s.scan[i]=0;
}
function sense(s,player,shot,away){
  let witness=-1;
  for(let i=0;i<count;i++){
    if(!s.health[i])continue;
    const w=s.actors[i],seen=!away && canSee(w,player,s.memory[i]>0,s.space);
    s.reaction[i]=tick(s.reaction[i]);
    if(seen){
      if(!s.sees[i])s.reaction[i]=s.memory[i] ? .22 : .63+i*.09;
      remember(s,i,player.x,player.groundY,player.z,6.3);
      if(witness<0)witness=i;
    }else if(shot && Math.hypot(player.x-w.x,player.z-w.z)<22){
      remember(s,i,Math.round(player.x),player.groundY,Math.round(player.z),5);
    }else s.memory[i]=tick(s.memory[i]);
    s.sees[i]=Number(seen);
  }
  // Reports are snapshots. A hidden runner cannot steer the search by
  // walking silently after the last witness has lost sight.
  s.report=tick(s.report);
  if(witness<0){s.still+=STEP;return;}
  const x=s.lastX[witness],z=s.lastZ[witness];
  if(Math.hypot(s.trackX-x,s.trackZ-z)>1.35){s.still=0;s.trackX=x;s.trackZ=z;}
  else s.still+=STEP;
  if(!s.report){
    s.report=.48;
    for(let i=0;i<count;i++)if(s.health[i] && !s.sees[i])
      remember(s,i,x,s.lastY[witness],z,5.5);
  }
}

function release(s,i){
  const k=s.guns[i],c=k.cover;
  if(c.active>=0)k.side=c.originalSide;
  c.reset();s.face[i]=-1;s.reserve[i]=s.peek[i]=s.nav[i]=0;
  k.request=k.blindRequest=k.blindTime=0;
}
function free(s,x,z){
  if(s.block){
    for(const p of s.space.parts)if(p.y<1.88 && insidePart(p,x,z,.43))return false;
    return Math.abs(x)<24 && z<3 && z> -31;
  }
  if(Math.abs(x-yardX)>(s.arena?15.25:11.42) || Math.abs(z)>(s.arena?18:14.66))return false;
  for(const b of s.arena?.obstacles??barriers)if(Math.abs(x-b.x)<b.w/2+.43 && Math.abs(z-b.z)<b.d/2+.43)return false;
  for(const p of s.space.surfaces)if(Math.abs(x-p.x)<p.w/2+.43 && z>p.back-.43 && z<p.front+.43)return false;
  return true;
}
// Score both ends of each real face. Test a hidden torso, a reachable
// shoulder outside the corner and a clear firing line from the peek.
function reserveCover(s,i){
  const w=s.actors[i],faces=s.guns[i].cover.faces;
  const tx=s.lastX[i],tz=s.lastZ[i],ty=s.lastY[i]+1.46;
  let best=10.8;
  s.danger[i]=1.35;
  for(let j=0;j<faces.length;j++){
    const f=faces[j];
    if((tx-f.x)*f.nx+(tz-f.z)*f.nz>-.4)continue;
    let claimed=false;
    for(let a=0;a<count;a++)if(a!==i && s.face[a]>=0 && faces[s.face[a]].block===f.block)claimed=true;
    if(claimed)continue;
    for(let edge=-1;edge<=1;edge+=2){
      const u=edge*(f.half-.52);
      const x=f.x+f.nx*coverGap+f.nz*u,z=f.z+f.nz*coverGap-f.nx*u;
      const px=x+(f.low?0:1.03*edge*f.nz),pz=z-(f.low?0:1.03*edge*f.nx);
      const dist=Math.hypot(w.x-x,w.z-z),range=Math.hypot(tx-px,tz-pz);
      if(dist>10 || range<3.1 || !free(s,x,z) || !free(s,px,pz))continue;
      if(open(x,1.13,z,tx,ty,tz,s.space) || !open(px,1.55,pz,tx,ty,tz,s.space))continue;
      const score=dist+Math.max(0,range-squadRoles[i].reach)*.44+(f.low?0:.44)
        +(open(w.x,.52,w.z,x,.52,z,s.space)?0:1.7);
      if(score>=best)continue;
      best=score;s.face[i]=j;s.goalX[i]=x;s.goalZ[i]=z;
      s.tuck[i]=.56+i*.08;s.reserve[i]=2.1+dist/3.35;s.visits[i]=0;
      s.nav[i]=0;s.danger[i]=5.2;
    }
  }
}
function endFlank(s){
  const i=s.flanker;
  if(i>=0){s.nav[i]=0;s.danger[i]=Math.max(s.danger[i],1.7);}
  s.flanker=-1;s.flankDelay=3.1;s.signal=0;
}
function coordinate(s){
  s.signal=tick(s.signal);s.flankDelay=tick(s.flankDelay);
  if(s.flanker>=0){
    const i=s.flanker,w=s.actors[i];
    s.flankTime=tick(s.flankTime);
    if(!s.health[s.leader])s.signal=0;
    if(!s.health[i] || s.lastY[i]>.65 || !s.flankTime || !s.memory[i] || s.face[i]>=0 ||
      Math.hypot(w.x-s.flankX,w.z-s.flankZ)<.72)endFlank(s);
    return;
  }
  if(s.flankDelay || s.remaining<2 || s.still<.43)return;
  let lead=-1,wing=-1;
  for(let i=0;i<count;i++)if(s.health[i] && s.sees[i] && !needsHands(s.actors[i]) && !s.guns[i].reload){
    lead=i;break;
  }
  // A runner who ducked out of sight can still be flanked at the
  // last confirmed position. Never read the hidden player's transform.
  if(lead<0)for(let i=0;i<count;i++)if(s.health[i] && s.memory[i]>4.8 && !needsHands(s.actors[i])){
    lead=i;break;
  }
  // Flank positions are on the ground. Stay on a captured platform
  // while the target is up there instead of running off the far side.
  if(lead<0 || s.lastY[lead]>.65)return;
  const a=s.actors[lead],tx=s.lastX[lead],tz=s.lastZ[lead];
  const dx=a.x-tx,dz=a.z-tz,len=Math.max(.1,Math.hypot(dx,dz));
  let best=Infinity;
  // Find a cross angle relative to the covering runner, including the
  // side opposite the usual flank if the player is against the fence.
  for(let i=0;i<count;i++){
    if(i===lead || !s.health[i] || s.face[i]>=0 || s.stagger[i] || s.guns[i].reload)continue;
    const w=s.actors[i];
    for(let side=-1;side<=1;side+=2)for(let n=0;n<8;n++){
      const radius=4.45+(n%3)*1.47,depth=n<3?1.85:n<6?.15:-1.85;
      const x=tx+(dz*side*radius+dx*depth)/len,z=tz+(-dx*side*radius+dz*depth)/len;
      const dist=Math.hypot(w.x-x,w.z-z);
      if(dist<3.6 || dist>19 || !free(s,x,z) || !open(x,1.5,z,tx,s.lastY[lead]+1.19,tz,s.space))continue;
      const crossing=(x-tx)*(w.x-tx)<0 && Math.abs(dx)<Math.abs(dz);
      const cost=dist+(i===1?0:3)+(depth<0?1.1:0)+(crossing?4:0);
      if(cost>=best)continue;
      wing=i;best=cost;s.flankX=x;s.flankZ=z;
    }
  }
  if(wing<0){s.flankDelay=.7;return;}
  s.leader=lead;s.flanker=wing;s.flankTime=5.8;
  s.signal=s.guns[lead].cover.active<0 && s.shooter!==lead ? .67 : 0;
  s.nav[wing]=0;
}

// Incoming fire has to pass close on the actual, scenery-clipped path.
function underFire(k,p,w){
  const y=focusHeight(p);
  for(let j=0;j<k.burst;j++){
    const dx=k.endX[j]-p.x,dy=k.endY[j]-y,dz=k.endZ[j]-p.z;
    const t=((w.x-p.x)*dx+(focusHeight(w)-.2-y)*dy+(w.z-p.z)*dz)/Math.max(.01,dx*dx+dy*dy+dz*dz);
    if(t>0 && t<=1 && Math.hypot(p.x+t*dx-w.x,y+t*dy-focusHeight(w)+.2,p.z+t*dz-w.z)<.83)return true;
  }
  return false;
}

function travel(s,i,x,z,y){
  const w=s.actors[i];
  if(s.nav[i]<=0){
    const next=s.plan(w.x,w.z,w.groundY,x,z,y);
    s.routeX[i]=next.x;s.routeZ[i]=next.z;s.nav[i]=.135;
  }
  s.nav[i]-=STEP;
  if(s.block && requestPassage(s.block.doors,w.x,w.z,s.routeX[i],s.routeZ[i])){
    stepWalker(w,0,0,STEP,'walk',false,Math.atan2(s.routeX[i]-w.x,s.routeZ[i]-w.z),false,s.space.parts,s.space.surfaces);
    return;
  }
  let dx=s.routeX[i]-w.x,dz=s.routeZ[i]-w.z;
  const d=Math.max(.01,Math.hypot(dx,dz));
  if(d<.45)s.nav[i]=0;
  dx/=d;dz/=d;
  // A pull-up owns both its approach and its landing strip. Two
  // otherwise clear routes can converge over the same outside corner.
  if(!needsHands(w))for(let j=0;j<count;j++)if(i!==j && s.health[j]){
    const a=s.actors[j];
    if(!a.action && a.vaultTime>=VAULT_END)continue;
    // Before hand contact the wall ascent has no vault endpoint yet.
    const crossing=a.action===UP ? Math.hypot(w.x-a.x,w.z-a.z)<2.6 :
      Math.hypot(w.x+dx*1.35-a.vaultEndX,w.z+dz*1.35-a.vaultEndZ)<1.6;
    if(crossing ||
      Math.hypot(w.x+dx*.85-a.x,w.z+dz*.85-a.z)<1.04){
      stepWalker(w,0,0,STEP,'walk',false,Math.atan2(dx,dz),false,s.space.parts,s.space.surfaces);
      s.nav[i]=0;
      return;
    }
  }
  // Give way before contact. Do not steer an already committed vault.
  if(!needsHands(w))for(let j=0;j<count;j++)if(i!==j && s.health[j]){
    const a=s.actors[j],rx=a.x-w.x,rz=a.z-w.z;
    const gap=Math.hypot(rx,rz);
    if(gap>1.22 || Math.abs(w.groundY-a.groundY)>.75 || dx*rx+dz*rz<0)continue;
    const away=(1.22-gap)*1.1*(rx*dz-rz*dx>=0?-1:1);
    const nx=dx+away*dz,nz=dz-away*dx;
    if(open(w.x,.45,w.z,w.x+.53*nx,.45,w.z+.53*nz,s.space)){dx=nx;dz=nz;}
  }
  const pace=d<1.5?'jog':s.intent[i]===PATROL?'walk':Math.hypot(w.x-x,w.z-z)<1.65?'jog':'run';
  // A runner yielding at the foot of a wall has lost the speed that
  // normally starts a run-up. Press jump into the face from rest.
  const standing=y>w.groundY+.65 && !needsHands(w) && !w.y && w.speed<.25 &&
    groundAt(w.x+.56*dx,w.z+.56*dz,s.space.surfaces)>w.groundY+.65;
  const jump=!s.block && (standing || !!(w.vaultReady || w.climbReady || w.stepVaultReady));
  stepWalker(w,dx,dz,STEP,pace,jump,w.yaw,false,s.space.parts,s.space.surfaces,!s.block && !!w.stepVaultReady,false,true,'adventure');
}

function useCover(s,i,dist){
  const k=s.guns[i],c=k.cover,w=s.actors[i],f=c.faces[s.face[i]];
  const attached=c.active>=0;
  s.reserve[i]=tick(s.reserve[i]);
  if(!s.memory[i] || !s.reserve[i] || (dist<2.45 && s.sees[i]) || s.lastY[i]>w.groundY+.6){
    release(s,i);return false;
  }
  const gap=Math.hypot(w.x-s.goalX[i],w.z-s.goalZ[i]);
  s.intent[i]=COVER;
  if(!attached && (gap>.57 || needsHands(w) || w.groundY>0)){
    travel(s,i,s.goalX[i],s.goalZ[i],0);return true;
  }
  if(attached && !c.approach){
    const ammo=k.ammo[k.selected],capacity=weapons[k.selected-1].capacity;
    if(!s.peek[i] && gap<.46){
      if(!k.reload && ammo<capacity && (ammo<=capacity*.55 || s.visits[i]>0))
        s.inputs[i].reload=true;
      if(k.reload || s.inputs[i].reload)s.intent[i]=RELOAD;
      else s.tuck[i]=tick(s.tuck[i]);
      if(!s.tuck[i] && s.intent[i]!==RELOAD && s.rest[i]<.35){
        if(s.visits[i]>=2){release(s,i);return false;}
        s.peek[i]=3.4;s.reserve[i]=5.4;
      }
    }
    if(s.peek[i]){
      s.peek[i]=tick(s.peek[i]);
      if(!s.peek[i] || (c.ready && !s.sees[i] && s.peek[i]<2.31)){
        release(s,i);return false;
      }
      s.intent[i]=PEEK;
    }
  }
  const aim=!!s.peek[i];
  const yaw=aim ? Math.atan2(w.x-s.lastX[i],w.z-s.lastZ[i]) : Math.atan2(f.nx,f.nz);
  const moving=moveInCover(c,w,k,s.space.parts,s.space.surfaces,yaw,0,0,aim,!attached,false,false,false,false);
  if(!moving || c.active!==s.face[i])release(s,i);
  return moving;
}

// Market defenders use the same crouch, sight line and weapon clearance as
// the player. A missed sighting ends the peek, never the reservation.
function defend(s,i){
  const w=s.actors[i],k=s.guns[i],c=k.cover;
  const reload=!s.peek[i] && k.ammo[k.selected]<squadRoles[i].burst;
  s.inputs[i].reload=reload && !k.reload;
  if(!reload && !k.reload && !s.rest[i] && !s.stagger[i]){
    s.tuck[i]=tick(s.tuck[i]);
    if(!s.tuck[i] && !s.peek[i])s.peek[i]=2.45+.21*i;
  }
  if(s.peek[i] && s.shooter!==i){
    s.peek[i]=tick(s.peek[i]);
    if(!s.peek[i])s.tuck[i]=1.2+.14*i;
  }
  const aim=!!s.peek[i];
  s.intent[i]=aim?PEEK:reload || k.reload?RELOAD:COVER;
  const yaw=aim && s.memory[i] ? Math.atan2(w.x-s.lastX[i],w.z-s.lastZ[i]) : Math.PI;
  moveInCover(c,w,k,s.space.parts,s.space.surfaces,yaw,0,0,aim,c.active<0,false,false,false,false);
}

function move(s,i,nearMiss){
  const {patrolX,patrolZ}=s;
  const w=s.actors[i],k=s.guns[i],role=squadRoles[i];
  const dx=s.lastX[i]-w.x,dz=s.lastZ[i]-w.z,dist=Math.hypot(dx,dz);
  const yaw=Math.atan2(dx,dz);
  const elevated=s.lastY[i]>w.groundY+.65;
  const low=k.ammo[k.selected]<=role.burst;
  s.danger[i]=tick(s.danger[i]);s.commit[i]=tick(s.commit[i]);
  if(nearMiss){
    if(i===s.leader)s.signal=0;
    if(s.peek[i]){s.peek[i]=0;s.tuck[i]=.85;s.reserve[i]=4.5;}
  }
  if(s.arena?.cover)return defend(s,i);
  if(k.busy && !needsHands(w))s.commit[i]=.38;
  if(s.face[i]===-1 && !elevated && s.memory[i] && !s.danger[i] && dist>3.8 &&
     w.groundY<.1 && !needsHands(w) && (nearMiss || low || (s.block && i===0 && s.sees[i]) || (i===0 && s.time>2 && s.rest[i]>1.25))){
    reserveCover(s,i);
    if(s.face[i]>=0 && i===s.flanker)endFlank(s);
  }
  if(s.face[i]>=0 && useCover(s,i,dist))return;
  if(!s.memory[i]){
    s.intent[i]=PATROL;
    if(Math.hypot(w.x-patrolX[s.patrol[i]],w.z-patrolZ[s.patrol[i]])<.64){
      s.patrol[i]=(s.patrol[i]+1)%patrolX.length;s.nav[i]=0;
    }
    travel(s,i,patrolX[s.patrol[i]],patrolZ[s.patrol[i]],0);
  }else if((s.signal && i===s.leader) || (s.reaction[i] && s.sees[i])){
    s.intent[i]=s.signal && i===s.leader?SIGNAL:ADVANCE;
    stepWalker(w,0,0,STEP,'jog',false,yaw,false,s.space.parts,s.space.surfaces);
  }else if(i===s.flanker && !elevated && dist>2.5){
    s.intent[i]=FLANK;
    travel(s,i,s.flankX,s.flankZ,0);
  }else if(!s.sees[i] && !elevated && dist<.74 && !needsHands(w)){
    s.intent[i]=SEARCH;s.scan[i]+=STEP;
    stepWalker(w,0,0,STEP,'walk',false,w.yaw+STEP*(s.scan[i]<1.2?2.5:-2.35),false,s.space.parts,s.space.surfaces);
  }else if(!s.sees[i] || elevated || dist>role.reach+(s.intent[i]===ENGAGE?.85:0) || needsHands(w) || (s.commit[i] && dist>2)){
    s.intent[i]=s.sees[i]?ADVANCE:SEARCH;
    travel(s,i,s.lastX[i],s.lastZ[i],s.lastY[i]);
  }else{
    s.intent[i]=k.reload?RELOAD:ENGAGE;s.nav[i]=0;
    s.strafe[i]-=STEP;
    if(s.strafe[i]<=0){s.side[i]*=-1;s.strafe[i]=1.12+.34*((k.shots+i)%4);}
    const across=s.shooter===i || s.strafe[i]<.31 ? 0 : s.side[i]*.68;
    const along=dist<(i===0?7:3.35)?-.55:dist>role.reach*.87?.27:0;
    let x=Math.cos(yaw)*across+Math.sin(yaw)*along,z=Math.cos(yaw)*along-Math.sin(yaw)*across;
    if(groundAt(w.x+x,w.z+z,s.space.surfaces,false,-.13)<w.groundY-.2 ||
      !open(w.x,w.groundY+.44,w.z,w.x+x,w.groundY+.44,w.z+z,s.space)){
      x=z=0;s.strafe[i]=Math.min(s.strafe[i],.31);
    }
    stepWalker(w,x,z,STEP,'jog',false,yaw,false,s.space.parts,s.space.surfaces);
  }
}

function ready(s,i,player){
  const k=s.guns[i],w=s.actors[i];
  if(!s.health[i] || !s.sees[i] || s.reaction[i] || s.stagger[i] || s.rest[i] ||
    !(s.intent[i]===ENGAGE || (s.intent[i]===PEEK && k.cover.ready)) ||
    k.reload || !k.ammo[k.selected] || k.busy || needsHands(w) || !canSee(w,player,true,s.space))return false;
  // Avoid starting a burst through a teammate. The actual trace also
  // checks bodies for anyone crossing *during* a burst.
  const dx=player.x-w.x,dz=player.z-w.z,d2=Math.max(.01,dx*dx+dz*dz);
  for(let j=0;j<count;j++)if(s.health[j] && j!==i){
    const a=s.actors[j],rx=a.x-w.x,rz=a.z-w.z,t=(rx*dx+rz*dz)/d2;
    if(t>0 && t<1 && Math.abs(w.groundY+t*(player.groundY-w.groundY)-a.groundY)<1.2 &&
      Math.hypot(rx-dx*t,rz-dz*t)<.59)return false;
  }
  return true;
}
function lowerWeapon(s,i){
  s.warning[i]=0;s.lastShooter=i;s.shooter=-1;s.pause=.34;
  if(s.peek[i]){
    s.peek[i]=0;s.tuck[i]=.68;s.reserve[i]=4.9;s.visits[i]++;
  }
}
// One telegraphed burst at a time. The other two have time to advance,
// duck or change lanes while the shooter is covering them.
function assignFire(s,player){
  s.pause=tick(s.pause);
  if(s.shooter>=0 && !ready(s,s.shooter,player))lowerWeapon(s,s.shooter);
  if(s.shooter<0 && !s.pause){
    for(let j=1;j<=count;j++){
      const i=(s.lastShooter+j)%count;
      if(!ready(s,i,player))continue;
      s.shooter=i;s.windup=.55;s.burst=squadRoles[i].burst;break;
    }
  }
}

function shoot(s,i,player){
  const w=s.actors[i],k=s.guns[i],input=s.inputs[i],role=squadRoles[i];
  const takingAim=s.shooter===i;
  input.focus=s.intent[i]===PEEK || (s.intent[i]===ENGAGE && !s.stagger[i]);
  input.fire=false;input.yaw=w.yaw-Math.PI;input.pitch=0;k.request=0;
  if(input.focus && s.sees[i]){
    const x=player.x-w.x-player.vx*.135,z=player.z-w.z-player.vz*.135;
    const y=focusHeight(w),ty=focusHeight(player),r=Math.max(.68,Math.hypot(x,z));
    const err=Math.sin(k.shots*2.39+i*1.65+.91)*(.038+.009*player.speed);
    input.yaw=Math.atan2(-x,-z)+Math.asin(k.sightOffset*k.carry.side/r)+err;
    const lower=open(w.x,y,w.z,player.x,ty-.24,player.z,s.space)?.24:0;
    input.pitch=Math.atan2(y-ty+lower,r);
  }
  if(takingAim){
    s.windup=tick(s.windup);s.warning[i]=1-s.windup/.55;
    input.fire=!s.windup && k.carry.focus===1 && k.cooldown<1e-6;
  }
  const before=k.shots;
  stepEquipment(k,w,input,STEP,s.space.parts,s.space.surfaces);
  const calling=s.intent[i]===SIGNAL && !s.stagger[i] && !k.busy;
  k.carry.signal=Math.max(0,Math.min(1,k.carry.signal+(calling?5:-6)*STEP));
  if(before===k.shots)return;
  s.shots++;s.fired[i]=1;
  if(k.damage){
    const hit=role.slot===SHOTGUN ? Math.min(18,k.damage/shotDamage[SHOTGUN]*role.hit) : role.hit;
    const amount=Math.ceil(hit*(s.arena?.damageScale ?? 1));
    strike(s.playerHit,player,w,amount,s.shots);
    s.hp=Math.max(0,s.hp-amount);s.hurt=.32;
  }
  if(--s.burst===0 || !k.ammo[k.selected]){
    s.rest[i]=role.rest;lowerWeapon(s,i);
  }
}

export function stepSquad(s,player,kit,begin,away=false){
  s.fired.fill(0);
  if(!s.live && !begin)return;
  stepImpact(s.playerHit);s.hurt=tick(s.hurt);
  for(let i=0;i<count;i++){
    Object.assign(s.previous[i],s.actors[i]);stepImpact(s.impacts[i]);
    if(s.result || !s.health[i]){
      s.warning[i]=0;
      finish(s.actors[i],s.guns[i],s.impacts[i],!s.health[i],s.space);
    }
  }
  if(s.result){if(!away)finish(player,kit,s.playerHit,s.result<0,s.space);return;}
  s.live=true;s.time+=STEP;
  const shot=s.playerShots!==kit.shots;s.playerShots=kit.shots;
  for(let i=0;i<count;i++){
    if(!s.health[i])continue;
    s.rest[i]=tick(s.rest[i]);s.stagger[i]=tick(s.stagger[i]);
    const hit=s.damage[i];
    if(hit){
      strike(s.impacts[i],s.actors[i],player,hit,kit.shots);
      s.health[i]=Math.max(0,s.health[i]-hit);s.stagger[i]=.17;
      if(!s.health[i]){
        s.remaining--;s.intent[i]=DOWN;s.warning[i]=0;
        release(s,i);continue;
      }
    }
  }
  if(s.block && !s.roam && s.hp && Math.abs(player.x)<s.block.market.opening/2){
    const [front,back,divider]=s.block.market.entrances;
    if(player.z<front.z && player.z>front.z-1)s.entered=true;
    if(s.entered && player.z<divider.z && player.z>divider.z-1)s.stockroom=true;
    if(s.stockroom && player.z<back.z-.65 && player.z>back.z-1.1)s.escaped=true;
  }
  if(s.arena?.exitZ!==undefined && player.z<s.arena.exitZ && s.hp)s.escaped=true;
  if(!s.remaining || s.escaped){s.result=1;return;}
  sense(s,player,shot,away);
  if(!s.arena?.cover)coordinate(s);
  for(let i=0;i<count;i++)if(s.health[i]){
    s.inputs[i].reload=false;
    move(s,i,!!s.damage[i] || (shot && underFire(kit,player,s.actors[i])));
  }
  // Resolving one pair on a crowded landing can push a third body
  // back into its neighbour. Relax the contact chain in both directions.
  for(let pass=0;pass<3;pass++)for(let i=0;i<count;i++)if(s.health[i]){
    const w=s.actors[i];
    if(!away){separate(w,player,s.space);separate(player,w,s.space);}
    for(let j=0;j<i;j++)if(s.health[j]){
      if(pass%2){separate(s.actors[j],w,s.space);separate(w,s.actors[j],s.space);}
      else {separate(w,s.actors[j],s.space);separate(s.actors[j],w,s.space);}
    }
  }
  assignFire(s,player);
  for(let i=0;i<count;i++)if(s.health[i])shoot(s,i,player);
  if(!s.hp)s.result=-1;
}

import { equipmentInput, clearEquipmentInput } from './equipmentData.js';
import { createWalker, stepWalker, STEP } from './controller.js';
import { allowedTravel, RADIUS, STANDING_HEIGHT } from './course.js';
import { groundAt, sweepGround } from './ground.js';
import { HANG } from './traversal.js';
import { beginFall,clearImpact,createImpact,stepImpact,strike,SETTLED } from './reaction.js';
import { VAULT_END } from './vault.js';
import { advanceWeaponClock, createEquipment, focusHeight, needsHands, obstruction, resetEquipment, stepEquipment } from './equipment.js';
import { createCover } from './cover.js';
import { barriers, createRoutePlanner, duelDecks, duelParts, patrolX, patrolZ, yardX } from './rivalYard.js';

export const yardSpace={parts:duelParts,surfaces:duelDecks};

export function createDuel(player,kit) {
  const rival=createWalker(0);
  rival.x=patrolX[0];rival.z=patrolZ[0];
  const start={...rival},previous={...rival};
  const gun=createEquipment(false,true),input=equipmentInput(),plan=createRoutePlanner();
  gun.opponent=player;kit.opponent=rival;
  kit.cover=createCover(barriers,duelDecks);
  // Without a chase camera the sight line starts at the held pistol.
  gun.sightOffset=.21;
  const initial={
    live:false,result:0,time:0,hp:100,enemyHP:100,hurt:0,stagger:0,
    intent:'Patrol', sees:false, memory:0, heard:0, lastX:0,lastZ:0,lastY:0,
    patrol:1,scan:0,watch:0,reaction:0, shotIn:1.35,burst:0, side:1,strafe:1.4,
    cover:0,coverX:0,coverZ:0,reconsider:0,nav:0,aimX:0,aimZ:0,aimY:0,
    routeX:0,routeZ:0,shots:0,playerShots:0,warning:0
  };
  const duel={rival,previous,gun,input,plan,playerHit:createImpact(),rivalHit:createImpact(),...initial};
  function reset() {
    Object.assign(rival,start);Object.assign(previous,start);
    Object.assign(duel,initial);clearEquipmentInput(input);
    clearImpact(duel.playerHit);clearImpact(duel.rivalHit);
    resetEquipment(gun,true);resetEquipment(kit,true);
  }
  return Object.assign(duel,{reset});
}

export function open(x,y,z,tx,ty,tz,space=yardSpace) {
  return obstruction(x,y,z,tx-x,ty-y,tz-z,1,space.parts,space.surfaces)>=.9999;
}
export function canSee(w,other,alert,space=yardSpace) {
  const dx=other.x-w.x,dz=other.z-w.z,d=Math.hypot(dx,dz);
  if(d>(alert?27:18) || (d>2 && dx*Math.sin(w.yaw)+dz*Math.cos(w.yaw)<d*(alert?-.35:.34)))return false;
  const eye=focusHeight(w)+.09,top=focusHeight(other);
  return open(w.x,eye,w.z,other.x,top,other.z,space) || open(w.x,eye,w.z,other.x,top-.45,other.z,space);
}

// A spot beyond the far edge must actually block the player's view at
// crouch height. Reject paths that would run directly toward the threat.
function seekCover(d,player) {
  const w=d.rival;
  let best=9;
  d.reconsider=2.6;
  if(w.groundY>.1 || needsHands(w))return;
  for(const s of duelDecks){
    const cx=s.x,cz=(s.front+s.back)/2;
    const dx=cx-player.x,dz=cz-player.z;
    const side=Math.abs(dx)/s.w>Math.abs(dz)/(s.front-s.back);
    const x=cx+(side?Math.sign(dx)*(s.w/2+1.07):0);
    const z=cz+(side?0:Math.sign(dz)*((s.front-s.back)/2+1.07));
    const cost=Math.hypot(w.x-x,w.z-z);
    if(cost>best || Math.abs(z)>14.2 || Math.abs(x-yardX)>11.1 ||
      Math.hypot(player.x-x,player.z-z)<4 || open(player.x,focusHeight(player),player.z,x,1.13,z))continue;
    d.coverX=x; d.coverZ=z;best=cost;
    d.cover=1.35+cost/3.9;
    d.reconsider=6.2;d.nav=0;
  }
}

// Keep the two bodies apart without displacing a hand contact or
// pushing either capsule through a wall. The player has right of way.
export function separate(w,other,space=yardSpace) {
  const {parts:duelParts,surfaces:duelDecks}=space;
  if(w.action || w.vaultTime<VAULT_END || Math.abs(w.groundY+w.y-other.groundY-other.y)>1.3)return;
  const dx=w.x-other.x,dz=w.z-other.z,dist=Math.hypot(dx,dz);
  if(dist>=.76)return;
  const reach=w.groundY+w.y+.21,head=w.groundY+w.y+STANDING_HEIGHT;
  const x=w.x+(dist?dx/dist:1)*(.76-dist),z=w.z+(dist?dz/dist:0)*(.76-dist);
  w.x=sweepGround(w.x,allowedTravel(w.x,x,w.z,head,true,duelParts),w.z,true,reach,RADIUS,duelDecks);
  w.z=sweepGround(w.z,allowedTravel(w.z,z,w.x,head,false,duelParts),w.x,false,reach,RADIUS,duelDecks);
}

function perceive(d,player,kit) {
  const w=d.rival;
  const sight=canSee(w,player,d.memory>0);
  const noise=kit.shots!==d.playerShots && Math.hypot(player.x-w.x,player.z-w.z)<22;
  d.playerShots=kit.shots;
  // On losing a nearby runner, hold the last visible angle before
  // rounding the corner. A fresh sound or sighting interrupts the wait.
  if(sight || noise || d.cover || !d.memory)d.watch=0;
  else if(d.sees && (Math.hypot(d.lastX-w.x,d.lastZ-w.z)<9 ||
    !open(w.x,focusHeight(w),w.z,d.lastX,d.lastY+.96,d.lastZ)))d.watch=1.55;
  else if(!needsHands(w))d.watch=Math.max(0,d.watch-STEP);
  if(sight){
    if(!d.sees){d.reaction=d.memory>0?.33:.71;d.shotIn=Math.max(d.shotIn,d.reaction+.25);}
    d.lastX=player.x; d.lastZ=player.z; d.lastY=player.groundY;
    d.memory=5.6; d.scan=0;d.heard=0;
  }else if(noise){
    // Sound supplies an approximate location only at the instant it occurs.
    d.lastX=Math.round(player.x);d.lastZ=Math.round(player.z);d.lastY=player.groundY;
    d.memory=5.6;d.heard=1;d.scan=0;d.nav=0;
  }else{
    d.memory=Math.max(0,d.memory-STEP);
    if(!d.memory) d.heard=0;
  }
  d.sees=sight;
  d.reaction=Math.max(0,d.reaction-STEP);
}

function decide(d) {
  const w=d.rival, before=d.intent;
  const dist=Math.hypot(w.x-d.lastX,w.z-d.lastZ);
  d.cover=Math.max(0,d.cover-STEP);
  d.reconsider=Math.max(0,d.reconsider-STEP);
  if(d.cover && d.sees && dist<2.5)d.cover=0;
  if(d.cover){
    d.intent='Cover';d.aimX=d.coverX;d.aimZ=d.coverZ;d.aimY=0;
  }else if(d.memory>0){
    d.aimX=d.lastX;d.aimZ=d.lastZ;d.aimY=d.lastY;
    if(!d.sees) d.intent=d.heard?'Investigate': 'Search';
    else if(d.reaction>0) d.intent='Investigate';
    // If the pistol is pinned to cover, move to another firing angle.
    else if((d.gun.busy && !needsHands(w) && dist>2) || dist>(before==='Pursue'?6.5:9.5) || d.lastY>w.groundY+.6) d.intent='Pursue';
    else d.intent='Engage';
  }else{
    d.intent='Patrol';
    if(Math.hypot(w.x-patrolX[d.patrol],w.z-patrolZ[d.patrol])<.53){
      d.patrol=(d.patrol+1)%patrolX.length;d.nav=0;
    }
    d.aimX=patrolX[d.patrol];d.aimZ=patrolZ[d.patrol];d.aimY=0;
  }
  if(d.intent!==before) {
    d.nav=0;
    if(d.intent==='Engage')d.shotIn=Math.max(.72,d.shotIn);
  }
}

// The bot supplies the same normalized movement, facing, press and hold
// signals as a live runner. Only stepWalker can initiate a vault or climb.
function move(d) {
  const w=d.rival;
  const dx=d.aimX-w.x,dz=d.aimZ-w.z,dist=Math.hypot(dx,dz);
  const looking=(d.intent==='Search' && d.watch>0) || d.intent==='Engage' || (d.intent==='Investigate' && d.sees);
  const duck=d.intent==='Cover' && dist<.55;
  const scan=!d.sees && d.memory>0 && !d.cover && dist<.67 && Math.abs(w.groundY-d.aimY)<.36;
  let ix=0,iz=0, jump=false, yaw=w.yaw;
  if(looking){
    yaw=Math.atan2(dx,dz);
    d.strafe-=STEP;
    if(d.strafe<=0){
      d.side=-d.side;d.strafe=1.3+.36*(d.gun.shots%3);
    }
    if(d.intent==='Engage'){
      const along=dist<3.6?-1:dist>8?.56:0;
      const across=d.shotIn<.27 || d.strafe<.35?0:d.side;
      ix=Math.sin(yaw)*along+Math.cos(yaw)*across;
      iz=Math.cos(yaw)*along-Math.sin(yaw)*across;
      const edge=groundAt(w.x+ix*.74,w.z+iz*.74,duelDecks,false,-.17);
      if(edge<w.groundY-.2 || !open(w.x,w.groundY+.48,w.z,w.x+ix*.74,w.groundY+.48,w.z+iz*.74)){
        ix=iz=0;
        if(d.strafe>.42)d.strafe=.42;
      }
    }
  }else if(duck){
    yaw=Math.atan2(d.lastX-w.x,d.lastZ-w.z);
    d.cover=Math.min(.93,d.cover);
  }else if(scan){
    d.scan+=STEP;
    yaw=w.yaw+STEP*(d.scan<1.2?2.4:-2.8);
  }else{
    d.nav-=STEP;
    if(d.nav<=0){
      const route=d.plan(w.x,w.z,w.groundY,d.aimX,d.aimZ,d.aimY);
      d.routeX=route.x;d.routeZ=route.z;
      d.nav=.14;
    }
    const x=d.routeX-w.x,z=d.routeZ-w.z,n=Math.max(.01,Math.hypot(x,z));
    if(n<.45)d.nav=0;
    ix=x/n;iz=z/n;
    jump=!!(w.vaultReady || w.climbReady || w.stepVaultReady);
  }
  const pace=looking?'jog':d.intent==='Patrol'?'walk':dist<1.45?'jog':'run';
  stepWalker(w,ix,iz,STEP,pace,jump,yaw,duck,duelParts,duelDecks,!!w.stepVaultReady,false,true,
    looking || scan || duck?'strafe':'adventure');
}

function shoot(d,player) {
  const w=d.rival,input=d.input,k=d.gun;
  const ready=d.intent==='Engage' && d.sees && !needsHands(w) && !k.busy && !d.stagger;
  d.shotIn=Math.max(0,d.shotIn-STEP);
  if(!ready)k.request=0;
  input.focus=ready || (d.intent==='Search' && d.watch>0 && !needsHands(w));
  input.fire=false;input.yaw=w.yaw-Math.PI;input.pitch=0;
  if(ready){
    const x=player.x-w.x-player.vx*.12,z=player.z-w.z-player.vz*.12;
    const dist=Math.max(.65,Math.hypot(x,z)),offset=k.sightOffset;
    // Wind-up, readable lateral error and pauses between short strings.
    const error=Math.sin(k.shots*2.29+1.4)*(.044+.008*player.speed);
    input.yaw=Math.atan2(-x,-z)+Math.asin(offset/dist)+error;
    const y=focusHeight(w),target=focusHeight(player);
    const lower=open(w.x,y,w.z,player.x,target-.24,player.z) ? .24 : 0;
    input.pitch=Math.atan2(y-target+lower,Math.sqrt(dist*dist-offset**2));
    input.fire=!d.shotIn && k.carry.focus===1 && !k.reload;
  }
  d.warning=ready && !k.reload?Math.max(0,1-d.shotIn/.45):0;
  const shots=k.shots;
  stepEquipment(k,w,input,STEP,duelParts,duelDecks);
  if(k.shots!==shots){
    d.warning=0;
    d.burst=(d.burst+1)%3;
    d.shotIn=d.burst?.57:1.5;
    d.shots++;
  }
}

// Scoring stops on the decisive shot. Finish an airborne contact on
// real geometry, then let the pose settle without more input or fire.
export function finish(w,k,a,defeated,space=yardSpace) {
  const {parts:duelParts,surfaces:duelDecks}=space;
  const r=a.current;
  Object.assign(k.previous,k.carry);
  advanceWeaponClock(k,STEP);
  k.damage=k.request=k.pan=k.rocket=k.reload=0;
  k.hitTime=Math.max(0,k.hitTime-STEP);
  k.blast=Math.max(0,k.blast-STEP);
  const c=k.carry;
  c.signal=Math.max(0,c.signal-STEP*5);
  c.brace=Math.max(0,c.brace-STEP*6);
  c.over=Math.max(0,c.over-STEP*6);
  c.flash=Math.max(0,c.flash-STEP/.155);
  c.loading=Math.max(0,c.loading-STEP*6);
  c.focus=Math.max(0,c.focus-STEP*2.65);
  c.motion=Math.max(0,c.motion-STEP*5);
  c.sprint=Math.max(0,c.sprint-STEP*5);
  if(k.busy || defeated)c.draw=Math.max(0,c.draw-STEP*6);
  if(!r.fall){
    w.jumpBuffer=w.climbJumpQueued=0;
    // The speed the fall takes on, before the walker brakes without input.
    const vx=w.vx,vz=w.vz;
    const hanging=w.action===HANG;
    stepWalker(w,0,0,STEP,'walk',false,w.yaw,hanging || !!w.crouch && !w.slide,
      duelParts,duelDecks,false,hanging,!hanging);
    if(!defeated || w.action || w.vaultTime<VAULT_END || w.y>0 || w.slide)return;
    beginFall(r,w,duelParts,duelDecks,vx,vz);
  }
  r.fall=Math.min(SETTLED,r.fall+STEP);
}

// Player equipment has just stepped against the previous rival pose.
export function stepDuel(d,player,kit,begin) {
  Object.assign(d.previous,d.rival);
  if(!d.live && !begin)return;
  stepImpact(d.playerHit);stepImpact(d.rivalHit);
  d.hurt=Math.max(0,d.hurt-STEP);d.stagger=Math.max(0,d.stagger-STEP);
  if(d.result){
    d.warning=0;
    finish(player,kit,d.playerHit,d.result<0);
    finish(d.rival,d.gun,d.rivalHit,d.result>0);
    return;
  }
  d.live=true;d.time+=STEP;
  perceive(d,player,kit);
  if(kit.damage){
    strike(d.rivalHit,d.rival,player,kit.damage,kit.shots);
    d.enemyHP=Math.max(0,d.enemyHP-kit.damage);
    d.stagger=.14;
    if(!d.enemyHP){d.result=1;return;}
    if(!d.reconsider && d.sees && d.enemyHP<=75)seekCover(d,player);
  }
  if(!d.reconsider && d.gun.ammo[1]===0 && d.sees)seekCover(d,player);
  decide(d);
  move(d);
  separate(d.rival,player);
  separate(player,d.rival);
  shoot(d,player);
  if(d.gun.damage) {
    strike(d.playerHit,player,d.rival,10,d.shots);
    d.hp=Math.max(0,d.hp-10);
    d.hurt=.32;
    if(!d.hp)d.result=-1;
  }
}

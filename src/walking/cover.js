import { stepWalker, STEP, WALK_SPEED, JOG_SPEED, RUN_SPEED } from './controller.js';
import { JUMP_END } from './jump.js';
import { VAULT_END } from './vault.js';
import { RADIUS } from './course.js';
import { rayBox } from '../rayBox.js';

// Outward normal n. The player's right along the wall is (nz,-nx).
// Only static faces are shared. Each runner owns a single local coordinate.
const inset=.48, gap=.59;
export const lowCoverHeight=1.46;
export { gap as coverGap };
const clamp=(x,span)=>Math.max(-span,Math.min(x,span));
export function createCover(parts,surfaces,faceLimit=Infinity){
  const faces=[],bounds=[];
  function block(x,z,w,d,h){
    const id=bounds.length;
    bounds.push({x,z,w,d});
    if(h<1.18 || id>=faceLimit)return;
    const low=h<=lowCoverHeight;
    for(const sign of [-1,1]){
      if(w>=1.2)faces.push({block:id,height:h,x,z:z+sign*d*.5,nx:0,nz:sign,half:w*.5,low,left:-1,right:-1});
      if(d>=1.2)faces.push({block:id,height:h,x:x+sign*w*.5,z,nx:sign,nz:0,half:d*.5,low,left:-1,right:-1});
    }
  }
  for(const p of parts)if(p.y<.4)block(p.x,p.z,p.w,p.d,p.h+p.y);
  for(const p of surfaces)if(p.kind==='landing')
    block(p.x,(p.front+p.back)/2,p.w,p.front-p.back,p.frontY);
  for(const f of faces){
    f.left=faces.findIndex(n=>n.block===f.block && n.nx===-f.nz && n.nz===f.nx);
    f.right=faces.findIndex(n=>n.block===f.block && n.nx===f.nz && n.nz===-f.nx);
  }
  const initial={near:-1,active:-1,edge:1,facing:1,u:0,approach:0,aiming:false,ready:false,low:false,blind:false,
    x:0,z:0,yaw:0,duck:false,align:0,leaving:false,launch:false,originalSide:1,
    target:-1,tx:0,tz:0,offset:0,length:0,hold:0,dashing:false,skid:false,
    corner:-1,turn:0,turnTime:0,phase:0,cameraTurn:0,forwardHeld:false,
    bends:0,ax:0,az:0,bx:0,bz:0};
  const state={...initial,faces,bounds};
  return Object.assign(state,{reset:()=>Object.assign(state,initial)});
}

function clear(c,x,z,dx,dz,pad=RADIUS-.015){
  for(const b of c.bounds){
    if(rayBox(x,0,z,dx,0,dz,b.x,0,b.z,b.w+2*pad,1,b.d+2*pad)<1)return false;
  }
  return true;
}
function eligible(w){
  return !w.action && !w.y && !w.slide && !w.impact && w.groundY===0 &&
    w.vaultTime>=VAULT_END && w.jumpTime===JUMP_END;
}
function nearest(c,w,yaw) {
  let pick=-1,best=Infinity;
  for(let i=0;i<c.faces.length;i++){
    const f=c.faces[i],x=w.x-f.x,z=w.z-f.z;
    const depth=x*f.nx+z*f.nz,side=x*f.nz-z*f.nx;
    if(depth<RADIUS-.015 || depth>gap+3.3 || Math.abs(side)>f.half+2.6)continue;
    const alignment=f.nx*Math.sin(yaw)+f.nz*Math.cos(yaw);
    const lateral=clamp(side,f.half-inset)-side;
    const dx=f.nx*(gap-depth)+f.nz*lateral,dz=f.nz*(gap-depth)-f.nx*lateral;
    const distance=Math.hypot(dx,dz);
    // Prefer the face in front of the player. A side-on approach is
    // eligible only at arm's reach, never through another obstacle.
    if(distance>3.32 || alignment<-.15 || (alignment<.5 && distance>1.18))continue;
    const cost=distance+2.85*(1-alignment);
    if(cost<best && clear(c,w.x,w.z,dx,dz)){best=cost;pick=i;}
  }
  return pick;
}

// Choose a reachable stance on the face toward the camera.
// A low wall can hide the first stretch of the route. Allow a short
// detour around either end of our own cover, never through another solid.
export const DASH_HOLD=.22;
const margin=RADIUS+.055;
function findDestination(c,w,yaw) {
  const source=c.faces[c.active], block=c.bounds[source.block];
  const depth=source.nz ? block.d : block.w;
  // The market lesson keeps the next numbered crate selected as the
  // shoulder camera rounds a corner. Still run the normal clearance tests.
  const next=c.sequence && c.bounds[source.block+1];
  if(next)yaw=Math.atan2(w.x-next.x,w.z-next.z);
  const sx=Math.sin(yaw),sz=Math.cos(yaw);
  const prior=c.target;
  c.target=-1;
  let best=Infinity;
  for(let i=0;i<c.faces.length;i++){
    const f=c.faces[i];
    const front=f.nx*sx+f.nz*sz;
    if(c.sequence && (f.block!==source.block+1 || f.nz!==1))continue;
    if(f.block===source.block || front<.34 || (w.x-f.x)*f.nx+(w.z-f.z)*f.nz<gap)continue;
    for(let j=-1;j<=1;j++){
      const u=j*(f.half-inset);
      const tx=f.x+f.nx*gap+f.nz*u,tz=f.z+f.nz*gap-f.nx*u;
      const dx=tx-w.x,dz=tz-w.z,d=Math.hypot(dx,dz);
      if(d<2.4 || d>11.5)continue;
      const align=-(sx*dx+sz*dz)/d;
      if(align<(i===prior ? .91 : .93))continue;
      const cost=24*(1-align)+.11*d+.52*(1-front)-(i===prior ? .09 : 0);
      if(cost>=best)continue;
      const direct=clear(c,w.x,w.z,dx,dz,margin);
      for(let end=direct?0:-1;end<=1;end+=2){
        let length=d, bends=0;
        const side=end*(source.half+.73);
        const ax=source.x+source.nz*side+source.nx*gap,az=source.z-source.nx*side+source.nz*gap;
        const bx=ax-source.nx*(depth+gap+.72),bz=az-source.nz*(depth+gap+.72);
        if(!direct){
          if(!clear(c,w.x,w.z,ax-w.x,az-w.z,margin))continue;
          length=Math.hypot(ax-w.x,az-w.z);
          bends=1;
          if(clear(c,ax,az,tx-ax,tz-az,margin))length+=Math.hypot(tx-ax,tz-az);
          else {
            if(!clear(c,ax,az,bx-ax,bz-az,margin) || !clear(c,bx,bz,tx-bx,tz-bz,margin))continue;
            length+=Math.hypot(bx-ax,bz-az)+Math.hypot(tx-bx,tz-bz);
            bends=2;
          }
        }
        const score=cost+.17*(length-d);
        if(length>13 || length>d+4.25 || score>=best)continue;
        best=score;
        c.target=i;c.tx=tx;c.tz=tz;c.offset=u;c.length=length;
        c.bends=bends;c.ax=ax;c.az=az;c.bx=bx;c.bz=bz;
      }
    }
  }
}

function attach(c,index,u,yaw,shoulder) {
  const f=c.faces[index];
  c.active=c.near=index;
  c.u=u;c.low=f.low;
  c.edge=c.facing=Math.abs(u)>.05 ? Math.sign(u) : shoulder;
  const offset=Math.atan2(f.nx,f.nz)-yaw;
  if(Math.cos(offset)<.68)c.align=Math.atan2(Math.sin(offset),Math.cos(offset));
}

// Feed a braking speed and a heading to the same collision-resolved
// controller as manual sprinting. A dash never writes the root transform.
function dash(c,w,yaw,shoulder){
  if((c.approach-=STEP)<=0){c.reset();return;}
  const f=c.faces[c.target];
  if(c.bends && Math.hypot(w.x-c.ax,w.z-c.az)<.54){
    c.ax=c.bx;c.az=c.bz;c.bends--;
  }
  const x=(c.bends?c.ax:c.tx)-w.x,z=(c.bends?c.az:c.tz)-w.z;
  const distance=Math.hypot(x,z);
  if(!c.bends && distance<.44){
    attach(c,c.target,c.offset,yaw,shoulder);
    c.target=-1;c.dashing=c.skid=false;c.approach=0;
    return;
  }
  if(!c.bends && f.low && distance<1.74)c.skid=true;
  const speed=Math.min(RUN_SPEED,Math.sqrt(Math.max(0,distance-.22)*(c.skid?12:20))+(c.bends ? .8 : 0));
  const scale=speed/(RUN_SPEED*Math.max(.01,distance));
  c.x=x*scale;c.z=z*scale;c.yaw=Math.atan2(x,z);c.duck=c.skid;
}

// Walk the offset perimeter of a solid. Along the approach and exit the
// feet follow a straight line, joined by a quarter circle at the vertex.
const quarter=Math.PI/2, arc=gap*quarter;
function aroundX(s){return s<0 ? s : gap*Math.sin(Math.min(s,arc)/gap);}
function aroundZ(s){return s>arc ? arc-s : gap*Math.cos(Math.max(0,s)/gap);}

function adjacent(c,f,side,w){
  const nx=side*f.nz,nz=-side*f.nx;
  const next=side>0 ? f.right : f.left;
  if(next<0)return -1;
  const px=f.x+nx*f.half,pz=f.z+nz*f.half;
  let x=w.x,z=w.z;
  // Include the two straight legs and test the same arc the walker
  // follows. A rail can block the bend without covering either stance.
  for(let i=0;i<=9;i++){
    const s=i===9 ? arc+inset : arc*i/8;
    const a=aroundX(s),b=aroundZ(s);
    const tx=px+nx*a+f.nx*b,tz=pz+nz*a+f.nz*b;
    if(!clear(c,x,z,tx-x,tz-z,RADIUS+.016))return -1;
    x=tx;z=tz;
  }
  return next;
}

function roundCorner(c,w,crouch){
  if((c.turnTime-=STEP)<=0){c.reset();return;}
  const f=c.faces[c.active],n=c.faces[c.corner],side=c.turn;
  const px=f.x+n.nx*f.half,pz=f.z+n.nz*f.half;
  const x=(w.x-px)*n.nx+(w.z-pz)*n.nz,z=(w.x-px)*f.nx+(w.z-pz)*f.nz;
  // Project the resolved position back onto the path. A slower stance
  // or a collision must not let the camera get ahead of the runner.
  const s=x<0 ? x : z<0 ? arc-z : gap*Math.atan2(x,z);
  const end=arc+inset;
  const distance=Math.hypot(x-gap,z+inset);
  const done=distance<.04;
  const t=done ? 1 : Math.max(0,Math.min(1,(s+inset)/(end+inset)));
  const phase=t*t*(3-2*t);
  c.align=(phase-c.phase)*c.cameraTurn;
  c.phase=phase;
  c.duck=f.low || crouch;
  c.edge=phase<.5 ? side : -side;
  c.yaw=Math.atan2(-f.nx,-f.nz)-side*1.69+side*quarter*phase;
  const lead=Math.min(end,s+.195);
  const a=aroundX(lead)-x,b=aroundZ(lead)-z;
  const pace=c.duck ? WALK_SPEED : JOG_SPEED;
  const speed=Math.min(pace,1.88,Math.sqrt(8*distance));
  const scale=speed/(pace*Math.max(.001,Math.hypot(a,b)));
  c.x=(n.nx*a+f.nx*b)*scale;
  c.z=(n.nz*a+f.nz*b)*scale;
  if(done){
    c.active=c.near=c.corner;
    c.u=-side*(n.half-inset);
    c.corner=-1;c.turn=c.phase=0;
  }
}

// Translate intent into the ordinary walker inputs. All displacement,
// including returning behind the corner, still goes through stepWalker.
function stepCover(c,w,yaw,side,forward,aim,
  toggle,jump,crouch,shoulder,swap,held) {
  c.align=0;c.launch=false;
  if(!eligible(w)){c.reset();return;}
  const push=forward>.52 && !c.forwardHeld;
  if(forward<.25)c.forwardHeld=false;
  if(c.turn){
    if(toggle || jump || forward<-.48){c.reset();return;}
    roundCorner(c,w,crouch);
    return;
  }
  c.corner=-1;
  if(c.dashing){
    if(toggle || jump || forward<-.48 || aim){c.reset();return;}
    dash(c,w,yaw,shoulder);
    if(c.dashing || c.active<0)return;
  }else if(c.active>=0){
    // A press and release in one tick is a tap. Longer presses lock
    // the highlighted destination until launch. Release never chains.
    if(jump || aim || forward<-.48)c.hold=0;
    else if(c.hold && !held){
      toggle=c.hold<DASH_HOLD;
      c.hold=0;
    }
    else if((toggle && held || c.hold) && !c.approach && !c.leaving){
      toggle=false;
      c.hold=Math.min(DASH_HOLD,c.hold+STEP);
      if(c.hold>=DASH_HOLD && c.target>=0){
        c.hold=0;c.dashing=true;c.approach=1.65+c.length/3;
        c.aiming=c.ready=false;
        dash(c,w,yaw,shoulder);
        return;
      }
    }
  }
  if(c.active<0){
    c.near=nearest(c,w,yaw);
    if(c.near<0 || !toggle || jump)return;
    const f=c.faces[c.near];
    attach(c,c.near,clamp((w.x-f.x)*f.nz-(w.z-f.z)*f.nx,f.half-inset),yaw,shoulder);
    c.originalSide=shoulder;c.approach=1.95;c.forwardHeld=forward>.25;
  }else if(toggle || forward<-.48){
    c.reset();return;
  }
  const f=c.faces[c.active],dir=Math.atan2(-f.nx,-f.nz);
  const u=(w.x-f.x)*f.nz-(w.z-f.z)*f.nx;
  const depth=(w.x-f.x)*f.nx+(w.z-f.z)*f.nz;
  if(jump){
    if(c.approach || Math.abs(u)>f.half-.12){c.reset();return;}
    c.leaving=true;
  }
  if(c.leaving){
    c.target=-1;
    // Retain the tap until the runner has stood up and turned toward
    // the ledge. High cover starts with the shoulders facing sideways.
    c.x=-f.nx;c.z=-f.nz;c.yaw=dir;c.duck=c.ready=c.aiming=false;
    if(w.crouch<=.002 && Math.cos(w.yaw-dir)>.7)c.launch=true;
    return;
  }
  if(c.approach){
    const dist=Math.hypot(u-c.u,depth-gap);
    if(dist<.38)c.approach=0;
    else if((c.approach-=STEP)<=0){c.reset();return;}
  }
  if(!c.approach && !c.hold && Math.abs(side)>.18 && !(aim && !f.low)){
    // Turn on the first deliberate shuffle input and keep that stance
    // at rest. The nearest corner still determines where an aim peeks.
    c.facing=Math.sign(side);
    c.u=clamp(c.u+side*STEP*(f.low && !aim || crouch ? .82:1.6),f.half-inset);
    if(!f.low && Math.abs(c.u)>.13)c.edge=Math.sign(c.u);
  }
  if(!f.low && !c.approach && (swap || (aim && c.edge*side<-.6))){
    c.edge*=-1;
    c.facing=c.edge;
    c.u=c.edge*(f.half-inset);
  }
  c.aiming=aim && !c.approach;
  const peek=c.aiming && !f.low;
  if(!c.aiming && !c.approach && !c.blind && !c.hold && !swap &&
    Math.abs(depth-gap)<.075 && Math.abs(Math.abs(u)-(f.half-inset))<.14){
    const end=Math.sign(u);
    if(end && end*side>-.18 && end*c.u>0){
      c.corner=adjacent(c,f,end,w);
      if(c.corner>=0 && push){
        const n=c.faces[c.corner],angle=Math.atan2(n.nx,n.nz)-yaw;
        c.cameraTurn=Math.atan2(Math.sin(angle),Math.cos(angle));
        c.turn=c.facing=end;c.forwardHeld=true;c.turnTime=3;
        c.target=-1;c.ready=false;
        roundCorner(c,w,crouch);
        return;
      }
    }
  }
  // The outside arm can reach around the edge without taking the
  // exposed step. Preserve u so the runner can return after the burst.
  const goal=peek ? c.edge*(f.half+RADIUS+.14) : c.blind && !f.low ? c.edge*(f.half-RADIUS) : c.u;
  const along=goal-u,normal=gap-depth;
  const dist=Math.hypot(along,normal);
  const scale=dist<.014 ? 0 : Math.min(1/dist,c.approach?1.35:6.2);
  c.x=(f.nx*normal+f.nz*along)*scale;
  c.z=(f.nz*normal-f.nx*along)*scale;
  c.duck=!c.approach && !c.aiming && (f.low || crouch);
  c.ready=c.aiming && (f.low ? w.crouch<.055 : u*c.edge>f.half+RADIUS) && Math.abs(normal)<.28;
  // While stepping out, face the chosen corner until the feet clear it.
  const facing=peek || (c.blind && !f.low) ? c.edge : c.facing;
  c.yaw=c.aiming && (f.low || c.edge*u>f.half+.06) ? yaw+Math.PI : dir-facing*1.69;
  if(c.approach || c.aiming || c.blind || Math.abs(normal)>.1 || Math.abs(u-c.u)>.45)c.target=-1;
  else if(!c.hold || c.target<0)findDestination(c,w,yaw);
}

// Return true only when the cover controller has consumed this movement
// tick. Exits hand control straight back to the normal movement branch.
export function moveInCover(c,w,kit,parts,surfaces,
  yaw,side,forward,aim,toggle,jump,heldJump,crouch,swap,held=false) {
  const attached=c.active>=0,prior=c.low ? kit.side : c.originalSide;
  c.blind=attached && !c.approach && !c.leaving && !aim && !jump && !toggle && !c.hold &&
    !swap && kit.blindTime>0;
  stepCover(c,w,yaw,side,forward,aim,toggle,jump,crouch,kit.side,swap,held);
  const moving=c.active>=0;
  if(moving){
    const pace=c.dashing ? 'run' : c.turn && c.duck ? 'walk' : 'jog';
    stepWalker(w,c.x,c.z,STEP,pace,c.launch,c.yaw,c.duck,parts,surfaces,
      false,false,heldJump,c.approach ? 'adventure' : 'strafe',false,true);
    if(c.launch)c.reset();
  }
  if(attached && c.active<0){
    kit.request=kit.blindTime=kit.blindRequest=0;
    kit.side=prior;
  }
  return moving;
}

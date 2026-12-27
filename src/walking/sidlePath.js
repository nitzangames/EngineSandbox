import { angle, clamp, smooth } from '../balance.js';
import { groundAt } from './ground.js';

// Arc length increases from the entry toward -Z. The wall is behind
// the runner, so yaw also gives the outward normal on either radius.
const radius=1.25, lead=2.75, arc=radius*Math.PI/2, cross=1.3;
const first=lead+arc, second=first+cross, last=second+arc;

export function sidleFrame(s,u,out) {
  let x=0, z=-u, yaw=Math.PI/2;
  if(u>=last) {
    x=2*radius+cross;
    z=-lead-2*radius-(u-last);
  } else if(u>second) {
    yaw=(u-second)/radius;
    x=radius+cross+radius*Math.sin(yaw);
    z=-lead-2*radius+radius*Math.cos(yaw);
  } else if(u>=first) {
    yaw=0;
    x=radius+(u-first);
    z=-lead-radius;
  } else if(u>lead) {
    yaw-=(u-lead)/radius;
    x=radius-radius*Math.sin(yaw);
    z=-lead-radius*Math.cos(yaw);
  }
  out.x=s.x+x;
  out.z=s.front+z;
  out.yaw=yaw;
  return out;
}

// Use the same chord endpoints for the curved masonry, its narrow strip
// of floor, and the collision panels. Run the panels under the shelf.
export function bendRecipe(x,front,y,parts,surfaces) {
  const s={x,front,y,length:last+lead,lead:1.38,span:.8,curve:true,
    back:front-2*(lead+radius),endX:x+2*radius+cross,sections:[],frame:{}};
  function panel(u) {
    const b=sidleFrame(s,u,{});
    const a=s.sections.at(-1);
    s.sections.push(b);
    if(!a)return;
    const dx=b.x-a.x, dz=b.z-a.z, d=Math.hypot(dx,dz);
    const c=-dz/d, n=-dx/d, orientation={c,s:n};
    const cx=(a.x+b.x)/2, cz=(a.z+b.z)/2;
    // Overlap the leading and trailing edges just enough to close the
    // fan on the outer radius. The visible skin uses the exact joins.
    const half=d/2+.30*Math.sin(Math.abs(a.yaw-b.yaw)/2);
    surfaces.push({kind:'shelf',x:cx,w:.56,front:cz+half,back:cz-half,
      frontY:y,backY:y,travelFront:y,travelBack:y,orientation,curve:true});
    parts.push({kind:'wall',x:cx-.65*c,y:0,z:cz+.65*n,w:.80,h:y+3.8,
      d:d+2.1*Math.sin(Math.abs(a.yaw-b.yaw)/2),orientation,curve:true});
  }
  panel(0); panel(lead);
  for(let i=1;i<=14;i++)panel(lead+arc*i/14);
  panel(second);
  for(let i=1;i<=14;i++)panel(second+arc*i/14);
  panel(s.length);
  // Extend the mouth across the run-up, as on the upper cliff.
  s.near={kind:'wall',x:x+2.22,y:0,z:front-.45,w:3.56,h:y+3.8,d:.9,cut:true};
  s.wall={kind:'wall',x:x-2.5,y:0,z:front-lead/2,w:2.9,h:y+3.8,d:lead};
  parts.push(s.near,s.wall);
  return s;
}

export function enterBend(w,s,iz) {
  if(Math.abs(iz)<.08 || Math.abs(w.groundY-s.y)>.08)return false;
  const reverse=w.z<=s.back;
  const x=reverse?s.endX:s.x, z=reverse?s.back:s.front;
  const outside=reverse?z-w.z:w.z-z;
  if(outside<0 || outside>s.lead || Math.abs(w.x-x)>s.span || (reverse?iz<0:iz>0))return false;
  // A late approach must already fit between the two jambs.
  if(outside<.5 && (w.x<x-.04 || (!reverse && w.x>x+.23)))return false;
  w.passageTravel=reverse?s.length+outside:-outside;
  return true;
}

export function advanceBend(w,s,ix,iz,pace,dt,surfaces) {
  const frame=sidleFrame(s,w.passageTravel,s.frame);
  const drive=clamp(ix*Math.cos(frame.yaw)-iz*Math.sin(frame.yaw),-1,1);
  const speed=pace==='walk'?.94:pace==='run'?1.55:1.25;
  const target=Math.abs(drive)<.1 ? 0 : drive*speed;
  w.passageSpeed+=clamp(target-w.passageSpeed,-dt*12,dt*12);
  const u=w.passageTravel+w.passageSpeed*dt;
  sidleFrame(s,u,frame);
  const x=w.x+clamp(frame.x-w.x,-dt*4.2,dt*4.2);
  if(Math.abs(groundAt(x,frame.z,surfaces)-s.y)>.05) {
    w.passageSpeed=w.vx=w.vz=w.speed=0;
    return false;
  }
  const outside=Math.max(-u,u-s.length);
  const blend=smooth(0,s.lead-.58,s.lead-outside);
  const heading=w.passageDir>0?Math.PI:0;
  w.yaw+=clamp(angle(heading+angle(frame.yaw-heading)*blend-w.yaw),-dt*6.4,dt*6.4);
  const look=.83*blend*Math.sign(w.passageSpeed||w.lookYaw||w.passageDir);
  w.lookYaw+=clamp(look-w.lookYaw,-dt*5,dt*5);
  w.passageTravel=u;
  w.passageMix=blend;
  w.vx=(x-w.x)/dt; w.vz=(frame.z-w.z)/dt;
  w.speed=Math.hypot(w.vx,w.vz);
  w.x=x; w.z=frame.z;
  w.actionTime+=dt;
  w.passageMotion+=clamp(smooth(.02,.55,w.speed)-w.passageMotion,-dt*5.5,dt*5.5);
  w.jog=Math.max(0,w.jog-dt*5); w.run=Math.max(0,w.run-dt*5);
  w.weight+=clamp((1-blend)*clamp(w.speed/.52,0,1)-w.weight,-dt*7,dt*7);
  w.phase+=dt*w.speed/1.42;
  return outside>=s.lead;
}

export function bendHint(u,touch) {
  if(u<lead+.65)return touch?'Follow the ledge · Up, then right':'Inside corner · W then D →';
  if(u<second+.8)return touch?'Slide right around the bend':'D → Follow the gold stripe · A to reverse';
  return touch?'Round the outside · Move up':'Outside corner · W forward · S back';
}

import { barTop } from './course.js';
import { MAX_GRIP_ACROSS, MAX_GRIP_JUMP } from './explorer.js';

// Hold coordinates are in metres along the wall and above the floor.
// The two faces meet at the right corner. The lip of the cap projects
// beyond all the holds, leaving a clear path for the final pull-up.
export const climbingStart = { name:'Climbing Studio', x:0, y:0, z:4.6,
  hint:'Walk to the orange holds · Space to grab' };

// Reach is measured in the wall plane. Diagonal jumps trade height for
// sideways distance on the same radius as a straight-up leap.
const riseAt = across => Math.sqrt(MAX_GRIP_JUMP**2-across**2);
const forkY = 1.75 + 2*MAX_GRIP_JUMP;
const goldX = -.68;
const maxHeight = forkY + 2*riseAt(goldX) + 4*MAX_GRIP_JUMP;

function maximumGaps(grip) {
  const rise=MAX_GRIP_JUMP, across=MAX_GRIP_ACROSS;
  grip(false,0,1.75,.94,.145,0);
  grip(false,0,1.75+rise,.70,.145,0);
  grip(false,0,forkY,.74,.145,0).fork=true;
  const goldY=forkY+riseAt(goldX);
  grip(false,goldX,goldY,.68,.145,1);
  grip(false,goldX,goldY+rise,.72,.145,1);
  grip(false,goldX,goldY+2*rise,.68,.145,1);
  grip(false,2*goldX,maxHeight-2*rise,.72,.145,1);
  grip(false,2*goldX,maxHeight-rise,.68,.145,1);
  grip(false,2*goldX,maxHeight,.94,.2,1);

  // Keep the unsupported corner level. Each lateral move either side
  // of the turn spans the full horizontal reach.
  const step=riseAt(across);
  const cornerY=maxHeight-3*rise-step;
  for (let i=1;i<=3;i++) grip(false,i*across,forkY+i*step,.56,.14,2);
  grip(false,4*across,cornerY,.55,.14,2,true);
  grip(true,.28,cornerY,.55,.14,2,true);
  grip(true,.28+across,cornerY,.56,.14,2,true);
  const u=.28+2*across;
  for (let i=3;i>0;i--) grip(true,u,maxHeight-i*rise,.62,.14,2);
  grip(true,u,maxHeight,.94,.2,2);
}

export function climbingWall({ x=0, z=0, base=0, layout='standard' } = {}) {
  const variation = layout==='reach' ? 1 : layout==='compact' ? -1 : 0;
  const spacing=1+.055*variation;
  const maximum=layout==='max';
  const width = maximum ? 2*(4*MAX_GRIP_ACROSS+.28) : 5.2, right = x + width/2, depth = 4;
  const tower=layout==='ruins';
  const height = maximum ? maxHeight : tower ? 7.45 : 5.65+.12*variation;
  const wall = {kind:'wall', x, y:base, z:z-depth/2, w:width, h:height-.24, d:depth};
  const cap = {kind:'wall', x, y:base+wall.h, z:wall.z, w:width+.4, h:.24, d:depth+.4, roof:true};
  const parts = [wall,cap], holds = [];
  const top = Object.assign(barTop(cap), { platform:cap });
  function ledge(side, u, y, span, d) {
    const p = {kind:'grip', x:side ? right+d/2 : x+u, z:side ? z-u : z+d/2,
      w:side ? d : span, d:side ? span : d, h:.125};
    p.y = base+y-p.h;
    parts.push(p);
    return p;
  }
  function grip(side, u, y, span, d, route, bare=false) {
    const summit=y===height;
    if (!summit) {
      if (y>4.15) y+=.12*variation;
      if (span>.55) span-=.06*variation;
      d-=.012*variation;
    }
    const part = summit ? cap : ledge(side,u,y,span,d);
    const h = { part, wall, route, side, u, span, bare, nx:side ? -1 : 0, nz:side ? 0 : -1,
      x:side ? part.x+part.w/2 : x+u, y:part.y+part.h, z:side ? z-u : part.z+part.d/2,
      left:null, right:null };
    holds.push(h);
    return h;
  }
  if (maximum) maximumGaps(grip);
  else {
    grip(false,0,1.75,.94,.145,0);
    grip(false,-.12,2.19,.70,.12,0);
    grip(false,.04,2.62,.84,.15,0).fork=true;
    // The short route includes a jump. The longer traverse turns onto
    // the flank through an unsupported section under the projecting rim.
    grip(false,-.54*spacing,3.01,.67,.16,1);
    grip(false,-.87*spacing,3.43,.78,.13,1).jump=true;
    grip(false,-1.18*spacing,4.32,.84,.15,1);
    grip(false,-1.03*spacing,4.77,.65,.125,1);
    grip(false,-.77*spacing,5.19,.74,.16,1);
    if(tower) {
      grip(false,-.38,5.64,.76,.13,1).jump=true;
      grip(false,-.53,6.57,.81,.16,1);
      grip(false,-.77,7,.68,.14,1);
    }
    grip(false,-.77*spacing,height,.94,.2,1);
    grip(false,.65*spacing,3.01,.68,.14,2);
    grip(false,1.36*spacing,3.16,.72,.16,2);
    grip(false,2.02,3.43,.75,.125,2);
    grip(false,2.32,3.86,.55,.14,2,true);
    grip(true,.28,3.86,.55,.14,2,true);
    grip(true,.92,4.08,.67,.145,2,true);
    grip(true,1.32,4.49,.79,.115,2);
    grip(true,1.45,4.91,.67,.14,2);
    grip(true,1.76,5.28,.71,.16,2);
    if(tower) {
      grip(true,2.08,5.72,.7,.14,2);
      grip(true,2.21,6.16,.63,.14,2);
      grip(true,2.13,6.57,.75,.15,2);
      grip(true,1.76,7,.72,.14,2);
    }
    grip(true,1.76,height,.94,.2,2);
  }
  // Reuse a lower grip if it is already under the shoe. Otherwise the
  // toe presses into the wall face. Foot placement never adds geometry.
  function lowerGrip(h, sign) {
    const u = h.u + sign*.19;
    const reach = h.part===cap ? 1.44 : 1.55;
    const target = h.y - Math.min(reach,1.415-sign*(h.u<0 ? -.05 : .12));
    let best=.196, foot=null;
    for (const other of holds) {
      if (other.side!==h.side || h.y-other.y>reach) continue;
      const error = Math.abs(other.y-target);
      if (Math.abs(other.u-u)<other.span/2+.12 && error<best) {
        best=error;
        foot=other.part;
      }
    }
    return foot;
  }
  for (const h of holds) if (!h.bare) {
    h.left=lowerGrip(h,-1);
    h.right=lowerGrip(h,1);
  }
  const surfaces = [];
  surfaces.explorer = {holds,top};
  return {parts,surfaces,wall,cap,holds,layout:maximum || tower || variation ? layout : 'standard'};
}

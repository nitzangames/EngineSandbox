import { surfacePadding } from './ground.js';
import { capacity } from './impactData.js';

export const CONCRETE=1, STEEL=2, TARGET=3;
export { capacity, createImpacts } from './impactData.js';

// Only called for an accepted shot, after the second (shooter-to-aim)
// occlusion test. A range-limited miss has no matching face.
export function recordHit(h,time,x,y,z,plate,
  parts,surfaces){
  const eps=1e-5;
  let kind=0,nx=0,ny=0,nz=0;
  if(plate){
    // Plates move independently. Emit sparks without a world-space decal.
    kind=TARGET;nz=1;
  }else if(Math.abs(y)<eps){
    kind=CONCRETE;ny=1;
  }else{
    for(const p of parts){
      // World-space decals would hang in midair when the panel moves.
      if(p.moving)continue;
      const dx=x-p.x,dy=y-p.y-p.h/2,dz=z-p.z;
      const ax=Math.abs(dx)-p.w/2,ay=Math.abs(dy)-p.h/2,az=Math.abs(dz)-p.d/2;
      const face=Math.max(ax,ay,az);
      if(Math.abs(face)>eps)continue;
      if(ax===face)nx=Math.sign(dx);
      else if(ay===face)ny=Math.sign(dy);
      else nz=Math.sign(dz);
      kind=p.breakable?TARGET:p.kind==='base' || p.kind==='wall' ? CONCRETE : STEEL;
      break;
    }
    // The boom clearance on walkable slabs must not leave marks
    // suspended in front of the actual cladding or above a ramp.
    if(!kind)for(const p of surfaces){
      const slope=(p.frontY-p.backY)/(p.front-p.back);
      const dx=x-p.x,dy=y-p.backY-(z-p.back)*slope,dz=z-(p.front+p.back)/2;
      const ax=Math.abs(dx)-p.w/2,az=Math.abs(dz)-(p.front-p.back)/2;
      const face=Math.max(ax,dy,az);
      if(Math.abs(face-surfacePadding)>eps)continue;
      if(ax===face){nx=Math.sign(dx);x-=nx*ax;}
      else if(az===face){nz=Math.sign(dz);z-=nz*az;}
      else {ny=1/Math.hypot(1,slope);nz=-slope*ny;y-=dy;}
      kind=CONCRETE;
      break;
    }
  }
  if(!kind)return;
  const i=h.total++%capacity;
  h.time[i]=time;h.kind[i]=kind;
  h.x[i]=x;h.y[i]=y;h.z[i]=z;
  h.nx[i]=nx;h.ny[i]=ny;h.nz[i]=nz;
}

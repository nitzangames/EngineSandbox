import { clamp } from './balance.js';
import { carContact as tune, carTypes, damageSamples, damageStride, damageTuning } from './cars.js';

// Both local axes of each footprint. Boolean probes (doors, walls and
// exits) don't need the shallowest axis. For a pair, delta points A -> B.
export function overlap(dx,dz,ca,sa,wa,la,
                        cb,sb,wb,lb,hit){
  const dot=Math.abs(ca*cb+sa*sb),cross=Math.abs(ca*sb-sa*cb);
  const ax=dx*ca-dz*sa,az=dx*sa+dz*ca,bx=dx*cb-dz*sb,bz=dx*sb+dz*cb;
  const a=wa+wb*dot+lb*cross-Math.abs(ax),b=la+wb*cross+lb*dot-Math.abs(az);
  const c=wb+wa*dot+la*cross-Math.abs(bx),d=lb+wa*cross+la*dot-Math.abs(bz);
  const depth=Math.min(a,b,c,d);
  if(depth<=0)return false;
  if(hit){
    const sign=(depth===a?ax:depth===b?az:depth===c?bx:bz)<0?-1:1;
    hit.nx=sign*(depth===a?ca:depth===b?sa:depth===c?cb:sb);
    hit.nz=sign*(depth===a?-sa:depth===b?ca:depth===c?-sb:cb);
    hit.depth=depth;
  }
  return true;
}

// Tangent coordinate of the striking corner. Near parallel faces use
// the middle of the shared edge so a square bumper hit produces no spin.
function contactArm(a,b,ax,az,bx,bz,offset){
  const ra=(a.width*Math.abs(az)+a.length*Math.abs(ax))*.5;
  const rb=(b.width*Math.abs(bz)+b.length*Math.abs(bx))*.5;
  const lo=Math.max(-ra,offset-rb),hi=Math.min(ra,offset+rb);
  const centre=(lo+hi)*.5;
  const cornerA=Math.abs(ax*az)>Math.abs(bx*bz);
  const x=cornerA?ax:bx,z=cornerA?az:bz,spec=cornerA?a:b;
  const tip=(spec.length*x*Math.sign(z)-spec.width*z*Math.sign(x))*.5;
  const edge=clamp(cornerA?tip:offset-tip,lo,hi);
  return centre+(edge-centre)*Math.min(1,Math.abs(x*z)*18);
}

// Project the contact into the struck panel before either car turns away.
// The normal impulse per kg distinguishes a glancing hit from a square one.
function dent(d,i,spec,nx,nz,
              normal,tangent,closing,impulse){
  const energy=Math.sqrt(closing*impulse/spec.mass);
  const severity=clamp((energy-.8)/damageTuning.fullHit,0,1);
  if(severity<=0)return;
  const side=Math.abs(nx)>Math.abs(nz);
  const face=side?(nx<0?2:3):(nz<0?0:1);
  const span=side?spec.length:spec.width;
  const centre=clamp(side?nz*normal+nx*tangent:nx*normal-nz*tangent,-span*.5,span*.5);
  const start=i*damageStride+face*damageSamples;
  const radius=.47+severity*.79;
  for(let k=0;k<damageSamples;k++){
    const offset=(span*(k/(damageSamples-1)-.5)-centre)/radius;
    const weight=Math.max(0,1-offset*offset);
    d.crush[start+k]=Math.min(1,d.crush[start+k]+severity*weight*weight);
  }
  d.damage[i]=Math.min(1,d.damage[i]+severity*.55);
  d.damageRevision[i]++;
}

function resolve(d,i,j,a,b,driver,turn){
  const dx=d.x[j]-d.x[i],dz=d.z[j]-d.z[i];
  if(Math.abs(dx)>6 || Math.abs(dz)>6 || d.y[i]+a.roof<=d.y[j] || d.y[j]+b.roof<=d.y[i])return false;
  const ca=Math.cos(d.yaw[i]),sa=Math.sin(d.yaw[i]),cb=Math.cos(d.yaw[j]),sb=Math.sin(d.yaw[j]);
  if(!overlap(dx,dz,ca,sa,a.width/2,a.length/2,cb,sb,b.width/2,b.length/2,d.carHit))return false;
  const {nx,nz,depth}=d.carHit;
  const ma=1/a.mass,mb=1/b.mass;
  const separation=(depth+tune.separation)/(ma+mb);
  d.x[i]-=nx*separation*ma;d.z[i]-=nz*separation*ma;
  d.x[j]+=nx*separation*mb;d.z[j]+=nz*separation*mb;

  // Positive yaw turns +Z toward +X. The velocity of a contact point
  // includes the steering rate and the spin left by earlier impacts.
  const ax=nx*ca-nz*sa,az=nx*sa+nz*ca,bx=nx*cb-nz*sb,bz=nx*sb+nz*cb;
  const along=dz*nx-dx*nz;
  const ta=contactArm(a,b,ax,az,bx,bz,along),tb=ta-along;
  const wa=d.spin[i]+(i===driver?turn:d.world.traffic?.turn[i]??0),wb=d.spin[j]+(j===driver?turn:d.world.traffic?.turn[j]??0);
  const vx=d.vx[i]-d.vx[j],vz=d.vz[i]-d.vz[j];
  const closing=vx*nx+vz*nz+wa*ta-wb*tb;
  if(closing<=0)return true;

  const ia=12*ma/(a.width*a.width+a.length*a.length);
  const ib=12*mb/(b.width*b.width+b.length*b.length);
  const bounce=closing>tune.bounceThreshold?tune.bounce:0;
  const push=(1+bounce)*closing/(ma+mb+ta*ta*ia+tb*tb*ib);
  const na=(Math.abs(ax)*a.width+Math.abs(az)*a.length-depth)*.5;
  const nb=-(Math.abs(bx)*b.width+Math.abs(bz)*b.length-depth)*.5;
  if(closing>damageTuning.minHit){
    dent(d,i,a,ax,az,na,ta,closing,push);
    dent(d,j,b,-bx,-bz,-nb,-tb,closing,push);
  }
  // Limit rubbing along the panels. A sideswipe should carry on down the lane.
  const slip=vz*nx-vx*nz-(wa-push*ta*ia)*na+(wb+push*tb*ib)*nb;
  const drag=clamp(slip/(ma+mb+na*na*ia+nb*nb*ib),-tune.friction*push,tune.friction*push);
  const jx=push*nx-drag*nz,jz=push*nz+drag*nx;
  d.vx[i]-=jx*ma;d.vz[i]-=jz*ma;d.spin[i]-=(push*ta-drag*na)*ia;
  d.vx[j]+=jx*mb;d.vz[j]+=jz*mb;d.spin[j]+=(push*tb-drag*nb)*ib;
  // Apply the same change in longitudinal velocity to the drivetrain,
  // retaining the normal throttle response during sustained contact.
  const forwardA=(sa*jx+ca*jz)*ma,forwardB=-(sb*jx+cb*jz)*mb;
  d.speed[i]+=forwardA;d.speed[j]+=forwardB;
  if(closing>tune.bounceThreshold){
    d.pitchRate[i]+=forwardA*tune.pitchImpulse;
    d.pitchRate[j]+=forwardB*tune.pitchImpulse;
    d.rollRate[i]-=(ca*jx-sa*jz)*ma*tune.rollImpulse;
    d.rollRate[j]+=(cb*jx-sb*jz)*mb*tune.rollImpulse;
  }
  return true;
}

export function resolveCars(d,driver,turn){
  const vehicles=d.world.vehicles;
  // A correction against the third car may close the first pair again.
  for(let pass=0;pass<tune.passes;pass++){
    let touched=false;
    for(let i=0;i<vehicles.length;i++){
      const a=vehicles[i];
      if(a.kind!==0)continue;
      for(let j=i+1;j<vehicles.length;j++){
        const b=vehicles[j];
        if(b.kind===0 && resolve(d,a.id,b.id,carTypes[a.body],carTypes[b.body],driver,turn))touched=true;
      }
    }
    if(!touched)break;
  }
}

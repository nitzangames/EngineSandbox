import { carTypes, damageStride } from './cars.js';

export const rolloverSeconds=8, burnSeconds=6, blastRadius=11;
export function carDisabled(d,i){
  return !!(d.inverted[i] || d.fuse[i] || d.wreck[i]);
}

export function ignite(d,i,seconds=burnSeconds){
  if(d.wreck[i] || d.fuse[i]>0)return;
  d.burnDuration[i]=d.fuse[i]=seconds;
  d.steer[i]=d.braking[i]=0;
  d.damage[i]=1;
}

function falloff(distance){
  return Math.min(1,Math.max(0,(blastRadius-distance)/(blastRadius-2.5)));
}

// Resolve all fuses before applying hits. A newly ignited neighbour gets
// the same delay regardless of vehicle order. Return this tick's player hit.
export function stepFires(d,dt,x,y,z){
  for(const v of d.world.vehicles){
    if(v.kind!==0)continue;
    const i=v.id;
    if(d.wreck[i]){
      d.blastAge[i]+=dt;
    }else if(!d.fuse[i]){
      // Roof contact adds to existing collision damage even after the car
      // stops moving or the driver leaves. Start the full fuse at saturation.
      if(d.inverted[i] && !d.airborne[i]){
        d.damage[i]+=dt/rolloverSeconds;
        if(d.damage[i]>=1-1e-8)ignite(d,i);
      }
    }else if((d.fuse[i]-=dt)<1e-8){
      d.fuse[i]=0;
      d.wreck[i]=1;
      d.blastX[i]=d.x[i];d.blastY[i]=d.y[i]+.75;d.blastZ[i]=d.z[i];
      d.crush.fill(1,i*damageStride,(i+1)*damageStride);
      d.damageRevision[i]++;
    }
  }
  let hit=0;
  for(const v of d.world.vehicles){
    const i=v.id;
    if(!d.wreck[i] || d.blastAge[i])continue;
    const bx=d.blastX[i],by=d.blastY[i],bz=d.blastZ[i];
    hit+=Math.round(110*falloff(Math.hypot(x-bx,y-by,z-bz)));
    for(const other of d.world.vehicles){
      const j=other.id;
      if(other.kind!==0 || d.wreck[j])continue;
      const spec=carTypes[other.body],dx=d.x[j]-bx,dz=d.z[j]-bz;
      const dist=Math.hypot(dx,d.y[j]+spec.roof*.5-by,dz);
      const power=falloff(dist);
      if(!power)continue;
      const kick=power*8500/(spec.mass*Math.max(.1,dist));
      d.vx[j]+=dx*kick;d.vz[j]+=dz*kick;
      d.speed[j]-=(dx*Math.sin(d.yaw[j])+dz*Math.cos(d.yaw[j]))*kick;
      d.damage[j]=Math.min(1,d.damage[j]+1.08*power);
      for(let k=j*damageStride;k<(j+1)*damageStride;k++)d.crush[k]=Math.min(1,d.crush[k]+power*.65);
      d.damageRevision[j]++;
      if(d.damage[j]>=1)ignite(d,j,2.5);
    }
  }
  return hit;
}

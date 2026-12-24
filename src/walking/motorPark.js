import { cars,carTypes } from '../cars.js';
import { overlap } from '../carContacts.js';
import { createSpatialGrid, queryGrid } from '../spatialGrid.js';
import { carDisabled } from '../carFire.js';

export const laneX=28;
export const parkCars=[
  {...cars.sprint,id:0,x:laneX,z:-4.3,yaw:0},
  {...cars.trail,id:1,x:laneX+16,z:0,yaw:Math.PI/2},
  {...cars.gt,id:2,x:laneX-5,z:-10,yaw:-Math.PI/2}
];

export const FENCE=0,BARRIER=1,LAMP=2;
function prop(style,x,z){
  const w=style===LAMP?.24:style===FENCE?3.9:2.58;
  const h=style===LAMP?4.8:style===FENCE?1.28:1.06;
  const d=style===LAMP?.24:style===FENCE?.18:.53;
  return {style,limit:style===LAMP?7:style===FENCE?3.5:2.4,
    part:{kind:'wall',breakable:true,x,y:0,z,w,h,d}};
}
export const obstacles=[
  prop(BARRIER,laneX,-17),prop(FENCE,laneX,-27),prop(LAMP,laneX+.28,-38),
  prop(BARRIER,laneX-1.35,-52),prop(BARRIER,laneX+1.35,-52),
  prop(LAMP,laneX-4.1,-17),prop(LAMP,laneX+4.1,-17),
  prop(FENCE,laneX-4.05,-27),prop(FENCE,laneX+4.05,-27),
  prop(FENCE,laneX+8,-42),prop(BARRIER,laneX+8,-32),
  prop(LAMP,laneX+7,-22)
];

export function createMotorPark(enabled,fixed){
  const list=enabled?obstacles:[],n=list.length;
  const parts=fixed??new Array(n);
  const grid=fixed && createSpatialGrid(fixed);
  const age=new Float64Array(n),vx=new Float32Array(n),vz=new Float32Array(n);
  let smashed=0,released=false;
  function reset(){
    for(let j=0;j<n;j++)parts[j]=list[j].part;
    if(!fixed)parts.length=n;
    age.fill(0);vx.fill(0);vz.fill(0);smashed=0;released=false;
  }
  function send(d){
    if(!enabled || released || carDisabled(d,1) || d.travel[1] ||
       Math.abs(d.x[1]-parkCars[1].x)>.05 || Math.abs(d.z[1])>.05)return false;
    released=true;
    d.vx[1]=-16;d.speed[1]=16;
    return true;
  }
  function blocks(x,z,margin){
    for(const p of parts){
      if(!p.w || p.y>=1.88)continue;
      const c=p.orientation?.c??1,s=p.orientation?.s??0;
      if(Math.abs(c*(x-p.x)-s*(z-p.z))<p.w/2+margin && Math.abs(s*(x-p.x)+c*(z-p.z))<p.d/2+margin)return true;
    }
    return false;
  }
  function blockedRoll(x,z,c,s,w,l){
    for(const p of parts)if(p.w && p.y<1.88 && overlap(p.x-x,p.z-z,c,s,w,l,p.orientation?.c??1,p.orientation?.s??0,p.w/2,p.d/2))return true;
    return false;
  }
  function tick(d,dt){
    let count=0;
    for(let j=0;j<n;j++){
      if(age[j]){age[j]+=dt;continue;}
      const {part:p,limit}=list[j];
      for(const v of d.world.vehicles){
        if(v.kind!==0)continue;
        const i=v.id,spec=carTypes[v.body],hit=d.carHit;
        if(d.y[i]>=p.h || Math.abs(p.z-d.z[i])>4 || Math.abs(p.x-d.x[i])>5)continue;
        if(!overlap(p.x-d.x[i],p.z-d.z[i],Math.cos(d.yaw[i]),Math.sin(d.yaw[i]),
          spec.width/2,spec.length/2,1,0,p.w/2,p.d/2,hit))continue;
        const speed=d.vx[i]*hit.nx+d.vz[i]*hit.nz;
        if(speed>=limit){
          age[j]=dt;smashed++;
          vx[j]=d.vx[i];vz[j]=d.vz[i];
          const scale=1-Math.min(.52,limit*.46/speed)*1200/spec.mass;
          d.vx[i]*=scale;d.vz[i]*=scale;d.speed[i]*=scale;
          d.pitchRate[i]-=.09*limit;
          d.damage[i]=Math.min(1,d.damage[i]+limit*.012);
          break;
        }
        // A slow nudge cannot push through the intact prop.
        d.x[i]-=hit.nx*(hit.depth+.0001);d.z[i]-=hit.nz*(hit.depth+.0001);
        if(speed>0){
          d.vx[i]-=hit.nx*speed;d.vz[i]-=hit.nz*speed;
          d.speed[i]=-d.vx[i]*Math.sin(d.yaw[i])-d.vz[i]*Math.cos(d.yaw[i]);
        }
      }
      if(!age[j])parts[count++]=p;
    }
    if(!fixed)parts.length=count;
    else for(const v of d.world.vehicles){
      if(v.kind!==0)continue;
      const i=v.id,spec=carTypes[v.body],hit=d.carHit,c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
      const count=queryGrid(grid,d.x[i],d.z[i],3);
      for(let j=0;j<count;j++){
        const p=fixed[grid.nearby[j]];
        if(!p.w || p.y>=d.y[i]+spec.roof || p.y+p.h<=d.y[i])continue;
        if(!overlap(p.x-d.x[i],p.z-d.z[i],c,s,spec.width/2,spec.length/2,
          p.orientation?.c??1,p.orientation?.s??0,p.w/2,p.d/2,hit))continue;
        d.x[i]-=hit.nx*(hit.depth+.0001);d.z[i]-=hit.nz*(hit.depth+.0001);
        const speed=Math.max(0,d.vx[i]*hit.nx+d.vz[i]*hit.nz);
        d.vx[i]-=hit.nx*speed;d.vz[i]-=hit.nz*speed;
        d.speed[i]=-d.vx[i]*s-d.vz[i]*c;
      }
    }
  }
  reset();
  return {enabled,list,age,vx,vz,parts,reset,tick,blocks,blockedRoll,send,get smashed(){return smashed;},get released(){return released;}};
}

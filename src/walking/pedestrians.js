import { angle, approach, clamp, smooth } from '../balance.js';
import { carTypes } from '../cars.js';
import { createBlockRoutes,requestPassage } from './blockRoutes.js';
import { JOG_STRIDE,runStride,STEP,STRIDE } from './controller.js';
import { allowedTravel } from './course.js';
import { sweepGround } from './ground.js';
import { walks, allocatePedestrians } from './cityData.js';
export { pedestrianCount } from './cityData.js';

export function createPedestrians(b,plan=createBlockRoutes(b)){
  const p=allocatePedestrians(b,plan);
  resetPedestrians(p);
  return p;
}
export function resetPedestrians(p){
  for(let i=0;i<walks.length;i++){
    const a=walks[i][0],b=walks[i][1];
    p.x[i]=p.px[i]=a[0];p.z[i]=p.pz[i]=a[1];
    p.yaw[i]=p.oldYaw[i]=Math.atan2(b[0]-a[0],b[1]-a[1]);
    p.phase[i]=p.oldPhase[i]=i*.37;
    p.gaze[i]=p.oldGaze[i]=p.bank[i]=p.oldBank[i]=0;
    p.goal[i]=1;p.nav[i]=p.wait[i]=p.panic[i]=p.speed[i]=p.oldSpeed[i]=p.visits[i]=0;
  }
}
export function startle(p,x,z){
  for(let i=0;i<walks.length;i++)if((p.x[i]-x)**2+(p.z[i]-z)**2<18*18){
    p.panic[i]=2.3+i*.07;p.threatX[i]=x;p.threatZ[i]=z;p.wait[i]=0;
  }
}
export function gaitStride(speed){
  const jog=smooth(1.32,2.75,speed),run=smooth(2.75,4.15,speed);
  return STRIDE+(JOG_STRIDE-STRIDE)*jog+(runStride(speed)-JOG_STRIDE)*run;
}

export function stepPedestrians(p,player,d,squad){
  p.px.set(p.x);p.pz.set(p.z);p.oldSpeed.set(p.speed);p.oldPhase.set(p.phase);p.oldYaw.set(p.yaw);
  p.oldGaze.set(p.gaze);p.oldBank.set(p.bank);
  for(let i=0;i<walks.length;i++){
    const x=p.px[i],z=p.pz[i],route=walks[i],goal=route[p.goal[i]];
    p.nav[i]-=STEP;p.wait[i]=Math.max(0,p.wait[i]-STEP);
    p.panic[i]=Math.max(0,p.panic[i]-STEP);
    if(d)for(const v of d.world.vehicles){
      const j=v.id,rx=x-d.x[j],rz=z-d.z[j],u=d.vx[j],w=d.vz[j],v2=u*u+w*w;
      const t=(rx*u+rz*w)/Math.max(.1,v2);
      if(v2<4 || t<0 || t>1.6 || (rx-u*t)**2+(rz-w*t)**2>5.3)continue;
      // Run perpendicular to the predicted bumper path, away from its centre.
      const sign=rx*w-rz*u>=0?1:-1;
      p.panic[i]=.9;p.threatX[i]=x-sign*w;p.threatZ[i]=z+sign*u;p.wait[i]=0;
    }
    if(!p.panic[i] && Math.hypot(x-goal[0],z-goal[1])<.48){
      p.goal[i]=(p.goal[i]+1)%route.length;p.wait[i]=.35+.17*i;p.visits[i]++;p.nav[i]=0;
    }
    if(p.nav[i]<=0){
      const q=p.plan(x,z,0,goal[0],goal[1],0);
      p.tx[i]=q.x;p.tz[i]=q.z;p.nav[i]=.31;
    }
    let dx=p.tx[i]-x,dz=p.tz[i]-z;
    if(p.panic[i]){dx=x-p.threatX[i];dz=z-p.threatZ[i];p.nav[i]=.08;}
    const len=Math.max(.001,Math.hypot(dx,dz));
    if(len<.37)p.nav[i]=0;
    dx/=len;dz/=len;
    const waiting=requestPassage(p.b.doors,x,z,x+dx*2.1,z+dz*2.1);
    let sx=0,sz=0;
    for(let k=-1;k<walks.length+(squad?.actors.length??0);k++){
      if(i===k)continue;
      const other=k<0?player:k>=walks.length?squad.actors[k-walks.length]:undefined;
      if(other && other.groundY+other.y>1.65)continue;
      const u=x-(other?other.x:p.px[k]),v=z-(other?other.z:p.pz[k]);
      const r=Math.max(.01,Math.hypot(u,v));
      if(r>1.6)continue;
      const force=Math.max(0,1.22-r)*2.7/r;
      sx+=u*force;sz+=v*force;
      if(dx*u+dz*v<0 && Math.abs(dx*v-dz*u)<.65){sx+=dz*(1.6-r);sz-=dx*(1.6-r);}
    }
    if(d)for(const v of d.world.vehicles){
      if(v.kind!==0)continue;
      const j=v.id,spec=carTypes[v.body],c=Math.cos(d.yaw[j]),s=Math.sin(d.yaw[j]);
      const u=(x-d.x[j])*c-(z-d.z[j])*s,vz=(x-d.x[j])*s+(z-d.z[j])*c;
      const a=spec.width/2+.82-Math.abs(u),h=spec.length/2+.82-Math.abs(vz);
      if(a<=0 || h<=0)continue;
      const across=a<h?Math.sign(u)*a*4:0,along=h<=a?Math.sign(vz)*h*4:0;
      sx+=across*c+along*s;sz+=along*c-across*s;
    }
    dx+=sx;dz+=sz;
    const norm=Math.max(1,Math.hypot(dx,dz));
    const pace=waiting || p.wait[i]?0:p.panic[i]?4.15:1.16+.067*(i%5);
    const step=(p.speed[i]+clamp(pace-p.speed[i],-.19,.135))*STEP/norm;
    const b=p.b;
    const nx=sweepGround(x,allowedTravel(x,x+dx*step,z,1.88,true,b.parts,0),z,true,.2,.37,b.surfaces);
    const nz=sweepGround(z,allowedTravel(z,z+dz*step,nx,1.88,false,b.parts,0),nx,false,.2,.37,b.surfaces);
    const distance=Math.hypot(nx-x,nz-z);
    p.x[i]=nx;p.z[i]=nz;p.speed[i]=distance/STEP;
    const heading=distance>1e-5 ? Math.atan2(nx-x,nz-z) : Math.atan2(dx,dz);
    const rate=p.panic[i] ? .175 : .122;
    const turn=distance>1e-5 ? clamp(.34*angle(heading-p.yaw[i]),-rate,rate) : 0;
    p.yaw[i]+=turn;
    // Look toward the next path before stepping away from a shop. When
    // startled, keep the gaze ahead of the turn until the feet catch up.
    const ready=1-smooth(.18,.64,p.wait[i]);
    const look=clamp(angle(heading-p.yaw[i])*.69,-.65,.65)*ready;
    p.gaze[i]=approach(p.gaze[i],look,p.panic[i] ? 14 : 9,STEP);
    const lean=clamp(turn/(4*STEP),-1,1)*smooth(.5,3.7,p.speed[i]);
    p.bank[i]=approach(p.bank[i],lean,10,STEP);
    p.phase[i]+=distance/gaitStride(p.speed[i]);
  }
}

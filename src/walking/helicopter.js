import { HELI } from '../aircraft.js';
import { clamp, smooth } from '../balance.js';
import { aircraftClearance } from './aerodynamics.js';

const gravity=9.81;

// Continuous yaw, pitch and bank keep rotations smooth through a full turn.
// Supply the same YXZ attitude to the door, skids, horizon and rotor thrust.
function attitude(d,i){
  const x=d.pitch[i]/2,y=d.yaw[i]/2,z=d.roll[i]/2;
  const cx=Math.cos(x),sx=Math.sin(x),cy=Math.cos(y),sy=Math.sin(y),cz=Math.cos(z),sz=Math.sin(z);
  d.qx[i]=sx*cy*cz+cx*sy*sz;
  d.qy[i]=cx*sy*cz-sx*cy*sz;
  d.qz[i]=cx*cy*sz-sx*sy*cz;
  d.qw[i]=cx*cy*cz+sx*sy*sz;
}

function tilt(angle,target,step){
  const gap=target-angle;
  return angle+clamp(Math.atan2(Math.sin(gap),Math.cos(gap)),-step,step);
}

// Horizontal speed and its world direction persist through a pedal turn.
// Vertical velocity stays independent so a hover has no implied heading.
export function stepHelicopter(f,forward,turn,lift,bank,dt){
  const i=HELI,d=f.current,occupied=f.pilot===i,assisted=occupied && f.hoverAssist;
  const power=smooth(.52,.94,d.rpm[i]),air=d.y[i]>0;
  let vx=d.speed[i]*d.fx[i],vz=d.speed[i]*d.fz[i],vy=f.vy[i];
  if(air)d.yaw[i]-=dt*(occupied?turn*1.52*power:.72*(1-power));
  const s=Math.sin(d.yaw[i]),c=Math.cos(d.yaw[i]);
  if(assisted){
    // Blend forward and lateral demands in the disk plane, with a finite
    // acceleration budget for cornering, braking and returning to hover.
    const scale=air?power/Math.max(1,Math.hypot(bank,forward)):0;
    const along=forward*(forward>0?18:9)*scale,across=bank*13*scale;
    const dx=c*across-s*along-vx,dz=-s*across-c*along-vz;
    const rate=air?9:30,change=Math.hypot(dx,dz);
    const k=change>rate*dt?rate*dt/change:1;
    vx+=dx*k;vz+=dz*k;
    vy+=clamp(lift*6*power-vy,-12*dt,12*dt);
    const fade=smooth(0,2.8,d.y[i]);
    const pitch=clamp((s*dx+c*dz)*.03-along*.009,-.46,.46);
    const roll=clamp((s*dz-c*dx)*.04-across*.014,-.58,.58);
    d.pitch[i]=tilt(d.pitch[i],pitch*fade,dt*1.85);
    d.roll[i]=tilt(d.roll[i],roll*fade,dt*2.3);
  }else if(air){
    // Free cyclic control. Centring the stick stops rotation and leaves
    // the disk tilted. An abandoned helicopter has no governor or pilot.
    d.pitch[i]-=dt*(occupied?forward*1.45*power:.19);
    d.roll[i]-=dt*(occupied?bank*2.1*power:.32);
  }
  attitude(d,i);
  if(!assisted){
    const x=d.qx[i],y=d.qy[i],z=d.qz[i],w=d.qw[i];
    const thrust=occupied?power*(gravity+lift*8):gravity*d.rpm[i]**2;
    const drag=1+dt*.01*d.speed[i];
    vx=(vx+dt*thrust*2*(x*y-w*z))/drag;
    vz=(vz+dt*thrust*2*(y*z+w*x))/drag;
    vy=(vy+dt*(thrust*(1-2*(x*x+z*z))-gravity))/(1+dt*.024*Math.abs(vy));
  }
  f.vy[i]=vy;
  const speed=d.speed[i]=Math.hypot(vx,vz);
  d.fx[i]=speed?vx/speed:0;d.fz[i]=speed?vz/speed:-1;
  d.x[i]+=vx*dt;d.z[i]+=vz*dt;
  d.y[i]+=vy*dt;
  if(d.y[i]<8 && aircraftClearance(f,i)<=0){
    const upright=1-2*(d.qx[i]**2+d.qz[i]**2);
    if(!occupied || upright<.96 || vy< -7)return true;
    d.y[i]=f.vy[i]=d.pitch[i]=d.roll[i]=0;
    if(!assisted)d.speed[i]=0;
    attitude(d,i);
  }
  return false;
}

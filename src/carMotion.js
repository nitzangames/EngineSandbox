import { flatCount, slideTurn } from './carGrip.js';
import { carDisabled } from './carFire.js';
import { approach, clamp } from './balance.js';
import { overlap, resolveCars } from './carContacts.js';
import { rideRamp, settleJump } from './carJumps.js';
import { carContact as tune, carTypes } from './cars.js';

export { vehicleColumns } from './vehicleData.js';

export function overlapsVehicle(d,id,x,y,z,
  cs,sn,w,l,h){
  for(const v of d.world.vehicles){
    const j=v.id;
    if(j===id||d.y[j]>y+h||Math.abs(d.x[j]-x)>6||Math.abs(d.z[j]-z)>6)continue;
    const other=v.kind===0?carTypes[v.body]:null;
    if(y>=d.y[j]+(other?.roof??2))continue;
    if(overlap(x-d.x[j],z-d.z[j],cs,sn,w,l,Math.cos(d.yaw[j]),Math.sin(d.yaw[j]),
      other?other.width/2:.92,other?other.length/2:1.85))return true;
  }
  return false;
}
function power(d,i,spec,forward,steer,down,dt){
  const speed=d.speed[i],abs=Math.abs(speed);
  const braking=down||forward*speed<-.05;
  const count=flatCount(d.flats[i]);
  const drag=.74+.24*abs+count*1.25+(d.handbrake[i]?5.5:0);
  const thrust=braking?0:forward*spec.acceleration*(1-.132*count)*(d.handbrake[i]?.55:1);
  const decel=braking?(18+abs*.9)*(1-.14*count):drag;
  d.speed[i]=clamp(Math.sign(speed)*Math.max(0,abs-decel*dt)+thrust*dt,-8,spec.maxSpeed);
  d.braking[i]=Number(braking || d.handbrake[i]);
  // Steering eases into a smaller lock at speed. Wheel rotation and the
  // body use the same signed angle, including while reversing.
  const lock=spec.steer*(1-.19*flatCount(d.flats[i]&3))/(1+.0045*speed*speed);
  d.steer[i]=approach(d.steer[i],-steer*lock,12,dt);
  return speed*Math.tan(d.steer[i])/(2*spec.axle);
}

function traction(d,i,spec,heading,dt){
  const grip=(d.handbrake[i]?3.1:d.braking[i]?16:spec.grip)*(1-.17*flatCount(d.flats[i]));
  if(d.handbrake[i]){
    // Dissipate sliding energy even when the tyres point across the velocity.
    const loss=Math.exp(-.29*dt);
    d.vx[i]*=loss;d.vz[i]*=loss;
  }
  d.vx[i]=approach(d.vx[i],-Math.sin(heading)*d.speed[i],grip,dt);
  d.vz[i]=approach(d.vz[i],-Math.cos(heading)*d.speed[i],grip,dt);
  if(!d.speed[i] && d.braking[i] && d.vx[i]**2+d.vz[i]**2<4)d.vx[i]=d.vz[i]=0;
}

// The tyre force acts below the centre of gravity. The change in axle
// load is m*a*height/wheelbase. Divide by each axle's static load to get
// spring travel (mass cancels), with bump stops before the arches.
function weightTransfer(spec,acceleration){
  const shift=acceleration*spec.cgHeight/(9.81*2*spec.axle);
  const travel=.072*shift/(spec.frontWeight*(1-spec.frontWeight));
  return clamp(travel,-.155,.155)/(2*spec.axle);
}

// On the practice floor all cars advance together, including unoccupied
// cars still skidding or in flight after a collision or a moving exit.
export function driveFleet(d,driver,input,dt){
  const {vehicles,traffic}=d.world;
  let turn=0,advance=0;
  for(const v of vehicles){
    if(v.kind!==0)continue;
    const i=v.id,spec=carTypes[v.body];
    const vx=d.vx[i],vz=d.vz[i];
    if(traffic)traffic.turn[i]=0;
    d.spin[i]=Math.sign(d.spin[i])*Math.max(0,Math.abs(d.spin[i])*(1-tune.spinDrag*dt)-dt*.65);
    d.handbrake[i]=Number(i===driver && !!input.handbrake && !d.airborne[i] && !carDisabled(d,i));
    if(d.airborne[i]){
      // Steering, engine thrust and braking require tyre contact.
      d.braking[i]=0;
    }else if(traffic && i>0 && i<traffic.end && !carDisabled(d,i)){
      const rate=power(d,i,spec,traffic.gas[i],traffic.steer[i],!!traffic.brake[i],dt);
      traffic.turn[i]=rate;
      traction(d,i,spec,d.yaw[i]+(rate+d.spin[i])*dt,dt);
    }else if(i===driver && !carDisabled(d,i)){
      turn=power(d,i,spec,input.forward,input.steer,input.down,dt)+slideTurn(d,i,input.steer,dt);
      if(d.grade[i] && input.forward*d.speed[i]>0){
        const slope=d.grade[i]*Math.cos(d.yaw[i]);
        d.speed[i]-=9.81*slope*dt/Math.hypot(1,slope);
      }
      traction(d,i,spec,d.yaw[i]+(turn+d.spin[i])*dt,dt);
    }else{
      const speed=Math.sqrt(d.vx[i]**2+d.vz[i]**2);
      if(speed){
        const drag=Math.max(0,1-(d.inverted[i]?11.5:tune.skidDecel)*dt/speed);
        d.vx[i]*=drag;d.vz[i]*=drag;
      }
    }
    if(!d.airborne[i] && !d.inverted[i]){
      const acceleration=(-(d.vx[i]-vx)*Math.sin(d.yaw[i])-(d.vz[i]-vz)*Math.cos(d.yaw[i]))/dt;
      d.pitchRate[i]+=tune.spring*weightTransfer(spec,acceleration)*dt;
    }
    const rate=Math.abs(d.spin[i]+(i===driver?turn:traffic?.turn[i]??0));
    advance=Math.max(advance,Math.sqrt(d.vx[i]**2+d.vz[i]**2)+rate*(spec.length+spec.width)/2);
  }
  const steps=Math.max(1,Math.ceil(advance*dt/tune.maxAdvance)),h=dt/steps;
  for(let step=0;step<steps;step++){
    for(const v of vehicles){
      if(v.kind!==0)continue;
      const i=v.id,x=d.x[i],z=d.z[i];
      d.x[i]+=d.vx[i]*h;d.z[i]+=d.vz[i]*h;
      d.yaw[i]+=(d.spin[i]+(i===driver?turn:traffic?.turn[i]??0))*h;
      if(d.world.ramps)rideRamp(d,i,carTypes[v.body],x,z,h);
    }
    resolveCars(d,driver,turn);
  }
  let coasting=false;
  for(const v of vehicles){
    if(v.kind!==0)continue;
    const i=v.id,fx=-Math.sin(d.yaw[i]),fz=-Math.cos(d.yaw[i]);
    settleJump(d,i,dt);
    if((i!==driver && (!traffic || !i || i>=traffic.end)) || carDisabled(d,i))d.speed[i]=fx*d.vx[i]+fz*d.vz[i];
    if(!d.inverted[i])d.travel[i]+=(d.x[i]-d.px[i])*fx+(d.z[i]-d.pz[i])*fz;
    // Small underdamped suspension response in the body frame.
    const lateral=d.vx[i]*Math.cos(d.yaw[i])-d.vz[i]*Math.sin(d.yaw[i]);
    const bank=d.airborne[i] || d.inverted[i]?0:-d.steer[i]*d.speed[i]*.006+
      (i===driver?clamp(lateral*.008,-.105,.105):0);
    d.pitchRate[i]-=(tune.spring*d.pitch[i]+tune.damping*d.pitchRate[i])*dt;
    d.rollRate[i]-=(tune.spring*(d.roll[i]-bank)+tune.damping*d.rollRate[i])*dt;
    d.pitch[i]+=d.pitchRate[i]*dt;
    d.roll[i]+=d.rollRate[i]*dt;
    if(Math.abs(d.pitch[i])+Math.abs(d.pitchRate[i])<.0001)d.pitchRate[i]=d.pitch[i]=0;
    if(!bank && Math.abs(d.roll[i])+Math.abs(d.rollRate[i])<.0001)d.rollRate[i]=d.roll[i]=0;
    if(i!==driver && (d.vx[i] || d.vz[i] || d.spin[i] || d.pitch[i] || d.roll[i] || d.airborne[i] ||
      d.compression[i] || d.landed[i] || d.bank[i]!==d.inverted[i]*Math.PI || d.bankRate[i]))coasting=true;
  }
  return coasting;
}

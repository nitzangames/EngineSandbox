import { STEP } from '../walking/controller.js';

// How a seated driver gives with the car. Everything here is presentation:
// it reads the vehicle columns and never writes them.
const roadOmega=12, roadDamping=.55;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const ease=(from,to,rate,dt)=>to+(from-to)*Math.exp(-rate*dt);

export function createDriverMotion(count){
  const time=new Float64Array(count).fill(NaN);
  const paced=new Float64Array(count),wheel=new Float64Array(count),look=new Float64Array(count);
  const lean=new Float64Array(count),leanRate=new Float64Array(count);
  const pitch=new Float64Array(count),pitchRate=new Float64Array(count);
  const gas=new Float64Array(count);
  const pose={wheel:0,look:0,lean:0,pitch:0,buzz:0,gas:0,brake:0};
  // Exact underdamped step, so 30, 60 and 144 Hz land on the same curve.
  let rate=0;
  function spring(value,velocity,target,dt){
    const w=roadOmega,z=roadDamping,wd=w*Math.sqrt(1-z*z);
    const y=value-target,decay=Math.exp(-z*w*dt),c=Math.cos(wd*dt),s=Math.sin(wd*dt);
    rate=decay*(velocity*c-(w*w*y+z*w*velocity)/wd*s);
    return target+decay*(y*c+(velocity+z*w*y)/wd*s);
  }
  function reset(i){
    time[i]=NaN;wheel[i]=look[i]=lean[i]=leanRate[i]=pitch[i]=pitchRate[i]=gas[i]=0;
  }
  // now is simulation time at the drawn frame. lock is the car's full lock.
  function step(i,d,lock,now){
    const speed=d.speed[i];
    const dt=Number.isFinite(time[i])?clamp(now-time[i],0,.1):0;
    if(!Number.isFinite(time[i]))paced[i]=speed;
    time[i]=now;
    // Forward acceleration from a short trailing average of the speed.
    const along=(speed-paced[i])/.09;
    paced[i]=ease(paced[i],speed,1/.09,dt);
    const turn=Math.atan2(Math.sin(d.yaw[i]-d.prevYaw[i]),Math.cos(d.yaw[i]-d.prevYaw[i]))/STEP;
    const across=speed*turn;
    // Lock narrows with speed. Recover most of it so the hands still show
    // the correction on a fast bend.
    const input=clamp(d.steer[i]*(1+.0025*speed*speed)/lock,-1,1);
    wheel[i]=ease(wheel[i],input,13,dt);
    // Eyes go into the corner ahead of the hands and the car. Backing up,
    // turn to look past the shoulder.
    const back=clamp((-speed-.5)/1.5,0,1);
    look[i]=ease(look[i],.62*input*(1-back)-.95*back,back?6:16,dt);
    // The trunk is thrown out of a bend, back under power and forward on
    // the brakes, then settles through a soft spring.
    lean[i]=spring(lean[i],leanRate[i],clamp(-.011*across,-.12,.12),dt);leanRate[i]=rate;
    pitch[i]=spring(pitch[i],pitchRate[i],clamp(.012*along,-.13,.05),dt);pitchRate[i]=rate;
    const brake=d.braking[i]?1:0;
    gas[i]=ease(gas[i],brake?0:along>1?1:Math.abs(speed)>2?.4:0,14,dt);
    pose.wheel=wheel[i];pose.look=look[i];pose.lean=lean[i];pose.pitch=pitch[i];
    pose.gas=gas[i];pose.brake=brake;
    pose.buzz=(Math.sin(47*now)+.6*Math.sin(31*now+1.3))*.0042*Math.min(1,Math.abs(speed)/18);
    return pose;
  }
  return {step,reset};
}

import { aircraft, PLANE } from '../aircraft.js';
import { clamp, smooth } from '../balance.js';

export const takeoffSpeed=20, pivotHeight=1.4;
const gravity=9.81;

// One trainer. The velocity frame has its -Z axis along the airspeed
// vector. Rotate lift with the wing, then integrate the change in velocity
// direction in that frame. No Euler angles enter the integration.
function attitude(f) {
  const m=f.plane,d=f.current,i=PLANE;
  // Wind axes to fuselage via angle of attack and sideslip.
  const a=Math.sin(m.attack/2),b=Math.cos(m.attack/2),c=Math.sin(m.slip/2),e=Math.cos(m.slip/2);
  const x=m.x*b+m.w*a,y=m.y*b+m.z*a,z=m.z*b-m.y*a,w=m.w*b-m.x*a;
  const qx=d.qx[i]=x*e-z*c,qy=d.qy[i]=y*e+w*c,qz=d.qz[i]=z*e+x*c,qw=d.qw[i]=w*e-y*c;
  // Canonical YXZ only for the existing yaw-aligned collision projections,
  // instrument readouts and the parked walking surfaces.
  const sinPitch=2*(qw*qx-qy*qz);
  d.pitch[i]=Math.asin(clamp(sinPitch,-1,1));
  if(Math.abs(sinPitch)>.99999999){
    d.roll[i]=0;
    d.yaw[i]=2*Math.atan2(qy,qw);
  }else{
    d.yaw[i]=Math.atan2(2*(qx*qz+qw*qy),1-2*(qx*qx+qy*qy));
    d.roll[i]=Math.atan2(2*(qx*qy+qw*qz),1-2*(qx*qx+qz*qz));
  }
  d.fx[i]=-2*(m.x*m.z+m.w*m.y);
  d.fy[i]=2*(m.w*m.x-m.y*m.z);
  d.fz[i]=2*(m.x*m.x+m.y*m.y)-1;
  d.power[i]=m.throttle;
  d.load[i]=m.load;
  d.aileron[i]=m.rollRate*.14;
  d.elevator[i]=-m.deflection*2;
  d.rudder[i]=-m.slip*3;
}

export function launchPlane(f) {
  const m=f.plane,d=f.current;
  f.pilot=PLANE;
  m.throttle=1;m.grounded=false;m.load=1;
  d.speed[PLANE]=46;d.y[PLANE]=150;d.z[PLANE]=90;d.rpm[PLANE]=1;
  m.attack=gravity/(.13*46**2)-.035;
  attitude(f);
}

function rotatePath(m,pitch,yaw,roll,dt) {
  const {x,y,z,w}=m;
  const h=dt*.5;
  const a=x+h*(w*pitch+y*roll-z*yaw),b=y+h*(w*yaw+z*pitch-x*roll);
  const c=z+h*(w*roll+x*yaw-y*pitch),d=w-h*(x*pitch+y*yaw+z*roll);
  const norm=1/Math.sqrt(a*a+b*b+c*c+d*d);
  m.x=a*norm;m.y=b*norm;m.z=c*norm;m.w=d*norm;
}

// Lowest point of each rotated volume relative to the wheel datum. Ground
// clearance must include the wing tips, propeller and fin when inverted.
export function aircraftClearance(f,i) {
  const d=f.current;
  const x=d.qx[i],y=d.qy[i],z=d.qz[i],w=d.qw[i];
  const rx=2*(x*y+w*z),uy=1-2*(x*x+z*z),bz=2*(y*z-w*x);
  let low=Infinity;
  for(const b of aircraft[i].hull){
    const centre=pivotHeight+rx*b.x+uy*(b.y+b.h/2-pivotHeight)+bz*b.z;
    low=Math.min(low,centre-(Math.abs(rx)*b.w+Math.abs(uy)*b.h+Math.abs(bz)*b.d)/2);
  }
  return d.y[i]+low;
}

export function planeClearance(f){return aircraftClearance(f,PLANE);}

function onWheels(f,turn,brake,dt) {
  const m=f.plane,d=f.current,i=PLANE;
  const speed=d.speed[i];
  const heading=d.yaw[i]-clamp(turn,-1,1)*Math.min(.74,speed*.23)*dt;
  m.x=m.z=m.rollRate=m.slip=m.deflection=0;
  m.y=Math.sin(heading/2);m.w=Math.cos(heading/2);
  m.attack=0;m.grounded=true;m.stall=false;m.load=0;
  f.vy[i]=d.y[i]=0;
  d.speed[i]=Math.max(0,speed+dt*(10*m.throttle-.7-.0038*speed*speed-10*brake));
  const travel=(speed+d.speed[i])*.5*dt;
  d.wheel[i]+=travel;
  d.x[i]-=Math.sin(heading)*travel;d.z[i]-=Math.cos(heading)*travel;
  attitude(f);
}

// Control inputs change throttle setting, aileron, elevator and rudder.
// The coefficients are tuned for the sandbox's small practice field.
export function stepPlane(f,throttle,aileron,elevator,rudder,dt) {
  const m=f.plane,d=f.current,i=PLANE;
  m.throttle=clamp(m.throttle+throttle*dt*1.55,0,1);
  const v=d.speed[i],v2=v*v;
  if(m.grounded && (v<takeoffSpeed || elevator<=0)) {
    onWheels(f,aileron+rudder,Math.max(0,-throttle),dt);
    return;
  }
  m.grounded=false;
  const control=smooth(6,24,v);
  const rollTarget=-aileron*2.6*control;
  m.rollRate+=(rollTarget-m.rollRate)*(1-Math.exp(-9*dt));
  m.slip+=(-rudder*.125*control-m.slip)*(1-Math.exp(-6*dt));
  // Incidence is trimmed near one positive g. The lift vector follows the
  // airframe even during an inverted pass. No altitude or bank hold.
  const thrust=m.throttle*Math.max(0,10-.068*v);
  // Windmilling drag and longitudinal stability give the unpowered
  // trainer a gliding trim. The elevator remains live through the flare.
  const forwardY=2*(m.w*m.x-m.y*m.z);
  const trimLift=gravity-(1-m.throttle)*(2.7+clamp(14*forwardY,-3,3));
  const trim=clamp((trimLift-.035*.13*v2)/(.13*v2+thrust),-.03,.155);
  const rotationRoom=.28+.72*smooth(0,2,d.y[i]);
  const input=elevator*(elevator>0?.21*rotationRoom:.19);
  m.deflection+=(input-m.deflection)*(1-Math.exp(-7*dt));
  m.attack=trim+m.deflection;
  const separation=smooth(.265,.36,Math.abs(m.attack));
  m.stall=separation>.46 || v<15;
  const lift=clamp(.13*v2*(m.attack+.035)*(1-.72*separation),-4.5*gravity,6.5*gravity);
  const side=-m.slip*.055*v2;
  const drag=v2*(.0031+.0035*(1-m.throttle)+.038*m.attack*m.attack+.07*m.slip*m.slip+.012*separation);
  m.load=lift/gravity;
  // World up projected onto the current right, up and forward axes.
  const rightY=2*(m.x*m.y+m.w*m.z),upY=1-2*(m.x*m.x+m.z*m.z);
  const speed=Math.max(1,v+dt*(thrust*Math.cos(m.attack)-drag-gravity*forwardY));
  const mid=(speed+v)*.5;
  const pitchRate=(lift+thrust*Math.sin(m.attack)-gravity*upY)/mid;
  const yawRate=(gravity*rightY-side)/mid;
  rotatePath(m,pitchRate,yawRate,m.rollRate,dt);
  attitude(f);
  d.speed[i]=speed;
  f.vy[i]=speed*d.fy[i];
  d.x[i]+=mid*dt*d.fx[i];
  d.y[i]+=dt*(v*forwardY+f.vy[i])*.5;
  d.z[i]+=mid*dt*d.fz[i];
  if(d.y[i]<7 && planeClearance(f)<=0){
    const upright=Math.abs(d.roll[i])<.28 && d.pitch[i]>-.16 && d.pitch[i]<.34;
    if(!upright || f.vy[i]<-5.5 || f.pilot!==PLANE)return true;
    onWheels(f,0,0,0);
  }
}

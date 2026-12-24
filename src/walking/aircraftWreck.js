import { aircraft, PLANE, section, heliSection } from '../aircraft.js';
import { clamp } from '../balance.js';
import { pivotHeight } from './aerodynamics.js';

function snapshot(w){
  const p=w.previous,d=w.current;
  p.x.set(d.x);p.y.set(d.y);p.z.set(d.z);
  p.yaw.set(d.yaw);p.pitch.set(d.pitch);p.roll.set(d.roll);
}
function clearPose(p){
  p.x.fill(0);p.y.fill(0);p.z.fill(0);
  p.yaw.fill(0);p.pitch.fill(0);p.roll.fill(0);
}
export function clearWreck(w,parts){
  w.active=false;w.age=0;
  clearPose(w.previous);clearPose(w.current);clearPose(w.velocity);
  for(let j=0;j<w.current.x.length;j++){
    const p=parts[w.first+j];
    p.x=p.y=p.z=p.w=p.h=p.d=p.orientation.s=0;p.orientation.c=1;
  }
}

// Start every assembly exactly where its parent carried it. A share of
// approach velocity survives the hit, with lighter pieces scattering farther.
export function breakAircraft(f,i){
  const a=f.previous,w=f.wrecks[i],d=w.current,v=w.velocity,sections=aircraft[i].sections;
  w.active=true;
  const c=Math.cos(a.yaw[i]),s=Math.sin(a.yaw[i]);
  const cp=Math.cos(a.pitch[i]),sp=Math.sin(a.pitch[i]),cr=Math.cos(a.roll[i]),sr=Math.sin(a.roll[i]);
  const impulse=clamp((i===PLANE?a.speed[i]:Math.hypot(a.speed[i],f.vy[i]))*.15,2,8);
  for(let j=0;j<sections.length;j++){
    const b=sections[j],y=b.y+b.h/2-pivotHeight;
    const right=cr*b.x-sr*y,up=sr*b.x+cr*y,back=sp*up+cp*b.z;
    d.x[j]=a.x[i]+c*right+s*back;d.z[j]=a.z[i]+c*back-s*right;
    d.y[j]=a.y[i]+pivotHeight+cp*up-sp*b.z;
    d.yaw[j]=a.yaw[i];d.pitch[j]=a.pitch[i];d.roll[j]=a.roll[i];
    const kick=impulse*(j===section.cabin?.28:j>=(i===PLANE?section.prop:heliSection.rotor)?1:.74);
    const side=kick*(.78*Math.sign(b.x)+.48*Math.sin(j*13.9));
    const along=kick*(.2*b.z+.45*Math.cos(j*9));
    const carry=a.speed[i]*(.18+.07*Math.cos(j*4));
    v.x[j]=a.fx[i]*carry+c*side+s*along;
    v.z[j]=a.fz[i]*carry+c*along-s*side;
    v.y[j]=kick*(.65+.29*Math.cos(j*7.6))+Math.max(-3,i===PLANE?a.fy[i]*carry:f.vy[i]*.2);
    v.pitch[j]=kick*Math.cos(j*4.3);
    v.roll[j]=kick*Math.sin(j*2.9+.7);
    v.yaw[j]=kick*.66*Math.cos(j*9.7);
  }
  snapshot(w);
}

// Settle toward the nearest resting face without wrapping the interpolated angle.
function settle(angle,face,rate){
  const gap=face+Math.round((angle-face)/Math.PI)*Math.PI-angle;
  return angle+clamp(gap,-rate,rate);
}
// Keep a rotating piece on its support as its footprint changes. A wide
// rotor can lose a quarter metre of projected height in one settling tick.
function projectSection(p,b,pitch,roll,stay){
  const cp=Math.abs(Math.cos(pitch)),sp=Math.abs(Math.sin(pitch));
  const cr=Math.abs(Math.cos(roll)),sr=Math.abs(Math.sin(roll));
  const breadth=cr*b.h+sr*b.w;
  p.w=cr*b.w+sr*b.h;p.d=cp*b.d+sp*breadth;
  p.h=cp*breadth+sp*b.d;
  if(stay)p.h=.096+Math.abs(Math.cos(pitch)*(Math.cos(roll)*1.234+
    Math.sin(roll)*Math.sign(b.x)*2.77)+Math.sin(pitch)*.43);
}
export function stepWreck(w,parts,dt){
  if(!w.active || w.age>=6)return;
  w.age+=dt;
  snapshot(w);
  const d=w.current,v=w.velocity,sections=aircraft[w.index].sections,plane=w.index===PLANE;
  for(let j=0;j<sections.length;j++){
    const b=sections[j],p=parts[w.first+j];
    const stay=plane && (j===section.leftStay || j===section.rightStay);
    d.x[j]+=v.x[j]*dt;d.z[j]+=v.z[j]*dt;
    v.y[j]-=9.81*dt;
    d.y[j]+=v.y[j]*dt;
    d.pitch[j]+=v.pitch[j]*dt;d.yaw[j]+=v.yaw[j]*dt;d.roll[j]+=v.roll[j]*dt;
    const pitch=d.pitch[j],roll=d.roll[j];
    projectSection(p,b,pitch,roll,stay);
    const half=p.h*.5;
    let floor=0;
    for(let k=0;k<w.first;k++){
      const wall=parts[k];
      if(!wall.w || d.y[j]+half<wall.y)continue;
      const dx=d.x[j]-wall.x,dz=d.z[j]-wall.z;
      const x=wall.w/2+.12-Math.abs(dx),z=wall.d/2+.12-Math.abs(dz);
      if(x<=0 || z<=0)continue;
      if(w.previous.y[j]-half>=wall.y+wall.h-.15)floor=Math.max(floor,wall.y+wall.h);
      else if(x<z){d.x[j]+=Math.sign(dx)*x;v.x[j]*=-.35;}
      else {d.z[j]+=Math.sign(dz)*z;v.z[j]*=-.35;}
    }
    if(d.y[j]<=floor+half){
      const bounce=v.y[j]<-2;
      v.y[j]=bounce?-v.y[j]*.32:0;
      const friction=bounce?.74:.91;
      v.x[j]*=friction;v.z[j]*=friction;
      v.pitch[j]*=.65;v.yaw[j]*=.88;v.roll[j]*=.65;
      if(!bounce){
        const side=plane?j===section.fin || j===section.noseGear:j===heliSection.tail;
        const bank=stay?-Math.sign(b.x)*Math.atan2(1.234,2.77):side?Math.PI/2:0;
        d.pitch[j]=settle(pitch,plane && j===section.prop?Math.PI/2:0,dt*3.2);
        d.roll[j]=settle(roll,bank,dt*4);
        projectSection(p,b,d.pitch[j],d.roll[j],stay);
      }
      d.y[j]=floor+p.h*.5;
    }
    p.x=d.x[j];p.y=d.y[j]-p.h*.5;p.z=d.z[j];
    p.orientation.c=Math.cos(d.yaw[j]);p.orientation.s=Math.sin(d.yaw[j]);
  }
}

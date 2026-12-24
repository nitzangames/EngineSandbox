import { advanceRide, LIFT, BRAKE, COAST } from './ride.js';
export { createRide } from './ride.js';
import * as T from 'three';
import {forms,v,tau} from './forms.js';
import {groundHeightAt} from './ground.js';

const UP=v(0,1,0);
const segments=[];
let last=v(-62,2.5,34);
function cubic(c1,c2,end,name,roll=()=>0){
  const curve=new T.CubicBezierCurve3(last,v(...c1),v(...c2),v(...end));
  segments.push({curve,name,roll});last=curve.v3;
}
cubic([-62,2.5,22],[-62,2.5,10],[-62,2.5,0],'Station');
cubic([-62,2.5,-14],[-67,39,-65],[-60,44,-74],'Chain lift');
cubic([-53,49,-83],[-45,49,-87],[-37,49,-82],'Chain lift');
cubic([-33,49,-79.5],[-31,45,-78],[-29,36,-76],'Crest');
cubic([-25,18,-72],[-28,4,-66],[-16,4,-66],'First drop');
class Loop extends T.Curve {
  getPoint(t,out=v()){
    const a=t*tau;
    return out.set(-16+13*Math.sin(a)+5*t,4+13*(1-Math.cos(a)),-66+5*(a-Math.sin(a))/tau);
  }
}
segments.push({curve:new Loop(),name:'Vertical loop',roll:()=>0});last=v(-11,4,-61);
cubic([-1,4,-61],[1,14,-73],[12,14,-73],'Airtime hill',t=>-.17*Math.sin(t*Math.PI));
cubic([22,14,-73],[42,5,-65],[54,5,-52],'Heartline roll',t=>tau*(t*t*(3-2*t)));
cubic([66,5,-39],[58,3,-10],[58,3,1],'Lake dive',t=>.46*Math.sin(t*Math.PI));
cubic([58,3,17],[72,19,30],[70,19,43],'Camelback',t=>-.26*Math.sin(t*Math.PI));
cubic([68,19,56],[55,7,67],[38,6,67],'High turn',t=>.61*Math.sin(t*Math.PI));
cubic([16,4.7,67],[-4,3,67],[-24,3,67],'Lantern gallery');
cubic([-46,3,67],[-62,2.5,60],[-62,2.5,47],'Brake run',t=>.3*Math.sin(t*Math.PI));
cubic([-62,2.5,43],[-62,2.5,38],[-62,2.5,34],'Station');

let total=0;
for(const s of segments){s.curve.arcLengthDivisions=800;s.start=total;s.length=s.curve.getLength();total+=s.length;}
export const trackLength=total;
export const liftEnd=segments[2].start+segments[2].length;
export function sampleTrack(distance) {
  const d=((distance%total)+total)%total;
  const s=segments.find(seg=>d<seg.start+seg.length)??segments.at(-1);
  const t=Math.max(0,Math.min(1,(d-s.start)/s.length));
  const p=s.curve.getPointAt(t),forward=s.curve.getTangentAt(t).normalize();
  const right=s.name==='Vertical loop'?v(0,0,1).addScaledVector(forward,-forward.z).normalize():forward.clone().cross(UP).normalize();
  right.applyAxisAngle(forward,s.roll(t));
  const up=right.clone().cross(forward).normalize();
  const rot=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,forward.clone().negate()));
  return {p,forward,right,up,rot,name:s.name};
}
// Frames are baked at constant arc length. The train, front seat and steel all use the same table.
const stepCount=Math.ceil(total/.24);
const samples=Array.from({length:stepCount},(_,i)=>sampleTrack(total*i/stepCount));
export function poseAt(d,out){
  const f=(((d%total)+total)%total)/total*stepCount,i=Math.floor(f);
  const a=samples[i],b=samples[(i+1)%stepCount],u=f-i;
  out.position.lerpVectors(a.p,b.p,u);out.quaternion.slerpQuaternions(a.rot,b.rot,u);
  return a;
}
// Only the view needs vectors and orientations. Bake the slope and drive
// mode once from the same samples used to place the cars.
export const rideProfile = {
  length: total, grade: new Float64Array(stepCount), mode: new Uint8Array(stepCount)
};
for(let i=0;i<stepCount;i++){
  const {forward,name}=samples[i];
  rideProfile.grade[i]=forward.y;
  rideProfile.mode[i]=name==='Brake run'?BRAKE:name==='Chain lift'||name==='Station'?LIFT:COAST;
}
export function stepRide(ride,dt) {
  advanceRide(ride,rideProfile,dt);
}
export function buildTrack(scene) {
  const f=forms(scene),steel='#c84a2c',dark='#873225',support='#437471',bolts='#c2b99b';
  const count=Math.ceil(total/.88);
  function point(a,x,y){return a.p.clone().addScaledVector(a.right,x).addScaledVector(a.up,y);}
  for(let i=0;i<count;i++){
    const d=i*total/count,a=sampleTrack(d),b=sampleTrack((i+1)*total/count);
    for(const x of [-.82,.82]){
      f.beam(point(a,x,-.055),point(b,x,-.055),.077,steel);
      f.beam(point(a,x,-.015),point(b,x,-.015),.048,'#e2a280');
    }
    f.beam(point(a,0,-.66),point(b,0,-.66),.205,dark);
    f.beam(point(a,-.82,-.13),point(a,.82,-.13),.105,steel,'box',.15);
    for(const x of [-.77,.77]) f.beam(point(a,x,-.14),point(b,0,-.64),.059,steel);
    if(a.name==='Chain lift'){
      f.put('box',point(a,1.58,-.23),v(.97,.13,1.03),i%2?'#9b927c':'#aaa18a',a.rot);
      f.beam(point(a,1.99,.9),point(b,1.99,.9),.041,support);
      if(i%2===0)f.beam(point(a,1.99,-.31),point(a,1.99,.92),.044,support);
      f.put('box',point(a,0,.055),v(.25,.09,.53),'#534d45',a.rot);
    }
    if(i%10!==0 || (a.name==='Vertical loop' && a.p.y>12) || a.name==='Heartline roll'&&a.up.y<.65)continue;
    const joint=point(a,0,-.88),foot=joint.clone();foot.y=-2;
    const lateral=a.name==='Vertical loop'?4.6:a.p.y>19?3:.7;
    for(const sign of a.p.y>12?[-1,1]:[1]){
      const base=foot.clone().addScaledVector(v(a.right.x,0,a.right.z).normalize(),lateral*sign);
      const ground=groundHeightAt(base.x,base.z);
      base.y=ground-.32;
      const top=joint.clone().add(v(0,-.27,0)); f.beam(base,top,a.p.y>15?.31:.24,support);
      f.put('disk',v(base.x,ground+.1,base.z),v(.72,.8,.72),'#b3aea0');
      f.put('disk',v(base.x,ground+.53,base.z),v(.44,.12,.44),bolts);
    }
    f.beam(point(a,-.56,-.42),joint,.14,support); f.beam(point(a,.56,-.42),joint,.14,support);
  }
  f.flush();
}

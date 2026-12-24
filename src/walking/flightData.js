import { aircraft, fieldBuildings, PLANE } from '../aircraft.js';
import { createImpact } from './impactData.js';

// The trainer and its pilot each have one state. Every airframe and each
// detachable section has a slot in both the current and previous frames.
export const parkedPlane={x:0,y:0,z:0,w:1,rollRate:0,deflection:0,attack:0,slip:0,throttle:0,load:0,stall:false,grounded:true};
export const packedChute={open:false,fill:0,previousFill:0,bank:0,previousBank:0};
export const idleTransfer={index:-1,side:1,exiting:false,approach:0,tick:0,previous:0,x:0,z:0};

function aircraftPose(n) {
  const column=()=>new Float64Array(n);
  return {fx:column(),fy:column(),fz:column(),qx:column(),qy:column(),qz:column(),qw:column(),
    power:column(),load:column(),aileron:column(),elevator:column(),rudder:column(),
    x:column(),y:column(),z:column(),yaw:column(),pitch:column(),roll:column(),
    rotor:column(),wheel:column(),speed:column(),rpm:column()};
}

function wreckPose(count){
  const column=()=>new Float64Array(count);
  return {x:column(),y:column(),z:column(),yaw:column(),pitch:column(),roll:column()};
}
function createWreck(parts,index){
  const first=parts.length,count=aircraft[index].sections.length;
  for(let i=0;i<count;i++){
    parts.push({kind:'wall',moving:true,x:0,y:0,z:0,w:0,h:0,d:0,orientation:{c:1,s:0}});
  }
  return {index,first,active:false,age:0,current:wreckPose(count),previous:wreckPose(count),velocity:wreckPose(count)};
}

export function allocateFlight(airStart, field) {
  const n=aircraft.length;
  const parts=(field?.fixed ?? fieldBuildings).slice(),first=new Uint32Array(n+1);
  for(let i=0;i<n;i++) {
    first[i]=parts.length;
    for(const p of aircraft[i].hull)parts.push({...p,kind:'wall',moving:true,orientation:{c:1,s:0}});
  }
  first[n]=parts.length;
  const wrecks=aircraft.map((_,i)=>createWreck(parts,i));
  return {
    parts,contacts:parts,field,first,airStart,plane:{...parkedPlane},wrecks,wreck:wrecks[PLANE],bailed:false,
    hoverAssist:true,
    parachute:{...packedChute},dead:false,fatal:createImpact(),
    current:aircraftPose(n),previous:aircraftPose(n),vy:new Float64Array(n),
    gate:new Uint8Array(n),complete:new Uint8Array(n),
    transfer:{...idleTransfer},pilot:-1,side:1,impact:false,notice:'',noticeTime:0
  };
}

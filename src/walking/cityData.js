import { cars } from '../cars.js';
import { avenues, crossings, parked } from './block.js';

// Endpoints are destinations. The planner chooses doors and detours.
// A closed loop can visit both shops, the plaza and the striped crossings.
export const walks=[
  [[14,-1],[14,-10],[14,-16],[14,-23],[14,-30],[21,-30],[21,0]],
  [[-5,-1],[7,-1],[14,-1],[14,-8],[14,-16],[8,-15],[8,-1.5]],
  [[-1,12],[-1,1],[-12,1],[-12,12]],
  [[-17,-1],[-9,-1],[-8,-29],[-23,-29],[-23,-1]],
  [[15,13],[15,-.5],[20,0],[20,13],[21,25],[10,25]],
  [[16,-16],[14,-22],[14,-30],[7.8,-30],[7.8,-15]],
  [[-8,14],[5,14],[5,21],[-9,21]],
  [[19,-1],[19,-2.2],[-6,-2.2],[-6,-1]]
];
export const pedestrianCount=walks.length;
const column=()=>new Float64Array(pedestrianCount);
export function allocatePedestrians(b,plan){
  return {x:column(),z:column(),yaw:column(),phase:column(),speed:column(),
    px:column(),pz:column(),oldYaw:column(),oldPhase:column(),oldSpeed:column(),
    gaze:column(),oldGaze:column(),bank:column(),oldBank:column(),
    tx:column(),tz:column(),panic:column(),nav:column(),wait:column(),threatX:column(),threatZ:column(),
    goal:new Uint8Array(pedestrianCount),visits:new Uint16Array(pedestrianCount),plan,b};
}

// Clockwise one-way circuits. Sample the very same guide used for
// painting the road. Straights and circular fillets meet tangentially.
function lane(left,right,top,bottom) {
  const radius=10, points=[];
  for(let corner=0;corner<4;corner++){
    const cx=(corner===0 || corner===1)?right-radius:left+radius;
    const cz=(corner===0 || corner===3)?top+radius:bottom-radius;
    const a=(corner-1)*Math.PI/2;
    const length=corner%2 ? bottom-top-2*radius : right-left-2*radius;
    for(let j=length;j>0;j--)points.push({x:cx+radius*Math.cos(a)+j*Math.sin(a),z:cz+radius*Math.sin(a)-j*Math.cos(a)});
    for(let j=0;j<16;j++){
      const t=a+j*Math.PI/32;
      points.push({x:cx+radius*Math.cos(t),z:cz+radius*Math.sin(t)});
    }
  }
  return points;
}
export const roads=[lane(-47,47,avenues[0],avenues[1]),lane(crossings[0],crossings[1],-46,50)];
export const signals=crossings.flatMap(x=>avenues.flatMap(z=>[
  {x,z,horizontal:true,dir:z===avenues[0]?1:-1},
  {x,z,horizontal:false,dir:x===crossings[1]?1:-1}
]));

export const starts=new Uint16Array([22,75,130,180,78,149,213,257]);
export const townCars=[{...cars.sprint,...parked,id:0},...Array.from(starts,(index,i)=>{
  const route=roads[i<4?0:1],a=route[index],b=route[index+1];
  const spec=[cars.trail,cars.gt,cars.sprint][i%3];
  return {...spec,id:i+1,x:a.x,z:a.z,yaw:Math.atan2(a.x-b.x,a.z-b.z),color:
    ['#ffc048','#14858c','#f8ede0','#3859a9','#98cc73','#ef904f','#67a4df','#9459aa'][i]};
})];
export function allocateTraffic(n=townCars.length){
  return {tick:0,end:townCars.length,route:new Uint16Array(n),stops:new Uint8Array(n),gas:new Float32Array(n),
    steer:new Float32Array(n),brake:new Uint8Array(n),turn:new Float64Array(n)};
}

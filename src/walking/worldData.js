import { fieldBuildings, runway } from '../aircraft.js';
import { cars } from '../cars.js';
import { townCars } from './cityData.js';

// World metres. The airport faces north down the valley towards the stair house.
const x = -15, z = 402;
export const airport = {
  x, z, runway: {...runway, back: 64-z},
  buildings: fieldBuildings.map(b => ({...b, x:b.x+x, z:b.z+z}))
};
// Reserve the same contiguous slots as the city drill for circulating traffic.
// Parked vehicles outside that range are all available to the player.
export const worldCars = [
  {...townCars[0], x:-1.85, z:63, yaw:Math.PI}, ...townCars.slice(1),
  {...cars.gt, id:townCars.length, x:8.7, z:1.85, yaw:-Math.PI/2},
  {...cars.trail, id:townCars.length+1, x:52, z:-70, yaw:Math.PI},
  {...cars.trail, id:townCars.length+2, x:2.4, z:z+16, yaw:0}
];
export const cityStart = {x:.95, z:61.5, heading:Math.PI};
// Reproduce the street-to-roof route without moving the GT in other starts.
const shopGT = {...worldCars[townCars.length], x:16.5, z:-1.55};
export const shopStart = {
  x:shopGT.x, z:shopGT.z+1.68, heading:0,
  cars:worldCars.map(v=>v.id===shopGT.id ? shopGT : v)
};
export const landingRoof = {kind:'wall', x:-15, y:0, z:-90, w:28, h:14, d:34, style:2};
export const signStations = [92, 238, 355];
export const roadWidth = 9;
export const streetPlan = [
  // Centre X, centre Z, width, length.
  [0, (12+z+23)/2, roadWidth, z+23-12],
  [0, -60, 300, 9], [0, -119, 300, 9], [0, -173, 300, 9],
  [0, 7, 300, 8], [0, 32, 300, 8],
  [-58, -35, 9, 285], [58, -35, 9, 285],
  [-145, -35, 9, 285], [145, -35, 9, 285],
  [0, 103, 128, 9], [58, 244, 9, 290],
  [29, 180, 59, 9], [29, 265, 59, 9], [29, 336, 59, 9],
  [29, 384, 59, 9], [0, z, 63, 23]
];

// Outer districts are solid, climbable masses. Every tint and detail is
// indexed by the same building id as the flight and street collision boxes.
export function createDistricts() {
  const buildings = [landingRoof], signs = [];
  function build(x,z,w,h,d,style) {
    buildings.push({kind:'wall', x,y:0,z,w,h,d,style});
  }
  // Descending roof route between the landing circle and the north road.
  build(10,-90,17,12,32,1);
  build(28,-90,15,10,31,3);
  build(43,-90,11,7,30,0);
  build(-42,-90,17,18,30,0);
  for (let i=0; i<5; i++) build(43,-73+i*2.35,7,5.75-i*1.15,2.35,2);
  for (let i=0; i<8; i++) {
    const col = i%4, side = i<4 ? -1 : 1;
    const cx = side*(72+col*19);
    for (const [j,cz] of [-146,-91,-35,-10,19,50,82].entries()) {
      const h = 8+((i*17+j*11)%7)*3.2+(j<2 ? 10 : 0);
      build(cx,cz,15,h,j<2 ? 34 : j===4 ? 11 : 18,(i+2*j)%5);
    }
  }
  for (let i=0; i<5; i++) build(-44+i*22,-146,19,22+(i*19)%28,32,(i+1)%5);
  for (const side of [-1,1]) {
    build(side*19,67,23,10,18,side+2);
    build(side*20,89,25,7,15,2-side);
    build(side*43,77,16,15,36,side+1);
  }
  for (const [i,cz] of [126,156,202,240,290,315,360].entries()) {
    build(30,cz,36,6+(i*3)%5,18,i%5);
    build(81,cz,30,9+(i*5)%9,21,(i+2)%5);
    if (cz < 290) build(-52,cz,25,5+i,19,3);
  }
  for (const at of signStations) {
    for (const side of [-1,1]) signs.push({kind:'wall',x:side*5.45,y:0,z:at,w:.26,h:6.5,d:.32});
    signs.push({kind:'wall',x:0,y:5.25,z:at,w:11.2,h:1.55,d:.31});
  }
  return { buildings, signs };
}

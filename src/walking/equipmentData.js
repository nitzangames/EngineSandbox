import { createImpacts } from './impactData.js';

// Arcade tuning and art anchors. Slots are 1-based in the HUD, zero is empty.
export const PISTOL=1, MACHINE_GUN=2, SHOTGUN=3, LAUNCHER=4, UZI=5;
export const weapons = [
  { id:PISTOL, name:'Pistol', color:0x69d8ff, capacity:12, interval:.22, reload:.85, automatic:false, kick:.115, tip:.215, height:.081, support:0 },
  { id:MACHINE_GUN, name:'M16 rifle', color:0x78d691, capacity:40, interval:.10, reload:1.45, automatic:true, kick:.061, tip:.69, height:.091, support:.217 },
  { id:SHOTGUN, name:'Shotgun', color:0xffb559, capacity:6, interval:.62, reload:1.16, automatic:false, kick:.205, tip:.715, height:.087, support:.257 },
  { id:LAUNCHER, name:'Rocket launcher', color:0xff7759, capacity:1, interval:.85, reload:1.5, automatic:false, kick:.16, tip:.59, height:.185, support:.18 },
  { id:UZI, name:'Uzi', color:0xc49bff, capacity:24, interval:.066, reload:.76, automatic:true, kick:.057, tip:.30, height:.092, support:.143 }
];
export const fullKit=(1<<weapons.length)-1;
export const labX = -184;
export const labSpawn = { x: labX, z: 3, y: 0, name: 'Weapon range', hint: '' };
export const targets = [
  { x:labX+.75, y:1.55, z:-6.5, drift:0 },
  { x:labX-2.42, y:1.87, z:-7.65, drift:.53 },
  { x:labX+2.46, y:3.52, z:-15.2, drift:0 },
  { x:labX-2.36, y:3.69, z:-16.4, drift:.68 },
  { x:labX+2.95, y:1.23, z:-7.1, drift:0 },
  { x:labX, y:4.65, z:-17.6, drift:.51 }
];
export const labDeck = {kind:'landing',x:labX,w:7.6,front:-9.65,back:-19.25,
  frontY:1.85,backY:1.85,travelFront:1.85,travelBack:1.85};
export const labParts = [{kind:'rail',x:labX,z:-3.85,y:.66,w:3.8,h:.14,d:.22}];
for (const sign of [-1,1]) {
  labParts.push({kind:'post',x:labX+1.76*sign,z:-3.85,y:0,w:.15,h:.66,d:.18});
  for (const z of [-7.9,-17.8]) labParts.push({kind:'post',x:labX+4.66*sign,z,y:0,w:.92,h:z<-10 ? 6.75 : 4.95,d:.92});
}

export const shoulder = .75;
export const wallReach = 1.45;
// Damped recoil frequency in radians per second. Action travel is in
// object space and drives the actual sliding part and its hand together.
export const recovery=[0,32,42,19,14,54];
export const drawSpeed=[0,5.6,4.6,4.5,4.1,5.1];
export const fanCount=9;
// Each live slot keeps its identity through a fall. A single accepted
// shot may deposit damage on several slots (pellets or splash).
export const shotDamage = [0,26,12,14,100,10];

const restingCarry={item:0,draw:0,put:0,focus:0,ready:0,hip:0,pitch:0,flash:0,shotAge:2,signal:0,recoil:0,recoilSpeed:0,loading:0,cycle:0,
    side:1,time:0,sprint:0,motion:0,turn:0,wallRoom:wallReach,brace:0,over:0,wallYaw:0,corner:0,peek:0,dash:0,skid:0,
    sight:false,sightX:0,sightY:0,sightZ:0,
    blind:0,blindX:0,blindY:0,blindZ:0,blindYaw:0,blindPitch:0};

export function createCarry() {
  return {...restingCarry};
}

export function resetCarry(carry,item,draw=0) {
  Object.assign(carry,restingCarry);
  carry.item=item;
  carry.draw=draw;
}

const idleInput={take:false, slot:0, toggle:false, swap:false, focus:false, fire:false, held:false, reload:false, yaw:0, pitch:0};
export function equipmentInput() {
  return {...idleInput};
}
export function clearEquipmentInput(input) {
  Object.assign(input,idleInput);
}

export function allocateEquipment(lab,plates=lab ? targets : []) {
  const count=plates.length;
  return {
    // Keep the original opponent IDs even when a scene has no plates.
    targets:plates, runnerBase:Math.max(targets.length,count),
    fleet:undefined,
    enemies:undefined,allies:undefined,
    lab,cover:undefined,opponent:undefined,sightOffset:shoulder,damage:0,carry:createCarry(),previous:createCarry(),inventory:0,selected:0,holstered:false,
    side:1,shift:1,pan:0,range:10,pivot:10,near:false,busy:false,time:0,cooldown:0,request:0,reload:0,shots:0,score:0,hits:0,cleared:0,
    blindTime:0,blindRequest:0,blocked:false,sightDepth:0,
    target:-1,hitTime:0,burst:0,source:0,impactX:0,impactY:0,impactZ:0,
    rocket:0,flight:0,fromX:0,fromY:0,fromZ:0,toX:0,toY:0,toZ:0,blast:0,
    impacts:createImpacts(),
    ammo:new Uint8Array(weapons.length+1),
    endX:new Float64Array(fanCount),endY:new Float64Array(fanCount),endZ:new Float64Array(fanCount),
    lit:new Uint8Array(count),age:new Float32Array(count),
    x:new Float64Array(count),oldX:new Float64Array(count)
  };
}

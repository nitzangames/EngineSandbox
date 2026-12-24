import { MACHINE_GUN, SHOTGUN, UZI } from './equipmentData.js';

// When the lead goes down, either survivor can give the signal or flank.
export const squadRoles=[
  {name:'Rifle',slot:MACHINE_GUN,color:0x54e8de,x:.75,z:-6.5,reach:16,burst:3,rest:2.15,hit:5},
  {name:'Scout',slot:UZI,color:0xc4a0ff,x:-3.33,z:-7.85,reach:8,burst:4,rest:1.9,hit:4},
  {name:'Pump',slot:SHOTGUN,color:0xffcb47,x:1.84,z:-8.88,reach:6.8,burst:1,rest:2.45,hit:3}
];
const count=squadRoles.length;
const fresh=()=>new Float64Array(count);

// The simulation stores a byte for each decision. Labels are only needed
// when publishing a sample for the inspector.
export const intentNames = ['Patrol','Signal','Advance','Flank','Search','Engage','Cover','Peek','Reload','Down'];
export const PATROL=0, SIGNAL=1, ADVANCE=2, FLANK=3, SEARCH=4, ENGAGE=5, COVER=6, PEEK=7, RELOAD=8, DOWN=9;

export const initialSquad={
  entered:false,stockroom:false,escaped:false,hp:100,remaining:count,time:0,live:false,result:0,hurt:0,shots:0,playerShots:0,
  shooter:-1,lastShooter:-1,burst:0,windup:0,pause:0,flanker:-1,leader:-1,signal:0,
  flankTime:0,flankDelay:0,flankX:0,flankZ:0,report:0,still:0,trackX:0,trackZ:0
};

export function squadColumns(){
  return {
    memory:fresh(),lastX:fresh(),lastY:fresh(),lastZ:fresh(),reaction:fresh(),stagger:fresh(),
    warning:fresh(),danger:fresh(),rest:fresh(),nav:fresh(),commit:fresh(),routeX:fresh(),routeZ:fresh(),
    goalX:fresh(),goalZ:fresh(),tuck:fresh(),reserve:fresh(),peek:fresh(),strafe:fresh(),scan:fresh(),
    intent:new Uint8Array(count),sees:new Uint8Array(count),fired:new Uint8Array(count),side:new Int8Array(count),
    patrol:new Uint8Array(count),visits:new Uint8Array(count),face:new Int16Array(count)
  };
}

import { stepWalker, STEP } from './controller.js';
import { cliffsideRuins, resetRuins, stepRuins } from './ruins.js';

const limit=10*60*60;
const paces=['walk','jog','run'];

// Store the resolved axes and heading, after touch, gamepad and camera
// processing. The ghost owns its own clock, breakable ledges and grips.
export function inputTape() {
  return {ticks:0,x:new Float64Array(limit),z:new Float64Array(limit),
    yaw:new Float64Array(limit),keys:new Uint8Array(limit)};
}

export function recordInput(t,x,z,yaw,pace,jump,low,vault,lower,held,mode) {
  if(!t.ticks && !(x || z || jump || low || vault || lower || held))return false;
  const i=t.ticks++;
  if(i<limit){
    t.x[i]=x;t.z[i]=z;t.yaw[i]=yaw;
    t.keys[i]=paces.indexOf(pace) | jump<<2 | low<<3 | vault<<4 | lower<<5 | held<<6 | (mode==='strafe')<<7;
  }
  return true;
}

// Repeated inputs (e.g. holding forward on a straight) take a single
// row on disk. Keep full precision for the curved ledge and wall kicks.
export function saveTape(t) {
  const rows=[];
  if(t.ticks<=limit)for(let i=0;i<t.ticks;){
    let end=i+1;
    while(end<t.ticks && t.keys[end]===t.keys[i] && t.x[end]===t.x[i] &&
      t.z[end]===t.z[i] && t.yaw[end]===t.yaw[i])end++;
    rows.push(end-i,t.x[i],t.z[i],t.yaw[i],t.keys[i]);
    i=end;
  }
  return JSON.stringify({ticks:t.ticks,rows});
}

export function loadTape(t,record) {
  t.ticks=0;
  if(!record)return 0;
  const {ticks,rows}=JSON.parse(record)??{};
  if(!Number.isSafeInteger(ticks) || ticks<=0 || !Array.isArray(rows) || rows.length%5)return 0;
  if(!rows.length)return ticks;
  if(ticks>limit)return 0;
  let at=0;
  for(let i=0;i<rows.length;i+=5){
    const count=rows[i],end=at+count,x=rows[i+1],z=rows[i+2],yaw=rows[i+3],keys=rows[i+4];
    if(!Number.isInteger(count) || count<=0 || end>ticks || !Number.isFinite(x) ||
      !Number.isFinite(z) || !Number.isFinite(yaw) || !Number.isInteger(keys) ||
      keys<0 || keys>255 || (keys&3)===3)return 0;
    t.x.fill(x,at,end);t.z.fill(z,at,end);t.yaw.fill(yaw,at,end);t.keys.fill(keys,at,end);
    at=end;
  }
  t.ticks=at===ticks?ticks:0;
  return t.ticks;
}

export function createRuinsGhost(stage,spawn,finish) {
  const course=cliffsideRuins(stage,finish),state={...spawn},previous={...spawn};
  function reset(){
    resetRuins(course);
    Object.assign(previous,spawn);
    Object.assign(state,spawn);
  }
  function step(t,i){
    if(i>=t.ticks)return;
    Object.assign(previous,state);
    const mask=t.keys[i];
    stepWalker(state,t.x[i],t.z[i],STEP,paces[mask&3],!!(mask&4),t.yaw[i],!!(mask&8),
      course.parts,course.surfaces,!!(mask&16),!!(mask&32),!!(mask&64),mask&128?'strafe':'adventure');
    stepRuins(course,state,STEP);
  }
  return {course,state,previous,reset,step};
}

import { STEP } from './controller.js';
import { groundAt } from './ground.js';
import { obstruction } from './equipment.js';

export const SETTLED=1.18;
export { createReaction, createImpact, clearImpact } from './impactData.js';

const limit=(v,most)=>Math.max(-most,Math.min(most,v));

// Work in the victim's facing frame. Successive hits add velocity instead
// of snapping the current rotation back to the start of a clip. Speeds and
// angles are capped, so a burst cannot wind the body up.
export function strike(a,w,source,amount,shot) {
  const dx=source.x-w.x,dz=source.z-w.z;
  const s=Math.sin(w.yaw),c=Math.cos(w.yaw),scale=1/Math.max(.1,Math.hypot(dx,dz));
  const back=(dx*s+dz*c)*scale,side=(dz*s-dx*c)*scale;
  const hand=Math.abs(side)>.22 ? Math.sign(side) : shot%2 ? 1 : -1;
  const power=Math.min(10,6+.15*amount);
  a.backSpeed=limit(a.backSpeed+back*power*2,16);
  a.sideSpeed=limit(a.sideSpeed+(side+.55*hand)*power*.55,8);
  // The struck shoulder gives way: back from a shot in front, on from behind.
  a.turnSpeed=limit(a.turnSpeed-hand*power*(.3+.5*Math.abs(back))*(back<-.2 ? -1 : 1),8);
  if(hand>0)a.giveRSpeed=Math.min(42,a.giveRSpeed+power*5);
  else a.giveLSpeed=Math.min(42,a.giveLSpeed+power*5);
  a.current.hand=hand;
  // The springs die before the body lands, so remember where this came from.
  a.current.fromBack=back;a.current.fromSide=side;
}

// One damped spring toward a mark, in the impact's own velocity column.
function spring(a,key,speed,mark,stiffness,damping,most) {
  const p=a.current;
  a[speed]+=(stiffness*(mark-p[key])-damping*a[speed])*STEP;
  p[key]=limit(p[key]+a[speed]*STEP,most);
}

export function stepImpact(a) {
  const p=a.current;
  Object.assign(a.previous,p);
  // Underdamped so the body swings back through rest once. The ribs snap
  // first, the sway follows and the twist lands last.
  spring(a,'back','backSpeed',0,256,20,.45);
  spring(a,'side','sideSpeed',0,225,21,.3);
  spring(a,'turn','turnSpeed',0,169,18,.3);
  // The pelvis trails the chest, a knee gives without bouncing, and the
  // head is left behind before it whips through.
  spring(a,'hipBack','hipBackSpeed',p.back,400,28,.45);
  spring(a,'hipSide','hipSideSpeed',p.side,400,28,.3);
  spring(a,'giveL','giveLSpeed',0,121,22,1.2);
  spring(a,'giveR','giveRSpeed',0,121,22,1.2);
  spring(a,'nod','nodSpeed',p.back,225,13.5,.6);
  spring(a,'swing','swingSpeed',p.turn,225,13.5,.45);
}

const blended=['back','side','turn','hipBack','hipSide','giveL','giveR','nod','swing','tilt','fling','kick','lift','fall'];
export function sampleReaction(a,alpha,out) {
  const p=a.previous,q=a.current;
  for(let i=0;i<blended.length;i++){
    const k=blended[i];
    out[k]=p[k]+(q[k]-p[k])*alpha;
  }
  out.insetX=q.insetX;out.insetZ=q.insetZ;
  out.fromBack=q.fromBack;out.fromSide=q.fromSide;out.rising=q.rising;
  out.heading=q.heading;out.retreat=q.retreat;out.hand=q.hand;
  out.style=q.style;out.travel=q.travel;out.driftX=q.driftX;out.driftZ=q.driftZ;
  return out;
}

// Room behind and ahead of a body lying along `yaw`, out to two metres:
// walls for shoulders and heels, and the edge of a raised deck.
function room(cx,cz,w,yaw,parts,decks) {
  const y=w.groundY+.18,s=Math.sin(yaw),c=Math.cos(yaw);
  let rear=2,front=2;
  for(let j=-1;j<=1;j++){
    const x=cx+.31*j*c,z=cz-.31*j*s;
    rear=Math.min(rear,obstruction(x,y,z,-s,0,-c,2,parts,decks));
    front=Math.min(front,obstruction(x,y,z,s,0,c,2,parts,decks));
    if(w.groundY>0){
      for(let d=.15;d<1.7;d+=.1) {
        if(groundAt(x-s*d,z-c*d,decks)<w.groundY-.25)rear=Math.min(rear,d);
        if(groundAt(x+s*d,z+c*d,decks)<w.groundY-.25)front=Math.min(front,d);
      }
    }
  }
  clear.rear=rear;clear.front=front;
  return clear;
}
const clear={rear:2,front:2};

// Choose a clear strip for shoulders and heels before going down. Keep
// the shortest turn that fits and prefer staying on the current deck.
// A shot defeat passes the velocity it was hit at (vx, vz): a runner
// stumbles forward with it, a standing body buckles and drops.
export function beginFall(a,w,parts,decks,vx,vz) {
  let cx=w.x,cz=w.z;
  // Tuck the hips onto the deck when the runner's center is still on
  // its lip. Otherwise one side of every candidate starts in midair.
  if(w.groundY>0)for(const deck of decks){
    if(Math.abs(deck.frontY-w.groundY)>.01 || Math.abs(cx-deck.x)>deck.w/2+.2 ||
        cz<deck.back-.2 || cz>deck.front+.2)continue;
    cx=Math.max(deck.x-deck.w/2+.43,Math.min(cx,deck.x+deck.w/2-.43));
    cz=Math.max(deck.back+.43,Math.min(cz,deck.front-.43));
    break;
  }
  a.insetX=cx-w.x;a.insetZ=cz-w.z;
  const shot=vx!==undefined,speed=shot ? Math.hypot(vx,vz) : 0;
  const ahead=shot ? vx*Math.sin(w.yaw)+vz*Math.cos(w.yaw) : 0;
  const running=ahead>2,forward=running || shot && speed<1 && a.fromBack<-.5;
  a.style=!shot ? 0 : forward ? 2 : 1;
  a.travel=a.driftX=a.driftZ=0;
  const lead=running ? Math.atan2(vx,vz)-w.yaw : 0;
  const base=Math.atan2(Math.sin(lead),Math.cos(lead));
  // A runner covers a sixth of a second of speed on the way down.
  const want=running ? Math.min(1,speed/6) : .25;
  let best=Infinity;
  for(let i=0;i<=12;i++){
    const turn=base+Math.ceil(i/2)*(i%2 ? a.hand : -a.hand)*Math.PI/6;
    const {rear,front}=room(cx,cz,w,w.yaw+turn,parts,decks);
    const retreat=forward ? 0 : Math.max(-.25,Math.min(.57,Math.min(rear-1.06,Math.max(.39,1-front))));
    // Face down, the head and arms reach 1.2 m past the hips.
    const travel=forward ? Math.max(-.3,Math.min(want,front-1.2,1.4)) : 0;
    const cost=forward ?
      Math.max(0,1.2+travel-front)+Math.max(0,.45-travel-rear)+.08*Math.abs(turn-base)+.44*(want-travel) :
      Math.max(0,1.06+retreat-rear)+Math.max(0,1-retreat-front)+.08*Math.abs(turn)+.44*Math.abs(.39-retreat);
    if(cost<best){best=cost;a.heading=turn;a.retreat=retreat;a.travel=travel;}
    if(best<.001)break;
  }
  // A body shot while stepping aside or back drifts on a little as it drops.
  if(a.style===1 && speed>.5){
    const far=Math.min(speed*.1,.3,Math.max(0,
      obstruction(cx,w.groundY+.18,cz,vx/speed,0,vz/speed,2,parts,decks)-.7));
    if(w.groundY<=0 || groundAt(cx+vx/speed*(far+.5),cz+vz/speed*(far+.5),decks)>w.groundY-.25){
      a.driftX=vx/speed*far;a.driftZ=vz/speed*far;
    }
  }
}

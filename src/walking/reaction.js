import { STEP } from './controller.js';
import { groundAt } from './ground.js';
import { obstruction } from './equipment.js';

export const SETTLED=1.18;
export { createReaction, createImpact, clearImpact } from './impactData.js';

// Work in the victim's facing frame. Successive hits add velocity instead
// of snapping the current rotation back to the start of a clip.
export function strike(a,w,source,amount,shot) {
  const dx=source.x-w.x,dz=source.z-w.z;
  const s=Math.sin(w.yaw),c=Math.cos(w.yaw),scale=1/Math.max(.1,Math.hypot(dx,dz));
  const back=(dx*s+dz*c)*scale,side=(dz*s-dx*c)*scale;
  const hand=Math.abs(side)>.22 ? Math.sign(side) : shot%2 ? 1 : -1;
  const power=Math.min(11,4.5+.15*amount);
  a.backSpeed+=back*power*1.2;
  a.sideSpeed+=(side+.23*hand)*power*.75;
  a.turnSpeed+=hand*power*.6;
  a.current.hand=hand;
  // The springs die before the body lands, so remember where this came from.
  a.current.fromBack=back;a.current.fromSide=side;
}

export function stepImpact(a) {
  const p=a.current;
  Object.assign(a.previous,p);
  // Underdamped so the body swings back through rest once. The ribs snap
  // first, the sway follows and the twist lands last.
  a.backSpeed+=(-441*p.back-19*a.backSpeed)*STEP;
  a.sideSpeed+=(-324*p.side-16*a.sideSpeed)*STEP;
  a.turnSpeed+=(-225*p.turn-13.5*a.turnSpeed)*STEP;
  p.back+=a.backSpeed*STEP;
  p.side+=a.sideSpeed*STEP;
  p.turn+=a.turnSpeed*STEP;
}

export function sampleReaction(a,alpha,out) {
  const p=a.previous,q=a.current;
  out.back=p.back+(q.back-p.back)*alpha;
  out.side=p.side+(q.side-p.side)*alpha;
  out.turn=p.turn+(q.turn-p.turn)*alpha;
  out.tilt=p.tilt+(q.tilt-p.tilt)*alpha;
  out.fling=p.fling+(q.fling-p.fling)*alpha;
  out.kick=p.kick+(q.kick-p.kick)*alpha;
  out.lift=p.lift+(q.lift-p.lift)*alpha;
  out.fall=p.fall+(q.fall-p.fall)*alpha;
  out.insetX=q.insetX;out.insetZ=q.insetZ;
  out.fromBack=q.fromBack;out.fromSide=q.fromSide;out.rising=q.rising;
  out.heading=q.heading;out.retreat=q.retreat;out.hand=q.hand;
  return out;
}

// Choose a clear strip for shoulders and heels before going down. Keep
// the shortest turn that fits and prefer staying on the current deck.
export function beginFall(a,w,parts,decks) {
  const y=w.groundY+.18;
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
  let best=Infinity;
  for(let i=0;i<=12;i++){
    const turn=Math.ceil(i/2)*(i%2 ? a.hand : -a.hand)*Math.PI/6;
    const yaw=w.yaw+turn,s=Math.sin(yaw),c=Math.cos(yaw);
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
    const retreat=Math.max(-.25,Math.min(.57,Math.min(rear-1.06,Math.max(.39,1-front))));
    const cost=Math.max(0,1.06+retreat-rear)+Math.max(0,1-retreat-front)
      +.08*Math.abs(turn)+.44*Math.abs(.39-retreat);
    if(cost<best){best=cost;a.heading=turn;a.retreat=retreat;}
    if(best<.001)break;
  }
}

import { HANG, LOWER, LEDGE_JUMP, WALL, GRIP_TIME, launch } from './traversal.js';
import { VAULT_END } from './walkerData.js';
import { standingOn, attachedTo, carryDeck } from './movingDeck.js';
import { FIRST, SECOND, LIFT, CATCH, ARM, LIFT_RISE, CRACK_TIME } from './aqueductData.js';

const frequency=Math.sqrt(9.81/ARM);
const liftTime=3.5, dwell=2.55, half=liftTime+dwell;
const ease=t=>.5-.5*Math.cos(Math.PI*t);

function place(p,a,z,y) {
  p.front=z+a.d/2;
  p.back=z-a.d/2;
  p.frontY=p.backY=p.travelFront=p.travelBack=y;
}

function motion(q,i) {
  const a=q.anchors[i];
  q.prevY[i]=q.y[i]; q.prevZ[i]=q.z[i];
  if(i===LIFT){
    const t=q.time%(2*half);
    const u=ease(Math.max(0,t%half-dwell)/liftTime);
    q.y[i]=a.y+LIFT_RISE*(t<half?u:1-u);
    q.z[i]=a.z;
  }else{
    const angle=Math.asin(a.range/ARM)*Math.cos(frequency*q.time+a.phase);
    q.z[i]=a.z+ARM*Math.sin(angle);
    q.y[i]=a.y+ARM*(1-Math.cos(angle));
  }
  place(q.platforms[i],a,q.z[i],q.y[i]);
}

export function resetAqueduct(q) {
  q.time=0; q.rider=-1;
  for(let i=0;i<q.platforms.length;i++)motion(q,i);
  q.prevY.set(q.y); q.prevZ.set(q.z);
  q.age.fill(0); q.previousAge.fill(0);
  for(const p of q.stones){
    p.kind='landing';
    p.frontY=p.backY=p.travelFront=p.travelBack=q.runway.frontY;
  }
}

export function stepAqueduct(q,w,dt,surfaces) {
  q.time+=dt; q.rider=-1;
  for(let i=0;i<q.platforms.length;i++){
    const p=q.platforms[i];
    const riding=standingOn(w,p),attached=attachedTo(w,p,q.face+i);
    if(riding)q.rider=i;
    motion(q,i);
    carryDeck(w,riding,attached,q.z[i]-q.prevZ[i],q.y[i]-q.prevY[i],q.y[i],dt);
  }
  for(let i=0;i<q.stones.length;i++){
    const p=q.stones[i],face=q.stoneFace+i;
    q.previousAge[i]=q.age[i];
    const loaded=w.face===face && w.action===HANG;
    if(!loaded && !q.age[i] && !standingOn(w,p))continue;
    q.age[i]=Math.min(CRACK_TIME+2.3,q.age[i]+dt);
    if(q.previousAge[i]<CRACK_TIME && q.age[i]>=CRACK_TIME){
      // A jump already in flight belongs to the next grip. Break the
      // old face without taking that jump or any other climber with it.
      p.kind='slab';
      p.frontY=p.backY=p.travelFront=p.travelBack=0;
      if(loaded)launch(w,surfaces,-w.nx*.46,-w.nz*.46,-.55);
      else if(w.action===LEDGE_JUMP && w.jumpFace===face)launch(w,surfaces,w.vx,w.vz,w.verticalVelocity);
    }
  }
}

// Bind a presentation copy once. Hands, shoes and planks all sample
// exactly the same height and longitudinal displacement.
export function aqueductSample(q,contacts) {
  const decks=q.platforms.map((p,i)=>contacts[q.face+i]={...p});
  return alpha=>{
    for(let i=0;i<decks.length;i++)place(decks[i],q.anchors[i],
      q.prevZ[i]+(q.z[i]-q.prevZ[i])*alpha,q.prevY[i]+(q.y[i]-q.prevY[i])*alpha);
    return decks;
  };
}

// Signal a jogging takeoff while the swings are converging. Include
// the 240 ms loading stride and leave a margin before the reversal.
export function transferReady(q) {
  const phase=frequency*q.time%(2*Math.PI);
  return phase>=1.04 && phase<=2.96;
}

export function liftReady(q,top) {
  const phase=(q.time+(top?half:0))%(2*half);
  return phase<dwell+.45 || phase>2*half-.8;
}

export function aqueductHint(q,w,touch) {
  const jump=touch?'Jump':'Space',forward=touch?'Up':'W';
  if(w.action===WALL)return w.z<q.runway.back-3.88?jump+' now · Kick left':jump+' at the gold chevrons · Kick left';
  if(w.action===LOWER)return 'Lowering to the rim';
  if(w.action===LEDGE_JUMP)return 'Reach for the next ledge';
  if(w.action===HANG){
    const i=w.face-q.stoneFace;
    if(i>=0 && i<q.stones.length)
      return (touch?'Right + Jump':'D + Space')+' · Leap right before it breaks · '+(CRACK_TIME-q.age[i]).toFixed(1)+' s';
    if(w.face===q.face+LIFT && q.y[LIFT]<q.gallery.frontY-.25)
      return 'Ride the lift up · '+(touch?'Climb':'Space')+' to pull up';
    return touch?'Climb to pull up · Stick fully down to drop':'Space to pull up · S or C to drop';
  }
  if(w.vaultTime<VAULT_END)return w.vaultTime<GRIP_TIME?'Catching the edge':'Pulling up';
  if(w.z>q.runway.front && w.z<q.gallery.back && w.y+w.groundY<q.runway.frontY-1.56)
    return 'Lost the ledge · Returning to the terrace';
  if(w.z>q.entry.back-1)return 'Hanging Aqueduct · '+forward+' + '+jump+' at the gold stripe';
  if(w.z>q.launch.front){
    if(q.rider===FIRST)return transferReady(q)?forward+' + '+jump+' · Jump to the second swing':'Jump from the stripe on green';
    if(q.rider===SECOND)return 'Jump from the stripe to the lift landing';
    return 'Release movement and Jump to hang';
  }
  if(w.z>q.gallery.front){
    if(q.rider===LIFT)return liftReady(q,true)?'Jump to the upper terrace':'Ride to the top · Jump on green';
    return liftReady(q,false)?'Jump to the lift · Release to hang':'Wait for green at the lower landing';
  }
  if(w.z>q.runway.front)return 'Breaking ledges · Jump at the stripe, then leap right twice';
  if(w.wallKick)return 'Catch the gold edge';
  if(w.z>q.runway.back-4)return forward+' along the right wall · '+jump+' at the gold chevrons';
  return q.rider===CATCH?'Jump to the sun gate':'Catch the gold edge';
}

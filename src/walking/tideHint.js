import { RUN_SPEED } from './gait.js';
import { HANG, LOWER } from './traversal.js';
import { HOIST, BEAM, WHEEL, ARC, WHEEL_RATE, STRIPE, WHEEL_STOP, PADDLES } from './tideData.js';
import { atWheelStop, wheelReady, paddleAngle } from './tideworks.js';

function paddleAt(phase,tolerance){
  const next=Math.round(phase/ARC);
  if(Math.abs(phase-next*ARC)>=tolerance)return -1;
  return ((-next%PADDLES)+PADDLES)%PADDLES;
}

// Project the incoming grip to the runner's arrival. The actual catch
// still tests hand reach against the moving bar on either side.
export function wheelTarget(t,w){
  if(w.z<t.wheel.z){
    // At the balcony stop jump as the bar crests. A sprint off the
    // stripe reaches the descending side sooner and lower.
    if(atWheelStop(t,w,1))return paddleAt(t.time*WHEEL_RATE-Math.PI/2,.15);
    const run=t.exit.front-w.z-STRIPE;
    if(w.vz<5 || run<-.13 || run>2)return -1;
    return paddleAt((t.time+run/RUN_SPEED)*WHEEL_RATE-2.04,.11);
  }
  const distance=w.z-t.wheel.z-t.wheel.r;
  const speed=Math.max(0,-w.vz);
  // From the lip the longer deck push meets a lower, still rising bar.
  // There is no run-up to include in that timing window.
  const short=w.z<=t.dock.back+STRIPE && speed<3;
  const lead=short ? .36+(w.z-t.dock.back-WHEEL_STOP)/RUN_SPEED :
    distance/RUN_SPEED+.274*(1-Math.min(1,speed/RUN_SPEED))**2;
  return paddleAt((t.time+lead)*WHEEL_RATE,short?.103:.117);
}
export const wheelOpen=(t,w)=>wheelTarget(t,w)>=0;
export function tideReady(t,w){
  if(w.tideGrip===HOIST)return w.gripTravel>=t.rope.max-.28;
  if(w.tideGrip===BEAM)return w.gripTravel>=t.beam.length-.48;
  if(w.tideGrip===WHEEL)return wheelReady(paddleAngle(t.time,w.paddle),w.moveSign);
  const approach=w.z<t.dock.front && w.z>=t.dock.back || w.z<=t.exit.front && w.z>=t.exit.back;
  return !w.y && approach && Math.abs(w.x-t.x)<1.12 && wheelOpen(t,w);
}
export function tideHint(t,w,touch){
  const jump=touch?'Jump':'Space',drop=touch?'Crouch':'C',run=touch?'Run':'Shift + W';
  const up=touch?'Up':'W',down=touch?'Down':'S';
  const ready=tideReady(t,w);
  if(w.dropTarget)return 'Reach for the lower gold lip';
  if(w.action===LOWER)return 'Lowering to the ledge';
  if(w.action===HANG){
    const letGo=touch?'Stick fully down':'S or C';
    if(w.face===t.entryFace)return letGo+' to catch the lower lip';
    if(w.face===t.entryFace+1)return letGo+' again to land on the walkway';
    return jump+' to pull up · '+letGo+' to let go';
  }
  if(w.tideGrip===HOIST)return ready?jump+' to leap to the fork':
    up+' climb · '+down+' slide · Release to brake · '+drop+' drop';
  if(w.tideGrip===BEAM)return ready?jump+' to jump to the far bank':
    up+' forward · '+down+' back · '+drop+' drop';
  if(w.tideGrip===WHEEL){
    if(w.moveSign>0)return ready?jump+' now to land on the dock':'Ride under the wheel · '+jump+' when green';
    return ready?jump+' now to land on the balcony':'Ride over the top · '+jump+' when green';
  }
  if(w.barFlight && w.y){
    if(w.z<t.dock.back)return w.moveSign>0?'Aim for the dock':'Aim for the balcony';
    if(w.z<t.fork.back)return 'Land on the bank · Line up with the planks';
    return 'Land at the fork · Teal ahead or gold to the right';
  }
  if(w.z>=t.entry.back-.12)return 'Walk off the gold edge or tap '+(touch?'Lower':'F')+' to hang';
  if(w.z>t.rope.z)return run+' · '+jump+' at the stripe to catch the rope';
  if(w.z>t.beam.z){
    if(w.z>t.fork.back+4)return 'Teal beam ahead · Gold shortcut to the right';
    return run+' · '+jump+' at the stripe for the '+(w.x>t.fork.x?'pistons':'overhead beam');
  }
  if(w.z>t.quay.front && w.x<t.fork.x)return 'Catch the first rung · Hold '+up+' to cross';
  if(w.z>t.quay.front)return 'Gold pistons · '+run+' · '+jump+' on each stripe';
  if(w.z>t.quay.back+6 && w.x>t.x+1.38)return 'Move left to line up with the tilting planks';
  if(w.z>t.dock.front)return 'Tilting planks · '+run+' · '+jump+' on each stripe';
  if(w.z>=t.dock.back || w.z<=t.exit.front){
    if(Math.abs(w.x-t.x)>=1.12)return 'Line up with the center of the wheel';
    const returning=w.z<=t.exit.front;
    if(atWheelStop(t,w,returning?1:-1))return ready?'Aim at the wheel · '+jump+' now':'Hold toward the wheel · '+jump+' on green';
    if(returning)return ready?jump+' at the stripe to catch a paddle':'Return to the dock · Hold toward the wheel';
    if(ready)return w.z>t.dock.back+STRIPE+1?'Sprint toward the wheel · '+jump+' at the stripe':jump+' at the stripe to catch a paddle';
    return 'Waterwheel · Sprint on green · '+jump+' at the stripe';
  }
  return w.vz>0?'Catch the descending paddle':'Catch the rising paddle';
}

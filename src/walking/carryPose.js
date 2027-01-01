import * as THREE from 'three';
import { slings, slingAngle, slingScale } from './sling.js';
import { contactSamples } from './shoes.js';
import { createGripArm } from './gripArm.js';
import { coverGap } from './cover.js';
import { VAULT_END } from './walkerData.js';
import { impactWeight, jumpArmWeight } from './parkourPose.js';
import { HARD } from './traversal.js';
import { needsHands, pumpTravel, weapons, wallReach, PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER, UZI } from './equipment.js';

const ease = THREE.MathUtils.smoothstep;
const up = new THREE.Vector3(0,1,0), localX = new THREE.Vector3(1,0,0);

// Pose values live in the actor's facing frame. Travel and yaw belong to
// the controller. All secondary motion is evaluated from fixed-step clocks.
const poses={
  [PISTOL]:     {down:.57,cross:.29,depth:.392,drop:.218,aim:.50, twist:.25,run:.45,sway:1.12,roll:.12, reloadTurn:.56,low:.60,blade:.23, shove:1.2,ribs:.55,give:0,under:.75},
  [MACHINE_GUN]:{down:.23,cross:.57,depth:.318,drop:.201,aim:.37, twist:.53,run:.29,sway:.68, roll:.17, reloadTurn:.53,low:.62,blade:.26, shove:1.6,ribs:1.05,give:0,under:0},
  [SHOTGUN]:    {down:.35,cross:.72,depth:.328,drop:.237,aim:.375,twist:.48,run:.27,sway:.83, roll:.24, reloadTurn:.68,low:.62,blade:.27, shove:1.1,ribs:.85,give:.1,under:.7},
  [LAUNCHER]:   {down:.16,cross:.12,depth:.235,drop:.221,aim:.27, twist:.63,run:.16,sway:.54, roll:.065,reloadTurn:.48,low:.24,blade:.38, shove:1.0,ribs:.8,give:.11,under:0},
  [UZI]:        {down:.40,cross:.52,depth:.367,drop:.207,aim:.45, twist:.36,run:.38,sway:1,   roll:.21, reloadTurn:.79,low:.58,blade:.22, shove:1.4,ribs:.9,give:0,under:0}
};
const bell=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const lerp=THREE.MathUtils.lerp;

const wrapAngle=v=>Math.atan2(Math.sin(v),Math.cos(v));

// Second-order followers, solved exactly for a target that moves evenly
// through the step. The lag then reads the same at 30, 60 and 144 Hz.
function createSprings(count){
  const x=new Float64Array(count), v=new Float64Array(count), u=new Float64Array(count);
  function snap(i,target){x[i]=u[i]=target;v[i]=0;}
  // Returns how far the follower trails its target.
  function lag(i,target,dt,rate,damping=1){
    const from=u[i];
    // A posed frame with no elapsed time holds. A changed one starts over.
    if(!(dt>1e-6)){
      if(Math.abs(target-from)>1e-9)snap(i,target);
      return x[i]-target;
    }
    u[i]=target;
    const speed=(target-from)/dt, base=from-2*damping*speed/rate;
    const e=x[i]-base, de=v[i]-speed, k=Math.exp(-damping*rate*dt);
    let next, change;
    if(damping<1){
      const d=rate*Math.sqrt(1-damping*damping), B=(de+damping*rate*e)/d;
      const c=Math.cos(d*dt), n=Math.sin(d*dt);
      next=k*(e*c+B*n);
      change=k*((d*B-damping*rate*e)*c-(damping*rate*B+d*e)*n);
    }else{
      const B=de+rate*e;
      next=k*(e+B*dt);
      change=k*(de-rate*B*dt);
    }
    x[i]=base+speed*dt+next; v[i]=speed+change;
    return x[i]-target;
  }
  // Angles wrap, so follow the short way round.
  function turn(i,target,dt,rate,damping){
    return lag(i,u[i]+wrapAngle(target-u[i]),dt,rate,damping);
  }
  return {snap,lag,turn};
}
const clamp=THREE.MathUtils.clamp;
// Follower slots.
const SIDE=0, RISE=1, AHEAD=2, HEADING=3, NOD=4, LOLL=5, SWIVEL=6, SHOVE=7, RIBS=8, BRACED=9, PORT=10, RUSH=11,
  SPRINGS=12;
// A holstered gun goes back more slowly than it came out, per second of draw.
const STOW_SHORT=3.8, STOW_LONG=3;

// A common object frame for both grips. A hand follows its own socket.
// Making one wrist the parent of the other amplifies gait twist.
export function createCarryLayer(pelvis, spine, chest, neck, upper, hands,
  arms, tip, point, skin) {
  const position=new THREE.Vector3(), rotation=new THREE.Quaternion();
  const dock=new THREE.Vector3(), dockRotation=new THREE.Quaternion();
  const right=new THREE.Vector3(), forward=new THREE.Vector3(), goal=new THREE.Vector3();
  const wristBend=hands.map(()=>new THREE.Quaternion());
  const shoulder=hands.map(()=>new THREE.Vector3()), sockets=hands.map(()=>new THREE.Vector3());
  const palm=new THREE.Quaternion(), turn=new THREE.Quaternion();
  const grip=hands.map(createGripArm);
  const inverseGrip=new THREE.Quaternion();
  const v=new THREE.Vector3(), desired=new THREE.Vector3(), childPos=new THREE.Vector3();
  const fingerBasis=arms.palms.map((p,i)=>new THREE.Quaternion().setFromAxisAngle(up,Math.PI)
    .multiply(turn.setFromAxisAngle(new THREE.Vector3(0,0,1),i ? Math.PI/2 : -Math.PI/2)).multiply(p.frame));
  const detailed=!!arms.palms[0].fingers.length;
  const frame = {position,rotation,sockets,visibility:0,scale:1,
    token:new THREE.Vector3(),tokenRotation:new THREE.Quaternion(),tokenSize:0};
  const armTarget=new THREE.Vector3(), pocket=new THREE.Vector3(), via=new THREE.Vector3();
  const sweptArc=new THREE.Quaternion(), sweptStep=new THREE.Quaternion(), heading=new THREE.Vector3();
  const wristFrame=new THREE.Quaternion(), wristTurn=new THREE.Quaternion();
  const blindGrip=new THREE.Vector3(), blindRotation=new THREE.Quaternion(), tucked=new THREE.Quaternion();
  const arcRotation=new THREE.Quaternion(), holster=new THREE.Quaternion(), localZ=new THREE.Vector3(0,0,1);
  const handFrame=new THREE.Quaternion(), receive=new THREE.Vector3();
  const lifted=new THREE.Quaternion(), settling=new THREE.Quaternion(), sag=new THREE.Quaternion();
  const springs=createSprings(SPRINGS);
  let clock=NaN, lastDraw=NaN, arrived=NaN;
  // The draw the gun is shown at, and how far its path is the way back.
  let drawn=0, stow=0, shownItem=0;
  // How long the gait has left to count as moving, or as a sprint, and the
  // last shown hip raise.
  let gaitHold=0, sprintHold=0, hipWas=0;
  const control=new THREE.Vector3(), from=new THREE.Vector3(), lever=new THREE.Vector3();
  const knuckle=new THREE.Vector3(), oneRotation=new THREE.Quaternion();
  const knuckles=hands.map(h=>h.children.find(f=>f.name.startsWith('middle_01')) ?? h);
  // Bend the path from where the gun is stowed, past one control point, to
  // where it is held.
  function bow(t){
    position.multiplyScalar(t*t).addScaledVector(control,2*t*(1-t)).addScaledVector(from,(1-t)*(1-t));
  }
  // Where the grip goes for the tube to lie on top of a shoulder.
  function onShoulder(out,handed,turned){
    lever.set(0,.127,.12).applyQuaternion(turned);
    out.copy(shoulder[handed>0 ? 1 : 0]).addScaledVector(forward,.02);
    out.y+=.11;
    return out.sub(lever);
  }
  // Legs hang from the hips. A heavy kick bends them without moving a shoe.
  const legs=pelvis.children.filter(h=>h.children[0]?.children[0] &&
    h.children[0].children[0].getWorldPosition(new THREE.Vector3()).y<
    pelvis.getWorldPosition(new THREE.Vector3()).y-.5);
  const hipAt=new THREE.Vector3(), kneeAt=new THREE.Vector3(), ankleAt=new THREE.Vector3();
  const soleQ=new THREE.Quaternion(), bent=new THREE.Vector3(), along=new THREE.Vector3();
  const plant=legs.map(()=>({ankle:new THREE.Vector3(),pole:new THREE.Vector3(),turn:new THREE.Quaternion(),
    thigh:0,shin:0}));
  function give(depth){
    for(let i=0;i<legs.length;i++){
      const hip=legs[i], knee=hip.children[0], ankle=knee.children[0], l=plant[i];
      hip.getWorldPosition(hipAt);knee.getWorldPosition(kneeAt);ankle.getWorldPosition(l.ankle);
      ankle.getWorldQuaternion(l.turn);
      l.thigh=hipAt.distanceTo(kneeAt);l.shin=kneeAt.distanceTo(l.ankle);
      along.subVectors(l.ankle,hipAt).normalize();
      l.pole.subVectors(kneeAt,hipAt).addScaledVector(along,-l.pole.dot(along)).normalize();
    }
    pelvis.getWorldPosition(hipAt);hipAt.y-=depth;
    pelvis.position.copy(pelvis.parent.worldToLocal(hipAt));
    for(let i=0;i<legs.length;i++){
      const hip=legs[i], knee=hip.children[0], ankle=knee.children[0], l=plant[i];
      hip.getWorldPosition(hipAt);
      along.subVectors(l.ankle,hipAt);
      const a=l.thigh, b=l.shin;
      const d=clamp(along.length(),Math.abs(a-b)+1e-4,a+b-1e-5);
      along.normalize();
      const x=(a*a-b*b+d*d)/(2*d);
      bent.copy(l.pole).addScaledVector(along,-l.pole.dot(along)).normalize();
      kneeAt.copy(hipAt).addScaledVector(along,x).addScaledVector(bent,Math.sqrt(Math.max(0,a*a-x*x)));
      point(hip,knee,kneeAt);
      point(knee,ankle,ankleAt.copy(l.ankle));
      ankle.quaternion.copy(knee.getWorldQuaternion(soleQ).invert()).multiply(l.turn);
    }
  }
  // The middle of the skull, in the head's own frame.
  const head=neck.children.find(joint=>/^head$/i.test(joint.name)) ?? neck;
  const crown=new THREE.Vector3(0,.115,0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()).invert());
  const skull=new THREE.Vector3();
  // The ribs' own up and shoulder axes, taken from the calibration pose.
  const ribs=chest.getWorldQuaternion(new THREE.Quaternion()).invert();
  const ribUp=neck.getWorldPosition(new THREE.Vector3())
    .sub(chest.getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(ribs);
  const ribSide=upper[1].getWorldPosition(new THREE.Vector3())
    .sub(upper[0].getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(ribs);
  const ribQ=new THREE.Quaternion(), axisA=new THREE.Vector3(), axisB=new THREE.Vector3();
  const aside=new THREE.Vector3(), ahead=new THREE.Vector3(), trail=new THREE.Vector3();
  // The head rides behind the ribs and whips through after a jolt.
  function follow(amount,dt,fresh){
    chest.getWorldQuaternion(ribQ);
    axisA.copy(ribUp).applyQuaternion(ribQ);
    axisB.copy(ribSide).applyQuaternion(ribQ);
    const nod=Math.atan2(axisA.dot(ahead),axisA.y), loll=Math.atan2(axisA.dot(aside),axisA.y);
    const swivel=Math.atan2(axisB.dot(ahead),axisB.dot(aside));
    if(fresh){springs.snap(NOD,nod);springs.snap(LOLL,loll);springs.snap(SWIVEL,swivel);return;}
    const p=springs.lag(NOD,nod,dt,23,.48), r=springs.lag(LOLL,loll,dt,23,.48);
    const y=springs.turn(SWIVEL,swivel,dt,19,.55);
    tip(neck,aside,-clamp(p,-.24,.24)*amount);
    tip(neck,ahead,clamp(r,-.2,.2)*amount);
    tip(neck,up,clamp(y,-.22,.22)*amount);
  }
  // Turn one unit direction part of the way to another, over the sphere.
  function swingTo(out,from,to,t){
    sweptArc.setFromUnitVectors(from,to);
    return out.copy(heading.copy(from).applyQuaternion(sweptStep.identity().slerp(sweptArc,t)));
  }
  // Bent over, the shoulder comes down to the gun's path and the wrist would
  // pass through it. Keep the gun as far below the joint as when standing.
  const CLEAR=.32;
  function clear(a,t,handed){
    const room=CLEAR-(shoulder[handed>0 ? 1 : 0].y-position.y);
    const lean=1-axisA.copy(ribUp).applyQuaternion(chest.getWorldQuaternion(ribQ)).y;
    if(room>0)position.y-=room*ease(lean,.2,.42)*ease(t,0,.3)*(1-ease(t,.7,1))*(1-a.brace);
  }
  // Where a slung gun comes down behind the hip, and how far down it is.
  const meet=new THREE.Vector3(), barrel=new THREE.Vector3();
  let lowered=1;
  function transfer(a,small,belt,tube,yaw){
    sag.identity();
    lowered=1;
    // The hand meets the gun where it is stowed, then the two travel together.
    // Without a belt a short gun rides on the back, where no wrist can follow:
    // it swings out wide of the ribs on its own.
    const t=small && !belt ? frame.visibility :
      small ? lerp(ease(drawn,.16,1),ease(drawn,.12,1),stow) :
      lerp(ease(drawn,.228,.93),ease(drawn,.36,1),stow);
    frame.scale=lerp(small?.95:slingScale,1,t);
    if(t===1)return;
    const handed=a.side<0 ? -1 : 1;
    const arc=4*t*(1-t)*(1.18-.36*t);
    if(small){
      holster.copy(dockRotation).multiply(turn.setFromAxisAngle(localZ,handed*.09))
        .multiply(turn.setFromAxisAngle(localX,-1.25));
      if(!belt){
        from.copy(dock).add(v.set(handed*(.232+.39*arc),-.275,.048).applyQuaternion(dockRotation));
        position.lerp(from,1-t);
        clear(a,t,handed);
        rotation.slerp(holster,1-t);
        return;
      }
      from.copy(dock).add(v.set(handed*.232,-.275,.048).applyQuaternion(dockRotation));
      // Straight up the thigh out of the holster. It goes back down from
      // higher, muzzle first.
      control.copy(from).addScaledVector(forward,.05).addScaledVector(right,.03*handed);
      control.y+=.2+.09*stow;
      bow(t);
      clear(a,t,handed);
      rotation.slerp(holster,1-ease(t,lerp(.12,.35,stow),lerp(.75,1,stow)));
      return;
    }
    // Rest the receiver across the shoulder blades. As the hand reaches
    // behind, let the sling down towards the hip before the forward swing.
    const sling=slings[a.item];
    const slot=2*a.item+(handed<0 ? 1 : 0);
    const fit=contactSamples(skin).sling;
    const back=fit?.depths[slot] || (detailed ? .14 : .106)+sling.width*slingScale/2;
    // The drop from back to hip is half a metre. It takes all the ticks the
    // reaching hand allows, and longer on the way back.
    // On the draw it waits for the hand to get behind the hip first.
    const lift=lerp(detailed ? ease(drawn,.12,.378) : ease(drawn,0,.29),ease(drawn,0,.55),stow);
    lowered=lift;
    // The muzzle tips off the shoulder as it starts down.
    const pitch=(fit?.angles[slot] || 0)*(1-lift)+(detailed ? .105 : 0)*(1-stow)*bell(lift,0,.25,.5,1);
    // The hand turns to the grip as it will lie once the sling has dropped.
    lifted.copy(dockRotation)
      .multiply(turn.setFromAxisAngle(localZ,handed*(tube?.906:1.245)))
      .multiply(turn.setFromAxisAngle(localX,-Math.PI/2))
      .multiply(turn.setFromAxisAngle(localZ,handed*(tube?1.440:1.445)));
    holster.copy(dockRotation).multiply(turn.setFromAxisAngle(localX,pitch))
      .multiply(turn.setFromAxisAngle(localZ,handed*lerp(slingAngle,tube?.906:1.245,lift)))
      .multiply(turn.setFromAxisAngle(localX,-Math.PI/2))
      .multiply(turn.setFromAxisAngle(localZ,handed*lerp(Math.PI/2,tube?1.440:1.445,lift)));
    meet.copy(dock).add(v.set(handed*(tube?.201:.147),tube?-.408:-.303,tube?.262:.227).applyQuaternion(dockRotation));
    dock.add(v.set(handed*lerp(sling.x,tube?.201:.147,lift),
      lerp(sling.y*Math.cos(pitch),tube?-.408:-.303,lift),
      lerp(back-.002+sling.y*Math.sin(pitch),tube?.262:.227,lift)+(detailed ? lerp(.262,.085,stow) : .085)*lift*(1-lift)).applyQuaternion(dockRotation));
    const seat=bell(t,.49,.73,.77,1);
    position.lerp(dock,1-t).addScaledVector(right,handed*(tube?.327:.295)*arc)
      .addScaledVector(forward,-(tube?.116:.097)*bell(t,0,.15,.24,.43)+(tube?.022:.125)*seat);
    // Back it goes higher, not down the path it came out by.
    position.y+=(tube?.05:.02)*seat+(.09*stow-(tube?.037:.063))*arc;
    clear(a,t,handed);
    // Keep the muzzle down while turning into cover. Going straight
    // from the back to high ready can reverse the arc at a half turn.
    if(a.brace){
      arcRotation.setFromAxisAngle(up,yaw-Math.PI-.3*handed)
        .multiply(turn.setFromAxisAngle(localX,-.68));
      rotation.slerp(arcRotation,a.brace*(1-ease(drawn,.47,.91)));
      arcRotation.slerp(holster,1-t);
      rotation.slerp(arcRotation,a.brace*(1-t));
    }
    rotation.slerp(holster,(1-t)*(1-a.brace));
    settling.copy(holster).invert().premultiply(lifted);
    sag.identity().slerp(settling,(1-t)*(1-a.brace));
    rotation.multiply(turn.setFromAxisAngle(localZ,-handed*(tube?.332:.524)*bell(t,.02,.28,.42,.78)));
  }
  // Rigs without a clavicle hang the upper arm straight from the chest.
  const collars=upper.map(u=>u.parent===chest ? null : u.parent);
  const lumbar=spine.parent===pelvis ? spine : spine.parent;
  const torso=[...(lumbar===spine ? [] : [lumbar]),spine,chest,neck,...collars.filter(Boolean),...upper,...hands.map(h=>h.parent),...hands];
  // Keep the curled fingertips in the release blend after a dropped gun.
  const digits=[];
  for(const palm of arms.palms)for(const joint of palm.fingers){
    digits.push(joint);
    if(!joint.children[0].children.length)digits.push(joint.children[0]);
  }
  const gripPose=digits.map(()=>new THREE.Quaternion());
  const outgoing=torso.map(()=>new THREE.Quaternion());
  let carried=false, releasedAt=-Infinity;
  // The way the body faced at the last full brace, for the swing off the wall.
  let braceYaw=NaN;
  // How firmly each hand follows the gun, from 0 to 1.
  const onGun=new Float64Array(2);
  // When the hands last had something else to do.
  let busyAt=-Infinity;
  function solve(w,a,fall) {
    frame.tokenSize=0;
    onGun.fill(0);
    const dt=a.time-clock;
    clock=a.time;
    const running=dt>1e-6 && dt<.25 && a.item===shownItem, was=drawn;
    shownItem=a.item;
    // The gun is on its way home by the last quarter. Ease the arm off it.
    drawn=!running || a.draw>=was ? a.draw :
      Math.max(a.draw,was-dt*(a.put ? (a.item===PISTOL || a.item===UZI ? STOW_SHORT : STOW_LONG)*(was<.25 ? .5 : 1) : 14));
    // The two paths meet at both ends. Between them, change over gently.
    // A swap is too quick for its own way home.
    const way=drawn<was ? Number(Boolean(a.put)) : drawn>was ? 0 : stow;
    stow=!running ? 0 : was>=1 || was<=0 ? way : stow+clamp(way-stow,-dt*7,dt*7);
    frame.visibility=ease(drawn,.02,.93);
    // The gun lands in the hands a touch past level, then settles.
    if(drawn>=.93 && lastDraw<.93)arrived=a.time;
    lastDraw=drawn;
    // The defeated runner has already dropped the prop. Carry the last
    // displayed reach into the fall instead of reaching back to stow it.
    if(fall && carried){
      for(let i=0;i<torso.length;i++)torso[i].quaternion.copy(outgoing[i]);
      const close=1-ease(fall,.012,.144);
      for(let i=0;i<digits.length;i++)digits[i].quaternion.slerp(gripPose[i],close);
      return;
    }
    const busy=needsHands(w);
    if(busy) busyAt=a.time;
    const recent=a.time>=busyAt ? 1-ease(a.time-busyAt,0,.25) : 0;
    // Blend out the last armed upper body on a grounded vault.
    // Animated ledge, swing and airborne transitions already blend in pose.js.
    if(busy && carried) releasedAt=w.vaultTime<.12 && w.vaultJumpTime<=0 ? a.time : -Infinity;
    if(!busy) releasedAt=-Infinity;
    // Its own clock: the draw empties faster than the arms can travel.
    const held=a.time>=releasedAt ? 1-ease(a.time-releasedAt,0,.22) : 0;
    if(held) for(let i=0;i<torso.length;i++)torso[i].quaternion.slerp(outgoing[i],held);
    const weight=busy ? 0 : ease(drawn,0,1);
    carried=weight>.85;
    const spec=weapons[a.item-1];
    const style=spec && poses[spec.id];
    // Keep both hands up between shots. Sprint lowers the gun, while a
    // hip shot shoulders it without moving the camera into the sights.
    const atEase=a.ready*(1-a.sprint)*(1-a.loading);
    // A hip shot brings the arms up over a few ticks. The muzzle is already level.
    const hip=running ? Math.min(a.hip,hipWas+dt*8.5) : a.hip;
    hipWas=hip;
    const aiming=ease(Math.max(a.focus,hip),0,1), low=ease(w.crouch,0,1);
    // The arms relax to low ready between shots while the chest keeps
    // facing the view. The bullet does not wait for the arms, so a shot
    // brings the muzzle most of the way up on its own tick.
    const facing=Math.max(.56*atEase,aiming), focus=Math.max(.2*atEase,aiming);
    const level=Math.max(aiming,(1-ease(a.shotAge,.1,.34))*Math.min(1,.55+27*a.shotAge));
    const side=a.side, exchange=1-side*side;
    const tube=a.item===LAUNCHER, compact=a.item===UZI, short=a.item===PISTOL || compact;
    const heavy=a.item===MACHINE_GUN, pump=a.item===SHOTGUN;
    const phase=w.phase*2*Math.PI;
    const t=a.cycle;
    const load=a.loading*bell(t,0,.22,.79,1);
    const fetch=a.loading*bell(t,.13,.31,.35,.6);
    // Arrive just under the gun, then drive the round home.
    const wind=a.loading*(bell(t,.5,.58,.64,.7)+(pump ? bell(t,.76,.78,.79,.83):0));
    const press=a.loading*(bell(t,.64,.71,.73,.83)+(pump ? .8*bell(t,.79,.84,.86,.95):0));
    const open=a.loading*bell(t,.005,.22,.72,.93);
    // Strip the magazine with a flick. Seat the new one with a knock.
    const strip=a.loading*bell(t,.135,.17,.19,.28);
    const seat=a.loading*bell(t,.66,.70,.715,.8);
    const raise=focus*(1-load)*(1-.66*exchange);
    // Keep the prop clear of the jacket in the over-shoulder view.
    const present=load*focus*(1-exchange);
    const move=a.motion*(1-.7*raise);
    const run=a.sprint*(1-focus)*(1-load);
    const wave=Math.sin(phase-.3)*move, bob=Math.cos(2*phase-.7)*move;
    const breath=Math.sin(2.15*a.time+.24*Math.sin(1.07*a.time))*(1-a.motion);
    // Jogging and sprinting take the gun across the chest. A swap finishes
    // first: that wide turn on top of the holster path whips the wrists over.
    // Arms follow the gait a runner has settled into, not each tick of speed.
    // A start or a reversal passes through every speed between.
    const gait=Math.max(w.jog,w.run);
    gaitHold=gait>.5 ? .25 : running ? Math.max(0,gaitHold-dt) : 0;
    // In the air the arms belong to the jump, and both hands keep the gun.
    sprintHold=w.y>.15 ? 0 : w.run>.6 ? .2 : running && w.run>.3 ? Math.max(0,sprintHold-dt) : 0;
    const moving=gaitHold>0 ? 1 : ease(gait,.15,.85), sprinting=Number(sprintHold>0);
    const fresh=!(dt>=0 && dt<.25) || !weight;
    if(fresh){springs.snap(PORT,moving);springs.snap(RUSH,sprinting);}
    const marching=fresh ? moving : clamp(moving+springs.lag(PORT,moving,dt,16),0,1);
    const rushing=fresh ? sprinting : clamp(sprinting+springs.lag(RUSH,sprinting,dt,15),0,1);
    // Aiming, firing and loading take the arms back at once.
    const free=a.ready*(1-level)*(1-load)*(1-ease(a.brace+a.dash,0,1))*(1-ease(a.blind,0,1))*weight;
    const travel=marching*free*ease(drawn,.3,.8);
    const port=tube ? 0 : travel;
    // A sprinter pumps both arms, the short gun in one hand. The launcher
    // rides the shoulder from a jog up.
    // The last of the spring is cut, so the second hand lands on the grip.
    const single=short ? clamp(1.005*rushing-.005,0,1)*free*ease(drawn,.35,1) : 0;
    const shouldered=tube ? marching*free*ease(drawn,.35,1) : 0;
    const loose=Math.max(single,shouldered);
    const pitch=a.pitch*Math.max(raise,level*(1-load));
    const since=a.time-arrived;
    const landed=since>=0 && since<.3 ? Math.sin(26*since)*Math.exp(-18*since) : 0;
    const rack=pump ? pumpTravel(a.shotAge)*(1-open) : 0;
    const stocked=heavy || pump || compact;
    const shoulderAim=raise*weight*(1-exchange)*(1-.75*a.over)*(1-a.blind);
    const turned=facing*(1-load)*(1-.66*exchange);
    const yaw=w.yaw+a.turn*turned;
    if(a.brace>=.999)braceYaw=yaw;else if(!a.brace)braceYaw=NaN;
    // Let the cover grip and any extended blind shot release first.
    const close=(1-ease(a.wallRoom,.37,short?.95:wallReach))*weight
      *(1-ease(a.brace,.5,1))*(1-ease(a.over+a.blind,0,.25));
    const stance=aiming*(1-.6*a.loading)*(1-a.blind)*(1-.55*a.brace)*(1-.66*exchange)*ease(drawn,.6,1);
    right.set(-Math.cos(yaw),0,Math.sin(yaw));
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    aside.set(-Math.cos(w.yaw),0,Math.sin(w.yaw));
    ahead.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    let twist=0;
    // A shot travels from the gun to the shoulder, then through the ribs.
    // The head follows the ribs. Holding the trigger leans the body in.
    const kick=a.recoil*weight;
    // In the open a twelve gauge rocks the whole trunk. Cover takes it up.
    const punch=a.item===SHOTGUN ? 1+.9*(1-ease(a.brace+a.blind,0,1)) : 1;
    if(fresh){springs.snap(SHOVE,kick);springs.snap(RIBS,kick);springs.snap(BRACED,0);}
    const shove=fresh ? kick : kick+springs.lag(SHOVE,kick,dt,280);
    const rattle=fresh ? kick : shove+springs.lag(RIBS,shove,dt,180);
    const firing=a.shotAge<.11 && weight ? 1 : 0;
    const braced=fresh ? 0 : firing+springs.lag(BRACED,firing,dt,7);
    // Long guns earn a glance over the shoulder on the way to and from
    // the back. Turning the ribs here would drag the wrists off the path
    // of the gun, so only the head goes.
    const reaching=busy || !spec || short ? 0 : bell(drawn,.02,.3,.46,.9);
    if(reaching){
      tip(neck,up,-side*.22*reaching);
      tip(neck,aside,-.08*reaching);
    }
    // Shrug a long gun home. The shoulder and ribs roll it on to the back as
    // the hand lets go, so it never seems to climb by itself.
    const shrug=reaching ? stow*bell(drawn,0,.14,.2,.44) : 0;
    if(shrug){
      tip(chest,up,-side*.2*shrug);tip(neck,up,side*.14*shrug);
      tip(chest,forward,-side*.07*shrug);
      const near=collars[side>0 ? 1 : 0];
      if(near)tip(near,forward,-side*.24*shrug);
    }
    if(weight && style){
      // Turn the upper body out from the wall and keep the weapon
      // close during a shuffle. Let the existing wrist solve finish it.
      const lean=side*(a.brace-a.over)*raise*weight;
      tip(spine,forward,.185*lean);
      tip(neck,forward,-.145*lean);
      // Dip into the stock, then carry the impulse back through the trunk.
      if(stocked || tube){
        tip(chest,forward,.076*side*shoulderAim);
        tip(neck,forward,.05*side*shoulderAim);
        tip(neck,right,-.115*shoulderAim);
      }
      // The stock needs the wider turn while it swings in from the back.
      const seated=ease(drawn,.7,1);
      const torsion=lerp(style.twist*lerp(.44+.56*facing,lerp(.6,.44,a.brace),seated),
        lerp(style.twist,style.blade,seated),aiming)
        +.12*load+.035*low+.145*4*weight*(1-weight)+(short?.42:tube?.12:-.12)*close;
      twist=(a.turn*turned-side*torsion*(1-a.blind*a.over)+.063*wave+.016*breath)*weight;
      tip(spine,up,twist*.56);tip(chest,up,twist*.44);
      tip(neck,up,(-twist+a.turn*turned*weight)*.91);
      // Lean into the gun from the low back. Keep the eyes on the sight line,
      // bring the support shoulder forward and lift the other into the stock.
      const hunch=stance*(short?.14:.19)*(1-.8*low)*(1-a.sprint)-.28*close;
      tip(lumbar,right,-hunch*.38);tip(spine,right,-hunch*.32);tip(chest,right,-hunch*.3);
      tip(neck,right,hunch*.88-(a.item===PISTOL?.07:0)*stance);
      for(let i=0;i<2;i++){
        if(!collars[i])continue;
        const sign=i ? 1 : -1, firing=(1+sign*side)*.5;
        tip(collars[i],up,sign*stance*(short ? .07 : lerp(.15,-.05,firing)));
        tip(collars[i],forward,-sign*stance*(short ? .02 : .17*firing));
      }
      const settle=(.085*low-.048*run-pitch*.32-.065*load-.035*focus+.013*breath)*weight;
      tip(spine,right,settle*.65);tip(chest,right,settle*.35);
      tip(neck,right,(-.34*pitch+.105*load)*weight-settle*.25);
      const bank=(.053*side*raise+.046*(w.leftStep-w.rightStep)+.025*wave)*weight;
      tip(chest,forward,bank);tip(neck,forward,-.79*bank);
      const jolt=rattle*style.ribs*punch, urge=.055*braced*stance;
      tip(spine,right,jolt*.45-urge*.6);tip(chest,right,jolt*.55-urge*.4);
      tip(chest,up,-side*jolt*(short?.15:.5));
      // Keep the eyes steadier than the gun.
      tip(neck,right,-jolt*.66+urge*.8);
      for(let i=0;i<2;i++){
        if(!collars[i])continue;
        const sign=i ? 1 : -1, near=(1+sign*side)*.5;
        tip(collars[i],up,-sign*shove*style.shove*punch*(short?.6:near));
      }
      // Eyes drop to the magazine and come back for the target. A short
      // second look checks that it has seated.
      const glance=a.loading*(bell(a.cycle,.05,.15,.38,.5)+.6*bell(a.cycle,.57,.64,.74,.83));
      tip(neck,right,-.4*glance);tip(neck,ahead,side*.09*glance);
      tip(chest,right,.085*seat);
      // Chin dips as the gun crosses the body.
      tip(neck,right,-.09*exchange);
      follow((1-.65*aiming)*(1-ease(a.blind,0,1))*weight,dt,fresh);
    }
    // A belt holster follows the hips even when the chest folds onto
    // the thighs. Long weapons follow the shoulder blades.
    const belt = short && w.combatMoves;
    const joint = belt ? pelvis : chest;
    joint.getWorldQuaternion(dockRotation);
    if (detailed) dockRotation.multiply(turn.setFromAxisAngle(up,Math.PI));
    joint.getWorldPosition(dock);
    if(short)dock.add(v.set(0,belt ? .27 : .042,belt ? .10 : detailed ? .186 : .15).applyQuaternion(dockRotation));
    if(!spec)return;
    if(!drawn){
      position.copy(dock);rotation.copy(dockRotation);
      transfer(a,short,belt,tube,yaw);
      return;
    }

    const release=1-weight;
    const relaxed=a.ready*(1-level)*(1-a.sprint)*(1-a.loading)*(1-ease(a.brace+a.dash,0,1))*weight;
    const signal=ease(a.signal,0,1)*(1-load)*(1-a.brace)*(1-a.blind)*weight;
    const sway=style.sway*(.46+.54*(1-raise));
    const settle=(.031*bob+.034*wave+.015*breath)*sway;
    // Fold the elbows and bring the muzzle up alongside the face.
    // Preserve both grip sockets as the stock comes back to the shoulder.
    const rush=ease(a.dash,0,1);
    const guarded=ease(a.brace+a.dash,0,1)*(1-focus)*weight;
    const tuck=guarded*(1-load)*(short ? 1 : ease(drawn,.51,.93));
    const wallSide=lerp(Math.sin(w.yaw-a.wallYaw),side,rush);
    const highReady=lerp((short ? 1.12 : tube ? .48 : .83)-.36*low-.26*a.peek,
      (short?.27:.04)+.9*a.skid,rush);
    // On a low wall, arc the barrel over the lip before the shoulders
    // drop. At full exposure the original sight line owns pitch again.
    const intoWall=ease(-Math.cos(w.yaw-a.wallYaw),.04,tube?.61:.82);
    const clearLip=ease(a.over,0,tube?.46:1)*ease(w.crouch,0,.32)*intoWall*weight;
    // Let the muzzle trail the arm through each step, with the heavier
    // long guns held high across the torso when moving at a jog.
    const jog=move*(1-run)*(1-raise)*(1-guarded);
    const drift=weight*(1-raise)*(1-guarded)*(1-load);
    // A drawn weapon couples the arms. Lift both elbows through the
    // push, then settle the shared grip as the feet come down.
    const lift=jumpArmWeight(w)*drift*(1-ease(-w.verticalVelocity,-.4,3.6));
    for(let i=0;i<2;i++) upper[i].getWorldPosition(shoulder[i]);
    position.copy(shoulder[0]).lerp(shoulder[1],.5);
    // The gun has weight. It trails the shoulders, dips after a footfall
    // and floats back up. Aiming takes all of the lag out again.
    trail.copy(position).sub(v.set(w.x,w.groundY+w.y,w.z));
    const across=trail.dot(aside), height=trail.y, reachOut=trail.dot(ahead);
    if(fresh){
      springs.snap(SIDE,across);springs.snap(RISE,height);springs.snap(AHEAD,reachOut);
      springs.snap(HEADING,w.yaw);
    }
    const heft=fresh ? 0 : (1-aiming)*(1-ease(a.blind,0,1))*(1-ease(a.brace,0,.5))*(1-.5*a.loading)*weight;
    const lagAcross=fresh ? 0 : clamp(springs.lag(SIDE,across,dt,29),-.045,.045)*heft;
    const lagHeight=fresh ? 0 : clamp(.55*springs.lag(RISE,height,dt,29),-.022,.022)*heft;
    const lagReach=fresh ? 0 : clamp(springs.lag(AHEAD,reachOut,dt,29),-.045,.045)*heft;
    const lagTurn=fresh ? 0 : clamp(springs.turn(HEADING,w.yaw,dt,24),-.2,.2)*heft;
    // Shoulders that twist with the stride carry the muzzle with them.
    trail.copy(shoulder[1]).sub(shoulder[0]);
    const swaying=clamp(wrapAngle(Math.atan2(trail.dot(forward),trail.dot(right))-twist),-.24,.24)*travel;
    const muzzle=lerp(-(style.down+style.run*run-.09*low)*(1-level),-style.low*(1-.45*low),relaxed);
    // Breathing carries the gun and the muzzle wanders a little behind it.
    const drifting=relaxed*(1-a.motion);
    const wander=(.016*Math.sin(.93*a.time)+.009*Math.sin(2.21*a.time+1.3))*drifting;
    const carryTilt=lerp(muzzle,highReady,tuck)-pitch+kick+wander
      -.22*release-.24*signal+.62*lift+settle+(.014*breath+.026*wave*run)*drift
      +(tube?.02:short?-.16:.17)*jog-rack*.47+(pump ? style.down*(1-level)+.38 : style.down+(tube?.16:short?.6:.4))*load+.13*press
      +(a.item===PISTOL?1.3*kick:0);
    // A long gun keeps its muzzle low at a jog and comes level for a sprint.
    const slung=lerp(carryTilt,(short?.24:lerp(-.35,-.04,rushing)+.5*lift)+.05*bob+kick,port);
    const tilt=lerp(slung,Math.max(slung,short ? 1.02 : 1.37),clearLip)+lagHeight*4.2
      +.066*landed*(1-.5*aiming)-.085*strip+.1*seat;
    const sweep=lerp(side*((style.cross+(short?.32:.15)*run)*(1-level*(1-run))+
      .014*Math.sin(.67*a.time+.6)*drifting+
      (tube?.31:short?.46:.1)*load-style.reloadTurn*present),-wallSide*(tube?.12:.37),tube ? guarded : tuck)+(.041+.055*run)*wave*sway
      +side*(kick*(short?.16:.068)+.12*jog+.009*breath*drift);
    const aslant=lerp(sweep,side*((short?.34:.8)+.07*wave)+kick*.1*side,port)+.7*swaying+lagTurn;
    rotation.setFromAxisAngle(up,yaw-Math.PI+aslant)
      .multiply(turn.setFromAxisAngle(localX,tilt))
      .multiply(turn.setFromAxisAngle(v.set(0,0,1),.065*wave*sway+
        side*(style.roll*run+.16*jog+.19*kick+(short?0:.18)*port-(tube?.24:heavy?.60:.48)*load+.097*press
          +.15*strip)+.34*exchange));
    // A pistol's kick goes back into bent elbows.
    const depth=lerp(lerp(style.depth,style.aim,raise),tube?.22:short?.34:.30,tuck)-.025*run-.024*release
      -(a.item===PISTOL?.38:.20)*kick-(tube?0:short?.012:.04)*load
      +(tube?.066:short?-.055:.01)*load+.032*exchange-(tube?.02:.045)*present;
    // The long rear tube needs room too, including auto-reload on
    // the inside shoulder after a change of facing.
    const lateral=tube ? lerp(side*.326,.16*side+.15*wallSide,guarded) :
      lerp(side*(.096+(short?.115:.141)*raise+.057*run-.044*load+(a.item===PISTOL?.13:.253)*present),.13*wallSide+.042*side,tuck);
    position.addScaledVector(forward,lerp(depth,short?.32:.265,port)*Math.cos(pitch)+.013*bob*sway-.034*release
        +(short ? .2*port*(1-port) : 0))
      .addScaledVector(right,lerp(lateral,side*(short?.075:.07),port)+(.026+.035*run)*wave*sway);
    position.y+=.145*lift+a.over*raise*(tube?.11:.135)+tuck*(tube?.01:short?.124:.054)+
      lerp(-style.drop,tube?-.061:-.072,raise)-.065*run+.047*low-.085*release
      +(.021*bob+.009*breath)*sway-depth*Math.sin(pitch)+(tube?.045:short?.06:.035)*load+.05*press-.07*exchange+(a.item===PISTOL?.125:.088)*present
      // Let the relaxed gun settle with the elbows. Breathing lifts it a little.
      -(short ? .045 : tube ? .05 : .022)*relaxed+.004*Math.sin(1.9*a.time)*drifting
      -(short ? .015 : .04)*port+.01*landed-.012*strip+.045*seat;
    if(shoulderAim){
      if(stocked){
        // Work back from a point on the butt plate. Pitch now pivots
        // about the shoulder instead of swinging the stock through it.
        goal.copy(shoulder[side>0 ? 1 : 0]).addScaledVector(forward,.069-.13*kick)
          .addScaledVector(right,-.012*side);
        goal.y+=(pump?.122:.106)+.015*low;
        goal.sub(v.set(0,pump?.036:.052,heavy?.34:pump?.36:.312).applyQuaternion(rotation));
        position.lerp(goal,shoulderAim*.92);
      }else if(tube){
        position.lerp(onShoulder(goal,side<0 ? -1 : 1,rotation),shoulderAim);
      }else{
        position.addScaledVector(right,-side*.165*shoulderAim);
        position.y+=shoulderAim*.179;
      }
    }
    if(loose){
      const handed=side<0 ? -1 : 1, f=handed>0 ? 1 : 0;
      if(single){
        // The gun goes where the running hand would be, a little quieter.
        knuckles[f].getWorldPosition(knuckle).sub(shoulder[f]);
        // Balance and air poses fling the arms wide. The gun stays by the ribs.
        const swing=knuckle.dot(forward), out=knuckle.dot(right)*handed;
        goal.copy(shoulder[f]).addScaledVector(right,clamp(.6*out+.03,-.05,.09)*handed)
          .addScaledVector(forward,clamp(.6*swing+.07,-.12,.26));
        goal.y+=clamp(.6*knuckle.y-.11,-.45,-.24);
        position.lerp(goal,single);
        oneRotation.setFromAxisAngle(up,yaw-Math.PI+.1*handed)
          .multiply(turn.setFromAxisAngle(localX,-.55+clamp(.9*swing,-.2,.3)));
        rotation.slerp(oneRotation,single);
      }else{
        oneRotation.setFromAxisAngle(up,yaw-Math.PI+.06*handed)
          .multiply(turn.setFromAxisAngle(localX,.16));
        rotation.slerp(oneRotation,shouldered);
        onShoulder(goal,handed,rotation).y+=lagHeight;
        position.lerp(goal,shouldered);
      }
    }
    // Let the stock pass outside the cheek as the torso folds on impact.
    if(stocked && w.impact===HARD){
      const compression=impactWeight(w)*(1-focus);
      position.addScaledVector(right,side*.11*compression);
      position.y-=.14*compression;
    }
    position.addScaledVector(aside,lagAcross).addScaledVector(ahead,lagReach);
    position.y+=lagHeight;
    // Fold the elbows around one shared grip. A long barrel swings out
    // toward the shoulder sight while the stock comes across the chest.
    if(close){
      const along=(position.x-w.x)*forward.x+(position.z-w.z)*forward.z;
      const lateral=(position.x-w.x)*right.x+(position.z-w.z)*right.z;
      const tuckedDepth=short?.09:tube?.21:.26-.08*exchange;
      position.addScaledVector(forward,close*(tuckedDepth-along))
        .addScaledVector(right,close*(side*(short?.22:.10)-lateral));
      position.y+=close*(tube?.36-.30*raise:-(short?.12:.23)*(.5+.5*raise));
      const outward=side*(1+.5*exchange)*(short?.92:1.49);
      rotation.premultiply(turn.setFromAxisAngle(up,-close*(aslant+outward)*a.ready));
      // Sweep up through the middle of a shoulder change instead of
      // tracing a horizontal arc through the wall.
      const liftBarrel=short ? .26+.44*exchange : lerp(tube?-.18:.35,1.55,ease(exchange,0,.46))+.5*(1-a.ready);
      rotation.multiply(turn.setFromAxisAngle(localX,close*liftBarrel));
      if(!short)rotation.multiply(turn.setFromAxisAngle(localZ,side*close*(tube?.3:.12)));
    }
    const pistol=a.item===PISTOL, lifting=pistol ? 0 : a.over;
    // One for a gun hand on the wall side, which has the body to come round.
    const crossing=lifting*ease(-side*wallSide,-.6,.6);
    // Over the lip the body turns first and the gun follows it up. It comes
    // down the same way round, gun first.
    const blind=ease(a.blind,.12*lifting-.07*crossing,1)*weight;
    const over=blind*a.over;
    const oneHand=pistol ? over : 0;
    if(blind || lifting && a.blind){
      tucked.copy(rotation);
      if(lifting){
        // Hold the gun in front of the chest while the chest comes round.
        goal.copy(shoulder[0]).lerp(shoulder[1],.5);
        position.sub(goal).applyAxisAngle(up,wallSide*(.9*lifting-.6*crossing)*ease(a.blind,0,.8)*weight).add(goal);
      }
      // Cant around the barrel axis so the sight and shot still agree.
      blindRotation.setFromAxisAngle(up,a.blindYaw)
        .multiply(turn.setFromAxisAngle(localX,kick-a.blindPitch))
        .multiply(turn.setFromAxisAngle(localZ,side*a.over*(pistol?.47:tube?.13:.39)));
      blindGrip.set(tube?.042*side:0,spec.height,0).applyQuaternion(blindRotation).negate();
      blindGrip.x+=w.x+a.blindX;
      blindGrip.z+=w.z+a.blindZ;
      blindGrip.y+=a.blindY;
      position.lerp(blindGrip,blind);
      const lift=Math.sin(Math.PI*blind);
      position.y+=lerp(.16,.1,lifting)*lift;
      // On a cross-body lift the pistol needs room to clear the face.
      if(oneHand)position.addScaledVector(v.copy(localZ).applyAxisAngle(up,a.wallYaw),
        .16*lift*a.over*Math.max(0,-side*wallSide));
      rotation.slerp(blindRotation,blind);
      if(lifting){
        // A launcher waits right under the chin. Bring it out in front of the
        // face before it goes up.
        if(tube && crossing){
          const out=crossing*weight*bell(a.blind,0,.35,.35,.9);
          position.addScaledVector(forward,.3*out);
          position.y+=.06*out;
        }
        // Then keep the nearest point of the gun off the skull.
        skull.copy(crown).applyQuaternion(head.getWorldQuaternion(turn)).add(head.getWorldPosition(v));
        lever.set(0,spec.height-.02,tube?.36:compact?.12:.34).applyQuaternion(rotation).add(position);
        v.set(0,spec.height-.02,-.35).applyQuaternion(rotation).add(position).sub(lever);
        lever.addScaledVector(v,clamp(goal.subVectors(skull,lever).dot(v)/v.lengthSq(),0,1)).sub(skull);
        const gap=lever.length(), room=.18-gap;
        if(room>0)position.addScaledVector(lever,room*lifting*ease(a.blind,0,.15)/Math.max(gap,.02));
      }
    }
    // Blend the hand roles at the center of a swap. Keep both wrists
    // outside the prop even at the instant they pass one another.
    const wrist=detailed?.087:.077;
    // Pivot the wrist around the knuckles, leaving the fingers wrapped
    // around the handle while the forearm reaches up from below.
    const gripPitch=(tube?.35:short?.57:.66)*over;
    const cradle=stocked;
    // Bring the palm up under each fore-end, ahead of the magazine.
    // The launcher's vertical grip starts higher than the trigger hand.
    const forwardGrip=heavy ? .086 : pump ? .037 : .105;
    for(let i=0;i<2;i++){
      const sign=i ? 1 : -1, support=ease((1-sign*side)*.5,.14,.94);
      sockets[i].set(sign*(lerp(.03,pistol?.061:tube?.047:.036,support)+.035*exchange),
        support*((pistol ? -.032 : tube ? .073 : 0)-.038*exchange),
        wrist-support*(spec.support+(pistol?.027:compact?.04:0)-rack));
      // Move the knuckles to the front corner to leave room to curl.
      if(detailed)sockets[i].z-=.016*(1-support)*(1-over)*ease(drawn,.40,.95);
      // Roll the palm under a horizontal fore-end. Pivot around the
      // knuckles so they stay on the same side of the barrel as it lifts.
      const under=cradle ? support : 0;
      const wrap=cradle ? .78+.10*over : tube ? .56*over : 0;
      wristBend[i].setFromAxisAngle(up,sign*support*wrap)
        .multiply(turn.setFromAxisAngle(localX,gripPitch+.21*(1-over)*under))
        .multiply(turn.setFromAxisAngle(localZ,-sign*under*Math.PI*.5));
      if(over || under){
        sockets[i].addScaledVector(v.set(sign*.005,-.01,pistol?.017:.009),over*(1-under));
        sockets[i].addScaledVector(v.set(-sign*.054,forwardGrip-.046,-.014),under);
        // A palm under an overhead gun carries its weight, so close the gap.
        sockets[i].y+=.012*over*under;
        sockets[i].addScaledVector(v.copy(localZ).applyQuaternion(wristBend[i]).sub(localZ),.105);
      }
      // Give the supporting forearm room beside the magazine or rear grip.
      if(heavy || tube)sockets[i].x+=sign*support*close*(tube?.015:-.015);
      sockets[i].applyQuaternion(rotation);
    }
    // Project the shared frame into both arm reach volumes before
    // moving a free wrist to the wall or through a reload.
    for(let pass=0;pass<8;pass++) for(let i=1;i>=0;i--) {
      goal.copy(sockets[i]).add(position).sub(shoulder[i]);
      const radius=arms.reachLimit[i]*(1+.028*blind), d=goal.length();
      const wanted=THREE.MathUtils.clamp(d,radius*.49,radius);
      const support=ease((1-(i ? side : -side))*.5,.14,.94);
      const attached=(1-oneHand*support)*(1-single*support);
      if(Math.abs(d-wanted)>1e-7) position.addScaledVector(goal,attached*(wanted-d)/Math.max(d,.001));
    }
    handFrame.copy(rotation);
    receive.copy(position);
    transfer(a,short,belt,tube,yaw);
    if(!weight)return;
    // Shotguns and rockets push down through the knees.
    const push=clamp(rattle*(style.give||0)*punch,0,.02);
    if(push>.0005 && !w.y && !w.action && !w.slide && !w.impact && w.vaultTime===VAULT_END && a.brace<.01){
      give(push);
      position.y-=push;
      for(let i=0;i<2;i++)upper[i].getWorldPosition(shoulder[i]);
    }
    for(let i=0;i<2;i++) {
      const sign=i ? 1 : -1, hand=hands[i], support=ease((1-sign*side)*.5,.14,.94);
      // Release the supporting arm first. Keep the leading wrist
      // alongside the traveling prop until it reaches the hip or back.
      // In cover a long gun takes longer to leave the hip, so the wrist
      // turns to its grip over several ticks instead of snapping there.
      // A stowing support hand lets go early and drops straight to rest.
      // No wrist can follow a short gun on to the back, so there it lets go.
      const target=sockets[i];
      // Release early on an interrupted run into cover. Otherwise the
      // trigger hand stays with the grip.
      const letGo=(short ? .59 : .57*(1-ease(a.ready,0,.45))*(1-ease(drawn,.40,.82)))
        *(short && !belt ? 1 : ease(a.brace,0,1));
      const catchUp=lerp(a.motion*letGo,1-stow,support)*(1-ease(drawn,.55,.93));
      if(frame.visibility<1){
        // The unloaded hand comes up in front of the chest to receive
        // the fore-end. It cannot follow a gun behind the other shoulder.
        armTarget.copy(target).add(receive);
        armTarget.y-=.086;
        target.applyQuaternion(turn.copy(handFrame).invert()).multiplyScalar(frame.scale);
        if(lowered<1)goal.copy(target).applyQuaternion(lifted).add(meet).addScaledVector(right,sign*.024).addScaledVector(forward,.094);
        target.applyQuaternion(rotation);
      }
      target.add(position);
      let far=0;
      // The grip of a slung gun lies behind the far shoulder blade, where no
      // hand gets to it. Wait beside the hip, catch the fore-end as it swings
      // past and slide along it to the grip. A hand out in front of a crouch
      // has further to come and takes longer.
      if(detailed && !short && support<1 && lowered<1){
        far=ease(hand.getWorldPosition(v).distanceTo(goal),.373,.578);
        barrel.set(0,0,-1).applyQuaternion(rotation);
        const slide=clamp(v.subVectors(goal,target).dot(barrel),0,.46)*(1-ease(lowered,.4,1));
        target.addScaledVector(barrel,slide*(1-support));
        target.lerp(goal,(1-support)*(1-ease(lowered,.351,.753)));
      }
      // A hand at the hip is on the holster at once. One flung out by a
      // slide or a leap has further to come and takes longer about it.
      let reachBy=lerp(detailed ? lerp(tube?.233:.26,.34,far) : .34,.28,stow)+lerp(.37,.27,stow)*a.brace;
      if(short){
        // A gun put by in a hurry, for a leap or a ledge, is let go of early.
        // Holding on folds the wrist over.
        const hurried=belt && drawn<was && !a.put;
        reachBy=.575;
        if(belt){
          far=ease(knuckles[i].getWorldPosition(goal).distanceTo(target),.25,.55);
          reachBy=hurried ? .8 : lerp(lerp(.36,.2,stow),.8,far);
        }
      }
      const contact=lerp(ease(drawn,short && belt ? .01 : .018*(1-stow),reachBy),
        // The other hand meets a belt gun out in front, not across the ribs.
        lerp(ease(drawn,short && belt ? .5 : .26,.97),ease(drawn,.6,.98),stow)*(1-single),support);
      // Guide the firing wrist past the rear of the stock from below.
      if(short && !belt && support<1 && drawn<.7){
        const clear=(1-support)*bell(drawn,.21,.429,.502,.7);
        target.addScaledVector(forward,-.02*clear);
        target.y+=.02*clear;
        target.addScaledVector(right,-sign*.04*clear);
      }
      if(!short && support<1 && drawn<.75){
        const scoop=(1-support)*bell(drawn,.26,.465,.54,.75);
        target.addScaledVector(right,sign*(tube?-.015:.026)*scoop);
        target.y+=(tube?.009:.005)*scoop;
      }
      // Half on the gun, the arm would swing through the hip. Bow it out.
      const between=4*contact*(1-contact);
      if(!short) target.addScaledVector(right,sign*lerp(.2,.12,support)*between);
      if(support) target.addScaledVector(forward,.2*between+.4*single*(1-single));
      if(catchUp)target.lerp(armTarget,catchUp);
      onGun[i]=contact*(1-catchUp);
      // Braced on cover, the gun's path to the hip runs through the
      // firing shoulder. Swing that wrist round it so the arm cannot flip.
      const wide=a.brace*(1-support)*bell(drawn,.05,.35,.62,.9);
      if(wide){target.addScaledVector(right,sign*.24*wide);target.y-=.12*wide;}
      const free=open*support*frame.visibility;
      const brace=oneHand*support;
      // A short open-palm signal with the supporting arm. Keep the
      // shooting wrist on the lowered prop throughout the call.
      const waveHand=signal*support;
      onGun[i]*=(1-free)*(1-brace)*(1-waveHand);
      if(waveHand){
        armTarget.copy(shoulder[i]).addScaledVector(right,sign*.28).addScaledVector(forward,.23);
        armTarget.y+=.31;
        target.lerp(armTarget,waveHand);
      }
      if(brace){
        // The free palm braces the near face while the other wrist
        // stays on the pistol. Keep the two elbows on opposite sides.
        const far=Math.max(0,sign*wallSide);
        armTarget.set(sign*(.35-.21*far),.988+.09*far,.025-coverGap).applyAxisAngle(up,a.wallYaw);
        armTarget.x+=w.x;armTarget.z+=w.z;
        // Swing round in front of the shoulder, clear of the wall. A straight
        // line to the contact runs through the joint and spins the arm over.
        armTarget.sub(shoulder[i]);target.sub(shoulder[i]);
        const from=Math.max(target.length(),.001), to=Math.max(armTarget.length(),.001);
        // The body turns away as it leaves, which would carry this way round
        // past the far side of the hand and reverse the swing.
        const held=Number.isNaN(braceYaw)?yaw:braceYaw, sin=Math.sin(held), cos=Math.cos(held);
        via.set(sin-sign*.7*cos,0,cos+sign*.7*sin);
        via.y=-.3;via.normalize();
        via.x+=2*Math.sin(a.wallYaw);via.z+=2*Math.cos(a.wallYaw);via.normalize();
        target.divideScalar(from);armTarget.divideScalar(to);
        swingTo(armTarget,via,armTarget,brace);
        swingTo(target,target,via,brace);
        swingTo(target,target,armTarget,brace);
        target.setLength(lerp(from,to,brace*brace)-.3*brace*(1-brace)).add(shoulder[i]);
        goal.subVectors(target,shoulder[i]).clampLength(.12,arms.reachLimit[i]);
        target.copy(shoulder[i]).add(goal);
      }
      if(free>0){
        // Drop to the belt, raise the new magazine or round and
        // recover the supporting grip. The other wrist remains attached.
        // Shells come from the front of the belt, a hand's width under the port.
        // A magazine comes out of its pouch at the side of the belt.
        pocket.copy(shoulder[i]).addScaledVector(right,sign*(pump ? -.02 : tube ? .13 : .08)).addScaledVector(forward,pump ? .2 : tube ? .17 : .04);
        pocket.y-=(pump ? .37 : tube ? .42 : .50)-.096*low;
        armTarget.set(sign*(tube?.035:.055),
          (tube?.078:heavy?-.114:pump?-.056:compact?-.179:-.102)+.085*press-.04*wind,
          tube?-.216:heavy?-.075:pump?-.081:.089)
          .applyQuaternion(rotation).add(position).lerp(pocket,fetch);
        armTarget.addScaledVector(right,sign*(.086*Math.sin(Math.PI*fetch)+.022*(1-press)));
        target.lerp(armTarget,free);
        goal.subVectors(target,shoulder[i]);
        const r=arms.reachLimit[i];
        goal.clampLength(.49*r,r);
        target.copy(shoulder[i]).add(goal);
      }
      // Keep the bend plane away from the wrist path when reaching behind the shoulder.
      const back=short ? 0 : (1-support)*(1-ease(drawn,.54,.88));
      const toward=a.wallYaw+Math.PI-yaw;
      // Turn the elbows toward the wall ahead of the gun. Drop the
      // free elbow through the middle of its sweep to avoid a flip.
      let guideYaw=yaw-(tube?.583:.037)*sign*back+Math.atan2(Math.sin(toward),Math.cos(toward))*over*(2-over)
        +sign*over*lerp(-.42,.47,support-brace)
        // A lowered pistol or pump gun needs the support elbow swung under
        // the grip so the palm still wraps it with a straight wrist.
        -sign*style.under*relaxed*support
        +side*support*close*(compact ? -1.6 : heavy || pump ? 1.1 : 0);
      let guideY=-1.92-(tube?.4:1.1)*stance*ease(drawn,.8,1)+.40*free+(tube?1.906:1.485)*back+.84*blind+over*(1.18-.78*support)
        -4.07*brace-3*Math.sin(Math.PI*brace);
      // Hold the elbow up and out of the way while the barrel sweeps down behind it.
      const waiting=detailed && !short ? (1-support)*(1-stow)*(1-ease(lowered,.5,1))*(1-a.brace) : 0;
      guideYaw+=sign*1.336*waiting;guideY+=1.8*waiting;
      const hung=lifting*ease(a.blind,0,.3)*weight;
      if(hung){
        // An arm on its way overhead passes any fixed guide and flips the
        // elbow. Hang both from the chest: the gun hand's elbow stays out to
        // its side, the other one in front and below.
        goal.subVectors(shoulder[1],shoulder[0]).setY(0).normalize();
        v.set(goal.z,0,-goal.x).multiplyScalar(lerp(-.2,1-.7*over,support))
          .addScaledVector(goal,sign*(1-support));
        v.y=-.6-.4*support;
        if(crossing){
          // That gun hand starts out across the chest, where "out to its side"
          // points straight back along the arm. Take the side from the wall.
          goal.set(.7*side,-.7,.3).applyAxisAngle(up,a.wallYaw);
          v.normalize().lerp(goal,crossing*(1-support));
        }
        const base=Math.atan2(-.8*sign,-1);
        desired.set(Math.sin(guideYaw+base),guideY/1.2806,Math.cos(guideYaw+base)).normalize().lerp(v.normalize(),hung);
        const flat=Math.max(.1,Math.hypot(desired.x,desired.z));
        guideYaw=Math.atan2(desired.x,desired.z)-base;
        guideY=1.2806*desired.y/flat;
      }
      wristFrame.copy(rotation).premultiply(turn.identity().slerp(sag,1-support)).slerp(handFrame,catchUp)
        .multiply(wristTurn.setFromAxisAngle(localX,-.54*free*fetch))
        .multiply(turn.setFromAxisAngle(v.set(0,0,1),sign*.52*free));
      if(free && fetch && !tube && !pump){
        // Fingers down and the palm to the hip, as the hand hangs by the pouch.
        turn.setFromAxisAngle(up,yaw-Math.PI).multiply(wristTurn.setFromAxisAngle(localX,-1.3))
          .multiply(wristTurn.setFromAxisAngle(v.set(0,0,1),.5*sign));
        wristFrame.slerp(turn,fetch*free);
      }
      palm.copy(wristBend[i]);
      if(free)palm.slerp(turn.identity(),free);
      palm.premultiply(wristFrame).multiply(fingerBasis[i]);
      if(waveHand){
        turn.setFromAxisAngle(up,yaw).multiply(wristTurn.setFromAxisAngle(localX,-Math.PI/2))
          .multiply(arms.palms[i].frame);
        palm.slerp(turn,waveHand);
      }
      if(brace){
        turn.setFromAxisAngle(up,a.wallYaw).multiply(wristTurn.setFromAxisAngle(localX,-Math.PI/2))
          .multiply(arms.palms[i].frame);
        // The open palm leaves the tucked grip. Inheriting the raised
        // pistol's roll here can reverse the arc halfway to the wall.
        palm.copy(tucked).multiply(fingerBasis[i]).slerp(turn,brace);
      }
      grip[i](arms,i,guideYaw,target,contact,guideY,palm,Math.max(recent,stow),
        // The hand gets to a slung gun before it has turned all the way to it.
        detailed && !short ? Math.min(contact,lerp(ease(drawn,.018*(1-stow),lerp(.42,.28,stow)+.27*a.brace),contact,support)) : contact);
      if(support>.5 && free>0 && !busy){
        // It leaves the pouch whole, behind the palm that has closed on it.
        frame.tokenSize=tube ? free*bell(t,.28,.355,.635,.735) : free*Number(t>=.33 && t<.735);
        frame.tokenRotation.copy(wristFrame);
        frame.token.set(-sign*.036,.015,-.075).applyQuaternion(wristFrame).add(target);
      }
      const wrapGrip=(1-support)*(1-over)*ease(drawn,.12,.68);
      if(wrapGrip)inverseGrip.copy(wristFrame).invert();
      for(const joint of arms.palms[i].fingers) {
        const child=joint.children[0], base=joint.parent===hand;
        joint.getWorldPosition(goal);
        child.getWorldPosition(childPos).sub(goal).normalize();
        const thumb=joint.name.startsWith('thumb'), index=joint.name.startsWith('index');
        const pinky=joint.name.startsWith('pinky');
        // Wrap the trigger hand around the front edge. The other hand
        // cups the outside of the knuckles on a two-handed pistol hold.
        if(thumb)desired.set(-sign*.9,base ? .45 : -.35,base ? -.5 : -.08);
        else desired.set(-sign,0,base ? -2.2 : pinky ? -1 : -.21);
        desired.normalize();
        if(pistol && support){
          if(thumb)v.set(-sign*.53,base ? .45 : -.35,-.72);
          else v.set(-sign,0,base ? -.84 : 0);
          desired.lerp(v.normalize(),support).normalize();
        }
        // Keep the trigger finger forward and wrap the thumb behind the grip.
        if(support<1 && (over || index)){
          if(index) v.set(-sign*(base?.16:.53),base?.21:.04,base?-1:-.83);
          else if(thumb) v.set(-sign*(base?1.3:1.1),base?.09:.12,base?-.10:-.16);
          else v.set(-sign,0,base ? (pinky?-.25:-.86) : .52);
          desired.lerp(v.normalize(),(index?1:over)*(1-support)).normalize();
        }
        if(cradle && support>0){
          // Fingers cup the far side and the thumb rides up the near side.
          if(thumb) v.set(sign*(compact?-.14:base?.18:.05),base?.84:.48,-.72);
          else {
            const curl=compact ? (index?.48:-.2) : index?.85:.24;
            v.set(-sign*(base ? 1 : curl),base ? .17 : 1,-.13);
          }
          desired.lerp(v.normalize(),support*(1-free)).normalize();
          if(over){
            // Held from right below, the thumb closes up the near side and
            // the fingers up the far one.
            if(thumb)v.set(sign*(base?.15:-.15),1,base?-.35:-.2);
            else v.set(base?-sign:0,base?.4:1,base?-.13:-.1);
            desired.lerp(v.normalize(),over*support*(1-free)).normalize();
          }
        }
        // Bend around the front edge, then turn the fingertips back
        // along the far side. Leave the index higher on the trigger.
        if(wrapGrip){
          v.copy(goal).sub(position).applyQuaternion(inverseGrip);
          const x=sign*v.x, z=v.z;
          if(thumb)v.set(-sign*Math.max(.008,x-(base?.006:-.02)),base?.012:-.004,.034-z);
          else if(index)v.set(-sign*(base?.19:1),base?.17:.04,base?-1:-.34);
          else if(base)v.set(-sign*Math.max(.008,x-.005),0,Math.min(-.008,-.046-z));
          else v.set(-sign*Math.max(.01,x+.018),0,(pinky?-.049:-.039)-z);
          desired.lerp(v.normalize(),wrapGrip).normalize();
        }
        desired.applyQuaternion(wristFrame);
        if(brace){
          const spread=thumb ? -.95 : index ? -.13 :
            pinky ? .23 : joint.name.startsWith('ring') ? .09 : 0;
          v.set(sign*spread,1,0).normalize().applyAxisAngle(up,a.wallYaw);
          desired.lerp(v,brace).normalize();
        }
        if(waveHand){
          v.set(sign*(thumb?-.72:.14),1,.14).normalize().applyAxisAngle(up,yaw);
          desired.lerp(v,waveHand).normalize();
        }
        childPos.lerp(desired,contact).normalize();
        point(joint,child,goal.add(childPos));
        if(!base && wrapGrip){
          const curl=thumb ? .12 : index ? .86 : pinky ? .74 : .83;
          child.rotateZ(sign*curl*wrapGrip*contact);
        }
        if(!base && !thumb && cradle && over)child.rotateZ(sign*.45*over*support*(1-free)*contact);
      }
    }
    if(carried){
      for(let i=0;i<torso.length;i++)outgoing[i].copy(torso[i].quaternion);
      for(let i=0;i<digits.length;i++)gripPose[i].copy(digits[i].quaternion);
    }
  }
  return {frame,solve,onGun,reset:()=>{onGun.fill(0);arms.releaseCatch();carried=false;braceYaw=clock=arrived=lastDraw=NaN;busyAt=releasedAt=-Infinity;
    drawn=stow=shownItem=gaitHold=sprintHold=hipWas=0;}};
}

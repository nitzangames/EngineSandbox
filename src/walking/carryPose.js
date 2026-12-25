import * as THREE from 'three';
import { createGripArm } from './gripArm.js';
import { coverGap } from './cover.js';
import { impactWeight, jumpArmWeight } from './parkourPose.js';
import { HARD } from './traversal.js';
import { needsHands, pumpTravel, weapons, PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER, UZI } from './equipment.js';

const ease = THREE.MathUtils.smoothstep;
const up = new THREE.Vector3(0,1,0), localX = new THREE.Vector3(1,0,0);

// Pose values live in the actor's facing frame. Travel and yaw belong to
// the controller. All secondary motion is evaluated from fixed-step clocks.
const poses={
  [PISTOL]:     {down:.57,cross:.29,depth:.392,drop:.218,aim:.50, twist:.25,run:.45,sway:1.12,roll:.12, reloadTurn:.56},
  [MACHINE_GUN]:{down:.23,cross:.57,depth:.318,drop:.201,aim:.37, twist:.53,run:.29,sway:.68, roll:.17, reloadTurn:.53},
  [SHOTGUN]:    {down:.35,cross:.72,depth:.328,drop:.237,aim:.375,twist:.48,run:.27,sway:.83, roll:.24, reloadTurn:.68},
  [LAUNCHER]:   {down:.16,cross:.12,depth:.235,drop:.221,aim:.27, twist:.63,run:.16,sway:.54, roll:.065,reloadTurn:.48},
  [UZI]:        {down:.40,cross:.52,depth:.367,drop:.207,aim:.45, twist:.36,run:.38,sway:1,   roll:.21, reloadTurn:.79}
};
const bell=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const lerp=THREE.MathUtils.lerp;

// A common object frame for both grips. A hand follows its own socket.
// Making one wrist the parent of the other amplifies gait twist.
export function createCarryLayer(pelvis, spine, chest, neck, upper, hands,
  arms, tip,
  point) {
  const position=new THREE.Vector3(), rotation=new THREE.Quaternion();
  const dock=new THREE.Vector3(), dockRotation=new THREE.Quaternion();
  const right=new THREE.Vector3(), forward=new THREE.Vector3(), goal=new THREE.Vector3();
  const wristBend=hands.map(()=>new THREE.Quaternion());
  const shoulder=hands.map(()=>new THREE.Vector3()), sockets=hands.map(()=>new THREE.Vector3());
  const palm=new THREE.Quaternion(), turn=new THREE.Quaternion();
  const grip=hands.map((hand,i)=>createGripArm(hand,arms.hinges[i]));
  const v=new THREE.Vector3(), desired=new THREE.Vector3(), childPos=new THREE.Vector3();
  const fingerBasis=arms.palms.map((p,i)=>new THREE.Quaternion().setFromAxisAngle(up,Math.PI)
    .multiply(turn.setFromAxisAngle(new THREE.Vector3(0,0,1),i ? Math.PI/2 : -Math.PI/2)).multiply(p.frame));
  const detailed=!!arms.palms[0].fingers.length;
  const frame = {position,rotation,sockets,visibility:0,scale:1,
    token:new THREE.Vector3(),tokenRotation:new THREE.Quaternion(),tokenSize:0};
  const armTarget=new THREE.Vector3(), pocket=new THREE.Vector3();
  const wristFrame=new THREE.Quaternion(), wristTurn=new THREE.Quaternion();
  const blindGrip=new THREE.Vector3(), blindRotation=new THREE.Quaternion();
  const holster=new THREE.Quaternion(), localZ=new THREE.Vector3(0,0,1);
  const handFrame=new THREE.Quaternion();
  // Move a single rigid item around the shoulder and solve the wrist
  // against that same curve. Its center line rests against the jacket.
  function transfer(a,small,tube,height){
    const t=frame.visibility;
    frame.scale=lerp(small?.95:.86,1,t);
    if(t===1)return;
    const handed=a.side<0 ? -1 : 1;
    holster.copy(dockRotation).multiply(turn.setFromAxisAngle(localZ,handed*(small?.09:-.73)))
      .multiply(turn.setFromAxisAngle(localX,small ? -1.25 : Math.PI/2));
    if(!small)holster.multiply(turn.setFromAxisAngle(localZ,Math.PI));
    const arc=4*t*(1-t)*(1.18-.36*t);
    dock.add(v.set(handed*((small?.193:-.124)+(small?.14:.43)*arc),small?-.275:-.13-.086*arc,
      small?-.058:(tube?.081:-.021)+height*.86).applyQuaternion(dockRotation));
    position.lerp(dock,1-t);
    rotation.slerp(holster,1-t);
  }
  const torso=[spine,chest,neck,...upper,...hands.map(h=>h.parent),...hands];
  const outgoing=torso.map(()=>new THREE.Quaternion());
  let carried=false, releasing=false;
  function solve(w,a) {
    const busy=needsHands(w);
    frame.tokenSize=0;
    frame.visibility=ease(a.draw,.02,.93);
    // Blend out the last armed upper body on a grounded vault.
    // Animated ledge, swing and airborne transitions already blend in pose.js.
    if(busy && carried) releasing=w.vaultTime<.12 && w.vaultJumpTime<=0;
    if(!busy || !a.draw) releasing=false;
    if(releasing) for(let i=0;i<torso.length;i++)torso[i].quaternion.slerp(outgoing[i],ease(a.draw,.14,1));
    const weight=busy ? 0 : ease(a.draw,0,1);
    carried=weight>.85;
    const spec=weapons[a.item-1];
    const style=spec && poses[spec.id];
    // Keep both hands up between shots. Sprint lowers the gun, while a
    // hip shot shoulders it without moving the camera into the sights.
    const ready=.56*a.ready*(1-a.sprint)*(1-a.loading);
    const focus=Math.max(ready,ease(Math.max(a.focus,a.hip),0,1)), low=ease(w.crouch,0,1);
    const side=a.side, exchange=1-side*side;
    const tube=a.item===LAUNCHER, short=a.item===PISTOL || a.item===UZI;
    const heavy=a.item===MACHINE_GUN, pump=a.item===SHOTGUN;
    const phase=w.phase*2*Math.PI;
    const t=a.cycle;
    const load=a.loading*bell(t,0,.24,.70,1);
    const fetch=a.loading*bell(t,.13,.335,.38,.66);
    const press=a.loading*(bell(t,.56,.695,.716,.81)+(pump ? .75*bell(t,.76,.83,.85,.94):0));
    const open=a.loading*bell(t,.035,.167,.74,.955);
    const raise=focus*(1-load)*(1-.66*exchange);
    // Keep the prop clear of the jacket in the over-shoulder view.
    const present=load*focus*(1-exchange);
    const move=a.motion*(1-.7*raise);
    const run=a.sprint*(1-focus)*(1-load);
    const wave=Math.sin(phase-.3)*move, bob=Math.cos(2*phase-.7)*move;
    const breath=Math.sin(2.15*a.time+.24*Math.sin(1.07*a.time))*(1-a.motion);
    const pitch=a.pitch*raise;
    const kick=a.recoil*weight;
    const rack=pump ? pumpTravel(a.shotAge)*(1-open) : 0;
    const stocked=heavy || pump || a.item===UZI;
    const shoulderAim=raise*weight*(1-exchange)*(1-.75*a.over)*(1-a.blind);
    const yaw=w.yaw+a.turn*raise;
    right.set(-Math.cos(yaw),0,Math.sin(yaw));
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    if(weight && style){
      // Turn the upper body out from the wall and keep the weapon
      // close during a shuffle. Let the existing wrist solve finish it.
      const lean=side*(a.brace-a.over)*raise*weight;
      tip(spine,forward,.185*lean);
      tip(neck,forward,-.145*lean);
      // Dip into the stock, then carry the impulse back through the trunk.
      if(stocked || tube){
        tip(chest,forward,.076*side*shoulderAim);
        tip(neck,forward,.155*side*shoulderAim);
        tip(neck,right,-.135*shoulderAim);
      }
      const torsion=style.twist*(.44+.56*raise)+.12*load+.035*low+.145*4*weight*(1-weight);
      const twist=(a.turn*raise-side*torsion*(1-a.blind*a.over)+.063*wave+.016*breath)*weight;
      tip(spine,up,twist*.56);tip(chest,up,twist*.44);
      tip(neck,up,(-twist+a.turn*raise*weight)*.91);
      const settle=(.085*low-.048*run-pitch*.32+kick*(short?.22:.46)-.065*load-.035*focus+.013*breath)*weight;
      tip(spine,right,settle*.65);tip(chest,right,settle*.35);
      tip(neck,right,(-.34*pitch+.105*load)*weight-settle*.25);
      const bank=(.053*side*raise+.046*(w.leftStep-w.rightStep)+.025*wave)*weight;
      tip(chest,forward,bank);tip(neck,forward,-.79*bank);
    }
    // A belt holster follows the hips even when the chest folds onto
    // the thighs. Long weapons stay on the upper back.
    const belt = short && w.combatMoves;
    const joint = belt ? pelvis : chest;
    joint.getWorldQuaternion(dockRotation);
    if (detailed) dockRotation.multiply(turn.setFromAxisAngle(up,Math.PI));
    joint.getWorldPosition(dock).add(v.set(0,belt ? .27 : .042,belt ? .10 : detailed ? .186 : .15).applyQuaternion(dockRotation));
    if(!spec)return;
    if(!a.draw){
      position.copy(dock);rotation.copy(dockRotation);
      transfer(a,short,tube,spec.height);
      return;
    }

    const release=1-weight;
    const signal=ease(a.signal,0,1)*(1-load)*(1-a.brace)*(1-a.blind)*weight;
    const sway=style.sway*(.46+.54*(1-raise));
    const settle=(.031*bob+.034*wave+.015*breath)*sway;
    // Fold the elbows and bring the muzzle up alongside the face.
    // Preserve both grip sockets as the stock comes back to the shoulder.
    const rush=ease(a.dash,0,1);
    const guarded=ease(a.brace+a.dash,0,1)*(1-focus)*weight;
    const tuck=guarded*(1-load);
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
    const lift=jumpArmWeight(w)*drift*(1-ease(-w.verticalVelocity,-1.6,2.6));
    const carryTilt=lerp(-(style.down+style.run*run-.09*low)*(1-raise),highReady,tuck)-pitch+kick
      -.22*release-.24*signal+.32*lift+settle+(.014*breath+.026*wave*run)*drift
      +(tube?.02:short?-.16:.17)*jog-rack*.47+(style.down+(tube?.07:pump?.16:.31))*load+.071*press;
    const tilt=lerp(carryTilt,Math.max(carryTilt,short ? 1.02 : 1.37),clearLip);
    const sweep=lerp(side*((style.cross+(short?.32:.15)*run)*(1-raise)+
      (tube?.31:short?.18:-.16)*load-style.reloadTurn*present),-wallSide*(tube?.12:.37),tube ? guarded : tuck)+(.041+.055*run)*wave*sway
      +side*(kick*(short?.16:.068)+.12*jog+.009*breath*drift);
    rotation.setFromAxisAngle(up,yaw-Math.PI+sweep)
      .multiply(turn.setFromAxisAngle(localX,tilt))
      .multiply(turn.setFromAxisAngle(v.set(0,0,1),.065*wave*sway+
        side*(style.roll*run+.16*jog+.19*kick-(tube?.24:heavy?.60:.48)*load+.097*press)));
    for(let i=0;i<2;i++) upper[i].getWorldPosition(shoulder[i]);
    position.copy(shoulder[0]).lerp(shoulder[1],.5);
    const depth=lerp(lerp(style.depth,style.aim,raise),tube?.22:short?.34:.30,tuck)-.025*run-.024*release-.20*kick
      +(tube?.066:short?-.055:.01)*load+.032*exchange-(tube?.02:.045)*present;
    // The long rear tube needs room too, including auto-reload on
    // the inside shoulder after a change of facing.
    const lateral=tube ? lerp(side*.326,.16*side+.15*wallSide,guarded) :
      lerp(side*(.096+(short?.115:.141)*raise+.057*run-.044*load+.253*present),.13*wallSide+.042*side,tuck);
    position.addScaledVector(forward,depth*Math.cos(pitch)+.013*bob*sway-.034*release)
      .addScaledVector(right,lateral+(.026+.035*run)*wave*sway);
    position.y+=.145*lift+a.over*raise*(tube?.11:.135)+tuck*(tube?.01:short?.124:.054)+
      lerp(-style.drop,tube?-.061:-.072,raise)-.065*run+.047*low-.085*release
      +(.021*bob+.009*breath)*sway-depth*Math.sin(pitch)+.045*load+.034*press-.07*exchange+.088*present;
    if(shoulderAim){
      if(stocked){
        // Work back from a point on the butt plate. Pitch now pivots
        // about the shoulder instead of swinging the stock through it.
        goal.copy(shoulder[side>0 ? 1 : 0]).addScaledVector(forward,.069-.13*kick)
          .addScaledVector(right,-.047*side);
        goal.y+=(pump?.122:.106)+.015*low;
        goal.sub(v.set(0,pump?.036:.052,heavy?.34:pump?.36:.312).applyQuaternion(rotation));
        position.lerp(goal,shoulderAim*.92);
      }else{
        position.addScaledVector(right,-side*(tube?.123:.165)*shoulderAim);
        position.y+=shoulderAim*(tube?.081:.179);
      }
    }
    // Let the stock pass outside the cheek as the torso folds on impact.
    if(stocked && w.impact===HARD){
      const compression=impactWeight(w)*(1-focus);
      position.addScaledVector(right,side*.11*compression);
      position.y-=.14*compression;
    }
    const blind=ease(a.blind,0,1)*weight;
    const over=blind*a.over;
    const pistol=a.item===PISTOL, oneHand=pistol ? over : 0;
    if(blind){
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
      position.y+=.16*lift;
      // On a cross-body lift the pistol needs room to clear the face.
      if(oneHand)position.addScaledVector(v.copy(localZ).applyAxisAngle(up,a.wallYaw),
        .16*lift*a.over*Math.max(0,-side*wallSide));
      rotation.slerp(blindRotation,blind);
    }
    // Blend the hand roles at the center of a swap. Keep both wrists
    // outside the prop even at the instant they pass one another.
    const wrist=detailed?.087:.077;
    // Pivot the wrist around the knuckles, leaving the fingers wrapped
    // around the handle while the forearm reaches up from below.
    const gripPitch=(tube?.35:short?.57:.66)*over;
    const cradle=heavy || pump || a.item===UZI;
    const forwardGrip=heavy ? .091 : pump ? .03 : .036;
    for(let i=0;i<2;i++){
      const sign=i ? 1 : -1, support=(1-sign*side)*.5;
      sockets[i].set(sign*(lerp(.03,pistol?.061:tube?.094:.036,support)+.035*exchange),
        -.032*support*Number(pistol)-.038*exchange*support,
        wrist-support*(spec.support+(pistol?.027:0)-rack));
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
        sockets[i].addScaledVector(v.copy(localZ).applyQuaternion(wristBend[i]).sub(localZ),.105);
      }
      sockets[i].applyQuaternion(rotation);
    }
    // Project the shared frame into both arm reach volumes before
    // moving a free wrist to the wall or through a reload.
    for(let pass=0;pass<8;pass++) for(let i=1;i>=0;i--) {
      goal.copy(sockets[i]).add(position).sub(shoulder[i]);
      const radius=arms.reachLimit[i]*(1+.028*blind), d=goal.length();
      const wanted=THREE.MathUtils.clamp(d,radius*.49,radius);
      const support=(1-(i ? side : -side))*.5;
      const attached=1-oneHand*support;
      if(Math.abs(d-wanted)>1e-7) position.addScaledVector(goal,attached*(wanted-d)/Math.max(d,.001));
    }
    handFrame.copy(rotation);
    transfer(a,short,tube,spec.height);
    if(!weight)return;
    for(let i=0;i<2;i++) {
      const sign=i ? 1 : -1, hand=hands[i], support=(1-sign*side)*.5;
      // Release the supporting arm first. Keep the leading wrist
      // alongside the traveling prop until it reaches the hip or back.
      const contact=lerp(ease(a.draw,.064,.49),ease(a.draw,.54,.94),support);
      const target=sockets[i];
      if(frame.visibility<1){
        target.applyQuaternion(turn.copy(handFrame).invert()).multiplyScalar(frame.scale).applyQuaternion(rotation);
      }
      target.add(position);
      const free=open*support*frame.visibility;
      const brace=oneHand*support;
      // A short open-palm signal with the supporting arm. Keep the
      // shooting wrist on the lowered prop throughout the call.
      const waveHand=signal*support;
      if(waveHand){
        armTarget.copy(shoulder[i]).addScaledVector(right,sign*.28).addScaledVector(forward,.23);
        armTarget.y+=.31;
        target.lerp(armTarget,waveHand);
      }
      if(brace){
        // The free palm braces the near face while the other wrist
        // stays on the pistol. Keep the two elbows on opposite sides.
        armTarget.set(sign*.35,.988,.025-coverGap).applyAxisAngle(up,a.wallYaw);
        armTarget.x+=w.x;armTarget.z+=w.z;
        target.lerp(armTarget,brace);
        // Get to the wall before crossing the chest on the far side.
        const cross=4*brace*(1-brace)*Math.max(0,-sign*wallSide);
        target.addScaledVector(v.set(0,-.167,-.345*(1-brace)).applyAxisAngle(up,a.wallYaw),cross);
        goal.subVectors(target,shoulder[i]).clampLength(.12,arms.reachLimit[i]);
        target.copy(shoulder[i]).add(goal);
      }
      if(free>0){
        // Drop to the belt, raise the new magazine or round and
        // recover the supporting grip. The other wrist remains attached.
        pocket.copy(shoulder[i]).addScaledVector(right,sign*.105).addScaledVector(forward,.125);
        pocket.y-=.448-.096*low;
        armTarget.set(sign*(tube?.035:.055),
          (tube?.078:heavy?-.114:pump?-.056:a.item===UZI?-.179:-.102)+.036*press,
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
      const back=short ? 0 : (1-support)*(1-ease(a.draw,.54,.88));
      const toward=a.wallYaw+Math.PI-yaw;
      // Turn the elbows toward the wall ahead of the gun. Drop the
      // free elbow through the middle of its sweep to avoid a flip.
      const guideYaw=yaw+Math.atan2(Math.sin(toward),Math.cos(toward))*over*(2-over)
        +sign*over*lerp(-.42,.47,support-brace);
      const guideY=-1.92+.40*free+1.48*back+.84*blind+over*(1.18-.78*support)
        -1.07*brace-3*Math.sin(Math.PI*brace);
      wristFrame.copy(rotation).multiply(wristTurn.setFromAxisAngle(localX,-.54*free*fetch))
        .multiply(turn.setFromAxisAngle(v.set(0,0,1),sign*.52*free));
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
        palm.slerp(turn,brace);
      }
      grip[i](arms,i,guideYaw,target,contact,guideY,palm,brace);
      if(support>.5 && free>0 && !busy){
        frame.tokenSize=free*bell(t,.28,.355,.635,.735);
        frame.tokenRotation.copy(wristFrame);
        frame.token.set(-sign*.036,.015,-.075).applyQuaternion(wristFrame).add(target);
      }
      for(const joint of arms.palms[i].fingers) {
        const child=joint.children[0], base=joint.parent===hand;
        joint.getWorldPosition(goal);
        child.getWorldPosition(childPos).sub(goal).normalize();
        const thumb=joint.name.startsWith('thumb');
        if (thumb) desired.set(-sign*.53,base ? .45 : -.35,-.72);
        else desired.set(-sign,0,base ? -.64 : .47);
        desired.normalize();
        // Keep the trigger finger forward and wrap the thumb behind the grip.
        if(support<1 && (over || joint.name.startsWith('index'))){
          if(joint.name.startsWith('index')) v.set(-sign*(base?.16:.53),base?.21:.04,base?-1:-.83);
          else if(thumb) v.set(-sign*(base?1.3:1.1),base?.09:.12,base?-.10:-.16);
          else v.set(-sign,0,base ? (joint.name.startsWith('pinky')?-.25:-.86) : .52);
          desired.lerp(v.normalize(),(joint.name.startsWith('index')?1:over)*(1-support)).normalize();
        }
        if(cradle && support>0){
          // Fingers cup the far side and the thumb rides up the near side.
          if(thumb) v.set(-sign*(base?.32:.19),base?.84:.48,-.72);
          else {
            const reach=joint.name.startsWith('index')?1.32:joint.name.startsWith('middle')?.63:.27;
            v.set(sign*(base?-reach:.24),1,-.13);
          }
          desired.lerp(v.normalize(),support*(1-free)).normalize();
        }
        desired.applyQuaternion(wristFrame);
        if(brace){
          const spread=thumb ? -.95 : joint.name.startsWith('index') ? -.13 :
            joint.name.startsWith('pinky') ? .23 : joint.name.startsWith('ring') ? .09 : 0;
          v.set(sign*spread,1,0).normalize().applyAxisAngle(up,a.wallYaw);
          desired.lerp(v,brace).normalize();
        }
        if(waveHand){
          v.set(sign*(thumb?-.72:.14),1,.14).normalize().applyAxisAngle(up,yaw);
          desired.lerp(v,waveHand).normalize();
        }
        childPos.lerp(desired,contact).normalize();
        point(joint,child,goal.add(childPos));
      }
    }
    if(carried)for(let i=0;i<torso.length;i++)outgoing[i].copy(torso[i].quaternion);
  }
  return {frame,solve,reset:()=>{carried=releasing=false;}};
}

import { Quaternion, Vector3 } from 'three';
import { clamp, smooth } from '../balance.js';
import { SQUEEZE, SIDLE, CRAWL, DUCK, DESCENT } from './passages.js';
import { contactSamples } from './shoes.js';
import { sidleFrame } from './sidlePath.js';

const TAU=2*Math.PI;
const mix=(a,b,t)=>a+(b-a)*t;
const phase=t=>t-Math.floor(t);
// Two short periods of double support. The contact travels backwards
// relative to the body at exactly walking speed until the limb unloads.
const offset=t=>.275-t+smooth(.55,1,t);
const swing=t=>clamp((t-.55)/.45,0,1);
const lift=t=>Math.sin(Math.PI*swing(t))**2;
const pulse=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t));
// The shuffle's own stride, in metres along the wall: the lead foot steps
// out, then the trailing one closes, from .13 m apart to .63 m.
const STRIDE=.5;
const stride=t=>.29-t+smooth(.58,1,t);
// Seconds for the open foot to close after stopping, and where it closes to.
const CLOSE=.25, HIPS=.3;
// Seconds for one shoe to step between the gait and the passage.
const HOP=.24;
// Metres of travel along the slot for each hand to hold and move once.
// A hand takes half the stroke to move, so one palm is always down.
const HAND_STROKE=.46;
const handOffset=t=>.25-t+smooth(.5,1,t);
const handLift=t=>Math.sin(Math.PI*clamp((t-.5)*2,0,1))**2;

export function createPassagePose(model,pelvis,spine,chest,neck,head,hands,legs,flatShoes,vault,aim,tip,placeFoot,{place,pads}) {
  const point=new Vector3(), axis=new Vector3(), vertical=new Vector3(0,1,0);
  const frame={x:0,z:0,yaw:0};
  const normal=new Vector3(), fingers=new Vector3(), forward=new Vector3();
  const q=new Quaternion(), parent=new Quaternion(), local=new Quaternion();
  const mesh=model.getObjectByName('studio-runner') ?? model.getObjectByName('humanoid');
  const vertex=new Vector3();
  const walkFeet=legs.map(()=>new Quaternion());
  const kneeTargets=legs.map(()=>new Vector3());
  const oldHip=new Quaternion(), oldKnee=new Quaternion();
  const dummy=mesh?.name==='humanoid';
  const liftOff=new Float32Array(2);
  // Each foot's spot along the wall and its height, as shown. A spot
  // moves only while that shoe is swinging.
  const footAt=new Float32Array(2), footUp=new Float32Array(2), swung=new Float32Array(2);
  let lastTime=-1, lastTravel=0, way=1, still=0, cycleShift=0, centre=0;
  let closing=-1, closeTime=0, closeFrom=0, carried=0;
  // How far each shoe has stepped from the gait into the passage, and the
  // spot it keeps on the way in until it does.
  const stepped=new Float32Array(2), wanted=new Uint8Array(2), latched=new Uint8Array(2);
  const latchAt=legs.map(()=>new Vector3()), latchFeet=legs.map(()=>new Quaternion());
  const latchGap=new Float32Array(2);
  let hopTime=-1, hopMix=0;
  // The foot that trails on the way into a crawl gives the first knee.
  let kneelTime=-1, kneelFirst=0;
  const ankleY=legs.map(f=>f.ankle.getWorldPosition(point).y);
  const shoulders=hands.map(h=>h.parent.parent);
  const collars=shoulders.map(j=>j.parent);
  pelvis.getWorldPosition(point);
  const relaxed=shoulders.map(j=>j.getWorldPosition(new Vector3()).sub(point));
  let motion,breath,shift,glance;

  function shoe(i,yaw,pitch,weight,walk) {
    const f=legs[i];
    q.setFromAxisAngle(vertical,yaw).multiply(flatShoes[i]);
    axis.set(Math.cos(yaw),0,-Math.sin(yaw));
    q.premultiply(local.setFromAxisAngle(axis,pitch));
    if(walk)q.slerp(walk,1-weight);
    f.ankle.quaternion.slerp(f.ankle.parent.getWorldQuaternion(parent).invert().multiply(q),walk ? 1 : weight);
    f.toe.quaternion.slerp(f.restToe,weight);
  }

  // A kneeling shoe rolls beyond the underside onto the upper toe box.
  // Read this skin's contact samples after the ankle has turned.
  function lowShoe(i) {
    let low=Infinity;
    model.updateMatrixWorld(true);
    for(const id of contactSamples(mesh).toeRoll[i]) {
      mesh.getVertexPosition(id,vertex).applyMatrix4(mesh.matrixWorld);
      low=Math.min(low,vertex.y);
    }
    return low;
  }

  // Before pitching the hips, keep the incoming gait's world targets.
  function startStep(w) {
    if(w.passageMix===1)return;
    for(let i=0;i<2;i++) {
      const f=legs[i];
      f.ankle.getWorldPosition(f.target);
      f.ankle.getWorldQuaternion(walkFeet[i]);
      liftOff[i]=Math.max(0,lowShoe(i)-w.groundY);
    }
  }

  // Going in and coming out, each shoe keeps its own footing until it takes
  // one lifted step across, one shoe and then the other. Leaves the footing
  // each starts from in its target, so call before the body moves.
  function footing(w,m) {
    let dt=w.actionTime-hopTime;
    const fresh=!(dt>=0 && dt<.1);
    if(fresh) { dt=0; hopMix=m; }
    const falling=m<hopMix-1e-4, rising=m>hopMix+1e-4;
    hopTime=w.actionTime; hopMix=m;
    for(let i=0;i<2;i++) {
      const f=legs[i];
      f.ankle.getWorldPosition(f.target);
      f.ankle.getWorldQuaternion(walkFeet[i]);
      if(fresh) {
        stepped[i]=wanted[i]=m>.99 ? 1 : 0;
        latched[i]=0;
      }
      liftOff[i]=stepped[i]<1 ? Math.max(0,lowShoe(i)-w.groundY) : 0;
      // On the way in a shoe holds where it first touches the floor.
      if(rising || fresh) if(!latched[i] && stepped[i]===0 && liftOff[i]<.02 && f.target.y-w.groundY<ankleY[i]+.03) {
        latched[i]=1; latchGap[i]=liftOff[i];
        latchAt[i].copy(f.target); latchFeet[i].copy(walkFeet[i]);
      }
      if(m>.99 || rising && m>.12)wanted[i]=1;
      else if(falling && m<.86)wanted[i]=latched[i];
      // A shoe that left the passage follows the gait.
      if(falling && stepped[i]===0)latched[i]=0;
      const other=stepped[1-i], waiting=(stepped[i]===0 || stepped[i]===1) &&
        other>0 && other<1 && Math.abs(wanted[1-i]-other)>.5;
      if(!waiting)stepped[i]=wanted[i] ? Math.min(1,stepped[i]+dt/HOP) : Math.max(0,stepped[i]-dt/HOP);
      if(stepped[i]===1)latched[i]=0;
      if(latched[i]) { f.target.copy(latchAt[i]); walkFeet[i].copy(latchFeet[i]); liftOff[i]=latchGap[i]; }
    }
  }

  // Keep the toe rolling on the floor as the body lowers to a knee.
  function groundStep(w,i,weight,up,yaw,pitch,knee,hop=0) {
    const f=legs[i];
    if(weight===1)f.target.copy(point);
    else f.target.lerp(point,weight);
    shoe(i,yaw,pitch,weight,walkFeet[i]);
    if(weight<1) {
      const gap=lowShoe(i)-w.groundY;
      if(Number.isFinite(gap)) {
        const height=f.ankle.getWorldPosition(point).y-gap;
        f.target.y=height+up*weight+(1-weight)*liftOff[i]+hop;
      }
    }
    placeFoot(f,weight,w.yaw+knee);
  }

  // `along` is how far the hands have gone along the wall with the hips.
  function ledgeHeight(i,w,peel,yaw,along) {
    // Walk the palm along the lower arc of the arm's reach. On a pause,
    // use the resting shoulder so breathing flexes the elbow without
    // dragging the palm up and down the wall.
    shoulders[i].getWorldPosition(axis);
    const rest=relaxed[i];
    const c=Math.cos(yaw), n=Math.sin(yaw);
    forward.set(w.x-.064*n+rest.x*c+along*c,w.groundY+.849+rest.y,w.z-.064*c-rest.x*n-along*n)
      .lerp(axis,motion);
    const reach=vault.armReach[i]*(.966+.024*motion-.01*peel);
    const dx=point.x-forward.x, dz=point.z-forward.z;
    return forward.y-Math.sqrt(Math.max(.045,reach*reach-dx*dx-dz*dz));
  }

  // Where each shoe stands along the wall. A planted shoe keeps its spot
  // until its own swing, so stopping, turning back and setting off again
  // never drag it. Standing still closes the stance in one step.
  function stance(w,travel,m) {
    let dt=w.actionTime-lastTime;
    const fresh=!(dt>=0 && dt<.1);
    if(fresh) { dt=0; lastTravel=travel; still=cycleShift=centre=0; way=1; closing=-1; }
    const moved=travel-lastTravel;
    if(Math.abs(moved)>1e-5)way=Math.sign(moved);
    lastTime=w.actionTime; lastTravel=travel;
    still=w.speed<.05 && m>.99 ? still+dt : 0;
    if(still>.04 && closing<0) {
      // The foot in the air closes. Else the one left behind does.
      closing=footUp[0]>footUp[1]+.002 ? 0 : footUp[1]>footUp[0]+.002 ? 1 : w.passageDir>0 ? 1 : 0;
      closeTime=0; closeFrom=footAt[closing];
    } else if(w.speed>=.05 && closing>=0) {
      closing=-1;
      // The stride starts over with the foot on the leading side.
      cycleShift=(way>0 ? .581 : .499)-travel/STRIDE;
      swung.fill(0);
    }
    const u=travel/STRIDE+cycleShift;
    for(let i=0;i<2;i++) {
      const t=phase(u+i*.5), sign=i?-1:1;
      if(fresh) { footAt[i]=travel+sign*.19+stride(t)*STRIDE; swung[i]=clamp((t-.58)/.42,0,1); }
      if(i===closing) {
        closeTime+=dt;
        const k=clamp(closeTime/CLOSE,0,1);
        footAt[i]=mix(closeFrom,footAt[1-i]+sign*HIPS,smooth(0,1,k));
        footUp[i]=Math.max(.045*Math.sin(Math.PI*k),footUp[i]-dt*.2);
        continue;
      }
      if(closing>=0 || t<=.58) { footUp[i]=Math.max(0,footUp[i]-dt*.2); if(t<=.58)swung[i]=0; continue; }
      // Head for where this swing lands, never past the widest stance.
      const q=way>0 ? (t-.58)/.42 : (1-t)/.42;
      let land=travel+(way>0 ? 1-t : .58-t)*STRIDE+sign*.19+way*.145;
      land=clamp(land,footAt[1-i]+sign*.38-.25,footAt[1-i]+sign*.38+.25);
      const was=swung[i]<q ? smooth(0,1,swung[i]) : smooth(0,1,q), now=smooth(0,1,q);
      if(was<1)footAt[i]+=(land-footAt[i])*(now-was)/(1-was);
      swung[i]=q;
      footUp[i]=.045*Math.sin(Math.PI*q)**2*Math.min(1,motion*5);
    }
    const middle=closing>=0 ? clamp((footAt[0]+footAt[1])/2-travel,-.15,.15) : 0;
    centre+=(middle-centre)*Math.min(1,dt*9);
    // The ledge hands go with the hips. As the stance closes they run on to
    // where the hips will rest, so a resting palm is not left creeping.
    carried=closing<0 ? centre : mix(centre,clamp(footAt[1-closing]+(closing ? -HIPS : HIPS)/2-travel,-.15,.15),
      smooth(.17,.34,closeTime));
    return Math.sin(TAU*u)*motion;
  }

  function shuffle(w,s,m) {
    // Take a longer step at the faster passage pace. The stagger leaves
    // room for the trailing shoe when both feet are on the ground.
    const length=.69;
    const travel=s.curve ? w.passageTravel : s.front-w.z;
    const cycle=travel/length;
    const squeeze=s.type===SQUEEZE;
    footing(w,m);
    const plane=s.curve ? 0 : squeeze ? s.other.x-s.other.w/2 : s.wall.x+s.wall.w/2;
    const side=squeeze ? 1 : -1, dir=w.passageDir;
    const rock=Math.sin(TAU*cycle)*motion;
    const weight=squeeze ? .047*rock+.024*shift : .024*rock+.006*shift;
    const bob=.021*rock*rock+(squeeze ? .007 : .003)*breath-.019*(1-motion);
    pelvis.getWorldPosition(point);
    model.position.y+=(w.groundY+.868+bob-point.y)*m;
    const yaw=s.curve ? sidleFrame(s,travel,frame).yaw : Math.PI/2;
    const c=Math.cos(yaw), n=Math.sin(yaw);
    const sway=((w.x-point.x)*c-(w.z-point.z)*n+weight)*m;
    model.position.z-=sway*n;
    model.position.x+=sway*c;
    if (!squeeze) {model.position.x-=.044*n*m; model.position.z-=.044*c*m;}
    // The root keeps its own slower sway. The hips follow the feet.
    const step=stance(w,travel,m);
    const over=((squeeze ? .03 : .018)*step-(squeeze ? .047 : .024)*rock+centre)*m;
    pelvis.getWorldPosition(point);
    point.x+=over*c; point.z-=over*n; point.y+=.021*(step*step-rock*rock)*m;
    pelvis.position.copy(pelvis.parent.worldToLocal(point));
    axis.set(0,0,-1);
    tip(spine,axis,(squeeze ? .025 : -.061)*m+.019*breath*m);
    tip(spine,axis.set(1,0,0),(-.075*step+(squeeze ? .046 : .024)*shift)*m);
    tip(chest,vertical,((squeeze ? .14 : -.195)*dir+.055*step+.042*shift)*m);
    // Check the foothold at the open edge before looking ahead again.
    const check=pulse(w.actionTime%5.6,.35,1,1.32,2.01);
    tip(neck,vertical,(glance-.06*step-.13*check*dir)*m);
    tip(head,axis.set(0,0,-1),((squeeze ? .09 : .33)*check-.026*breath)*m);
    for (let i=0;i<2;i++) {
      const f=legs[i], sign=i?-1:1;
      const up=footUp[i]/.045, dz=footAt[i]-travel;
      point.set(w.x-.043+.024*up,w.groundY+ankleY[i]+footUp[i],w.z-dz);
      if(s.curve) {
        sidleFrame(s,footAt[i],frame);
        point.x=frame.x+(-.043+.024*up)*Math.sin(frame.yaw);
        point.z=frame.z+(-.043+.024*up)*Math.cos(frame.yaw);
      }
      const over1=smooth(0,1,stepped[i]);
      f.target.lerp(point,over1);
      f.target.y+=.06*Math.sin(Math.PI*stepped[i])**2;
      placeFoot(f,over1,w.yaw+sign*.45);
      shoe(i,w.yaw+sign*(.22+.1*up),.12*up,over1,walkFeet[i]);

      // In the slot each palm holds one spot on the wall while the body
      // passes, then peels off, travels and plants ahead, one hand and then
      // the other. Reach ahead with the higher hand and fold the other arm
      // across the front of the ribs. Along the open ledge spread the arms
      // low and let both palms trail on the wall.
      const high=squeeze && sign===dir;
      const arm=phase(travel/(squeeze ? HAND_STROKE : .78)+i*.5+.41);
      const peel=(squeeze ? handLift(arm) : lift(arm))*motion;
      const span=squeeze ? (high ? .37 : .03) : (s.curve ? .444 : .466)+.087*sign*dir;
      const center=w.z-sign*span;
      // The trailing palms go along with the hips, so neither hand is ever
      // drawn in toward them.
      const along=over+(carried-centre)*m;
      const z=squeeze ? center-handOffset(arm)*HAND_STROKE : center+.019*Math.cos(TAU*arm)-along;
      const edge=s.curve ? Math.min(travel+sign*span,s.length-travel-sign*span) : Math.min(s.front-center,center-s.back);
      const support=smooth(-.12,.40,edge);
      // The leading arm rises with the body turn, even on a fast entry.
      // Raise the trailing arm later. Drop each as its palm clears the end.
      const exit=dir>0 ? w.z-s.back : s.front-w.z;
      const brace=!squeeze ? support : high ? smooth(-.69,-.08,exit-span) : smooth(-.5,.1,edge);
      const setback=pads[i]+(squeeze ? .046*peel+.064*(1-support)+(high ? .021 : .0195) : .037*peel+.011);
      point.set(plane-side*setback,0,z);
      normal.set(-side,0,0);
      // The fingers keep one line while a palm is down.
      if(!squeeze)fingers.set(0,-1,-sign*.32);
      else if(high)fingers.set(0,1,-sign*.5);
      else fingers.set(0,.12,sign*.31);
      if(s.curve) {
        // Each hand samples its own contact, including when one is
        // already around a corner and the other is on the straight.
        sidleFrame(s,travel+w.z-z,frame);
        normal.set(Math.sin(frame.yaw),0,Math.cos(frame.yaw));
        point.set(frame.x,0,frame.z).addScaledVector(normal,setback-.25);
        fingers.set(sign*.32*normal.z,-1,-sign*.32*normal.x);
      }
      // The slot's planted spot varies a little from one hold to the next.
      point.y=squeeze ? w.groundY+(high ? 1.33 : 1.08)+.014*Math.sin((s.front-z)*2.12+sign)+.04*peel
        : ledgeHeight(i,w,peel,yaw,along);
      if(squeeze){
        // Fold in front of the chest as the shoulders turn into the gap.
        const turn=w.yaw-Math.PI/2;
        axis.set(w.x,0,w.z);
        point.sub(axis).applyAxisAngle(vertical,turn).add(axis);
        normal.applyAxisAngle(vertical,turn);
        fingers.applyAxisAngle(vertical,turn);
        // A palm far along the wall must not swing through it in the turn.
        point.x=Math.min(point.x,plane-setback);
        fingers.x=Math.min(fingers.x,0);
      }
      // In the slot the leading elbow stays by the side, down and a little
      // toward the wall, and the trailing one points back along it, which
      // keeps each forearm in line with its hand. On the ledge
      // the arms reach all but straight, down and out from the shoulders.
      // An arm not yet on the wall hangs clear of the thigh stepping under it.
      if(brace<1)tip(shoulders[i],forward.set(Math.sin(w.yaw),0,Math.cos(w.yaw)),sign*(.24*(1-brace)+.3*Math.sin(Math.PI*brace))*m);
      place(i,w,point,m*brace,normal,fingers,(squeeze ? high ? .31 : .26 : .216)-.075*peel,.044+.19*peel,
        (squeeze ? .83 : .67)-.19*peel,squeeze ? high ? 0 : 1 : 1,squeeze ? high ? 1.06 : .7 : -.1,
        squeeze ? high ? .6 : .2 : -.36,true,squeeze && !high,squeeze ? .4+.41*peel : .81,squeeze ? .055 : .004);
    }
  }

  function crawl(w,s,m) {
    const dir=w.passageDir, length=.76;
    const cycle=(s.front-w.z)*dir/length;
    const rock=Math.sin(TAU*cycle)*motion;
    axis.set(-dir,0,0);
    forward.set(0,0,-dir);
    startStep(w);
    const since=w.actionTime-kneelTime;
    if(!(since>=0 && since<.1) && m<1)kneelFirst=Number(dir*(legs[1].target.z-legs[0].target.z)>0);
    kneelTime=w.actionTime;
    // Positive while the left palm and right knee carry, a little ahead
    // of the other pair lifting. Both waves build once the knees are down.
    const settled=motion*m*smooth(.1,.6,w.actionTime);
    const load=-Math.sin(TAU*(cycle+.04))*settled;
    // The shoulders give as each palm takes the weight, then push back up.
    const landed=phase(2*(cycle+.035));
    const give=pulse(landed,0,.17,.17,.62)*settled;
    // Hips out over the loaded knee, chest over the loaded arm. At rest
    // share the load across both hands and both knees.
    pelvis.getWorldPosition(point);
    model.position.y+=(w.groundY+.486+.016*rock*rock+.006*breath-point.y)*m;
    model.position.z+=(w.z+(.168-.011*load+.016*shift)*dir-point.z)*m;
    model.position.x+=dir*(.05*load+.013*shift)*m;
    // The spine sags flat from the hips up to shoulders a little higher.
    tip(pelvis,axis,(1.13+.024*(1-motion))*m);
    // The hips swing one way and the ribs the other: an S from above.
    tip(pelvis,vertical,.02*load*m);
    tip(pelvis,forward,.17*load*m);
    tip(spine,forward,-.17*load*m);
    tip(chest,axis,(-.25+.023*breath+.1*give)*m);
    tip(spine,vertical,(.15*load+.04*shift)*m);
    // The planted shoulder blade stands up as the ribs sag past it.
    for(let i=0;i<2;i++) {
      const side=i?-1:1;
      tip(collars[i],forward,side*.32*Math.max(0,side*load)*m);
    }
    tip(chest,forward,(-.11*load+.04*shift)*m);
    tip(neck,axis,(-.5-.048*breath-.05*give)*m);
    tip(head,axis,(-.2+.12*glance)*m);
    // Keep looking ahead, with a small swing toward the reaching side.
    tip(neck,vertical,(glance-.13*load)*m);
    tip(head,vertical,-.07*load*m);
    // Settle onto the supporting knee. As a knee recovers, tilt that
    // side of the pelvis up and let the opposite thigh carry the weight.
    let lower=Infinity;
    for(let i=0;i<2;i++) {
      const f=legs[i], sign=i?-1:1;
      const t=phase(cycle+.5*i), up=lift(t)*motion;
      const target=kneeTargets[i].set(w.x-sign*dir*(.15+.027*up),
        w.groundY+.07+.125*up,w.z+dir*(.14-length*offset(t)));
      f.hip.getWorldPosition(point);
      const dx=point.x-target.x, dz=point.z-target.z;
      const h=Math.sqrt(Math.max(0,f.thigh*f.thigh-dx*dx-dz*dz));
      const drop=point.y-w.groundY-(dummy ? .07 : .064)-h+.06*up;
      // Ease the exchange of support when the two knees are within 1 cm.
      const overlap=Math.max(0,.01-Math.abs(lower-drop));
      lower=Math.min(lower,drop)-overlap*overlap/.04;
    }
    model.position.y-=lower*smooth(.62,1,m);

    for(let i=0;i<2;i++) {
      const f=legs[i], sign=i?-1:1;
      const t=phase(cycle+.5*i);
      const hand=phase(t+.53), up=lift(t)*motion;
      oldHip.copy(f.hip.quaternion);
      oldKnee.copy(f.knee.quaternion);
      aim(f.hip,f.knee,kneeTargets[i]);
      f.knee.getWorldPosition(point);
      point.z+=dir*f.shin;
      point.y=w.groundY+(dummy ? .154 : .163)+.071*up;
      aim(f.knee,f.ankle,point);
      f.ankle.getWorldPosition(point);
      // Drop the trailing knee while the front shoe still holds, then bring
      // that one back beside it, reversing the same transfer
      // when backing out. Preserve the incoming knee plane during the bend.
      const fold=m+(i===kneelFirst ? .95 : -.95)*m*(1-m);
      f.knee.quaternion.slerp(oldKnee,1-fold);
      f.hip.quaternion.slerp(oldHip,1-fold);
      groundStep(w,i,fold,(dummy ? .058 : .04)*up,w.yaw+sign*(.10+.16*up),2.14-.15*up,0);
      const rise=lift(hand)*motion, flick=Math.sin(TAU*swing(hand))*rise;
      point.set(w.x-sign*dir*(.224+.055*rise),w.groundY+pads[i]+.2*rise+(i===kneelFirst ? .49+1.15*m*m : .36)*m*(1-m),
        w.z-dir*(.43+length*offset(hand)));
      // An elbow opens in a rush near full length. Ease the reach before it.
      shoulders[i].getWorldPosition(axis);
      const most=vault.armReach[i]*.995, far=point.distanceTo(axis), over=far-most+.02;
      if(over>0)point.sub(axis).setLength(most-.02*Math.exp(-over/.02)).add(axis);
      fingers.set(-dir*sign*(.045+.21*rise),0,-dir);
      // Lift the elbow out first and let the hand follow it through.
      place(i,w,point,m,vertical,fingers,.135+.28*flick,.04+.24*rise,1.12-.45*rise,.29+.3*rise,.08-.5*rise,-1);
    }
  }

  function duck(w,s,m) {
    footing(w,m);
    const dir=w.passageDir, length=.96;
    const cycle=(s.front-w.z)*dir/length;
    const rock=Math.sin(TAU*cycle)*motion;
    axis.set(-dir,0,0);
    forward.set(0,0,-dir);
    const z=w.z-dir*.036;
    const edge=Math.min(s.front-z,z-s.back);
    // Trade the squat for a hinge on the way up to the beam, with the seat
    // behind the heels, over long split steps.
    const lean=smooth(-.86,.06,edge);
    // The back starts over with the knees rather than after a squat.
    const hinge=Math.max(lean,.75*smooth(-1.6,-.85,edge));
    pelvis.getWorldPosition(point);
    model.position.y+=(w.groundY+.575+.12*lean+.026*rock*rock+.007*breath-.017*(1-motion)-point.y)*m;
    model.position.z+=(w.z+(.08+.11*lean)*dir-point.z)*m;
    model.position.x+=dir*(.036*rock+.018*shift)*m;
    // Sit into bent knees under the beam and let the chest come back up a
    // little, rather than folding flat over straight legs.
    tip(pelvis,axis,(.62*hinge-.2*lean)*m);
    const trail=smooth(.04,.56,edge);
    // Draw each sleeve in as it approaches the matching jamb.
    const halfWidth=s.near.x-s.near.w*.5-s.x, offsetX=dir*(w.x-s.x);
    const brace=1-smooth(.38,.58,halfWidth-offsetX);
    const tuck=1-smooth(.38,.58,halfWidth+offsetX);
    tip(spine,forward,(-.08*rock+.026*shift+.105*(tuck-brace*(1-trail)))*m);
    tip(chest,vertical,(-.13+.055*rock+.038*shift)*m);
    tip(spine,axis,.11*hinge*m);
    tip(chest,axis,(.04+.11*hinge+.018*breath)*m);
    // Hips and shoulders turn against each other over the stride, the
    // back rounds and the head stays low with the eyes up.
    tip(pelvis,vertical,.09*rock*m);
    tip(chest,vertical,-.06*rock*m);
    tip(neck,axis,(.03-.39*hinge+.1*lean)*m);
    tip(neck,vertical,(.11+glance)*m);
    tip(head,axis,(-.19-.23*hinge+.08*lean-.035*breath+.028*rock)*m);
    for(let i=0;i<2;i++) {
      const sign=i?-1:1;
      const t=phase(cycle+.5*i), up=lift(t)*motion;
      point.set(w.x-sign*dir*.13,w.groundY+ankleY[i]+.09*up,w.z-dir*(.03+length*offset(t)));
      groundStep(w,i,smooth(0,1,stepped[i]),.044*up,w.yaw+sign*.15,.19*up,sign*.22,
        .07*Math.sin(Math.PI*stepped[i])**2);
    }
    // Both arms stay low and forward for balance, clear of the open side of
    // the face, and swing against the stepping knees.
    const swing=-Math.sin(TAU*cycle-.76)*motion;
    shoulders[1].getWorldPosition(point);
    point.set(w.x+dir*(.27+.03*shift-.05*brace),w.groundY+.76-.055*swing+.03*breath,
      point.z-dir*(.34-.09*swing+.03*shift));
    normal.set(.79*dir,.61,0).normalize();
    fingers.set(.025*dir,-.22,-dir);
    place(1,w,point,m,normal,fingers,.025,.32+.07*breath+.07*swing,.65,.65-.38*brace,.45,-1);
    shoulders[0].getWorldPosition(point);
    point.set(w.x-dir*(.25+.034*shift-.036*tuck),w.groundY+.7+.066*swing+.037*breath,
      point.z-dir*(.22+.108*swing+.036*shift));
    normal.set(-.79*dir,.61,0).normalize();
    fingers.set(-.025*dir,-.32,-dir);
    place(0,w,point,m,normal,fingers,.025,.4+.09*breath-.09*swing,.65,.65-.38*tuck,.45,-1);
  }

  function descend(w,s,m) {
    const {passageBrake:brake,passageTurn:turn,actionTime:t}=w;
    const speed=smooth(1.6,9.1,-w.vz);
    const travel=s.front-w.z;
    const crest=smooth(-.52,1.2,travel), landing=smooth(-1.24,.47,s.back-w.z);
    // The heel meets the level ground before the seat. Catch the change
    // of grade in the trunk, then bring the hands forward for the recovery.
    const catchFloor=pulse(s.back-w.z,-1.06,.12,.24,1.12);
    const sweep=Math.sin(4.32*t-.38*travel)+.31*Math.sin(8.7*t+.34);
    const ripple=.67*Math.sin(1.64*travel)+.33*Math.sin(2.51*travel+.68);
    // At speed the slope keeps throwing him: the trunk rocks onto the dragging
    // hand and the free arm flies up overhead to catch it.
    const thrown=Math.max(0,Math.sin(2.75*t-.9)*.8+.35*Math.sin(4.6*t+1.7))**1.5*smooth(2,5.2,-w.vz)*(1-landing)*(1-.8*brake);
    const drag=.24+.17*brake-.14*turn+.069*sweep+.26*thrown;
    forward.set(0,0,-1);
    axis.set(-1,0,0);
    const tuck=.17*speed-.18*brake+.16*catchFloor+.051*ripple+.032*breath;
    tip(spine,forward,-drag*m);
    tip(chest,forward,(-.076+.127*turn-.045*ripple)*m);
    tip(spine,axis,tuck*m);
    tip(chest,vertical,(.16+.105*sweep-.26*turn+.13*brake)*m);
    // Keep the gaze aimed downhill as the shoulders bank and twist.
    tip(neck,forward,(.7*drag-.08*turn)*m);
    tip(neck,axis,(-.76*tuck+.045*breath)*m);
    tip(head,vertical,(-.105-.22*turn-.069*sweep)*m);

    // Skim the trailing palm along the grade. Bring it down under
    // braking and lift it free as the second foot takes the load. Roll
    // the palm across the crest and runout before the grade changes.
    const z=w.z+.245+.032*sweep+.014*brake;
    const grade=(s.floor.frontY-s.floor.backY)/(s.front-s.back);
    const h=s.floor.backY+grade*clamp(z-s.back,0,s.front-s.back);
    const slope=grade*smooth(s.back-.20,s.back+.32,z)*(1-smooth(s.front-.34,s.front+.16,z));
    normal.set(0,1,-slope).normalize();
    const release=1-crest+landing;
    const edge=s.x-s.floor.w/2;
    const trail=w.x-.435+.049*turn-.047*sweep;
    const off=.062*(1-brake)*(.5+.5*Math.sin(t*5.06+.5))**2+.11*Math.max(0,turn)
      +.095*(1-smooth(.04,.23,trail-edge));
    point.set(Math.max(edge+.165,trail),h+pads[0]/normal.y+.115*release+off,z);
    fingers.set(-.39,-slope,-1);
    place(0,w,point,m,normal,fingers,.132+.67*off+.29*release,.04+.62*off+.13*release,1.16-.3*release,.23,.1,-1.23);

    // The free arm leads steering, then sweeps across to counterbalance.
    const reach=Math.sin(4.11*t+.26*travel+.61);
    const spread=.423+.097*reach+.067*turn;
    point.set(w.x+spread,w.groundY+.634+.108*sweep+.061*reach+.145*brake-.112*turn
      +.052*ripple-.12*landing+1.05*thrown,w.z-.364-.111*speed+.108*reach-.08*brake+.3*thrown);
    // Let the elbow remain soft at the outside of a braking turn.
    shoulders[1].getWorldPosition(axis);
    const reachRatio=point.distanceTo(axis)/vault.armReach[1];
    if(reachRatio>.78)point.lerp(axis,1-(.78+.16*Math.tanh((reachRatio-.78)/.16))/reachRatio);
    // A thrown hand follows its forearm up instead of staying flat.
    normal.set(.46+.24*turn,1-.5*thrown,.15+.9*thrown).normalize();
    fingers.set(.67+.27*reach,-.13+1.3*thrown,-1);
    place(1,w,point,m,normal,fingers,-.055+.125*sweep,.24+.12*reach+.09*brake,.96+.22*speed,.53,.91,-.42);
  }

  return (w,s)=>{
    const m=w.passageMix,t=w.actionTime;
    motion=smooth(0,1,w.passageMotion);
    breath=Math.sin(2.54*t+.33*Math.sin(t*1.71));
    shift=Math.sin(1.71*t+.56)*(1-.71*motion);
    const look=t%7.3;
    glance=(.27*pulse(look,.28,.94,1.4,2.05)-.33*pulse(look,3.14,3.75,4.11,5.04))*(1-.68*motion);
    if (s.type===SQUEEZE || s.type===SIDLE) shuffle(w,s,m);
    if (s.type===CRAWL) crawl(w,s,m);
    if (s.type===DUCK) duck(w,s,m);
    if (s.type===DESCENT) descend(w,s,m);
  };
}

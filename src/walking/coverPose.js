import * as THREE from 'three';
import { PISTOL } from './equipmentData.js';

const up = new THREE.Vector3(0,1,0);
const ease = THREE.MathUtils.smoothstep;

// Turning about behind a low wall: each shoe comes in under the hips on its
// own side, then goes out to the new stance. First value for the shoe that
// will lead there, second for the one that ends up behind.
const IN={time:[.091,.142],side:[.12,.111],back:[-.178,-.108],arc:[-.05,.187]};
const OUT={time:[.149,.121],arc:[.162,.148]};

// Work in the attached face's frame. Neither the nearest corner nor the
// gun hand tells us which way the body is turning on a short reversal.
export function createCoverPose(pelvis, spine, chest, neck, head,
  legs, flatShoes, tip, toeDip = .01) {
  const lumbar = spine.parent === pelvis ? spine : spine.parent, trunk = [lumbar, spine, chest];
  const collars = [], ahead = new THREE.Vector3(), across = new THREE.Vector3();
  const inward = new THREE.Vector3(), gunward = new THREE.Vector3();
  for (const side of ['L', 'R']) {
    const collar = chest.getObjectByName('shoulder_' + side);
    if (collar) collars.push(collar);
  }
  const ending = new THREE.Vector3();
  const along = new THREE.Vector3(), left = new THREE.Vector3(), hinge = new THREE.Vector3();
  const shoes=legs.map(foot=>({
    anchor:new THREE.Vector3(),goal:new THREE.Vector3(),to:new THREE.Vector3(),span:0,
    aim:new THREE.Vector3(),at:new THREE.Vector3(),atYaw:0,inward:true,
    height:foot.ankle.getWorldPosition(new THREE.Vector3()).y,
    yaw:0,heading:0
  }));
  const sole=new THREE.Quaternion(), local=new THREE.Quaternion(), flatToe=new THREE.Quaternion();
  const errors=new Float64Array(2);
  const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  let free=-1, last=-1, jumped=-1, start=0, duration=1, lastTime=NaN, lastYaw=0;
  // How far the low stance has settled from a split step into a kneel.
  let kneel=0, stance=0, held=0, exiting=false;
  // How far a turn about has taken over the steps, the side it ends on, and
  // whether the shoe in the air is only being set down out of its way.
  let about=0, next90=1, turning=false, settling=false, arrived=false;
  // The shoe the turn is about to leave furthest on the wrong side of the hips.
  function astray(w,a,rate){
    const soon=w.yaw+THREE.MathUtils.clamp(rate*.118,-1,1), c=Math.cos(soon), s=Math.sin(soon);
    const ahead=.27*Math.sin(soon-a.wallYaw), out=.2*Math.cos(soon-a.wallYaw);
    const x=w.x+c*ahead-s*out, z=w.z-s*ahead-c*out;
    const l=shoes[0].anchor, r=shoes[1].anchor;
    return (l.x-x)*c-(l.z-z)*s < (r.z-z)*s-(r.x-x)*c ? 0 : 1;
  }
  // Critically damped followers for the trunk and the watching head, so
  // neither turns any faster than the body does into a peek.
  const eased=new Float64Array(2), speeds=new Float64Array(2);
  function follow(i,target,dt,fresh,rate){
    if(fresh){eased[i]=target;speeds[i]=0;return target;}
    const e=eased[i]-target, b=speeds[i]+rate*e, k=Math.exp(-rate*dt);
    speeds[i]=(speeds[i]-rate*b*dt)*k;
    return eased[i]=target+(e+b*dt)*k;
  }
  function reset(){lastTime=NaN;free=last=jumped=-1;kneel=stance=held=about=0;exiting=turning=settling=arrived=false;}

  const slideTarget=new THREE.Vector3();
  function rush(w,a,low){
    // Keep the captured sprint contacts. Fold the upper body, then
    // drive the forward heel out and tuck the trailing knee underneath.
    const skid=ease(a.skid,0,1);
    const drive=ease(a.dash,0,1)*(1-low)*(1-skid);
    const sin=Math.sin(w.yaw),cos=Math.cos(w.yaw);
    left.set(cos,0,-sin);
    along.set(sin,0,cos);
    pelvis.position.y-=.09*drive;
    pelvis.position.z-=.05*drive;
    tip(spine,left,.22*drive-.38*skid);
    tip(chest,left,.11*drive-.12*skid);
    tip(neck,left,-.22*drive+.34*skid);
    if(!skid)return;
    pelvis.position.y=THREE.MathUtils.lerp(pelvis.position.y,.295,skid);
    pelvis.position.z=THREE.MathUtils.lerp(pelvis.position.z,-.09,skid);
    tip(pelvis,up,-.34*skid);
    tip(chest,up,.22*skid);
    tip(spine,along,.17*skid);
    for(let i=0;i<2;i++){
      const foot=legs[i];
      slideTarget.set(w.x,shoes[i].height+(i?.02:.045),w.z)
        .addScaledVector(left,i?-.21:.147).addScaledVector(along,i?-.315:.535);
      foot.target.lerp(slideTarget,skid);
      sole.setFromAxisAngle(up,w.yaw-(i?.59:.11)).multiply(flatShoes[i]);
      sole.premultiply(local.setFromAxisAngle(left,i?.46:-.52));
      foot.ankle.parent.getWorldQuaternion(local).invert().multiply(sole);
      foot.ankle.quaternion.slerp(local,skid);
      foot.toe.quaternion.slerp(foot.restToe,skid);
    }
  }

  function brace(w, a, low) {
    const weight=ease(a.brace,0,1);
    exiting=a.brace<held || exiting && a.brace===held && a.brace<1;
    held=a.brace;
    const angle=w.yaw-a.wallYaw, side=Math.sin(angle), outward=Math.cos(angle);
    const aim=ease(a.focus,0,1);
    // Look past the block with the eyes and gun, follow with the shoulders
    // and move the hips last. Tucking back plays the same order in reverse.
    const eyes=ease(a.peek,0,.6), ribs=ease(a.peek,.2,.85), look=ease(a.peek,.4,1);
    const exposed=ease(outward,-.82,.04);
    const open=exposed*(1-ease(a.focus,.35,1));
    const openRibs=exposed*(1-ease(a.focus,.15,.8)), openHead=exposed*(1-ease(a.focus,0,.55));
    const tuck=weight*open, ready=tuck*(1-look);
    const bowed=weight*openRibs, settled=bowed*(1-ribs);
    const watch=weight*openHead;
    const planted=1-ease(w.speed,.06,1.32);
    const pivot=ease(outward,.18,1);
    const breath=Math.sin(2.15*a.time+.24*Math.sin(1.07*a.time));
    const lean=(.105+.047*planted)*ready;
    const sink=(.126-.15*low)*(.75+.25*planted);
    const sin=Math.sin(w.yaw), cos=Math.cos(w.yaw);
    left.set(cos,0,-sin);
    along.set(sin,0,cos);

    // Settle against the wall, load the outside leg, then unwind from
    // the eyes down as the player starts to look past the corner.
    pelvis.position.x+=side*lean;
    pelvis.position.z-=outward*lean+(.061-.086*low)*tuck;
    pelvis.position.y-=sink*tuck+weight*(.024*aim+.028*pivot-.006*breath*planted)
      +.022*ready*planted*(1-ease(a.blind,0,1));
    // Sit back over the gun-side leg with its heel up.
    const calm=1-ease(a.blind,0,1), loaded=ready*planted*calm;
    // A low wall takes a split stance, wall-side leg behind: a tall kneel
    // at rest, a shorter and higher one to step along.
    const square=ease(Math.abs(side),.45,.97);
    const split=weight*ease(low,.1,.9)*open*(.4+.6*square);
    // Turning about, rise off the knee and draw the shoes under the hips.
    const still=(1-ease(w.speed,.12,.8))*(1-aim)*square;
    const dt=a.time-lastTime;
    const fresh=!(dt>=0 && dt<.15);
    const rate=dt>0 && !fresh ? delta(w.yaw,lastYaw)/dt : 0;
    lastTime=a.time;lastYaw=w.yaw;
    // Coming in to the wall has its own steps. This is for turns made there.
    if(split>.95 && Math.abs(rate)<.5)arrived=true;
    const swapping=!arrived || a.corner || a.focus || a.peek ? 0 : weight*ease(low,.1,.9)*exposed*(1-aim)*(1-ease(a.blind,0,.3))*ease(Math.abs(rate),.9,3);
    about=fresh ? 0 : about+(swapping-about)*(1-Math.exp(-(swapping>about?40:9)*dt));
    const spun=Math.abs(rate)>.9 && Math.sign(rate)!==next90;
    if(spun)next90=Math.sign(rate);
    if(swapping>.3 && (!turning || spun)){
      turning=true;
      if(free>=0){
        // The shoe to move may be in the air already. It changes course there.
        // The other one is set straight down, out of its way.
        const shoe=shoes[free];
        shoe.anchor.copy(shoe.at);shoe.yaw=shoe.atYaw;
        if(free===astray(w,a,rate))free=-1;
        else{settling=true;shoe.aim.copy(shoe.at).y=shoe.height;start=a.time-dt;duration=dt;}
      }
    }
    if(about<.05)turning=false;
    kneel=fresh ? still : kneel+(still-kneel)*(1-Math.exp(-(still>kneel?8:13)*dt));
    const sat=weight*follow(0,ease(low,.1,.9)*open*(.4+.6*square),dt,fresh,14);
    const watching=weight*follow(1,ease(low,.1,.9)*open*(1-eyes)*(1-.5*ease(a.blind,0,1)),dt,fresh,11);
    pelvis.position.x-=(cos*a.side*.022*loaded+sin*.018*loaded)*(1-split);
    pelvis.position.z+=(sin*a.side*.022*loaded-cos*.018*loaded)*(1-split);
    // Bring the shoulder in to the wall and square the thighs along it.
    // A blind shot opens the hips again and straightens the back, so the
    // arms can reach while the hips stay down.
    const shot=ease(a.blind,0,1);
    // With both hands on the gun the whole body turns in from the hips and
    // leads it up, so the waist never wrings the chest round on its own. A gun
    // hand on the wall side needs the chest further round, and sooner.
    const pistol=a.item===PISTOL, cross=ease(-side*a.side,-.6,.6);
    const both=pistol ? 0 : ease(a.blind,0,.85-.15*cross)*split, wound=1-both;
    pelvis.position.x+=side*(.16-.058*ease(a.blind,0,1))*split;
    pelvis.position.z+=.055*split;
    pelvis.position.y+=(.071-.03*kneel+.05*(1-square))*split+.16*about*(1-side**4);
    const tucked=-side*tuck*(.42+.12*planted);
    const turn=THREE.MathUtils.lerp(tucked,side*(.14+(.5+.52*cross)*both),split*(pistol ? 1-shot : 1));
    tip(pelvis,up,turn);
    tip(spine,along,-side*settled*.19+a.side*.05*settled*planted*calm);
    tip(spine,left,(.21-.41*low+.055*ribs+.022*breath)*bowed+.13*settled*calm);
    tip(chest,left,.09*settled*calm);
    tip(chest,up,side*bowed*(.14+.32*ribs));
    // Sit upright on the split stance with a slight round, the back to
    // the wall, and the head turned out to watch the open side.
    tip(spine,up,(tucked-turn)*.3*wound);
    tip(chest,up,((tucked-turn)*.7-side*(.12+.08*shot)*sat)*wound);
    tip(spine,left,-(.15+.3*shot)*sat*wound);
    tip(neck,left,(.14+.16*shot)*sat*wound);
    tip(chest,left,.06*shot*sat*wound);
    tip(neck,up,-side*.55*watching);
    tip(head,up,-side*.27*watching);
    tip(neck,along,side*settled*.12);
    tip(neck,left,(-.13+.31*low-.016*breath)*watch-.17*settled*calm);
    const toGun=-a.side*watch*(1-eyes)*planted*calm;
    tip(neck,up,side*watch*(.44+.18*eyes)+.2*toGun);
    tip(head,up,side*watch*(.19+.046*Math.sin(a.time*1.48))+.12*toGun);
    tip(head,left,.05*watch*(1-eyes)*calm);

    // Ease off the wall, lead the bend with the eyes, then let the
    // shoulders settle against the next face over the planted foot.
    if(a.corner){
      const bend=a.corner*tuck;
      pelvis.position.x-=side*.075*bend;
      pelvis.position.y-=.037*bend;
      tip(spine,along,side*.128*bend);
      tip(chest,up,side*.16*bend);
      tip(neck,up,side*.224*bend);
    }
    if(both){
      const twist=side*.6*cross, facing=w.yaw+turn+twist;
      ahead.set(Math.sin(facing),0,Math.cos(facing));
      across.set(Math.cos(facing),0,-Math.sin(facing));
      // Axes that tip the body towards the wall and towards the gun.
      inward.set(-Math.cos(a.wallYaw),0,Math.sin(a.wallYaw));
      gunward.set(-Math.sin(a.wallYaw),0,-Math.cos(a.wallYaw)).multiplyScalar(a.side);
      // Up off the heel, with the hips back to leave the head some room.
      pelvis.position.y+=.12*both;
      pelvis.position.x-=side*.13*both;
      for(const joint of trunk)tip(joint,up,twist*both/3);
      // Overhead arms take the collarbones up with them.
      for(let i=0;i<collars.length;i++){
        const support=.5-(i?.5:-.5)*a.side;
        tip(collars[i],ahead,(i?1:-1)*(.2+.25*support)*both);
      }
      // Duck the head away from the gun and keep it below the lip.
      tip(neck,inward,-.12*both);
      tip(neck,gunward,-.6*both);
      tip(neck,up,a.side*.35*both);
      tip(head,across,.3*both);
    }
    const blind=pistol ? shot : shot*(1-split);
    if(blind){
      // Raise the shoulders without lifting the face into the sightline.
      // Off a kneel the hips barely lift. The arm does the reaching.
      pelvis.position.y+=(.092*low*(1-split)-.03*split)*blind;
      pelvis.position.z+=.076*blind*(1-low);
      tip(spine,up,side*blind*(.39+.75*low));
      tip(chest,up,side*blind*(.25+.22*low));
      tip(spine,left,blind*(.12-.2*low));
      // Duck the head between the arms. Lower hips would sink the knee.
      tip(neck,left,blind*(.36+.36*low));
      tip(head,left,.2*blind*low);
      tip(neck,up,-side*blind*(.54+.15*low)-a.side*blind*.16);
    }

    // Keep one shoe planted in world space. Step the other one toward
    // its next support point, including a half step of travel so the
    // leg passes under the body during the next weight transfer.
    const pace=ease(w.speed,.05,1.65);
    const time=THREE.MathUtils.lerp(.24-.077*pace,.115,ease(Math.abs(rate),.5,6));
    if(fresh)free=last=jumped=-1;
    let next=-1, worst=.025;
    // Pivoting, step for where the hips are about to face, not where they were.
    const facingSoon=w.yaw+THREE.MathUtils.clamp(rate*.11,-1.1,1.1)*split;
    const soon=split ? Math.sin(facingSoon-a.wallYaw) : side;
    const sc=Math.cos(facingSoon), ss=Math.sin(facingSoon);
    for(let i=0;i<legs.length;i++){
      const shoe=shoes[i], sign=i ? -1 : 1;
      const across=sign*(.157+open*(.024+.042*pivot));
      // The gun-side foot drops back onto its toes and the other leads.
      const rear=(1-sign*a.side)*.5, stagger=open*planted*(1-aim);
      const reach=sign*(open*side*(.177+.048*low)*(.26+.74*planted)+aim*a.side*.088)
        +stagger*(.09-.2*rear);
      // Outer shoe flat ahead, wall-side shoe back, never crossing.
      const back=ease(sign*soon,-.8,.8);
      const x=THREE.MathUtils.lerp(across,soon*.27+sign*.1,split);
      const z=THREE.MathUtils.lerp(reach,
        THREE.MathUtils.lerp(.3+.08*still,-.42-.23*still,back)*(.3+.7*square),split);
      shoe.goal.set(w.x+sc*x+ss*z+w.vx*time*.50,shoe.height,
        w.z-ss*x+sc*z+w.vz*time*.50);
      shoe.heading=facingSoon+THREE.MathUtils.lerp(turn+sign*.19*open,sign*.07,split);
      if(about){
        const k=sign*next90<0 ? 0 : 1, rest=free===i ? Math.max(0,start+duration-a.time) : IN.time[k];
        const landing=w.yaw+THREE.MathUtils.clamp(rate*rest,-1.2,1.2), across=Math.sin(landing-a.wallYaw);
        if(free!==i)shoe.inward=across*next90<.76 || side*next90<.1;
        const way=shoe.inward ? landing : a.wallYaw+next90*Math.PI/2, c=Math.cos(way), s=Math.sin(way);
        const ex=shoe.inward ? across*.27+sign*IN.side[k] : next90*.27+sign*.1;
        const ez=shoe.inward ? IN.back[k]-.2*Math.cos(landing-a.wallYaw) : k ? -.42-.23*still : .3+.08*still;
        const drift=shoe.inward ? rest : time*.5;
        ending.set(w.x+c*ex+s*ez+w.vx*drift,shoe.height,w.z-s*ex+c*ez+w.vz*drift);
        shoe.goal.lerp(ending,about);
        // Set it down turned past the hips, for them to come round over it.
        shoe.heading+=delta(way+(shoe.inward ? .6*Math.sign(rate) : 0)+sign*.07,shoe.heading)*about;
      }
      if(fresh){shoe.anchor.copy(shoe.goal);shoe.yaw=shoe.heading;}
      const error=shoe.anchor.distanceTo(shoe.goal)+.108*Math.abs(delta(shoe.yaw,shoe.heading));
      errors[i]=error;
      if(error>worst){next=i;worst=error;}
    }
    // Step with the leading shoe, then draw the other one up after it.
    let rising=false;
    if(split>.5 && square>.9 && next>=0){
      const lead=side>0 ? 1 : 0;
      const turnOf=last<0 ? lead : 1-last;
      // Turning up out of the kneel can leave the rear shoe far behind.
      // It goes at once, whoever's turn it is.
      rising=Math.abs(soon)<Math.abs(side)-.05 && errors[next]>errors[turnOf]+.18;
      if(errors[turnOf]>.025 && !rising)next=turnOf;
    }
    if(turning && free<0){
      next=astray(w,a,rate);
      if(errors[next]<.136)next=errors[1-next]>.136 ? 1-next : -1;
    }
    if(free<0 && next>=0){
      // The shoe that jumps the queue has the furthest to travel.
      free=next;start=a.time;duration=rising ? .2 : time;
      if(turning){
        duration=(shoes[next].inward ? IN : OUT).time[(next ? -1 : 1)*next90<0 ? 0 : 1];
        rising=settling=false;
      }
      // The order of the pair after it stays as if nobody had jumped the queue.
      last=jumped>=0 && next!==jumped ? jumped : next;
      jumped=rising ? next : -1;
      shoes[free].to.copy(shoes[free].goal);
      shoes[free].span=shoes[free].anchor.distanceTo(shoes[free].goal);
    }
    // A turn on the spot whose spot then runs off, as on dropping back into
    // the kneel, would skim the floor to it. Set the shoe down where it was
    // going, and lift it for the rest of the way with the next step.
    if(free>=0 && !exiting){
      const shoe=shoes[free];
      if(shoe.span<.08 && split>.02 && split<.98 && (a.time-start)/duration>.5 &&
          shoe.anchor.distanceTo(shoe.goal)>shoe.span+.04) shoe.goal.copy(shoe.to);
      else shoe.to.copy(shoe.goal);
    }
    const t=ease((a.time-start)/duration,0,1);
    // While the body whips round, the spot moves. Follow it without a jerk.
    if(free>=0){
      const shoe=shoes[free];
      if(settling){shoe.goal.copy(shoe.aim);shoe.heading=shoe.yaw;}
      else if(start===a.time || !about)shoe.aim.copy(shoe.goal);
      else shoe.goal.copy(shoe.aim.lerp(shoe.goal,1-Math.exp(-35*dt)));
    }
    // Never set a shoe down on the other one, or across it. It lands beside
    // it, on its own side of the body.
    if(free>=0 && split>.02 && !exiting){
      const shoe=shoes[free], sign=free ? -1 : 1, gap=ahead.subVectors(shoe.goal,shoes[1-free].anchor);
      const fore=Math.abs(gap.x*ss+gap.z*sc), beside=sign*(gap.x*sc-gap.z*ss);
      const push=Math.max(0,.3-beside)*(1-ease(fore,.2,.55))*ease(split,.02,.3)*(1-about);
      shoe.goal.x+=sign*sc*push;shoe.goal.z-=sign*ss*push;
      // Stepping round takes longer, or the leg would be thrown there.
      if(start===a.time && push>.05)duration=Math.max(duration,.24*shoe.anchor.distanceTo(shoe.goal));
    }
    for(let i=0;i<legs.length;i++){
      const shoe=shoes[i], foot=legs[i];
      const swing=free===i ? t : 0;
      const yaw=shoe.yaw+delta(shoe.heading,shoe.yaw)*swing;
      const lift=Math.sin(Math.PI*swing)*ease(shoe.anchor.distanceTo(shoe.goal),0,.14);
      const goal=shoe.goal.lerp(shoe.anchor,1-swing);
      goal.y+=lift*(.051+.024*pace+.02*about);
      if(about && swing){
        // Round the standing leg, not through it.
        const sign=i ? -1 : 1, arc=(shoe.inward ? IN : OUT).arc[sign*next90<0 ? 0 : 1];
        goal.x+=cos*sign*arc*about*Math.sin(Math.PI*swing);
        goal.z-=sin*sign*arc*about*Math.sin(Math.PI*swing);
      }
      shoe.at.copy(goal);shoe.atYaw=yaw;
      // Leaving, the shoes belong to the way out, and the pose fade carries
      // them there. A step's goal would turn and jump with the body.
      const hold=exiting ? 0 : weight;
      foot.target.lerp(goal,hold);
      // Raise the rear heel about the ball of the foot, toes left flat.
      const rear=(1-(i ? -1 : 1)*a.side)*.5;
      const back=ease((i ? -1 : 1)*side,-.8,.8);
      const heel=THREE.MathUtils.lerp(.62*rear*ready*planted*(1-ease(a.blind,0,1)),
        (.75+.5*kneel)*back,split)*(1-swing*(1-swing)*2);
      if(heel>0){
        // The deep heel rolls onto the toe box, which reaches past the ball.
        const rise=.06*(Math.cos(heel)-1)+(.13+toeDip*split)*Math.sin(heel);
        const roll=.06*Math.sin(heel)+.13*(1-Math.cos(heel));
        foot.target.x+=Math.sin(yaw)*roll*hold;
        foot.target.z+=Math.cos(yaw)*roll*hold;
        foot.target.y+=rise*hold;
      }
      sole.setFromAxisAngle(up,yaw).multiply(flatShoes[i]);
      foot.ankle.parent.getWorldQuaternion(local).invert().multiply(sole);
      foot.ankle.quaternion.slerp(local,hold);
      foot.toe.quaternion.slerp(foot.restToe,hold);
      if(heel>0){
        foot.toe.getWorldQuaternion(flatToe);
        tip(foot.ankle,hinge.set(Math.cos(yaw),0,-Math.sin(yaw)),heel*hold);
        foot.toe.quaternion.copy(foot.ankle.getWorldQuaternion(local).invert()).multiply(flatToe);
      }
      if(swing===1){shoe.anchor.copy(goal);shoe.yaw=yaw;free=-1;settling=false;}
    }
    // The knees follow the stance, so the old open turn leaves with it.
    stance=split;
    return turn*(1-split);
  }
  return {brace,rush,reset,get split(){return stance;},
    // How far the knees open to let the shoes pass under him.
    get splay(){return .574*about;}};
}

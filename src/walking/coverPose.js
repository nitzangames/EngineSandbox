import * as THREE from 'three';

const up = new THREE.Vector3(0,1,0);
const ease = THREE.MathUtils.smoothstep;

// Work in the attached face's frame. Neither the nearest corner nor the
// gun hand tells us which way the body is turning on a short reversal.
export function createCoverPose(pelvis, spine, chest, neck, head,
  legs, flatShoes, tip) {
  const along = new THREE.Vector3(), left = new THREE.Vector3(), hinge = new THREE.Vector3();
  const shoes=legs.map(foot=>({
    anchor:new THREE.Vector3(),goal:new THREE.Vector3(),
    height:foot.ankle.getWorldPosition(new THREE.Vector3()).y,
    yaw:0,heading:0
  }));
  const sole=new THREE.Quaternion(), local=new THREE.Quaternion(), flatToe=new THREE.Quaternion();
  const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  let free=-1, start=0, duration=1, lastTime=NaN, lastYaw=0;
  function reset(){lastTime=NaN;free=-1;}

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
    pelvis.position.x-=cos*a.side*.022*loaded+sin*.018*loaded;
    pelvis.position.z+=sin*a.side*.022*loaded-cos*.018*loaded;
    const turn=-side*tuck*(.42+.12*planted);
    tip(pelvis,up,turn);
    tip(spine,along,-side*settled*.19+a.side*.05*settled*planted*calm);
    tip(spine,left,(.21-.41*low+.055*ribs+.022*breath)*bowed+.13*settled*calm);
    tip(chest,left,.09*settled*calm);
    tip(chest,up,side*bowed*(.14+.32*ribs));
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
    const blind=ease(a.blind,0,1);
    if(blind){
      // Raise the shoulders without lifting the face into the sightline.
      pelvis.position.y+=.092*blind*low;
      pelvis.position.z+=.076*blind*(1-low);
      tip(spine,up,side*blind*(.39+.75*low));
      tip(chest,up,side*blind*(.25+.22*low));
      tip(spine,left,blind*(.12-.35*low));
      tip(neck,left,blind*(.36+.26*low));
      tip(neck,up,-side*blind*(.54+.15*low)-a.side*blind*.16);
    }

    // Keep one shoe planted in world space. Step the other one toward
    // its next support point, including a half step of travel so the
    // leg passes under the body during the next weight transfer.
    const dt=a.time-lastTime;
    const fresh=!(dt>=0 && dt<.15);
    const rate=dt>0 && !fresh ? delta(w.yaw,lastYaw)/dt : 0;
    lastTime=a.time;lastYaw=w.yaw;
    const pace=ease(w.speed,.05,1.65);
    const time=THREE.MathUtils.lerp(.24-.077*pace,.115,ease(Math.abs(rate),.5,6));
    if(fresh)free=-1;
    let next=-1, worst=.025;
    for(let i=0;i<legs.length;i++){
      const shoe=shoes[i], sign=i ? -1 : 1;
      const across=sign*(.157+open*(.024+.042*pivot));
      // The gun-side foot drops back onto its toes and the other leads.
      const rear=(1-sign*a.side)*.5, stagger=open*planted*(1-aim);
      const reach=sign*(open*side*(.177+.048*low)*(.26+.74*planted)+aim*a.side*.088)
        +stagger*(.09-.2*rear);
      shoe.goal.set(w.x+cos*across+sin*reach+w.vx*time*.50,shoe.height,
        w.z-sin*across+cos*reach+w.vz*time*.50);
      shoe.heading=w.yaw+turn+sign*.19*open;
      if(fresh){shoe.anchor.copy(shoe.goal);shoe.yaw=shoe.heading;}
      const error=shoe.anchor.distanceTo(shoe.goal)+.108*Math.abs(delta(shoe.yaw,shoe.heading));
      if(error>worst){next=i;worst=error;}
    }
    if(free<0 && next>=0){free=next;start=a.time;duration=time;}
    const t=ease((a.time-start)/duration,0,1);
    for(let i=0;i<legs.length;i++){
      const shoe=shoes[i], foot=legs[i];
      const swing=free===i ? t : 0;
      const yaw=shoe.yaw+delta(shoe.heading,shoe.yaw)*swing;
      const lift=Math.sin(Math.PI*swing)*ease(shoe.anchor.distanceTo(shoe.goal),0,.14);
      const goal=shoe.goal.lerp(shoe.anchor,1-swing);
      goal.y+=lift*(.051+.024*pace);
      foot.target.lerp(goal,weight);
      // Raise the rear heel about the ball of the foot, toes left flat.
      const rear=(1-(i ? -1 : 1)*a.side)*.5;
      const heel=.62*rear*ready*planted*(1-ease(a.blind,0,1))*(1-swing*(1-swing)*2);
      if(heel>0){
        const rise=.06*(Math.cos(heel)-1)+.13*Math.sin(heel);
        const roll=.06*Math.sin(heel)+.13*(1-Math.cos(heel));
        foot.target.x+=Math.sin(yaw)*roll*weight;
        foot.target.z+=Math.cos(yaw)*roll*weight;
        foot.target.y+=rise*weight;
      }
      sole.setFromAxisAngle(up,yaw).multiply(flatShoes[i]);
      foot.ankle.parent.getWorldQuaternion(local).invert().multiply(sole);
      foot.ankle.quaternion.slerp(local,weight);
      foot.toe.quaternion.slerp(foot.restToe,weight);
      if(heel>0){
        foot.toe.getWorldQuaternion(flatToe);
        tip(foot.ankle,hinge.set(Math.cos(yaw),0,-Math.sin(yaw)),heel*weight);
        foot.toe.quaternion.copy(foot.ankle.getWorldQuaternion(local).invert()).multiply(flatToe);
      }
      if(swing===1){shoe.anchor.copy(goal);shoe.yaw=yaw;free=-1;}
    }
    return turn;
  }
  return {brace,rush,reset};
}

import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aircraft, airplane, PLANE, fieldBuildings, HELI, lanes, padRadius, padX, padZ, runway } from '../aircraft.js';
import { pivotHeight } from './aerodynamics.js';
import { practiceAircraft } from '../art/practiceAircraft.js';
import { createParachute } from '../art/parachute.js';
import { createPilotRig, doorTravel, positionDoor } from '../art/aircraftEntry.js';
import { createHandoff } from './handoff.js';

function marking(w,d,scale) {
  const canvas=document.createElement('canvas');
  canvas.width=w*scale;canvas.height=d*scale;
  const g=canvas.getContext('2d');
  g.translate(canvas.width/2,canvas.height/2);
  g.scale(scale,scale);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return {map,g,w,d};
}

export function airfield(scene,field) {
  const x=field?.x ?? 0,z=field?.z ?? 0;
  const {front,back,width}=field?.runway ?? runway,half=(front-back)/2;
  const strip=marking(width,half*2,8),g=strip.g;
  const asphalt='#455971',white='#f4f9ff',gold='#ffbb21';
  g.fillStyle=asphalt;g.fillRect(-width/2,-half,width,2*half);
  for(let i=0;i<2;i++) {
    g.rotate(Math.PI);
    g.fillStyle=white;
    g.fillRect(-width/2+.52,-half,.24,2*half);
    for(let j=0;j<8;j++)g.fillRect(-8.4+j*2.2,half-9.5,1.42,8);
    g.font='900 6px Arial';g.textAlign='center';g.fillText(i?'36':'18',0,half-12);
    for(const x of [-7,5])g.fillRect(x,half-54,2,12);
    for(let j=0;j<half/16-1;j++)g.fillRect(-.16,16*j+4,.32,8);
    for(let j=0;j<half/6;j++){
      g.fillStyle=j<6 || j>=half/6-6?gold:white;
      g.fillRect(-width/2,-half+j*12,.98,.42);
    }
  }
  const size=2*padRadius+3,pad=marking(size,size,48);
  {
    const p=pad.g;
    p.fillStyle=asphalt;p.fillRect(-size/2,-size/2,size,size);
    p.strokeStyle=gold;p.lineWidth=.32;
    p.beginPath();p.arc(0,0,padRadius,0,Math.PI*2);p.stroke();
    p.strokeStyle=white;p.lineWidth=.12;p.strokeRect(-size/2+.42,-size/2+.42,size-.84,size-.84);
    p.fillStyle=white;
    for(const x of [-2.6,1.5])p.fillRect(x,-3.7,1.1,7.4);
    p.fillRect(-2,-.53,4,1.06);
    p.fillStyle=gold;
    for(const x of [-6,0,6])p.fillRect(x-.66,-8.44,1.32,.65);
  }

  // Paint doors, windows and stripes on the faces of the collision boxes.
  for(const b of field?.buildings ?? fieldBuildings) {
    const tower=b.h===14,top=b.y>0;
    const c=document.createElement('canvas');c.width=c.height=256;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#e4eef1';ctx.fillRect(0,0,256,256);
    ctx.fillStyle='#e34e24';ctx.fillRect(0,0,256,24);
    if(tower) {
      ctx.fillRect(0,87,256,54);ctx.fillRect(0,197,256,59);
    }else{
      ctx.fillStyle='#224564';ctx.fillRect(0,48,256,top?146:208);
      ctx.fillStyle='#7192ab';
      for(let k=0;k<8;k++)ctx.fillRect(32*k+2,53,28,top?136:202);
      if(!top){
        ctx.fillStyle='#d1e2ea';ctx.fillRect(0,104,256,12);
        ctx.fillStyle='#0f354e';ctx.fillRect(0,66,256,28);
      }
    }
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const panel=new T.MeshStandardMaterial({map});
    const roof=new T.MeshStandardMaterial({color:0x7897ac});
    const mesh=new T.Mesh(new T.BoxGeometry(b.w,b.h,b.d),[panel,panel,roof,roof,panel,panel]);
    mesh.position.set(b.x,b.y+b.h/2,b.z);mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
  }
  return [{...strip,x,z:z+front-half},{...pad,x:x+padX,z},{...pad,x:x+padX,z:z+padZ}];
}

export function createFlightView(scene,actor,f) {
  const parachute=createParachute(scene,actor);
  const instruments=flightPanel(f);
  const models=aircraft.map((_,i)=>practiceAircraft(i));
  for(const m of models)scene.add(m.root);
  const helicopter={position:new T.Vector3(),yaw:0};
  // Move the rotation centre inside the cabin. Keep the original art's
  // wheel datum for the pilot, gear, and all other local attachments.
  const nextQ=new T.Quaternion(),offset=new T.Vector3();
  const chase=createPlaneChase();
  const rig=createPilotRig(actor);
  const handoff=createHandoff(actor,rig.model);
  const transferCamera=createTransferCamera();
  const active=new T.MeshBasicMaterial({color:0xffb010,toneMapped:false});
  const waiting=new T.MeshBasicMaterial({color:0x2486b8,toneMapped:false});
  const band=new T.MeshBasicMaterial({color:0xffffff});
  const rings=lanes.map(l=>(f.field?[]:l.gates).map(([z,y])=>{
    const ring=new T.Mesh(new T.TorusGeometry(l.radius,.235,8,64),waiting);
    const caps=Array.from({length:8},(_,j)=>new T.TorusGeometry(l.radius,.25,8,4,.12).rotateZ(j*Math.PI/4-.06));
    ring.add(new T.Mesh(mergeGeometries(caps),band));
    ring.position.set(l.x,y,z);scene.add(ring);
    return ring;
  }));
  const {lerp}=T.MathUtils;
  let pilot=-1,progress=0,leaving=false;
  const broken=new Uint8Array(models.length);
  function fragments(i,alpha){
    const {root:body,sections}=models[i];
    const {previous:p,current:d}=f.wrecks[i];
    body.quaternion.identity();body.position.set(0,0,0);
    for(let j=0;j<sections.length;j++){
      const part=sections[j],b=aircraft[i].sections[j];
      part.rotation.set(lerp(p.pitch[j],d.pitch[j],alpha),lerp(p.yaw[j],d.yaw[j],alpha),
        lerp(p.roll[j],d.roll[j],alpha),'YXZ');
      part.position.set(lerp(p.x[j],d.x[j],alpha),lerp(p.y[j],d.y[j],alpha),lerp(p.z[j],d.z[j],alpha));
      body.position.add(part.position);
      part.position.sub(offset.set(b.x,b.y+b.h/2,b.z).applyQuaternion(part.quaternion));
    }
    // The crash camera follows the centre of the scattering pieces.
    body.position.multiplyScalar(1/sections.length);
    for(const part of sections)part.position.sub(body.position);
  }
  // Runs after the runner is posed.
  function blendRelease(dt){
    if(pilot<0)handoff.apply(dt);
  }
  function update(alpha,walker,dt=0) {
    parachute.sample(f,alpha);
    const d=f.current,p=f.previous;
    const t=f.transfer,boarding=t.index>=0 && !t.approach;
    const occupant=boarding?t.index:f.pilot,side=boarding?t.side:f.side;
    handoff.restore();
    if(pilot!==occupant){
      // The pilot takes over from the walk, and the runner from the step out.
      if(pilot<0 && boarding && !t.exiting)handoff.take(true);
      else if(occupant<0 && leaving)handoff.take(false);
      pilot=occupant;
      actor.visible=pilot<0;
      rig.model.removeFromParent();
      if(pilot>=0)models[pilot].cabin.add(rig.model);
    }
    progress=boarding?lerp(t.previous,t.tick,alpha)/aircraft[pilot].entry.ticks:1;
    leaving=boarding && t.exiting;
    if(pilot>=0){
      rig.sample(pilot,side,progress);
      handoff.apply(dt);
    }
    if(!boarding)transferCamera.reset();
    for(let i=0;i<models.length;i++){
      const {root,rotor,tail,wheels,glass,sweep,ailerons,rudder}=models[i];
      if(broken[i] && !f.wrecks[i].active){
        for(const part of models[i].sections){
          part.position.set(0,0,0);part.quaternion.identity();
        }
      }
      broken[i]=f.wrecks[i].active;
      sweep.opacity=.18*T.MathUtils.smoothstep(lerp(p.rpm[i],d.rpm[i],alpha),.25,.92);
      root.position.set(lerp(p.x[i],d.x[i],alpha),lerp(p.y[i],d.y[i],alpha),lerp(p.z[i],d.z[i],alpha));
      if(broken[i])fragments(i,alpha);
      else{
        if(i===HELI){
          // Follow the cabin, independent of the rotating skid offset.
          helicopter.position.copy(root.position);
          helicopter.yaw=lerp(p.yaw[i],d.yaw[i],alpha);
        }
        nextQ.set(d.qx[i],d.qy[i],d.qz[i],d.qw[i]);
        root.quaternion.set(p.qx[i],p.qy[i],p.qz[i],p.qw[i]).slerp(nextQ,alpha);
        offset.set(0,-pivotHeight,0).applyQuaternion(root.quaternion);
        root.position.y+=pivotHeight;
        root.position.add(offset);
      }
      const spin=lerp(p.rotor[i],d.rotor[i],alpha);
      if(i===HELI){
        rotor.rotation.y=spin;tail.rotation.x=4.3*spin;
      }else{
        rotor.rotation.z=spin+.35;
        ailerons[0].rotation.x=-lerp(p.aileron[i],d.aileron[i],alpha);
        ailerons[1].rotation.x=-ailerons[0].rotation.x;
        tail.rotation.x=lerp(p.elevator[i],d.elevator[i],alpha);
        rudder.rotation.y=lerp(p.rudder[i],d.rudder[i],alpha);
        const travel=lerp(p.wheel[i],d.wheel[i],alpha);
        for(let j=0;j<wheels.length;j++)wheels[j].rotation.x=-travel/(j===1?airplane.noseRadius:airplane.mainRadius);
      }
      const open=boarding && i===pilot?doorTravel(progress):0;
      positionDoor(models[i].doors[0],aircraft[i].entry,-1,side<0?open:0);
      positionDoor(models[i].doors[1],aircraft[i].entry,1,side>0?open:0);
      glass.opacity=i===pilot?.43:.78;
      for(let j=0;j<rings[i].length;j++){
        const ring=rings[i][j];
        ring.visible=!boarding && pilot===i && !broken[i] && !(i===PLANE && f.airStart) && j>=f.gate[i];
        ring.material=j===f.gate[i]?active:waiting;
      }
    }
    instruments(alpha,models[pilot]?.root.quaternion,walker);
    return models[pilot]?.root;
  }
  return {update,blendRelease,chase,helicopter,parachute,transferCamera,pilot:rig.model,get progress(){return progress;}};
}

// Project world up into the cockpit, independent of the chase or orbit view.
function drawHorizon(g,{x,y,z,w}) {
  const right=2*(x*y+w*z),up=1-2*(x*x+z*z),forward=2*(w*x-y*z);
  const pitch=Math.atan2(forward,Math.hypot(right,up));
  g.setTransform(2,0,0,2,104,104);
  g.save();
  g.rotate(Math.atan2(right,up));
  g.fillStyle='#1877b4';g.fillRect(-80,-80,160,160);
  const level=62*pitch;
  g.fillStyle='#925b3a';g.fillRect(-80,level,160,180);
  g.fillStyle='white';g.fillRect(-80,level-1,160,2);
  for(let j=-8;j<=8;j++) {
    const half=j%2?7:14;
    if(j)g.fillRect(-half,level+j*Math.PI*62/18-.7,2*half,1.4);
  }
  g.restore();
  g.save();
  g.fillStyle='white';
  g.rotate(-Math.PI/3);
  for(let j=-4;j<=4;j++) {
    g.fillRect(-1,-52,2,j%2?4:8);
    g.rotate(Math.PI/12);
  }
  g.restore();
  g.beginPath();
  g.moveTo(-35,0);g.lineTo(-13,0);g.lineTo(-13,5);
  g.moveTo(35,0);g.lineTo(13,0);g.lineTo(13,5);
  g.moveTo(-2,0);g.lineTo(2,0);
  g.lineWidth=6;g.strokeStyle='#142e49';g.stroke();
  g.lineWidth=3;g.strokeStyle='#ffcf57';g.stroke();
}

function flightPanel(f) {
  const panel=document.getElementById('flight-panel');
  const horizon=panel.querySelector('canvas'),dial=horizon.getContext('2d');
  const name=panel.querySelector('strong');
  const [speed,height,count,power,load,vertical]=Array.from(panel.querySelectorAll('b'));
  let lastSpeed=-1,lastHeight=-1,lastCount=-1,lastPower=-1,lastLoad=NaN;
  return function show(alpha,attitude,walker) {
    const i=f.pilot;
    panel.hidden=f.transfer.index>=0 || (i<0 && !f.bailed) || f.impact;
    if(panel.hidden)return;
    const d=f.current,p=f.previous;
    count.parentElement.hidden=!!f.field || f.bailed || (i===PLANE && f.airStart);
    vertical.parentElement.hidden=!f.bailed;
    horizon.hidden=i<0;
    if(i>=0)drawHorizon(dial,attitude);
    power.parentElement.hidden=load.parentElement.hidden=i!==PLANE;
    if(i===PLANE){
      const throttle=Math.round(T.MathUtils.lerp(p.power[i],d.power[i],alpha)*100);
      const g=Math.round(T.MathUtils.lerp(p.load[i],d.load[i],alpha)*10)/10;
      if(lastPower!==throttle)power.textContent=String(lastPower=throttle);
      if(lastLoad!==g)load.textContent=(lastLoad=g).toFixed(1);
    }
    const kmh=Math.round(Math.abs(f.bailed?walker.speed:T.MathUtils.lerp(p.speed[i],d.speed[i],alpha))*3.6);
    const metres=Math.round(f.bailed?walker.y+walker.groundY:T.MathUtils.lerp(p.y[i],d.y[i],alpha));
    const title=f.bailed?(!f.parachute.open?'Free fall':f.parachute.fill<1?'Opening':'Parachute'):aircraft[i].name;
    if(name.textContent!==title)name.textContent=title;
    if(f.bailed)vertical.textContent=walker.verticalVelocity.toFixed(1);
    if(kmh!==lastSpeed)speed.textContent=String(lastSpeed=kmh);
    if(metres!==lastHeight)height.textContent=String(lastHeight=metres);
    if(i>=0 && f.gate[i]!==lastCount)count.textContent=(lastCount=f.gate[i])+'/'+lanes[i].gates.length;
  };
}

// Transport a camera frame along the velocity vector. Aileron rolls
// stay visible against the horizon. A vertical loop carries the frame
// through both poles without rebuilding it from an ambiguous compass yaw.
export function createPlaneChase() {
  const back=new T.Vector3(),next=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
  const swing=new T.Quaternion(),basis=new T.Matrix4();
  const worldUp=new T.Vector3(0,1,0),origin=new T.Vector3();
  function reset(){
    back.set(0,0,0);
    up.copy(worldUp);
  }
  function frame(f,alpha,dt,eye,focus,cameraUp,lead) {
    const p=f.previous,d=f.current,i=PLANE,{lerp}=T.MathUtils;
    next.set(-lerp(p.fx[i],d.fx[i],alpha),-lerp(p.fy[i],d.fy[i],alpha),-lerp(p.fz[i],d.fz[i],alpha)).normalize();
    if(!back.lengthSq() || f.plane.grounded){
      back.copy(next);up.copy(worldUp);
    }else{
      next.lerp(back,Math.exp(-10*dt)).normalize();
      swing.setFromUnitVectors(back,next);
      up.applyQuaternion(swing);
      back.copy(next);
    }
    right.crossVectors(up,back).normalize();
    up.crossVectors(back,right);
    // Recover a level horizon after a climbing turn or half-loop and roll.
    // Around the top of a full loop the wings and camera are both inverted.
    const wingUp=1-2*(d.qx[i]*d.qx[i]+d.qz[i]*d.qz[i]);
    const level=T.MathUtils.smoothstep(Math.max(up.y,wingUp),0,.65);
    const correction=T.MathUtils.clamp(Math.atan2(right.y,up.y),-1,1);
    up.applyAxisAngle(back,-correction*level*(1-back.y*back.y)*(1-Math.exp(-2.4*dt)));
    right.crossVectors(up,back).normalize();
    eye.applyMatrix4(basis.makeBasis(right,up,back));
    cameraUp.copy(up);
    focus.set(lerp(p.x[i],d.x[i],alpha),lerp(p.y[i],d.y[i],alpha)+pivotHeight,lerp(p.z[i],d.z[i],alpha));
    focus.addScaledVector(up,lead);
  }
  // Leave the flight path smoothly even when impact occurs in a steep
  // dive. Keep orbit control while easing toward a wide view of the wreck.
  function crashFrame(eye,camera,yaw,dt){
    eye.applyAxisAngle(worldUp,yaw+.35);
    swing.setFromRotationMatrix(basis.lookAt(eye,origin,worldUp));
    swing.slerp(camera.quaternion,Math.exp(-10*dt));
    eye.set(0,0,1).applyQuaternion(swing);
    camera.up.copy(worldUp).applyQuaternion(swing);
  }
  reset();
  return {frame,crashFrame,reset};
}

// Capture the actual outgoing view, including an orbit, and travel around
// the selected side of the cabin. Keep the wing and rotor above the lens.
function createTransferCamera(){
  const start=new T.Vector3(),end=new T.Vector3(),delta=new T.Vector3();
  const {lerp,smoothstep}=T.MathUtils;
  let active=false,startAngle=0,startPitch=0,startDistance=0;
  function capture(camera,focus){
    if(!active){
      active=true;
      start.copy(focus);
      delta.subVectors(camera.position,start);
      startDistance=delta.length();
      startAngle=Math.atan2(delta.x,delta.z);
      startPitch=Math.atan2(delta.y,Math.hypot(delta.x,delta.z));
    }
  }
  function frame(f,t,focus,eye,aspect){
    const a=f.transfer,i=a.index,d=f.current,craft=aircraft[i];
    const yaw=d.yaw[i],s=Math.sin(yaw),c=Math.cos(yaw);
    const walkAngle=yaw+(i===PLANE?a.side*.95:0);
    const sideAngle=yaw+a.side*(i===PLANE?1.46:1.86);
    const enter=a.exiting?1-smoothstep(t,.78,1):smoothstep(t,0,.18);
    const leave=a.exiting?1-smoothstep(t,0,.19):smoothstep(t,.78,1);
    const finish=a.exiting?walkAngle:yaw;
    const swivel=sideAngle+Math.atan2(Math.sin(startAngle-sideAngle),Math.cos(startAngle-sideAngle))*(1-enter);
    const angle=swivel+Math.atan2(Math.sin(finish-swivel),Math.cos(finish-swivel))*leave;
    const pitch=lerp(lerp(startPitch,.045,enter),a.exiting?.245:i===PLANE?.195:.26,leave);
    const x=a.side*lerp(craft.doorX,.18,smoothstep(t,.29,.74)),z=craft.doorZ;
    focus.set(d.x[i]+c*x+s*z,1.17+.2*smoothstep(t,.3,.6),d.z[i]+c*z-s*x);
    focus.lerp(start,1-enter);
    if(a.exiting)end.set(a.x+.46*Math.cos(walkAngle),1.15,a.z-.46*Math.sin(walkAngle));
    else end.set(d.x[i],i===PLANE?pivotHeight+1.05:2.7,d.z[i]);
    focus.lerp(end,leave);
    eye.set(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch));
    const far=a.exiting?(f.field?5.8:7.2):Math.max(14.76,14.2/aspect);
    return lerp(lerp(startDistance,Math.max(4.1,3.25/aspect),enter),far,leave);
  }
  return {capture,frame,reset(){active=false;}};
}

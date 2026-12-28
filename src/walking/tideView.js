import * as THREE from 'three';
import { LOWER, HANG } from './traversal.js';
import { smooth } from '../balance.js';
import { STRIPE, RUNG, PADDLES, ARC, WHEEL } from './tideData.js';
import { paddleAngle } from './tideworks.js';
import { tideReady, wheelTarget } from './tideHint.js';

const dark=0x113646,teal=0x007876,mint=0x56ffbd,brass=0xffb51c;
const stone=0xe9be82,ivory=0xffebbb,red=0xb44828,bronze=0x9e4c24;
const {lerp}=THREE.MathUtils;
const half=Math.PI/2;
const interval=(z,from,to,len)=>smooth(-len,0,from-z)*(1-smooth(0,len,to-z));

export function tideAngle(t,w){
  const {entry,rope,beam,wheel,exit}=t;
  const ledge=smooth(-4,.2,entry.back-w.z)*(1-smooth(1.42,5.52,entry.back-w.z));
  const facing=w.action===LOWER || w.action===HANG || w.dropTarget;
  if(facing && Math.abs(w.z-entry.back)<1.65)return -2.68;
  const left=1-smooth(.65,2.4,w.x-t.x);
  // Sight straight down the dock until the hands have caught. Only
  // swing out to see the arc once steering can no longer miss the bar.
  const ride=w.tideGrip===WHEEL ? smooth(.17,1.42,w.actionTime) : smooth(-1,0,wheel.z-w.z);
  return -ledge*(1.2+.62*smooth(-.68,.24,entry.back-w.z))
    -.71*interval(w.z,rope.z+1.2,rope.z-1,3.7)
    -.85*left*interval(w.z,beam.z+.6,beam.z-beam.length,4)
    -1.16*ride*(1-smooth(0,6.3,exit.front+1.7-w.z));
}
export function tidePitch(t,w){
  if((w.action===HANG || w.action===LOWER || w.dropTarget) && Math.abs(w.z-t.entry.back)<1.65)return .017;
  return .17+.27*interval(w.z,t.entry.back+2,t.entry.back-.25,3.2)
    -.28*interval(w.z,t.rope.z+3.9,t.rope.z,6)
    -.17*interval(w.z,t.beam.z+1.5,t.beam.z-t.beam.length,3.1)
    +.13*interval(w.z,t.quay.back,t.dock.front+2.5,4)
    -.16*interval(w.z,t.dock.front,t.wheel.z+1,4.5)
    -.21*smooth(-1,4,t.exit.front-w.z);
}
export function tideFrame(t,w,focus,narrow){
  const drop=interval(w.z,t.entry.back+1,t.entry.back-.54,4);
  const mill=smooth(-11,0,t.dock.back+3-w.z)*(1-smooth(0,6.5,t.exit.front+.4-w.z));
  const run=interval(w.z,t.fork.front,t.quay.front,4);
  const last=smooth(-2,4,t.exit.front-w.z);
  if(w.z<t.entry.back && w.z>t.entry.back-1.8)focus.z=Math.min(focus.z,t.entry.back-.34);
  focus.x+=run*(t.fork.x-w.x)*.32*(1-w.swingBlend);
  focus.y+=mill*(.95-.77*w.swingBlend)+last*1.56;
  focus.z-=mill*(1.56-.76*w.swingBlend)*(1-narrow*.5);
  return .8+drop*1.2+mill*2.42+last*1.3+narrow*(1.65+mill*2.72+run);
}

export function tideView(t,block,banner,arrows,cube,solid,paint,bake){
  const {x,right,entry,rim,foot,rope,fork,beam,quay,dock,wheel:q,exit}=t;
  const drum=new THREE.CylinderGeometry(.5,.5,1,16);
  function part(geo,color,x,y,z,width,h,depth,parent){
    const mesh=solid(geo,paint(color));
    mesh.position.set(x,y,z);mesh.scale.set(width,h,depth);
    if(parent)parent.add(mesh);
    return mesh;
  }
  function rod(x,y,z,w,r,color,parent){
    const m=part(drum,color,x,y,z,r*2,w,r*2,parent);
    m.rotation.z=half;m.layers.enable(1);
    return m;
  }
  function stripe(p,c,w,color=brass){
    const z=p.back+STRIPE,y=p.frontY;
    block(dark,c,y+.014,z,w,.018,.42);
    block(color,c,y+.03,z,w-.04,.016,.22);
    arrows(c,z+1.02,y);
  }
  function pier(cx,z,h,width){
    block(bronze,cx,(h-.44)/2,z,width,h-.44,width);
    block(dark,cx,h-.4,z,width+.12,.26,width+.12);
    block(stone,cx,h-.14,z,width+.27,.28,width+.27);
  }
  function glow(mesh,on){
    mesh.material.color.setHex(on?mint:brass);
    mesh.material.emissive.setHex(on?0x1cd88c:0);
  }
  // Two separate handholds on the same cliff, with an inset riser.
  block(dark,x,entry.frontY+.012,entry.back+.29,entry.w,.018,.58);
  block(brass,x,entry.frontY+.029,entry.back+.105,entry.w,.018,.21);
  for(let i=-2;i<=2;i++)block(ivory,x+i*.72,entry.frontY+.03,entry.back+.4,.16,.014,.26,0,.43);
  for(const p of [entry,rim]){
    block(teal,x,p.frontY-.21,p.back-.024,p.w,.36,.09);
    block(brass,x,p.frontY-.046,p.back-.032,p.w+.012,.092,.104);
    for(const side of [-1,1])block(ivory,x+side*1.93,p.frontY-.229,p.back-.08,.17,.17,.035,0,0,Math.PI/4);
  }
  block(bronze,x,rim.frontY-.38,(rim.front+rim.back)/2,rim.w-.04,.56,.16);
  stripe(foot,x,3.2);
  // A fixed rear boom can see through the previous obstacle when starting
  // at the fork or quay. Cut away only the pieces between lens and runner.
  const line=[],ladder=[];
  function screen(mesh){
    mesh.material.transparent=true;
    (mesh.position.z===rope.z?line:ladder).push(mesh);
    return mesh;
  }
  function cutaway(pieces,amount){
    for(const m of pieces){
      m.visible=amount<.999;
      m.material.opacity=1-amount;
    }
  }
  const high=rope.max+1.03;
  // Crossing to the gold lane puts the near post directly in front of
  // the runner. Keep the hoist frame in the rope's cutaway group.
  bake();
  for(const side of [-1,1]){
    const sx=x+side*2.25;
    pier(sx,rope.z,high,.45);
    banner(sx,high-.58,rope.z+.27,.58,2.06,teal);
  }
  bake(line);
  for(const mesh of line)mesh.material.transparent=true;
  screen(rod(x,high,rope.z,5.74,.16,dark));
  const end=rope.min-1.68;
  const cord=part(drum,brass,x,(high+end)/2,rope.z,.084,high-end,.084);
  screen(cord).layers.enable(1);
  for(let i=0;i<5;i++)screen(part(drum,i%2?ivory:bronze,x,high-.18-i*.078,rope.z,.159,.075,.159));
  screen(part(drum,dark,x,end,rope.z,.235,.26,.235));
  const knot=screen(part(drum,brass,x,rope.max+.32,rope.z,.18,.24,.18));
  for(const side of [-1,1]){
    const center=side<0?x:right,color=side<0?teal:brass;
    stripe(fork,center,2.64,color);
    for(const s of [-1,1])block(color,center+s*1.06,fork.frontY+.009,fork.front-4, .11,.012,6);
    for(const s of [-1,1])block(color,center+s*1.06,quay.frontY+.009,quay.front-1.97,.11,.012,3.9);
    arrows(center,fork.front-4.78,fork.frontY);
  }
  const count=Math.round(beam.length/RUNG)+1;
  const length=count*RUNG;
  for(const s of [-1,1]){
    const rail=x+s*.75;
    screen(part(cube,teal,rail,beam.y+.07,beam.z-length/2,.15,.25,length+.62));
    for(const z of [beam.z,beam.z-length]){
      screen(part(cube,dark,rail,beam.y+.67,z,.078,1.15,.078));
      screen(part(cube,brass,rail,beam.y+1.31,z,.21,.17,.21));
    }
  }
  for(const z of [beam.z,beam.z-length]){
    for(const side of [-1,1])pier(x+side*1.75,z,beam.y+1.39,.26);
    block(dark,x,beam.y+1.48,z,4.44,.2,.26);
  }
  const rungs=[];
  for(let i=0;i<=count;i++){
    const r=rod(x,beam.y,beam.z-i*RUNG,1.78,.042,i===0 || i>=count-1?brass:ivory);
    rungs.push(screen(r));
  }
  stripe(quay,x,3.02);
  const moving=[...t.pistons,...t.planks].map((p,i)=>{
    const d=p.front-p.back,z=(p.front+p.back)/2;
    const base=part(cube,dark,p.x,p.frontY,z,p.w,.248,d);
    // Keep the pivot at the walkable surface, not the slab midpoint.
    const pivot=new THREE.Group();
    base.parent.add(pivot);pivot.position.copy(base.position);pivot.add(base);
    base.position.set(0,-.256,0);
    const mark=(color,y,z,w,h,l)=>part(cube,color,0,y,z,w,h,l,pivot);
    mark(i<2?bronze:teal,-.084,0,p.w+.014,.104,d+.014);
    mark(stone,-.017,0,p.w-.28,.034,d-.21);
    mark(dark,.008,-d/2+STRIPE,p.w-.1,.01,.39);
    mark(brass,.02,-d/2+STRIPE,p.w-.14,.012,.18);
    if(i<2){
      pier(p.x,z,t.level-2.4,1.54);
      part(drum,brass,0,-1.92,0,1.17,3.2,1.17,pivot);
      mark(brass,-.21,0,p.w+.025,.08,d+.025);
    }else{
      pier(p.x,z,p.pivotY-.63,1.3);
      rod(p.x,p.pivotY-.54,z,3.68,.245,bronze);
      for(const s of [-1,1])rod(p.x+s*1.87,p.pivotY-.54,z,.18,.34,brass);
      mark(bronze,-.4,0,1.22,.09,d-.09);
    }
    return pivot;
  });
  stripe(dock,x,2.48);
  const signal=part(cube,brass,x,dock.frontY+.05,dock.back+STRIPE,2.32,.019,.178);
  block(dark,x,exit.frontY+.014,exit.front-STRIPE,2.48,.018,.42);
  const returnSignal=part(cube,brass,x,exit.frontY+.03,exit.front-STRIPE,2.32,.016,.22);
  // Open central hand bars between paired scoops. The two wheels turn
  // together about X. Fade the near spokes when looking through the mill.
  const hoops=[],bars=[];
  // Feed the far paddles from a flume on the cliff. The center of the
  // wheel stays open all the way around, even on a missed release.
  bake();
  const sluice=x+2.1,fallZ=q.z-3.13,lip=q.y+1.43;
  pier(x+3.32,q.z,q.y+.43,1.05);
  const supports=[rod(x+3.13,q.y,q.z,1.45,.54,brass)];
  const axle=rod(x+.62,q.y,q.z,5.88,.26,dark);
  const flume=sluice+7.5,span=14;
  block(bronze,flume,lip-.54,fallZ+.21,span,.72,1.08);
  for(const side of [-1,1])block(stone,flume,lip-.15,fallZ+.21+side*.38,span+.12,.62,.21);
  for(const offset of [3,8,13])pier(sluice+offset,fallZ+.21,lip-.86,.76);
  const water=0x24c4ca,foam=0xb6fff4;
  block(water,flume,lip-.11,fallZ+.21,span,.22,.51);
  block(water,sluice,lip/2,fallZ+.21,1.03,lip,.41);
  const rivulets=[];
  for(let i=0;i<7;i++){
    const cx=sluice+(i-3)*.143;
    block(i%2?0x4fdbcf:0x149fab,cx,lip/2-.05,fallZ+.42,.117,lip-.1,.06);
    rivulets.push(part(cube,foam,cx,0,fallZ+.466,.053,1+i*.09,.036));
    block(foam,cx,.13,fallZ+.26,.137,.19,.88+.27*Math.sin(i));
  }
  bake(supports);
  supports.push(...rivulets);
  for(const mesh of supports)mesh.material.transparent=true;
  const mill=new THREE.Group();
  axle.parent.add(mill);mill.position.set(x,q.y,q.z);
  for(const s of [-1,1]){
    const face=new THREE.Group();face.position.x=s*1.93;mill.add(face);
    const materials=[];
    hoops.push({side:s,materials});
    for(const [radius,thick,color] of [[q.r-.21,.13,bronze],[q.r-.47,.057,brass],[.59,.14,brass]]){
      const ring=part(new THREE.TorusGeometry(radius,thick,8,48),color,0,0,0,1,1,1,face);
      ring.rotation.y=half;
    }
    rod(0,0,0,.65,.49,teal,face);
    for(let i=0;i<PADDLES;i++){
      const arm=new THREE.Group();arm.rotation.x=-ARC*i;face.add(arm);
      part(cube,bronze,0,0,q.r*.5,.2,.23,q.r,arm);
      part(cube,teal,0,0,q.r-.14,1.34,.24,.89,arm);
      part(cube,brass,0,0,q.r+.32,1.39,.3,.11,arm);
      rod(0,0,q.r-.21,.52,.18,brass,arm);
    }
    face.traverse(o=>{
      if(o.material){o.material.transparent=true;materials.push(o.material);}
    });
  }
  for(let i=0;i<PADDLES;i++){
    bars.push(rod(0,q.r*Math.sin(i*ARC),q.r*Math.cos(i*ARC),3.55,.042,brass,mill));
  }
  const finish=exit.back+3.3,h=exit.frontY,arch=[];
  for(const s of [-1,1])block(brass,x+s*1.51,h+.017,exit.front-4.7,.11,.021,8.45);
  bake();
  for(const s of [-1,1]){
    const c=x+s*2.49;
    pier(c,finish,h+4.18,.79);
    banner(c,h+3.8,finish+.48,.8,3.16,teal);
    for(let i=0;i<3;i++)block(teal,c,h+4.7+i*.27,finish,1.47-i*.35,.27,1.5-i*.35);
  }
  block(dark,x,h+4.36,finish,6.24,.36,1.27);
  block(brass,x,h+4.59,finish,6.48,.12,1.36);
  bake(arch);
  const seal=part(new THREE.TorusGeometry(1.14,.138,8,32),brass,x,h+4.57,finish-.1,1,1,1);
  for(let i=0;i<8;i++){
    const a=i*ARC;
    part(cube,teal,.76*Math.sin(a),.76*Math.cos(a),0,.15,.64,.17,seal).rotation.z=-a;
  }
  part(new THREE.OctahedronGeometry(.54),brass,0,0,0,1,1,1,seal);
  seal.traverse(mesh=>arch.push(mesh));
  for(const mesh of arch)mesh.material.transparent=true;
  return (w,alpha,camera)=>{
    for(let i=0;i<2;i++){
      moving[i].position.y=lerp(t.oldHeight[i],t.height[i],alpha);
      moving[i+2].rotation.x=lerp(t.previous[i],t.angle[i],alpha);
    }
    const time=lerp(t.prevTime,t.time,alpha);
    for(let i=0;i<rivulets.length;i++){
      rivulets[i].position.y=1+(lip-2)*((i*.373+1-time*.42%1)%1);
    }
    mill.rotation.x=-paddleAngle(time,0);seal.rotation.z=time*.48;
    const rear=smooth(-.3,.35,camera.z-w.z);
    cutaway(line,rear*smooth(.4,1.6,rope.z-w.z)*smooth(-.34,.29,camera.z-rope.z));
    cutaway(ladder,rear*smooth(.04,.68,beam.z-beam.length-w.z)*smooth(-.34,.29,camera.z-beam.z+length));
    cutaway(arch,smooth(0,1,w.z-finish)*smooth(-1.2,.2,finish-camera.z));
    const go=tideReady(t,w);
    glow(knot,go && w.z>fork.front);
    glow(rungs[count],go && w.z>quay.front && w.z<fork.back);
    const onDock=go && w.z<dock.front && w.z>=dock.back;
    const onBalcony=go && w.z<=exit.front;
    glow(signal,onDock);
    glow(returnSignal,onBalcony);
    // At the lip the stripe is behind the player. Light the actual
    // incoming grip, then use the held bar for the release cue.
    const target=onBalcony || onDock && w.z<dock.back+STRIPE+1 ? wheelTarget(t,w) : -1;
    for(let i=0;i<bars.length;i++)glow(bars[i],i===target || w.tideGrip===WHEEL && i===w.paddle && go);
    // On the flume side the two piers cross the rider's path under
    // the wheel. Cut them away with the near spokes.
    const nearWheel=interval(w.z,dock.back+1,exit.front,4);
    cutaway(supports,smooth(1.6,3,camera.x-x)*nearWheel);
    for(const {side,materials} of hoops){
      const fade=smooth(.9,2,(camera.x-x)*side)*nearWheel;
      for(const m of materials)m.opacity=1-.84*fade;
    }
  };
}

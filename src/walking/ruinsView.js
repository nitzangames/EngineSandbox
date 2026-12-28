import {randomSource} from "./showcase/random.js";
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stagePicker, passageCamera } from './passageView.js';
import { climbingView } from './climbingView.js';
import { smooth } from '../balance.js';
import { crossingView, crossingAngle, crossingPitch } from './ruinsCrossingView.js';
import { aqueductView } from './aqueductView.js';
import { bellTowerView, bellPitch } from './bellTowerView.js';
import { tideSample } from './tideworks.js';
import { WHEEL } from './tideData.js';
import { tideView, tideAngle, tidePitch, tideFrame } from './tideView.js';
import { crossingSample } from './ruinsCrossing.js';

const sandstone=0xd7a577, cream=0xffdfaa, ochre=0xb57454, shade=0x824941;
const pine=0x146457, jade=0x037473, dark=0x163e47, gold=0xffae18, red=0xc44027;

export function ruinsView(scene,grid,course,featured=false) {
  const {tower,path,parts,rope,beam,runway,bridge,aqueduct,bell,tide}=course;
  const {y,slot,cliff,tunnel,low}=path;
  stagePicker(course.checkpoints,course.checkpoints[course.first]);
  const stone=color=>new THREE.MeshStandardMaterial({color,roughness:.92});
  const updateHolds=climbingView(scene,grid,tower,stone(0x784841));
  const cuts=[];
  const solid=(geometry,material)=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
    return mesh;
  };

  // Bake the blockout into one instance buffer per primitive. Keep the
  // movable handle and the cutaway panels separate from the masonry.
  const batches=new Map();
  const cube=new THREE.BoxGeometry(), column=new THREE.CylinderGeometry(.5,.5,1,10);
  const spire=new THREE.CylinderGeometry(.08,.5,1,7);
  const temp=new THREE.Object3D();
  function block(color,x,cy,z,w,h,d,rx=0,ry=0,rz=0,geo=cube) {
    if(!batches.has(geo))batches.set(geo,[]);
    temp.position.set(x,cy,z);
    temp.rotation.set(rx,ry,rz);
    temp.scale.set(w,h,d);
    temp.updateMatrix();
    batches.get(geo).push([temp.matrix.clone(),color]);
  }
  function bake(marks) {
    for(const [geometry,list] of batches) {
      const mesh=new THREE.InstancedMesh(geometry,stone(0xffffff),list.length);
      list.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new THREE.Color(color));});
      mesh.receiveShadow=mesh.castShadow=true;
      scene.add(mesh);
      marks?.push(mesh);
    }
    batches.clear();
  }
  // Slabs and trims sit on the actual swept surface, including the grade.
  for(const p of course.surfaces) {
    if(p.curve || p.moving || p.gripOnly || p.kind==='slab')continue;
    const length=p.front-p.back, mid=(p.front+p.back)/2, cy=(p.frontY+p.backY)/2;
    const pitch=Math.atan2(p.backY-p.frontY,length);
    // Stack the bands edge to edge. Even a small overlap leaves two
    // coplanar faces along the full length of the exposed cliff.
    function slab(color,x,w,bottom,top) {
      const h=(top+bottom)/2;
      block(color,p.x+x,cy+h*Math.cos(pitch),mid+h*Math.sin(pitch),
        w,top-bottom,length/Math.cos(pitch),pitch);
    }
    if(!pitch) {
      block(ochre,p.x,(cy-.5)/2,mid,p.w-.06,cy-.5,length);
      slab(shade,0,p.w,-.5,-.31);
      slab(sandstone,0,p.w,-.31,-.22);
    }
    slab(pitch?0xbf7246:0xe6bc89,0,p.w,-.22,0);
    for(const side of [-1,1]) {
      slab(jade,side*(p.w/2-.05),.1,0,.006);
      slab(cream,side*(p.w/2-.12),.04,0,.006);
    }
    const rows=Math.round(length/1.4);
    for(let j=1;j<rows;j++) {
      const f=j/rows;
      block(pitch?cream:0xb68c68,p.x,p.frontY+f*(p.backY-p.frontY)+.002,p.front-f*length,
        p.w-.3,.005,pitch?.042:.012,pitch);
    }
  }
  for(const p of parts) {
    if(p.kind==='pole' || bell.rails.includes(p) || p.curve || tower.parts.includes(p))continue;
    const paint=p===beam ? dark : p===cliff.wall ? ochre : p===tunnel.other || p===low.other ? jade : sandstone;
    if(p.cut) {
      const mesh=solid(new RoundedBoxGeometry(p.w,p.h,p.d,1,.032),stone(paint));
      mesh.position.set(p.x,p.y+p.h/2,p.z);
      mesh.material.transparent=true;
      let outline;
      if(p===slot.other) {
        outline=new THREE.LineSegments(new THREE.EdgesGeometry(cube),
          new THREE.LineBasicMaterial({color:cream,transparent:true,opacity:0}));
        outline.scale.set(p.w,p.h,p.d);
        outline.position.copy(mesh.position);
        scene.add(outline);
      }
      const stage=course.surfaces.passages.find(s=>s.near===p || s.other===p);
      const overhang=p===course.crossing.lintel || p===course.crossing.soffit;
      cuts.push({mesh,p,outline,marks:[],stage,overhang});
    } else block(paint,p.x,p.y+p.h/2,p.z,p.w,p.h,p.d);
  }
  // A repeating sun and two chevrons mark the route through the ruins.
  function arrows(x,front,h) {
    for(const sign of [-1,1]) for(const dz of [0,.37]) {
      block(dark,x+sign*.18,h+.008,front+dz,.49,.012,.175,0,-sign*.56);
      block(gold,x+sign*.18,h+.017,front+dz,.44,.01,.105,0,-sign*.56);
    }
  }
  function banner(x,top,z,w,height,color) {
    block(color,x,top-height*.5,z,w,height,.035);
    block(gold,x,top-.07,z+.022,w*1.17,.11,.055);
    block(gold,x,top-height+.12,z+.022,w,.055,.012);
    block(cream,x,top-height*.5,z+.023,w*.5,.018,w*.5,Math.PI/2,0,0,column);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      block(gold,x+Math.sin(a)*w*.36,top-height*.5+Math.cos(a)*w*.36,z+.03,
        w*.048,w*.115,.018,0,0,-a);
    }
  }
  for(const s of path.stages) arrows(0,s.front+1.38,y);
  for(const s of [slot,cliff]){
    const p=s.wall;
    const face=p.x+p.w/2, height=p.y+p.h-y;
    for(const z of [s.front-.12,s.back+.12])block(jade,face+.002,y+height/2,z,.01,height,.2);
    for(const h of [.26,height-.36])block(cream,face+.006,y+h,p.z,.018,.115,p.d-.04);
    if(s===slot)for(let i=1;i<6;i++)block(ochre,face+.003,y+i*.51,p.z,.01,.015,p.d-.44);
    for(let i=0;i<4;i++) {
      const w=p.d/4;
      block(i===1?ochre:sandstone,p.x,y+height+.23,s.front-w*(i+.5),p.w-.04,.46,w-.03);
    }
  }
  // The gold frame follows the actual opening, including the lower
  // edge of each lintel. Cut its markings away with their own panel.
  for(const s of [slot,cliff,tunnel,low,course.crossing.bend]) {
    const gallery=s===tunnel || s===low;
    const floor=s.curve ? s.y : y;
    for(const p of [s.wall,s.near ?? s.other]) {
      if(p.cut)bake();
      const dir=Math.sign(p.x), inner=s.curve && dir<0 ? s.x-.25 : p.x-dir*p.w/2;
      const top=p.y+p.h, height=top-floor, front=s.front;
      block(shade,p.x,top-.28,front+.01,p.w,.38,.026);
      block(cream,p.x,top-.16,front+.026,p.w,.1,.018);
      block(jade,inner+dir*.12,floor+height/2,front+.015,.24,height,.036);
      const h=gallery ? s.other.y-floor+.1 : height;
      block(gold,inner+dir*.04,floor+h*.5,front+.04,.08,h,.02);
      banner(p.x,floor+Math.min(3.04,height-.6),front+.023,.84,2.14,gallery?jade:red);
      if(p.cut)bake(cuts.find(c=>c.p===p).marks);
    }
    if(gallery) {
      bake();
      const p=s.other;
      block(gold,p.x,p.y+.05,s.front+.018,p.w,.1,.04);
      block(cream,p.x,p.y+.49,s.front+.02,.32,.32,.04,0,0,Math.PI/4);
      block(gold,p.x+p.w/2+.005,p.y+.05,p.z,.016,.1,p.d);
      bake(cuts.find(c=>c.p===p).marks);
    }
  }
  // Show the depth of the overhang from the balcony before the
  // camera cuts through it to follow the lower crossing.
  for(const p of [course.crossing.lintel,course.crossing.soffit]){
    bake();
    const x=p.x+p.w/2, end=p.z-p.d/2;
    block(jade,x+.006,p.y+.12,p.z,.014,.24,p.d);
    block(jade,p.x,p.y+.12,end-.006,p.w,.24,.014);
    block(cream,x+.014,p.y+.05,p.z,.01,.06,p.d);
    block(cream,p.x,p.y+.05,end-.014,p.w,.06,.01);
    bake(cuts.find(c=>c.p===p).marks);
  }
  for(const p of [runway,bridge]){
    const h=p.backY;
    arrows(0,p.back+2.6,h);
    block(dark,0,h+.01,p.back+1.38,p.w,.014,.44);
    block(gold,0,h+.02,p.back+1.38,p.w,.012,.26);
    for(const side of [-1,1])block(gold,side*1.23,h+.01,p.back+2.12,.07,.016,1.85);
  }
  for(const side of [-1,1]) {
    for(const h of [beam.y-.77,beam.y-.4,beam.y-.12])
      block(h===beam.y-.4 ? jade : cream,side*(beam.w/2-.52),h,beam.z,.91,.22,1.11);
    banner(side*(beam.w/2-.52),beam.y-.78,beam.z+.55,.63,1.84,red);
  }
  const handle=solid(new THREE.CylinderGeometry(.041,.041,rope.w,12),stone(gold));
  handle.layers.enable(1);
  handle.rotation.z=Math.PI/2;
  const cords=[];
  for(const side of [-1,1]) {
    const x=side*(rope.w/2-.12);
    block(gold,x,beam.y+.25,beam.z,.17,.54,.7);
    const line=solid(new THREE.CylinderGeometry(.032,.032,rope.ropeLength,8),stone(0x573528));
    line.layers.enable(1);
    line.position.x=x;
    cords.push(line);
  }

  // Masonry courses are flush with the climbing surfaces. Preserve
  // every fingertip contact, including both sides of the exposed corner.
  const wall=tower.wall, front=wall.z+wall.d/2;
  for(let j=1;j<12;j++) {
    const h=wall.y+j*.6;
    block(shade,0,h,front+.001,wall.w,.022,.008);
    block(shade,wall.w/2+.001,h,wall.z,.008,.022,wall.d);
    for(let k=0;k<3;k++) {
      const x=-2.3+k*1.65+(j%2)*.78;
      block(0x6a3c36,x,h-.3,front+.001,.018,.578,.008);
    }
  }
  banner(-2.04,wall.y+6.86,front+.022,.66,2.26,jade);
  banner(1.67,wall.y+6.86,front+.022,.66,2.26,red);
  arrows(0,front+2.07,wall.y);
  // An open threshold leads from either summit route to the swings.
  const {entry,end,runway:kickLane}=aqueduct;
  arrows(0,entry.front-1.25,entry.frontY);
  for(const sign of [-1,1]){
    const x=sign*3.34;
    block(ochre,x,(entry.frontY+3)/2,entry.front-.55,.86,entry.frontY+3,.92);
    block(cream,x,entry.frontY+3.1,entry.front-.55,1.16,.26,1.18);
    banner(x,entry.frontY+2.9,entry.front-.064,.72,2.32,sign<0?red:jade);
  }
  const bindAqueduct=aqueductView(scene,aqueduct,block,banner,cube,solid);
  const summit=end.frontY;
  for(const s of [-1,1]) {
    block(ochre,end.x+1.84*s,(summit+3.34)/2,end.back-1.1,.76,summit+3.34,.83);
    block(cream,end.x+1.84*s,summit+3.19,end.back-1.1,1,.3,1.05);
    banner(end.x+1.84*s,summit+3,end.back-.66,.58,2.1,red);
  }
  block(cream,end.x,summit+3.58,end.back-1.1,4.96,.48,1.1);
  const sun=solid(new THREE.TorusGeometry(.64,.09,6,24),stone(gold));
  sun.position.set(end.x,summit+4.35,end.back-1.1);
  const gem=solid(new THREE.OctahedronGeometry(.38),stone(gold));
  gem.position.copy(sun.position);
  const crossingUpdate=crossingView(scene,course.crossing,block,solid,cube);
  const updateBell=bellTowerView(bell,block,banner,arrows,cube,solid,stone);
  const updateTide=tideView(tide,block,banner,arrows,cube,solid,stone,bake);
  if(featured)backgroundTowers(block,banner,tide.exit.back,randomSource(823));
  else coast(block,column,spire,banner,tide.exit.back);
  bake();

  const panels=passageCamera(path,parts,cuts);
  return {
    cuts,
    cameraParts:panels.cameraParts.filter(p=>p.kind!=='pole'),
    bindCrossing(contacts) {
      const sample=crossingSample(course.crossing,course.surfaces,contacts);
      const updateAqueduct=bindAqueduct(contacts);
      const moving=tideSample(tide,contacts);
      return alpha=>{
        crossingUpdate(alpha,sample(alpha));
        updateAqueduct(alpha);
        moving(alpha);
      };
    },
    // Look over the departing cliff while landing against its foot.
    // Raising the boom keeps the screen axes stable for the next step.
    descent(w,yaw) {
      if(w.action || w.dropTarget)return 0;
      const deep=w.z<tide.entry.front;
      const edge=deep?tide.entry:course.crossing.lip;
      const gap=edge.back-w.z;
      if(gap<=0 || gap>8)return 0;
      const top=deep?edge.backY:course.crossing.lintel.y;
      const height=top-w.groundY-w.y;
      return Math.atan2(height+.5,gap)*(1-smooth(5,8,gap))*smooth(0,.55,Math.cos(yaw));
    },
    pitch(w) {
      if(w.z<tide.entry.front+4)return THREE.MathUtils.lerp(bellPitch(bell,w),tidePitch(tide,w),smooth(-4,0,tide.entry.front-w.z));
      if(w.z<end.back+4)return THREE.MathUtils.lerp(-.04,bellPitch(bell,w),smooth(-4,2,end.back-w.z));
      const above=smooth(-2,3,entry.front-w.z);
      return crossingPitch(w)+above*(.32-.17*smooth(0,1,w.hangBlend)-.36*smooth(-3,1,end.front-w.z));
    },
    frame(focus,w,aspect) {
      // Keep the destination lip in view on a portrait phone. Follow
      // the grip blend through takeoff, catch and release.
      const {balcony,lip,fork}=course.crossing;
      const narrow=1-smooth(.46,1.12,aspect);
      if(w.z<=tide.entry.front)return tideFrame(tide,w,focus,narrow);
      if(w.z<end.back){
        const shaft=smooth(-5,0,bell.lane.back-w.z)*(1-smooth(1,6,bell.top.front-w.z));
        focus.x+=(bell.top.x-w.x)*shaft*.85;
        const arrival=smooth(-3,5,bell.finish.front-w.z)*smooth(0,5,w.z-tide.entry.front);
        focus.y+=arrival*1.55;
        return .62+1.49*narrow-shaft*.85+arrival*3.4;
      }
      if(w.z<entry.front){
        const across=smooth(-4,-.5,kickLane.front-w.z)*(1-smooth(.3,2.2,kickLane.front-w.z));
        // In portrait, lead by one handhold without backing the lens
        // through the lift cables and counterweights behind this gap.
        const wall=smooth(-1,2,kickLane.back-w.z)*(1-smooth(4,7,kickLane.back-w.z));
        focus.x+=across*Math.min(1.19,(kickLane.x-w.x)*.32)-.92*narrow*wall;
        return .62+1.49*narrow+across*(.65-.65*narrow);
      }
      const grip=narrow*w.hangBlend*(1-smooth(.65,1.2,Math.abs(w.z-balcony.back)));
      const split=narrow*(1-smooth(2,7,Math.abs(w.z-fork.back)));
      focus.x+=((balcony.x+lip.x+lip.w/2)/2-w.x)*grip;
      return 4.1*grip+2.3*split;
    },
    angle(w,heading,view) {
      // Below the axle, both end-on views run into a deck. Ease
      // toward the nearer profile once the returning rider is attached.
      if(w.tideGrip===WHEEL && w.moveSign>0){
        const side=Math.sin(view)>0?Math.PI/2:-Math.PI/2;
        const offset=side-heading;
        return Math.atan2(Math.sin(offset),Math.cos(offset))*smooth(.18,1.45,w.actionTime);
      }
      return this.courseAngle(w)*smooth(.55,.98,Math.cos(heading));
    },
    courseAngle(w) {
      if(w.z<tide.entry.front)return tideAngle(tide,w);
      if(w.z<end.back)return .24*smooth(-1,5,bell.top.back-w.z)*(1-smooth(-1,4,bell.finish.front-w.z));
      if(w.z<entry.front){
        // Look across a short gap during a catch so the departure lip
        // cannot mask the feet while the decks close together.
        if(w.z>aqueduct.launch.front-1 && Math.abs(w.vaultEndZ-w.vaultHandZ)>.5)
          return -1.49*smooth(0,.95,w.hangBlend);
        const along=smooth(.25,3,kickLane.front-w.z)*(1-smooth(10,14,kickLane.front-w.z));
        return -.22*along;
      }
      const crossing=smooth(0,5,runway.back+7-w.z)*(1-smooth(0,5,bridge.front-w.z));
      return panels.angle(w)+.84*crossing+.36*smooth(1.1,4.5,w.z-slot.front)+crossingAngle(course.crossing,w);
    },
    update(w,focus,camera,dt,alpha) {
      panels.update(w,focus,camera,dt);
      updateHolds(w);
      const y=THREE.MathUtils.lerp(rope.prevY,rope.y,alpha)+rope.h/2;
      const z=THREE.MathUtils.lerp(rope.prevZ,rope.z,alpha);
      handle.position.set(rope.x,y,z);
      for(const line of cords) {
        line.position.y=(y+rope.pivotY)/2;
        line.position.z=(z+rope.pivotZ)/2;
        line.rotation.x=Math.atan2(rope.pivotZ-z,rope.pivotY-y);
      }
      gem.material.emissive.setHex(course.aqueductComplete?0xff9411:0x754006);
      updateBell(w,alpha,course.bellTime,camera);
      updateTide(w,alpha,camera);
    }
  };
}

// All scenery outside the playable ledges. Keep the near side open
// for the camera and give the far skyline a broken aqueduct silhouette.
function coast(block,column,spire,banner,back) {
  block(0x299fa6,0,-.07,back/2,400,.14,200-back);
  let seed=431;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function tree(x,y,z,h) {
    block(shade,x,y+h*.15,z,.18,h*.3,.18);
    block(pine,x,y+h*.57,z,h*.28,h*.88,h*.28,0,0,.055,spire);
  }
  for(let i=0;i<580;i++)block(0x77d6ca,(rand()-.5)*82,.014,rand()*(46-back)+back-22,rand()*2+.3,.014,.055+rand()*.11);
  for(const side of [-1,1]) for(let i=-4;14-i*5.6>back-36;i++) {
    const z=14-i*5.6;
    const x=side*(12+rand()*9);
    const h=3+rand()*12+(side<0?5:0);
    for(let j=0;j<4;j++){
      const a=x+j*side*1.17, b=h*(j+1)/4;
      block([shade,ochre,0xc8835e,sandstone][j],a,b/2,z,9-j*.66,b,8,0,rand()*.32,0,column);
      if(j===3) {
        block(0x7c9a58,a,b+.13,z,7,.34,7,0,.09,0,column);
        for(let k=0;k<3;k++)tree(a+rand()*2,b+.22,z+rand()*3,1.9+rand()*3.2);
      }
    }
    block(0x99615a,x*2,0,z,16,26+rand()*39,17,0,rand(),0,column);
  }
  backgroundTowers(block,banner,back,rand);
}

export function backgroundTowers(block,banner,back,rand) {
  // Only the cap reaches the skyline. End the shaft at its underside
  // so the two materials never compete for the same upward face.
  function pier(color,x,z,top,width,capWidth,thickness) {
    const shaft=top-thickness;
    block(color,x,shaft/2,z,width,shaft,width);
    block(cream,x,top-thickness/2,z,capWidth,thickness,capWidth);
  }
  for(const side of [-1,1]) for(let i=0;5-i*8>back-12;i++) {
    const x=side*(8.6+rand()*2.9), z=5-i*8;
    const h= (i<5?11:6)+rand()*6;
    pier(ochre,x,z,h,1.42,1.82,.38);
    if(i%3===0) {
      block(sandstone,x,h+.42,z-1.37,1.5,.84,4.3);
      banner(x,h-.5,z+.74,.8,2.8,jade);
    }
  }
  for(let i=0;i<2;i++)for(let j=-8;j<=8;j++) {
    if(j===-3 || j===4) continue;
    const x=i?18:j*5.1, z=i?-37+j*5.1:back-19, top=i?17:19;
    pier(sandstone,x,z,top,1.5,2,.4);
    for(let k=0;k<3;k++) {
      const span=2.25+k*1.08;
      block(ochre,x,top+.25+k*.5,z,i?1.55:span,.5,i?span:1.55);
    }
    block(sandstone,x,top+2,z,i?1.86:5.1,1,i?5.1:1.86);
  }
}

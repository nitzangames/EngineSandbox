import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stagePicker, passageCamera } from './passageView.js';
import { climbingView } from './climbingView.js';
import { smooth } from '../balance.js';

const sandstone=0xd7a577, cream=0xffdfaa, ochre=0xb57454, shade=0x824941;
const pine=0x146457, jade=0x037473, dark=0x163e47, gold=0xffae18, red=0xc44027;

export function ruinsView(scene,grid,course) {
  const {tower,path,parts,rope,beam,runway,bridge,court,crown}=course;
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
      block(pitch?cream:0xb68c68,0,p.frontY+f*(p.backY-p.frontY)+.002,p.front-f*length,
        p.w-.3,.005,pitch?.042:.012,pitch);
    }
  }
  for(const p of parts) {
    if(p===rope || tower.parts.includes(p))continue;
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
      cuts.push({mesh,p,outline,marks:[]});
    } else block(paint,p.x,p.y+p.h/2,p.z,p.w,p.h,p.d);
  }
  // A repeating sun and two chevrons mark the route through the ruins.
  function arrows(front,h) {
    for(const sign of [-1,1]) for(const dz of [0,.37]) {
      block(dark,sign*.18,h+.008,front+dz,.49,.012,.175,0,-sign*.56);
      block(gold,sign*.18,h+.017,front+dz,.44,.01,.105,0,-sign*.56);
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
  for(const s of path.stages) arrows(s.front+1.38,y);
  for(const s of [slot,cliff]){
    const p=s.wall;
    const face=p.x+p.w/2;
    for(const z of [s.front-.12,s.back+.12])block(jade,face+.002,y+1.55,z,.01,3.1,.2);
    for(const h of [.26,2.76])block(cream,face+.006,y+h,p.z,.018,.115,p.d-.04);
    if(s===slot)for(let i=1;i<6;i++)block(ochre,face+.003,y+i*.51,p.z,.01,.015,p.d-.44);
    for(let i=0;i<4;i++) {
      const w=p.d/4;
      block(i===1?ochre:sandstone,p.x,y+3.12+.23,s.front-w*(i+.5),p.w-.04,.46,w-.03);
    }
  }
  for(const dir of [-1,1]) {
    if(dir===1)bake();
    const x=dir*1.44;
    banner(x,y+2.95,slot.front+.023,.83,2.23,red);
    block(jade,dir*.4,y+1.56,slot.front+.013,.15,3.12,.026);
    block(gold,dir*.4,y+1.56,slot.front+.03,.043,3.12,.012);
    block(shade,dir*2.39,y+1.54,slot.front+.013,.34,3.09,.03);
    if(dir===1)bake(cuts.find(c=>c.p===slot.other).marks);
    for(const s of [tunnel,low]) {
      if(dir===1)bake();
      const h=s.other.y-y;
      block(dark,dir*1.12,y+h*.5,s.front+.01,.59,h,.024);
      block(gold,dir*.84,y+h*.5,s.front+.03,.08,h,.025);
      block(cream,dir*1.12,y+h*.5,s.front+.035,.2,.2,.02,0,0,Math.PI/4);
      if(dir===1)bake(cuts.find(c=>c.p===s.near).marks);
    }
  }
  for(const p of [runway,bridge]){
    const h=p.backY;
    arrows(p.back+2.6,h);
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
  arrows(front+2.07,wall.y);
  // Beacon beyond the far parapet, visible from both dismounts.
  const summit=crown.y;
  for(const s of [-1,1]) {
    block(ochre,1.84*s,(summit+3.34)/2,court.back-1.1,.76,summit+3.34,.83);
    block(cream,1.84*s,summit+3.19,court.back-1.1,1,.3,1.05);
    banner(1.84*s,summit+3,court.back-.66,.58,2.1,red);
  }
  block(cream,0,summit+3.58,court.back-1.1,4.96,.48,1.1);
  const sun=solid(new THREE.TorusGeometry(.64,.09,6,24),stone(gold));
  sun.position.set(0,summit+1.99,court.back-1.1);
  const gem=solid(new THREE.OctahedronGeometry(.38),stone(gold));
  gem.position.copy(sun.position);
  coast(block,column,spire,banner);
  bake();

  const panels=passageCamera(path,parts,cuts);
  return {
    cameraParts:panels.cameraParts,
    angle(w) {
      const crossing=smooth(0,5,runway.back+7-w.z)*(1-smooth(0,5,bridge.front-w.z));
      return panels.angle(w)+.84*crossing+.36*smooth(1.1,4.5,w.z-slot.front);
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
      gem.material.emissive.setHex(course.finished?0xff9411:0x754006);
    }
  };
}

// All scenery outside the playable ledges. Keep the near side open
// for the camera and give the far skyline a broken aqueduct silhouette.
function coast(block,column,spire,banner) {
  block(0x299fa6,0,-.07,-32,400,.14,400);
  let seed=431;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function tree(x,y,z,h) {
    block(shade,x,y+h*.15,z,.18,h*.3,.18);
    block(pine,x,y+h*.57,z,h*.28,h*.88,h*.28,0,0,.055,spire);
  }
  for(let i=0;i<380;i++)block(0x77d6ca,(rand()-.5)*82,.014,rand()*128-104,rand()*2+.3,.014,.055+rand()*.11);
  for(const side of [-1,1]) for(let i=-4;i<24;i++) {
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
  for(const side of [-1,1]) for(let i=0;i<12;i++) {
    const x=side*(8.6+rand()*2.9), z=5-i*8;
    const h= (i<5?11:6)+rand()*6;
    block(ochre,x,h/2,z,1.42,h,1.42);
    block(cream,x,h-.19,z,1.82,.38,1.82);
    if(i%3===0) {
      block(sandstone,x,h+.42,z-1.37,1.5,.84,4.3);
      banner(x,h-.5,z+.74,.8,2.8,jade);
    }
  }
  for(let i=0;i<2;i++)for(let j=-8;j<=8;j++) {
    if(j===-3 || j===4) continue;
    const x=i?18:j*5.1, z=i?-37+j*5.1:-101, top=i?17:19;
    block(sandstone,x,top/2,z,1.5,top,1.5);
    block(cream,x,top-.2,z,2,.4,2);
    for(let k=0;k<3;k++) {
      const span=2.25+k*1.08;
      block(ochre,x,top+.25+k*.5,z,i?1.55:span,.5,i?span:1.55);
    }
    block(sandstone,x,top+2,z,i?1.86:5.1,1,i?5.1:1.86);
  }
}

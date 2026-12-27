import * as THREE from 'three';
import { smooth } from '../balance.js';
import { LOWER, HANG, LEDGE_JUMP } from './traversal.js';
import { BREAK_TIME } from './ruinsCrossing.js';
import { VAULT_END } from './walkerData.js';

const stone=0xd7a577, sand=0xe6bc89, cream=0xffdfaa, clay=0xb57454, shadow=0x824941;
const dark=0x163e47, teal=0x037473, gold=0xffae18, red=0xc44027, mint=0x4cebd0;

// Each pair of adjacent samples is one collision chord. Join its
// neighbours at the exact radial offsets to keep the skyline continuous.
function curvedWall(scene,bend) {
  const positions=[],colors=[],paint=new THREE.Color(),y=bend.y;
  function point(frame,d,h) {
    positions.push(frame.x+d*Math.sin(frame.yaw),y+h,frame.z+d*Math.cos(frame.yaw));
    colors.push(paint.r,paint.g,paint.b);
  }
  function strip(a,b,d,h,end,top,color) {
    paint.setHex(color);
    point(a,d,h);point(b,d,h);point(a,end,top);
    point(b,d,h);point(b,end,top);point(a,end,top);
  }
  for(let i=1;i<bend.sections.length;i++){
    const a=bend.sections[i-1],b=bend.sections[i];
    strip(a,b,-1.05,-y,-1.05,3.8,shadow);
    strip(a,b,-1.05,3.8,-.25,3.8,cream);
    strip(a,b,-.25,0,-.25,.21,shadow);
    strip(a,b,-.25,.21,-.25,.30,cream);
    strip(a,b,-.25,.30,-.25,2.86,clay);
    strip(a,b,-.25,2.86,-.25,3.06,teal);
    strip(a,b,-.25,3.06,-.25,3.68,stone);
    strip(a,b,-.25,3.68,-.25,3.8,cream);
    strip(a,b,-.25,0,.18,0,sand);
    strip(a,b,.18,0,.28,0,gold);
    strip(a,b,.28,0,.28,-.2,teal);
    strip(a,b,.28,-.2,.28,-.4,stone);
    strip(a,b,.28,-.4,.28,-y,shadow);
  }
  for(const f of [bend.sections[0],bend.sections.at(-1)]) {
    const back={x:f.x-.8*Math.sin(f.yaw),z:f.z-.8*Math.cos(f.yaw),yaw:f.yaw};
    strip(back,f,-.25,-y,-.25,3.8,stone);
  }
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  shape.computeVertexNormals();
  const mesh=new THREE.Mesh(shape,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide}));
  mesh.castShadow=mesh.receiveShadow=true;
  scene.add(mesh);
}

export function crossingView(scene,c,block,solid,cube) {
  const {inlet,bend,balcony,lip,basin,dock,ferry,fork,slabs,court}=c;
  const y=inlet.frontY;
  curvedWall(scene,bend);
  function arrow(x,h,z,yaw,color) {
    for(const dir of [-1,1]) {
      const dx=dir*.21;
      const a=x+dx*Math.cos(yaw), b=z-dx*Math.sin(yaw);
      block(dark,a,h+.012,b,.63,.015,.21,0,yaw-dir*.59);
      block(color,a,h+.024,b,.58,.014,.125,0,yaw-dir*.59);
    }
  }
  function stripe(p,z,color) {
    block(dark,p.x,p.frontY+.01,z,p.w,.015,.44);
    block(color,p.x,p.frontY+.021,z,p.w,.012,.26);
  }
  function lipBand(p) {
    block(dark,p.x,p.frontY-.17,p.back-.006,p.w,.34,.018);
    block(gold,p.x,p.frontY-.07,p.back-.019,p.w,.14,.016);
    for(const dir of [-1,1])block(cream,p.x+dir*(p.w/2-.18),p.frontY-.19,p.back-.022,.13,.13,.016,0,0,Math.PI/4);
  }
  arrow(0,y,inlet.back+1.7,0,gold);
  for(const i of [1,8,15,16,23,30]) {
    const f=bend.sections[i];
    const a=f.yaw, n=Math.sin(a), q=Math.cos(a);
    for(const side of [-1,1]) {
      block(gold,f.x-.232*n,y+1.78+side*.091,f.z-.232*q,.37,.072,.024,0,a,-side*.6);
    }
  }
  arrow(balcony.x,y,balcony.back+1.76,0,gold);
  stripe(balcony,balcony.back+.48,gold);
  lipBand(balcony); lipBand(lip);
  for(const dir of [-1,1]) {
    // In the reverse view the neighbouring gold lip is on screen right.
    block(gold,lip.x,lip.frontY+.56+dir*.11,lip.back-.022,.46,.09,.032,0,0,dir*.58);
  }
  arrow(basin.x,basin.frontY,basin.front-2.2,0,gold);
  arrow(0,basin.frontY,basin.back+1.5,0,gold);
  block(teal,0,y-.23,dock.front+.015,dock.w,.46,.04);
  block(gold,0,y-.07,dock.front+.045,dock.w,.125,.03);
  stripe(dock,dock.back+.44,gold);
  stripe(fork,fork.front-.44,gold);
  arrow(0,y,dock.back+1.65,0,gold);

  // Teal chevrons trace the entire long way around, visible from the fork.
  for(const x of [.1,-1.25,-2.7,-4.1])arrow(x,y,-120.45,Math.PI/2,mint);
  for(const z of [-120.45,-123,-127,-131,-135,-137.35])arrow(-6,y,z,0,mint);
  for(const x of [-6,-4.4,-2.9,-1.4])arrow(x,y,-139.5,-Math.PI/2,mint);
  for(const z of [-121.65,-122.3])arrow(0,y,z,0,red);
  stripe(fork,fork.back+.17,red);
  arrow(0,y,court.front-3.6,0,gold);
  for(const side of [-1,1]){
    block(shadow,side*4.8,c.pivotY/2,c.pivotZ,.58,c.pivotY,.74);
    block(cream,side*4.8,c.pivotY-.37,c.pivotZ,.67,.5,.81);
  }
  block(dark,0,c.pivotY+.18,c.pivotZ,10.5,.36,4.45);
  // All articulated pieces are created once. The clock, contact and
  // drop distances belong to the fixed step.
  function box(x,h,z,w,b,d,color) {
    const mesh=solid(cube,new THREE.MeshStandardMaterial({color}));
    mesh.position.set(x,h,z);
    mesh.scale.set(w,b,d);
    return mesh;
  }
  const boat=new THREE.Group();
  scene.add(boat);
  const plate=box(ferry.x,y,0,ferry.w,.072,1,gold);
  const depth=ferry.front-ferry.back;
  // Each rail spans the full gold band, with no overlapping corner caps.
  const sideRim=.12,endRim=.2,band=.13,innerW=ferry.w-2*sideRim,innerD=depth-2*endRim;
  boat.add(box(0,-(.42+band)/2,0,ferry.w,.42-band,depth,dark));
  boat.add(box(0,-band/2,0,innerW,band,innerD,stone));
  for(let i=-3;i<=3;i++)boat.add(box(0,.005,i*.45,innerW,.01,.025,shadow));
  boat.add(box(0,.014,0,.86,.012,.86,teal));
  const diamond=box(0,.025,0,.41,.012,.41,cream);
  diamond.rotation.y=Math.PI/4;
  boat.add(diamond);
  const cords=[],lamps=[];
  for(const side of [-1,1]) {
    boat.add(box(0,-band/2,side*(depth-endRim)/2,ferry.w,band,endRim,gold));
    boat.add(box(side*(ferry.w-sideRim)/2,-band/2,0,sideRim,band,innerD,gold));
    for(const end of [-1,1]) {
      // Recess the sockets to leave a continuous handhold on both axes.
      const x=side*(ferry.w/2-.20),z=end*(depth/2-.20);
      boat.add(box(x,.016,z,.13,.04,.13,gold));
      cords.push({mesh:box(x,0,0,.058,c.arm,.058,dark),z});
      const at=end>0?dock.back:fork.front;
      const lamp=box(side*1.97,y+.35,at+end*.2,.31,.25,.31,red);
      box(side*1.97,y+.12,at+end*.2,.38,.32,.38,dark);
      lamps.push({lamp,end});
    }
  }
  const tiles=slabs.map((p,i)=>{
    const tile=new THREE.Group();
    scene.add(tile);
    tile.position.set(p.x,y,(p.front+p.back)/2);
    const length=p.front-p.back;
    const body=box(0,-.26,0,p.w,.52,length-.012,clay);
    tile.add(body);
    const chips=[], cracks=[];
    for(const dir of [-1,1]){
      tile.add(box(dir*(p.w/2-.094),.007,0,.18,.014,length,red));
      const seam=box(dir*.49,.011,.4,.98,.016,.047,shadow);
      const outer=box(dir*1.094,.014,.36,.42,.016,.045,shadow);
      seam.rotation.y=dir*.37;
      outer.rotation.y=-dir*.63;
      cracks.push(seam,outer);
      tile.add(seam,outer);
      // Small pieces of the trim break free before the support goes.
      for(let j=0;j<3;j++){
        const chip=box(0,0,j-1,.16,.18,.53,j===1?stone:clay);
        chips.push({chip,dir,j});
        tile.add(chip);
      }
    }
    if(i===1){
      tile.add(box(0,.024,-.13,p.w,.018,.4,dark));
      tile.add(box(0,.042,-.13,p.w,.018,.22,gold));
    }
    return {body,tile,chips,cracks};
  });

  return (alpha,deck)=>{
    const z=(deck.front+deck.back)/2,h=deck.frontY;
    boat.position.set(ferry.x,h,z);
    // The gold tread spans only the short gap, from the dock edge
    // down to the interpolated rim. It stows under the dock at rest.
    plate.visible=!!c.open;
    if(c.open){
      const edge=c.open===1?dock.back:fork.front;
      const rim=z+c.open*c.halfDeck;
      const span=Math.abs(edge-rim);
      plate.visible=span>.002;
      plate.position.set(ferry.x,(y+h)/2-.025,(edge+rim)/2);
      plate.rotation.x=-c.open*Math.atan2(y-h,span);
      plate.scale.z=Math.hypot(span,y-h);
    }
    for(const {mesh,z:off} of cords) {
      mesh.position.y=(h+c.pivotY)/2;
      mesh.position.z=(z+c.pivotZ)/2+off;
      mesh.rotation.x=Math.atan2(c.pivotZ-z,c.pivotY-h);
    }
    for(const {lamp,end} of lamps){
      const open=c.open===end;
      lamp.material.color.setHex(open?mint:red);
      lamp.material.emissive.setHex(open?0x0ab383:0x5c0d08);
    }
    for(let i=0;i<tiles.length;i++){
      const {tile,body,cracks,chips}=tiles[i];
      tile.position.y=y-THREE.MathUtils.lerp(c.previousDrop[i],c.drop[i],alpha);
      const t=c.age[i]/BREAK_TIME;
      body.material.color.setHex(t>0?red:clay);
      body.material.emissive.setHex(0x982805);
      body.material.emissiveIntensity=t>0 && t<1 ? .3+.7*t : 0;
      for(const crack of cracks){
        crack.scale.z=.047+.105*smooth(0,1,t);
        crack.material.color.setHex(t>0?dark:shadow);
      }
      for(const {chip,dir,j} of chips){
        const age=Math.max(0,c.age[i]-.12-.19*j-.04*dir);
        chip.visible=age<1.08;
        chip.position.x=dir*(slabs[i].w/2+.015+age*(1+.31*j));
        chip.position.y=-.12+.35*age-4.905*age*age;
        chip.rotation.z=-dir*age*(4+j);
      }
    }
  };
}

export function crossingAngle(c,w) {
  const u=-w.z;
  const {bend,balcony,dock}=c;
  if(w.z>bend.front+4 || w.z<c.fork.front-1)return 0;
  if(w.z>bend.back-2) {
    const turn=w.passage ? smooth(2,4.8,w.passageTravel)*(1-smooth(6,8.7,w.passageTravel)) : 0;
    return (1.1-.62*turn)*smooth(-4,0,bend.front-w.z)*(1-smooth(-1,2,bend.back-w.z));
  }
  if(u<101) {
    const hang=w.action===HANG || w.action===LEDGE_JUMP || w.action===LOWER;
    if(hang)return Math.PI-.15;
    if(w.z<balcony.back)return 1.84*(1-smooth(1,7,balcony.back-w.z));
    return 1.15*smooth(-4,-.7,balcony.back-w.z);
  }
  const dockView=.68*smooth(102,106,u)*(1-smooth(107,111,u));
  if(w.z>dock.back+1)return dockView;
  // Look along the slot while hanging between two tall faces. A
  // rear boom here would hit the dock and push through the climber.
  const endGrip=Math.abs(w.vaultEndZ-w.vaultHandZ)>.5;
  const grip=w.action===HANG || w.action===LOWER ? 1 :
    w.vaultTime<VAULT_END ? 1-smooth(.38,.75,w.vaultTime) : 0;
  return THREE.MathUtils.lerp(dockView,Math.PI/2,endGrip?grip:0);
}

export function crossingPitch(w) {
  const u=-w.z;
  if(u<88 || u>146)return 0;
  if(u<97)return w.action===HANG || w.action===LEDGE_JUMP || w.action===LOWER ? -.10 :
    .31*smooth(88,90,u)*(1-smooth(91.8,93,u));
  return .33*smooth(100,105,u)*(1-smooth(141,146,u));
}

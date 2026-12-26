import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { level,towerX,stairWidth,parked } from './block.js';
import { go,roads,signals } from './traffic.js';
import { forwardGait } from './gait.js';
import { createWalker } from './controller.js';
import { RADIUS } from './course.js';
import { JUMP_FLIGHT, JUMP_LOAD } from './jump.js';
import { applyGrid } from './floor.js';
import { createPedestrianStyle } from './pedestrianStyle.js';

function paintStreets(scene,traffic,marks,hatch){
  const tile=document.createElement('canvas');
  tile.width=tile.height=2048;
  const g=tile.getContext('2d');
  g.translate(1024,1024);g.scale(16,16);
  g.lineJoin='round';
  function stroke(points,width,color){
    g.beginPath();
    for(const a of points)g.lineTo(a.x,a.z);
    g.closePath();g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  for(const road of roads){
    stroke(road,8,'#43556a');stroke(road,7.7,'#e9eef4');stroke(road,7.35,'#394e61');
    g.setLineDash([1.5,1.5]);stroke(road,.12,'#ffd46b');g.setLineDash([]);
    for(let j=8;j<road.length;j+=16){
      const a=road[j],b=road[(j+1)%road.length];
      g.save();g.translate(a.x,a.z);g.rotate(Math.atan2(b.z-a.z,b.x-a.x));
      g.beginPath();g.moveTo(-.53,-.45);g.lineTo(.14,0);g.lineTo(-.53,.45);
      g.strokeStyle='#edf6ff';g.lineWidth=.16;g.stroke();g.restore();
    }
  }
  for(const x of [-12,-1,15]){
    g.fillStyle='#d7e3eb';
    for(let j=-3;j<=3;j++)g.fillRect(x-1,7+j-.27,2,.54);
  }
  const lights=[];
  for(const s of signals){
    g.save();g.translate(s.x,s.z);
    if(!s.horizontal)g.rotate(Math.PI/2);
    if(s.dir<0)g.rotate(Math.PI);
    g.fillStyle='#394e61';g.fillRect(-3.65,-3.65,7.3,7.3);
    g.fillStyle='#fff';g.fillRect(-4.35,-3.5,.19,7);
    g.restore();
    if(!traffic)continue;
    const mat=new T.MeshBasicMaterial({toneMapped:false});
    const line=new T.Mesh(new T.PlaneGeometry(6.8,.3),mat);
    line.rotation.set(-Math.PI/2,0,s.horizontal?Math.PI/2:0);
    line.position.set(s.x-(s.horizontal?4.58*s.dir:0),.014,s.z-(s.horizontal?0:4.58*s.dir));
    scene.add(line);lights.push(mat);
  }
  g.lineWidth=.1;g.strokeStyle='#ffffff';
  if(traffic)g.strokeRect(parked.x-2.55,parked.z-1.22,5.1,2.44);
  if(hatch){
    const {x,z,w,d}=hatch;
    g.strokeStyle='#ffb72e';g.lineWidth=.14;
    // Mark the takeoff area where both shoulders clear the rim.
    g.strokeRect(x-w/2+RADIUS,z-d/2+RADIUS,w-2*RADIUS,d-2*RADIUS);
    for(const offset of [-.5,0]){
      g.beginPath();g.moveTo(x-.55,z+offset);g.lineTo(x,z+offset-.38);
      g.lineTo(x+.55,z+offset);g.stroke();
    }
  }
  const map=new T.CanvasTexture(tile);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  if(marks)marks.push({map,x:0,z:0,w:128,d:128});
  else {
    const mesh=new T.Mesh(new T.PlaneGeometry(128,128),new T.MeshStandardMaterial({map,alphaTest:.5,roughness:1}));
    mesh.rotation.x=-Math.PI/2;mesh.position.y=.007;mesh.receiveShadow=true;
    scene.add(mesh);
  }
  return ()=>{
    if(traffic)for(let j=0;j<lights.length;j++)lights[j].color.setHex(go(traffic.tick,signals[j].horizontal)?0x5cffb9:0xff4934);
  };
}

// The broad face reads from the street. Carry the same stripe around both
// returns and onto the takeoff lanes for a runner looking along the wall.
function markWallRun(scene,face) {
  const ink='#102944', paint='#13c7bb', gold='#ffcb47';
  function panel(width,height,draw){
    const c=document.createElement('canvas');
    c.width=1024;c.height=320;
    const g=c.getContext('2d');
    g.fillStyle=ink;g.fillRect(0,0,c.width,c.height);
    g.fillStyle=paint;g.fillRect(0,0,1024,22);g.fillRect(0,298,1024,22);
    draw(g);
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map,toneMapped:false}));
  }
  function arrow(g,x){
    g.beginPath();g.moveTo(x,74);g.lineTo(x+66,160);g.lineTo(x,246);
    g.strokeStyle=gold;g.lineWidth=42;g.stroke();
  }
  function label(g){
    g.font='italic 900 106px Arial';g.textAlign='center';
    g.fillStyle='white';g.fillText('WALL RUN',512,198,556);
  }
  const band=panel(face.w,1.34,g=>{
    label(g);
    for(let i=0;i<2;i++){
      arrow(g,842);arrow(g,922);
      g.translate(1024,0);g.scale(-1,1);
    }
  });
  const front=face.z+face.d/2;
  band.position.set(face.x,face.y+1.29,front+.006);
  scene.add(band);
  const end=panel(1.34,face.d,g=>{
    label(g);
    g.fillStyle=gold;
    g.fillRect(0,0,100,320);g.fillRect(924,0,100,320);
  });
  const lane=panel(2.12,.78,g=>{
    for(let x=145;x<920;x+=219)arrow(g,x);
  });
  for(const side of [-1,1]){
    const wrap=end.clone();
    wrap.position.set(face.x+side*(face.w/2+.006),band.position.y,face.z);
    wrap.rotation.set(0,side*Math.PI/2,Math.PI/2);
    const strip=lane.clone();
    strip.position.set(face.x+side*(stairWidth/2+1.25),face.y+.012,front+.55);
    strip.rotation.set(-Math.PI/2,0,side>0?Math.PI:0);
    scene.add(wrap,strip);
  }
}

// One printed bed per pad. The upper face of the frame is recessed
// below it, so the rings and chevrons never share a depth with the box.
function trampoline(scene,p) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const g=canvas.getContext('2d');
  const accent=p.rise>=3*level?'#32e7ed':'#ffbb37';
  g.fillStyle='#102644'; g.fillRect(0,0,512,512);
  g.translate(256,256);
  for (let i=0;i<4;i++) {
    g.rotate(Math.PI/2);
    g.fillStyle=accent;
    g.fillRect(-248,-248,98,15); g.fillRect(-248,-233,15,83);
    g.fillStyle='#6889a7';
    for(let j=-3;j<=3;j++)g.fillRect(j*26-7,-245,14,10);
  }
  function ring(radius,width,color) {
    g.beginPath();g.arc(0,0,radius,0,2*Math.PI);
    g.lineWidth=width; g.strokeStyle=color;g.stroke();
  }
  ring(216,10,'#4c7094');
  g.setLineDash([12,10]); ring(199,20,'#8baac8'); g.setLineDash([]);
  ring(172,24,accent);ring(146,4,'#e7faff');
  for(const y of [-85,-2]){
    g.beginPath();g.moveTo(-85,y+61);g.lineTo(0,y);g.lineTo(85,y+61);
    g.strokeStyle=y< -10?'#ffffff':accent;g.lineWidth=37;g.stroke();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const bed=new T.Mesh(new T.PlaneGeometry(p.w,p.front-p.back),new T.MeshBasicMaterial({map}));
  bed.rotation.set(-Math.PI/2,0,Math.PI);
  bed.position.set(p.x,p.frontY,(p.front+p.back)/2);
  scene.add(bed);
  const wave=new T.Mesh(new T.RingGeometry(.93,1,64),
    new T.MeshBasicMaterial({color:accent,transparent:true,depthWrite:false,side:T.DoubleSide}));
  wave.rotation.x=-Math.PI/2;
  wave.position.copy(bed.position);
  wave.visible=false;
  scene.add(wave);
  return wave;
}

export function createBlockView(scene,grid,b,traffic,marks){
  const streets=paintStreets(scene,traffic,marks,b.shops[1].hatch);
  const groups=new Map();
  function box(color,x,y,z,w,h,d){
    if(!groups.has(color))groups.set(color,[]);
    groups.get(color).push(new T.BoxGeometry(w,h,d).translate(x,y+h/2,z));
  }
  function solid(p,color){box(color,p.x,p.y,p.z,p.w,p.h,p.d);}
  const white=0xd7e2ec,blue=0x39638a,navy=0x19334f,amber=0xffb534;
  const pads=b.surfaces.pads;
  const waves=pads.map(p=>{
    box(navy,p.x,0,(p.front+p.back)/2,p.w,p.frontY-.005,p.front-p.back);
    return trampoline(scene,p);
  });
  for(const p of b.house.shell)solid(p,white);
  for(const p of b.house.accents)solid(p,blue);
  for(const p of b.house.parapets){
    box(blue,p.x,p.y,p.z,p.w,p.h-.065,p.d);
    box(amber,p.x,p.y+p.h-.065,p.z,p.w,.065,p.d);
  }
  for(const p of b.house.frames)solid(p,navy);
  for(const p of b.house.windows){
    box(blue,p.x,p.y,p.z,p.w,p.h-.10,p.d);
    box(amber,p.x,p.y+p.h-.10,p.z,p.w,.10,p.d);
  }
  for(const p of b.house.slabs)solid(p,0x7b96b2);
  for(const p of b.partition)solid(p,0x92adbd);
  for(const p of b.islands)solid(p,blue);
  for(const p of b.house.floors){
    box(blue,p.x,0,(p.front+p.back)/2,p.w,p.frontY,p.front-p.back);
    box(amber,p.x,p.frontY-.044,p.front+.003,p.w,.044,.006);
  }
  // Wrap each shop in a distinct band. The sign faces the street.
  function sign(x,y,z,w,title,color,flip=false){
    const c=document.createElement('canvas');
    c.width=1024;c.height=144;
    const g=c.getContext('2d');
    g.fillStyle='#162d47';g.fillRect(0,0,1024,144);
    g.fillStyle=color;g.fillRect(0,0,28,144);
    g.font='italic 900 98px Arial';g.textAlign='center';g.fillText(title,516,109,926);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const panel=new T.Mesh(new T.PlaneGeometry(w,w*144/1024),new T.MeshBasicMaterial({map,toneMapped:false}));
    panel.position.set(x,y,z);panel.rotation.y=flip?Math.PI:0;
    scene.add(panel);
  }
  for(const shop of b.shops){
    const main=shop===b.market;
    const front=shop.z+shop.d/2;
    const band=main?0x068e9b:0xe47d31;
    for(const side of [-1,1]){
      box(band,shop.x,shop.h-.13,shop.z+side*shop.d/2,shop.w+.025,.13,.025);
      box(band,shop.x+side*shop.w/2,shop.h-.13,shop.z,.025,.13,shop.d-.025);
    }
    if(main){
      sign(0,3.96,front+.012,6.1,'02   MARKET','#68ede5');
      sign(0,3.96,shop.z-shop.d/2-.012,6.1,'EXIT   /   02','#68ede5',true);
      for(const p of b.cover)box(0x0e677d,p.x,p.h-.13,p.z,p.w+.015,.13,p.d+.015);
    }
  }
  sign(0,3.35,b.partition[0].z+.17,4.1,'STOCKROOM','#ffce5b');
  sign(0,3.35,b.partition[0].z-.17,4.1,'MARKET','#68ede5',true);
  const face=b.house.facade, wallZ=face.z+face.d/2;
  if (b.house.faces.some(p => p.runWall === face)) markWallRun(scene,face);
  // Show exposed grips and takeoff edges on the same boxes used by play.
  for(const p of b.house.slabs){
    const side=Math.sign(p.x-towerX);
    if(!side)continue;
    const lip=p.x-side*p.w/2, top=p.y+p.h;
    box(amber,lip,top-.07,p.z,.024,.07,p.d);
    if(top===level)box(amber,lip+side*.08,top,wallZ+1.03,.16,.009,1.92);
  }
  for(const s of [-1,1]){
    box(navy,towerX+s*stairWidth/2,0,-3.84,.1,level,.04);
  }
  for(const [color,geos] of groups){
    const mat=new T.MeshStandardMaterial({color,roughness:1});
    const mesh=new T.Mesh(mergeGeometries(geos),color===amber?mat:applyGrid(mat,grid));
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
    for(const g of geos)g.dispose();
  }
  return (w)=>{
    streets();
    // Derive the pulse from actual time since toe-off, including slow motion.
    const t=(w.jumpTime-JUMP_LOAD)*w.airDuration/(JUMP_FLIGHT*.44);
    for(let i=0;i<waves.length;i++){
      const wave=waves[i];
      wave.visible=w.launchPad===i+1 && t>=0 && t<1;
      if(!wave.visible)continue;
      wave.position.y=pads[i].frontY+.02+t*1.15;
      wave.scale.setScalar(pads[i].w*(.30+t*.42));
      wave.material.opacity=(1-t)**2;
    }
  };
}

export function pedestrianView(scene,p,actors){
  const palette=[0x49b398,0xf4c669,0x539cca,0xbe81cc,0xd35a5a,0x7a9ae0,0x97b565,0xd58f63];
  const poses=actors.map((a,i)=>{
    const body=a.model.getObjectByName('studio-runner');
    const geo=body.geometry=body.geometry.clone(),c=geo.attributes.color;
    const tint=new T.Color(palette[i]);
    const head=body.skeleton.bones.indexOf(a.model.getObjectByName('head'));
    for(let k=0;k<c.count;k++){
      const r=c.getX(k),g=c.getY(k);
      if(r>g*2)c.setXYZ(k,.047,.084,.13);
      else if(r>.57 && geo.attributes.skinIndex.getX(k)!==head)
        c.setXYZ(k,tint.r,tint.g,tint.b);
    }
    scene.add(a.model);
    const w=createWalker(0);
    w.idleOffset=i*2.37;
    return w;
  });
  const styles=actors.map((a,i)=>createPedestrianStyle(a.model,i));
  const lerp=T.MathUtils.lerp;
  return (a,dt,eye)=>{
    for(let i=0;i<actors.length;i++){
      if(eye){
        const near=(p.x[i]-eye.x)**2+(p.z[i]-eye.z)**2+eye.y**2 < 260**2;
        actors[i].model.visible=near;
        if(!near)continue;
      }
      const w=poses[i];
      w.x=lerp(p.px[i],p.x[i],a);w.z=lerp(p.pz[i],p.z[i],a);
      w.speed=lerp(p.oldSpeed[i],p.speed[i],a);
      w.yaw=lerp(p.oldYaw[i],p.yaw[i],a);w.phase=lerp(p.oldPhase[i],p.phase[i],a);
      w.vx=w.speed*Math.sin(w.yaw);w.vz=w.speed*Math.cos(w.yaw);
      w.weight=T.MathUtils.smoothstep(w.speed,0,1.1);
      w.lookYaw=lerp(p.oldGaze[i],p.gaze[i],a);
      w.curveLean=lerp(p.oldBank[i],p.bank[i],a);
      forwardGait(w,w.speed);
      actors[i].pose(w,dt,p.b.surfaces);
      styles[i].apply(w,dt);
    }
  };
}

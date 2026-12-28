import * as T from 'three';
import { flatGround } from './ground.js';
import { applyGrid } from './floor.js';
import { weapons, SHOTGUN, LAUNCHER, slideTravel, pumpTravel, labDeck, labParts, labX } from './equipment.js';
import { finish, ink, trim, ceramic, mint, gold, mesh, box, ring, batch, addRangeRail, buildWeapon, portrait, glow } from './rangeModels.js';
import { createRangeEffects } from './rangeEffects.js';

function paint(w,h,draw) {
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  const g=c.getContext('2d'); draw(g);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=8;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
}
function graphic(parent,mat,x,y,z,w,h,floor=false) {
  const o=mesh(parent,new T.PlaneGeometry(w,h),mat,x,y,z);
  if(floor) o.rotation.x=-Math.PI/2;
  return o;
}
function buildLab(root,grid) {
  const g=new T.Group(), wall=labDeck, deck=finish(0x9ebcdb,0,.86);
  applyGrid(deck,grid);
  const depth=wall.front-wall.back;
  const top=box(g,deck,labX,wall.frontY/2,wall.front-depth/2,wall.w,wall.frontY,depth,.022);
  const z=wall.front;
  box(g,ink,labX,.88,z+.005,wall.w-.08,1.72,.016);
  box(g,gold,labX,1.783,z+.018,wall.w-.06,.082,.019);
  const paintWall=paint(1520,340,c=>{
    c.fillStyle='#153569'; c.fillRect(0,0,1520,340);
    c.fillStyle='#264d86';
    for(let j=0;j<1520;j+=95) c.fillRect(j,0,2,340);
    c.fillStyle='#e7f4ff';c.font='italic 900 170px Arial';c.fillText('02',64,212);
    c.font='bold 41px Arial';c.fillText('UPPER DECK',76,274);
    c.strokeStyle='#fff';c.lineWidth=22;
    for(const i of [700,820,1280]) for(const j of [130,210]) {
      c.beginPath();c.moveTo(i-48,j+30);c.lineTo(i,j-14);c.lineTo(i+48,j+30);c.stroke();
    }
    c.fillStyle='#ffbf32';
    for(const x of [0,1490]) for(let y=0;y<340;y+=48) c.fillRect(x,y,30,27);
  });
  graphic(root,paintWall,labX,.88,z+.018,wall.w-.08,1.69);
  const sign=paint(196,768,c=>{
    c.fillStyle='#132746';c.fillRect(0,0,196,768);
    c.translate(98,706); c.rotate(-Math.PI/2);
    c.fillStyle='#e6f6ff';c.font='italic 900 130px Arial';c.fillText('RANGE',0,42);
    c.fillStyle='#ffc331'; for(let i=0;i<3;i++) c.fillRect(488+i*40,-56,23,98);
  });
  for(const p of labParts) {
    if(p.kind==='rail') {
      addRangeRail(g,p);
      continue;
    }
    box(g,trim,p.x,p.y+p.h/2,p.z,p.w,p.h,p.d,.022);
    if(p.h>3){
      graphic(root,sign,p.x,p.h-2.04,p.z+p.d/2+.006,.85,3.38);
      for(const y of [.1,.32]) box(g,y<.3?ceramic:gold,p.x,p.h-y,p.z,p.w+.012,.081,p.d+.012);
    }
  }
  const arrows=paint(256,256,c=>{
    c.strokeStyle='#fdfefe'; c.lineWidth=26;
    for(const y of [50,140]) {c.beginPath();c.moveTo(36,y+61);c.lineTo(128,y);c.lineTo(220,y+61);c.stroke();}
  });
  for(const z of [-1.72,-7.93,-11.2]) graphic(root,arrows,labX,z<-10?1.86:.012,z,.85,.85,true);
  for(const s of [-1,1]) {
    for (const level of [0,1]){
      const y=level ? top.position.y*2 : 0, length=level ? depth-.14 : 14.8;
      for(const offset of [0,.13]) box(g,offset?ceramic:trim,labX+s*(3.43+offset),y+.004,level ? wall.front-depth/2 : -2.1,
        offset ? .048 : .12,.006,length);
    }
    for(let i=0;i<13;i++) box(g,trim,labX+s*3.27,.007,3-i,.21,.008,.035);
    box(g,gold,labX+s*(wall.w/2-.24),wall.frontY+.006,wall.front-depth/2,.17,.01,depth-.1);
  }
  root.add(batch(g));
}

function rack(root,items) {
  const stands=new T.Group();
  const models=items.map((item,i)=>{
    const c=new T.Box3().setFromObject(item).getCenter(new T.Vector3());
    const model=item.clone(),pivot=new T.Group();
    model.position.copy(c).negate();
    pivot.add(model);
    const x=[-1.06,-2.38,1.13,2.46,-1.41][i];
    const z=[2.04,.99,.56,1.03,-.21][i];
    pivot.position.set(labX+x,.7,z);
    pivot.scale.setScalar([1.92,1.05,.97,.94,1.36][i]);
    const color=glow(weapons[i].color);
    const radius=i===0?.39:.53;
    mesh(stands,new T.CylinderGeometry(radius,radius+.03,.026,44),ink,x,.015,z);
    const stripe=ring(stands,color,radius-.018,.013);
    stripe.position.set(x,.034,z);stripe.rotation.x=Math.PI/2;
    root.add(pivot);
    return pivot;
  });
  const base=batch(stands);
  base.position.x=labX;
  root.add(base);
  const heights=[.63,.88,.75,.85,1.14];
  function update(t,visible) {
    base.visible=visible;
    for(let i=0;i<models.length;i++) {
      const m=models[i];
      m.visible=visible;
      if(!visible) continue;
      m.position.y=heights[i]+.044*Math.sin(t*2.4+i);
      m.rotation.set(0,Math.sign(m.position.x-labX)*(1.3+.19*Math.sin(t*1.6+i)),.085,'YXZ');
    }
  }
  return {base,update};
}

function targetArt() {
  return paint(384,384,c=>{
    c.translate(192,192);
    for(const [i,r] of [191,178,163,136,102,68,38,13].entries()) {
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);
      c.fillStyle=['#13233c','#eaf5fb','#25446a','#eff8f9','#25446a','#fff5e6','#ff562c','#ffcf41'][i];
      c.fill();
    }
    c.fillStyle='#12294a';
    for(let i=0;i<4;i++){ c.fillRect(-3,50,6,120); c.rotate(Math.PI/2); }
  });
}
function target(root,art) {
  const base=new T.Group(), body=new T.Group();
  root.add(base); base.add(body);
  const plate=mesh(body,new T.CylinderGeometry(.51,.51,.083,48),ink);
  plate.rotation.x=Math.PI/2;
  graphic(body,art,0,0,.046,1.02,1.02);
  const rim=ring(body,gold,.53,.029);
  const ping=ring(base,mint,.54,.019,.052);
  return {base,body,rim,ping};
}

export function createRangeView(scene,grid,k,surfaces,makeWeapon=buildWeapon) {
  const root=new T.Group();
  scene.add(root);
  if(k.lab) buildLab(root,grid);
  const items=weapons.map(r=>makeWeapon(r.id));
  const icons=items.map(portrait);
  const stands=k.lab ? rack(root,items) : null;
  const art=k.targets.length && targetArt();
  const nodes=k.targets.map(()=>target(root,art));
  const view=createItemView(root,items,k,surfaces);
  function update(alpha,x,z,camera) {
    const dx=camera.x-x, dz=camera.z-z, boom=Math.max(.001,Math.hypot(dx,dz));
    stands?.update(k.time,!k.inventory);
    for(let i=0;i<nodes.length;i++) {
      const {base,body,rim,ping}=nodes[i], r=k.targets[i];
      const age=k.age[i],rx=k.oldX[i]+(k.x[i]-k.oldX[i])*alpha;
      base.position.set(rx,r.y,r.z);
      base.rotation.y=Math.atan2(x-rx,z-r.z);
      rim.material=k.lit[i] ? mint : gold;
      ping.visible=age<.26;
      if(ping.visible)ping.scale.setScalar(1+age*1.88);
      body.rotation.x=-.48*Math.sin(Math.min(1,age/.21)*Math.PI);
      const along=((rx-x)*dx+(r.z-z)*dz)/boom;
      const offset=Math.abs((rx-x)*dz-(r.z-z)*dx)/boom;
      const clearance=T.MathUtils.smoothstep(Math.hypot(offset,along-T.MathUtils.clamp(along,0,boom)),.56,1.12);
      // A dash can carry the camera past a plate. Ease the back of the
      // disc out of view as it passes behind the runner's shoulder.
      const front=k.cover ? 1-T.MathUtils.smoothstep(along,0,.85) : 1;
      base.scale.setScalar(front*clearance*(k.target===i ? 1.045 : 1));
      base.visible=base.scale.x>.001;
    }
  }
  return {root,update,pose:view.pose,icons,items};
}

export function createItemView(root,items,k,surfaces=flatGround) {
  root.add(...items);
  // Use the same meshes on the gun and in the free hand. The pistol
  // magazine is inside its grip and the pump reloads a single shell.
  const actions=items.map(item=>item.getObjectByName('Action'));
  const ammo=items.map(item=>item.getObjectByName('Ammo'));
  const refills=ammo.map((part,i)=>{
    const refill=new T.Group();
    if(part){
      const copy=part.clone();
      new T.Box3().setFromObject(copy,true).getCenter(copy.position).negate();
      refill.add(copy);
    } else if(i+1===SHOTGUN){
      mesh(refill,new T.CylinderGeometry(.012,.012,.066,16),finish(0x8b2620),0,0,0);
      mesh(refill,new T.CylinderGeometry(.013,.013,.016,16),finish(0xa28551,.52),0,-.029,0);
    } else {
      box(refill,finish(0x373b40,.52),0,0,0,.028,.107,.04,.004);
      box(refill,finish(0x181a1e),0,-.053,0,.035,.01,.046,.002);
    }
    root.add(refill);
    return refill;
  });
  const effects=createRangeEffects(root,k,surfaces,refills[LAUNCHER-1]);
  const seat=new T.Vector3();
  function pose(grip,a,visible=true) {
    for(let i=0;i<items.length;i++) {
      const item=items[i];
      const refill=refills[i];
      item.visible=visible && a.item===i+1;
      refill.visible=item.visible && grip.tokenSize>.01;
      if(!item.visible)continue;
      item.position.copy(grip.position);
      item.quaternion.copy(grip.rotation);
      item.scale.setScalar(grip.scale);
      if(a.item===LAUNCHER){
        // Mirror the offset grips, but let the tube travel continuously
        // between shoulders on the same center line used by the flash.
        const hand=a.side<0 ? -1 : 1;
        item.scale.x*=hand;
        seat.set(.042*(a.side-hand)*grip.scale,0,0).applyQuaternion(grip.rotation);
        item.position.add(seat);
      }
      const action=actions[i];
      if(action)action.position.z=a.item===SHOTGUN ? pumpTravel(a.shotAge) :
        !k.ammo[a.item] ? slideTravel(Math.min(a.shotAge,.032))*(1-T.MathUtils.smoothstep(a.cycle,.76,.84)) :
        slideTravel(a.shotAge);
      const part=ammo[i];
      if(part){
        const seated=a.loading>0 && a.cycle>=.714;
        part.visible=seated || (a.item===LAUNCHER ? k.ammo[a.item]>0 : a.cycle<.23 || !a.loading);
        if(part.visible){
          const pull=a.item!==LAUNCHER && a.loading && !seated ? T.MathUtils.smoothstep(a.cycle,.12,.23) : 0;
          part.position.y=-.14*pull;
          part.position.z=-.021*pull;
          part.rotation.z=a.side*.12*pull;
          refill.visible=false;
        }
      }
      if(refill.visible){
        refill.position.copy(grip.token);
        refill.quaternion.copy(grip.tokenRotation);
        refill.scale.setScalar(grip.tokenSize);
        if(part && a.cycle>.535){
          // Hand off to the socket at full scale before revealing the
          // attached mesh. Keep the round outside the tube on approach.
          const t=T.MathUtils.smoothstep(a.cycle,.535,.714);
          seat.copy(refill.children[0].position).negate().multiply(item.scale);
          if(a.item===LAUNCHER)seat.z-=.14*Math.sin(t*Math.PI);
          else seat.y-=.047*Math.sin(t*Math.PI);
          seat.applyQuaternion(item.quaternion).add(item.position);
          refill.position.lerp(seat,t);
          refill.quaternion.slerp(item.quaternion,t);
          refill.scale.setScalar(T.MathUtils.lerp(grip.tokenSize,grip.scale,t));
        }
      }
    }
    effects.pose(grip.position,grip.rotation,a,visible ? grip.visibility : 0);
  }
  return {pose,items};
}

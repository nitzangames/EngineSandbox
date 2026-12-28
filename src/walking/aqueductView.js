import * as THREE from 'three';
import { ARM, FIRST, LIFT, LIFT_RISE, CATCH, CRACK_TIME, STRIPE } from './aqueductData.js';
import { aqueductSample, transferReady, liftReady } from './aqueduct.js';

const red=0xd64d29,clay=0xb47658,sand=0xe2b681,light=0xffe4af;
const teal=0x047575,ink=0x163c48,gold=0xffb51d,mint=0x61ffcd;

export function aqueductView(scene,q,block,banner,cube,solid) {
  const {entry,launch,gallery,runway,wall,cliff}=q;
  function box(root,color,x,y,z,w,h,d) {
    const mesh=solid(cube,new THREE.MeshStandardMaterial({color}));
    mesh.scale.set(w,h,d);
    mesh.position.set(x,y,z);
    if(root)root.add(mesh);
    return mesh;
  }
  function gate(x,y,z,width,color) {
    for(const sign of [-1,1]){
      const a=x+sign*width;
      block(clay,a,y/2,z,.82,y,.92);
      block(color,a,y-1.1,z,.91,1.65,1);
      block(light,a,y-.2,z,1.19,.4,1.22);
      block(gold,a,y+.13,z,1.02,.25,1);
      banner(a,y-1.86,z+.48,.71,2.73,color);
    }
    block(ink,x,y+.34,z,2*width+1.26,.42,1.16);
    block(light,x,y+.61,z,2*width+1.42,.14,1.31);
  }
  function arrow(x,y,z,color) {
    for(const side of [-1,1]) {
      block(ink,x+side*.22,y+.014,z,.66,.014,.22,0,-side*.6);
      block(color,x+side*.22,y+.025,z,.59,.013,.114,0,-side*.6);
    }
  }
  function jumpLine(p) {
    block(ink,p.x,p.frontY+.012,p.back+STRIPE,p.w-.28,.014,.36);
    block(gold,p.x,p.frontY+.024,p.back+STRIPE,p.w-.28,.014,.17);
    arrow(p.x,p.frontY,p.back+2, gold);
    arrow(p.x,p.frontY,p.back+2.55,gold);
  }
  for(const p of [entry,launch,gallery])jumpLine(p);
  for(const p of [launch,gallery,runway,q.end]) {
    block(ink,p.x,p.frontY-.23,p.front+.016,p.w,.44,.035);
    block(gold,p.x,p.frontY-.07,p.front+.044,p.w,.14,.03);
    for(const dir of [-1,1])block(light,p.x+dir*(p.w/2-.2),p.frontY-.26,p.front+.045,.14,.14,.025,0,0,Math.PI/4);
  }
  // The stripe follows the runner's feet. Gold arrows on the sandstone
  // mark the stretch where a kick reaches the last moving deck.
  const side=wall.x-wall.w/2, h=runway.frontY, kick=runway.back-4.5;
  arrow(runway.x,h,runway.back+1.7,gold);
  for(let i=0;i<10;i++) {
    const z=wall.front-(i+.5)*(wall.front-wall.back)/10;
    block(i%2?sand:clay,side-.008,h+1.87,z,.02,3.76,(wall.front-wall.back)/10-.04);
  }
  block(ink,side-.034,h+.49,runway.back-2.54,.042,.31,9.4);
  block(mint,side-.06,h+.5,runway.back-2.54,.018,.094,9.4);
  block(teal,side-.06,h+1.22,kick,.04,2.5,2.08);
  // The arms meet at the smaller Z end, toward the moving catch.
  for(const z of [kick+.55,kick,kick-.55])for(const d of [-1,1])
    block(gold,side-.09,h+1.32+d*.19,z,.052,.54,.148,d*.8);
  for(let i=0;i<3;i++)block(light,side-.06,h+.5,runway.back+i*.71,.02,.19,.36);
  for(const p of q.stones){
    block(ink,p.x,h-.32,cliff.front+.01,p.w+.16,.94,.07);
    for(const sign of [-1,1])for(const dz of [-.45,.45])
      block(gold,p.x+dz,h+1.15+sign*.15,cliff.front+.025,.53,.13,.064,0,0,-sign*.66);
    for(let j=0;j<3;j++)block(sand,p.x,h+1.88+j*.62,cliff.front+.01,p.w+.30,.055,.045);
  }

  const indicators=[];
  function signal(root,x,y,z,width,enabled) {
    const bars=[];
    for(const side of [-1,1]){
      const b=box(root,mint,x+side*width*.32,y+.029,z,.66,.033,.14);
      b.rotation.y=-side*.64;
      bars.push(b);
    }
    indicators.push({bars,enabled});
  }
  signal(null,launch.x,launch.frontY,launch.back+.41,launch.w,()=>liftReady(q,false));
  const platforms=q.anchors.map((a,i)=>{
    const lift=i===LIFT;
    const root=new THREE.Group();
    scene.add(root);
    const top=a.y+ARM+(lift?LIFT_RISE:0);
    gate(a.x,top,a.z,i===CATCH?3.17:4.7,lift?red:teal);
    // The base stops at the underside of the gold rim. The planks
    // fill its opening, flush with the grip and walking plane at y=0.
    const rim=.142,band=.132,innerW=a.w-2*rim,innerD=a.d-2*rim;
    box(root,ink,0,-(.43+band)/2,0,a.w,.43-band,a.d);
    box(root,lift?teal:sand,0,-band/2,0,innerW,band,innerD);
    for(let j=-3;j<=3;j++)box(root,lift?ink:clay,0,.003,j*.47,innerW,.006,.021);
    const cords=[],weights=[];
    for(const sign of [-1,1]){
      box(root,gold,0,-band/2,sign*(a.d-rim)/2,a.w,band,rim);
      box(root,gold,sign*(a.w-rim)/2,-band/2,0,rim,band,innerD);
      for(const end of [-1,1]){
        const x=sign*(a.w/2-.21),z=end*(a.d/2-.21);
        box(root,ink,x,.019,z,.15,.05,.15);
        cords.push({mesh:box(null,ink,a.x+x,0,0,.045,ARM,.045),z});
      }
      if(lift){
        const x=sign*3.01;
        block(ink,x,top/2,a.z,.2,top,.23);
        block(teal,x,top-.15,a.z,.9,.8,.56);
        block(ink,x,top-.18,a.z,.93,.14,a.d);
        const weight=new THREE.Group();
        scene.add(weight);weight.position.set(x,0,a.z);
        box(weight,red,0,0,0,.77,1.72,.8);
        for(const edge of [-1,1])box(weight,light,0,edge*.68,0,.8,.18,.85);
        weights.push(weight);
      }else for(const end of [-1,1])
        block(ink,a.x+sign*(a.w/2-.21),top+.04,a.z+end*.92,.16,.16,1.97);
    }
    box(root,ink,0,.013,-a.d/2+STRIPE,a.w-.3,.013,.32);
    box(root,gold,0,.026,-a.d/2+STRIPE,a.w-.3,.013,.17);
    const middle=box(root,lift?gold:teal,0,.012,.21,.78,.014,.78);
    middle.rotation.y=Math.PI/4;
    const mark=box(root,light,0,.023,.21,.42,.014,.42);
    mark.rotation.y=Math.PI/4;
    if(i===FIRST || lift)signal(root,0,0,-a.d/2+.48,a.w,lift?()=>liftReady(q,true):()=>transferReady(q));
    return {root,cords,weights,top};
  });
  const slabs=q.stones.map(p=>{
    const root=new THREE.Group(),d=p.front-p.back;
    scene.add(root);
    root.position.set(p.x,h,(p.front+p.back)/2);
    const band=.23,depth=.645;
    box(root,clay,0,-(depth+band)/2,0,p.w,depth-band,d);
    const rim=box(root,red,0,-band/2,0,p.w,band,d+.02);
    for(const s of [-1,1]){
      box(root,light,s*(p.w/2-.18),-.27,d/2+.014,.17,.17,.024).rotation.z=Math.PI/4;
      box(root,gold,s*.14,-.088,d/2+.018,.22,.055,.019).rotation.z=-s*.65;
    }
    const chips=[],cracks=[];
    for(let i=0;i<5;i++){
      const x=(i-2)*p.w/5;
      const crack=box(root,ink,x,-.19,d/2+.035,.045,.41,.02);
      crack.rotation.z=i%2 ? .35 : -.4;
      cracks.push(crack);
      chips.push(box(root,i%2?sand:clay,x,-.69,.24,p.w/5-.036,.16,d-.54));
    }
    return {root,rim,chips,cracks};
  });
  return contacts=>{
    const sample=aqueductSample(q,contacts);
    return alpha=>{
      const decks=sample(alpha);
      for(let i=0;i<platforms.length;i++){
        const {root,cords,weights,top}=platforms[i],a=q.anchors[i],p=decks[i];
        const y=p.frontY,z=(p.front+p.back)/2;
        root.position.set(p.x,y,z);
        for(const {mesh,z:off} of cords){
          mesh.position.y=(y+top)/2;
          mesh.position.z=(z+a.z)/2+off;
          mesh.scale.y=Math.hypot(top-y,a.z-z);
          mesh.rotation.x=Math.atan2(a.z-z,top-y);
        }
        for(const weight of weights)weight.position.y=top-2-(y-a.y);
      }
      for(const {bars,enabled} of indicators){
        const ready=enabled();
        for(const b of bars){
          b.material.color.setHex(ready?mint:red);
          b.material.emissive.setHex(ready?0x00b383:0x820501);
        }
      }
      for(let i=0;i<slabs.length;i++){
        const {root,rim,chips,cracks}=slabs[i];
        const age=THREE.MathUtils.lerp(q.previousAge[i],q.age[i],alpha),t=age/CRACK_TIME;
        const fall=Math.max(0,age-CRACK_TIME);
        root.position.y=h-4.905*fall*fall;
        root.rotation.x=fall*.57;
        root.visible=root.position.y>0;
        rim.material.emissive.setHex(0xc4330a);
        rim.material.emissiveIntensity=t>0 ? .4+.36*Math.cos(age*(5+3*t)) : 0;
        for(let j=0;j<chips.length;j++){
          cracks[j].scale.x=.009+.064*Math.min(1,t);
          const release=Math.max(0,age-.2-j*.54);
          chips[j].position.y=-.69-4.905*release*release;
          chips[j].rotation.z=release*(j%2?2:-2);
          chips[j].visible=release<1.95;
        }
      }
    };
  };
}

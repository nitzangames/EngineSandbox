import * as T from 'three';
import {batch,randomSource,weathered,palm,garden,paving,sign} from './art.js';
import {house,lighthouse} from './bay.js';
import {yardX as X, yardLane, yardHeight as H, yardFinish, canyonRim} from '../../parkour/layout.js';

const gold=0xffb426,teal=0x087079,clay=0xbe533a,lintel=0xffe2a7;

// In the ruins, all the ornament on a panel follows its existing cutaway.
function temple({scene,ruins,passageArt}) {
  const rand=randomSource(786),{path}=ruins;
  for(const mesh of scene.children){
    if(mesh.isInstancedMesh && mesh.geometry.type==='BoxGeometry')weathered(mesh.material,true);
  }
  for(const cut of passageArt.cuts)weathered(cut.mesh.material,true);
  for(const gate of [path.slot,path.cliff,path.tunnel,path.low]){
    for(const p of [gate.wall,gate.near??gate.other]){
      const group=new T.Group();
      scene.add(group);
      const cut=passageArt.cuts.find(c=>c.p===p);
      if(cut)cut.marks.push(group);
      const a=batch(group),{box,cylinder,spike,crown}=a;
      const y=path.y,x=p.x,z=gate.front,top=p.y+p.h;
      for(const side of [-1,1]){
        const u=x+side*(p.w*.5-.33);
        box(0x864334,u,(top+y)/2,z+.045,.3,top-y,.14);
        box(0xffd499,u,(top+y)/2,z+.127,.214,top-y,.072);
        for(const h of [y+.2,y+.57,top-.64,top-.21]){
          box(clay,u,h,z+.15,.49,.18,.27);
          box(lintel,u,h+.104,z+.155,.54,.052,.36);
        }
        for(let k=0;k<5;k++){
          box(teal,u,y+.94+k*.44,z+.172,.124,.124,.026,0,0,.785);
          box(gold,u,y+.94+k*.44,z+.191,.067,.067,.018,0,0,.785);
        }
      }
      for(let i=0;i<3;i++){
        box([0x90432d,lintel,teal][i],x,top-.5+i*.196,z+.053,p.w+.012,.171,.34+i*.11);
      }
      for(let n=0;n<10;n++)box(gold,x-p.w/2+(n+.5)*p.w/10,top-.11,z+.345,.112,.112,.051,0,0,.785);
      for(let j=0;j<9;j++){
        const u=x+(rand()-.5)*p.w;
        const leaves=2+Math.floor(rand()*7);
        for(let n=0;n<leaves;n++){
          const t=u+Math.sin(3.5*n+j)*.081;
          box(n%2?0x3f893c:0x7daa22,t,top+.24-n*.14,z+.35,.22,.29,.14,.23,.1,.56*Math.sin(n),a.ball);
          if(n%3===0)box(0xfe4671,t,top+.24-n*.14,z+.424,.125,.122,.095,0,0,.12,crown);
        }
      }
      garden(a,x,top,z-.4,p.w*.84,Math.floor(rand()*100));
      if(gate===path.slot){
        box(teal,x,top+.49,z-1,.8,.95,.8);
        box(lintel,x,top+.91,z-1,.96,.17,.94);
        box(gold,x,top+1.43,z-1,.85,.92,.85,0,0,0,spike);
      }
      a.bake();
    }
  }
  // A stone inlay leads into the first squeeze. Nothing added on the
  // walkable strip projects beyond the slab or changes hand clearance.
  const start=ruins.surfaces[0];
  const a=batch(scene),{box,beam,cylinder,crown,spike}=a;
  const y=start.frontY;
  for(let i=0;i<2;i++)for(const s of [-1,1]){
    const x=s*(start.w/2-.24-i*.11);
    box(i?gold:teal,x,y+.009,3.5,.087,.007,6.92);
  }
  for(let j=0;j<18;j++){
    const t=j*Math.PI/9;
    box(0xc97929,Math.cos(t)*1.21,y+.008,2.42+Math.sin(t)*1.21,.21,.009,.21,0,Math.PI/4-t,0);
  }
  box(teal,0,y+.01,2.42,2.06,.009,2.06,0,0,0,cylinder);
  box(lintel,0,y+.016,2.42,1.81,.006,1.81,0,0,0,cylinder);
  for(const s of [-1,1])for(let i=0;i<2;i++)
    box(teal,.24*s,y+.025,2.32+i*.36,.64,.008,.17,0,-s*.592);
  for(let side of [-1,1]) {
    for(let i=0;i<6;i++){
      const z=3.9-i*6.61, x=side*(5.3+rand()*3);
      const h=y+rand()*3-2;
      box(clay,x,h/2,z,3,h,3,.013,rand(),0,cylinder);
      box(lintel,x,h-.03,z,3.5,.34,3.5,0,.15,0,cylinder);
      garden(a,x,h+.08,z,2.7,i*5);
      if(i%2===0)palm(a,x,h,z,4.62+rand()*3,i+side);
    }
  }
  a.bake();
  for(let row=5;row>ruins.tide.exit.back-42;row-=45){
    const b=batch(scene,false);
    for(const side of [-1,1])for(let j=0;j<6;j++) {
      const z=row-7.5*j,x=side*(16+rand()*13),h=3.3+rand()*13.2;
      for(let k=0;k<4;k++){
        const u=x+side*k*1.8;
        b.box([0x803b36,0xa2533f,0xc4754a,0xe69a61][k],u,h*(k+1)/8,z,15-k*1.16,h*(k+1)/4,11-k*.45,0,rand(),0,cylinder);
      }
      const top=x+side*5.4;
      b.box(0x85ad35,top,h,z,11,.75,10,0,.13,0,crown);
      for(let n=0;n<6;n++){
        const r=rand()*6;
        b.box(n%2?0x146052:0x48933e,top+Math.sin(r)*3,h+1.35,z+Math.cos(r)*3,1.92,3+rand()*3,2,0,r,.1,spike);
      }
      if(j%3===0){
        for(const s of [-1,1]){
          b.box(0xda8745,top+s*1.6,h+2,z,1.1,4.2,1.15);
          b.box(lintel,top+s*1.6,h+4.24,z,1.5,.42,1.5);
        }
        b.box(0xb86541,top,h+4.82,z,5.84,.8,1.68);
        b.box(lintel,top,h+5.36,z,6.22,.27,2);
      }
    }
    weathered(b.bake(),true);
  }
}

function skyline(scene){
  const a=batch(scene),{box,beam,cylinder,spike,crown}=a;
  const r=randomSource(556);
  // Follow the collision terraces with a vegetation line and hill town.
  for(let i=2;i<canyonRim.length;i+=3){
    const p=canyonRim[i],z=(p.front+p.back)/2,x=p.x,side=x>X?1:-1;
    const h=p.frontY;
    garden(a,x,h,z+2.2,3.35,i);
    if(i%2)palm(a,x,h,z,4+r()*5,i);
    const u=x+side*5;
    const color=[0xffae4f,0xd25b39,0xfcd493,0x319c93][Math.floor(r()*4)];
    house(a,u,h-1.4,z,z<-66?0:-side*Math.PI/2,7.63,i%2?1:2,color,i);
    box(0x98563d,u,h*.45,z,10,h*.94,9,0,i,0,cylinder);
  }
  for(const side of [-1,1]){
    for(let j=0;j<11;j++){
      const z=-12-j*4.26;
      garden(a,X+side*(side>0?14.4:12.51),.02,z,2.4,j);
    }
  }
  for(const s of [-1,1]){
    box(0x083f50,X+s*8.21,H+.032,-20.1,.42,.058,5.81);
    for(let i=0;i<16;i++)box(i%2?teal:gold,X+s*8.21,H+.069,-17.4-i*.35,.37,.022,.18,0,.38);
  }
  // Split and rejoin points are legible from any of the three lanes.
  for(let j=-1;j<=1;j++){
    const x=X+j*yardLane;
    const color=[0x078787,0xef5728,0x1e63aa][j+1];
    for(let n=0;n<3;n++)for(const d of [-1,1])
      box(color,x+d*.229,H+.013,-20.47-n*.39,.56,.009,.116,0,-d*.49);
    for(const side of [-1,1]){
      box(color,x+side*1.96,H+.014,-21.28,.071,.011,3.84);
      box(color,x+side*1.96,H+.014,-33.92,.071,.011,5.86);
    }
  }
  for(let i=0;i<2;i++){
    const z=i?-yardFinish:-31.9;
    for(let j=0;j<30;j++){
      const u=j/30,x=X+(u-.5)*34;
      const y=H+7.4-2.15*Math.sin(u*Math.PI);
      beam(0x203849,x,y,z,x+34/30,H+7.4-2.15*Math.sin((u+1/30)*Math.PI),z,.046);
      box([0xf45c27,gold,0x05858d,lintel][j%4],x,y-.43,z,.91,.91,.062,.19,.27,Math.PI,spike);
    }
    for(const side of [-1,1])box(0x82402c,X+side*17,(H+7.55)/2,z,.23,H+7.55,.23);
  }
  for(let j=0;j<5;j++){
    const x=X+(j%2?1:-1)*(14+j*5),y=19+j%3*6,z=-80-3.51*j;
    const color=[0xff6836,0xfac029,0x21998f][j%3];
    box(color,x,y,z,6,7,6,0,j,0,crown);
    box(lintel,x,y,z,6.1,1.55,6.1,0,j,0,cylinder);
    box(0x793d2a,x,y-4.62,z,1,.74,1);
    for(const side of [-1,1])beam(0x5f4639,x+side*.41,y-4.6,z,x+side*1.41,y-2,z,.067);
  }
  lighthouse(a,X+7,6,-68,1.58);
  weathered(a.bake());
  paving(scene,X,-.018,-26,88,122,0xe4b677);
}

export function decorate(options) {
  if(options.ruins)temple(options);
  else skyline(options.scene);
}

// Keep the training surfaces and their cutaways intact. Put the skyline
// beyond the practice lanes, centred on the actual spawn of this drill.
export function practice(scene,x,entry){
  paving(scene,x,-.014,-10,400,400,0xffedcb);
  const a=batch(scene,false),{box,cylinder}=a;
  const rand=randomSource(1155);
  for(let i=-6;i<=6;i++){
    const u=x+i*8.54,z=-49-3.3*rand();
    const h=rand()*5+3;
    const shade=[0xf9bc58,0x10968b,0xff8655,0xfcdda4][(i+6)%4];
    box(0xab664b,u,h/2-1,z-3,9,h+2,10);
    box(lintel,u,h,z-3,9.1,.4,10.3);
    house(a,u,h,z,0,8.15,1+(i+6)%3,shade,i+7);
    garden(a,u,h+.15,z+1.4,6.4,i+7);
    if(i%2===0)palm(a,u+2,.01,z+4,9+rand()*7,i);
    box(0x985d43,u,-4,z-12,18,12,22,0,i,0,cylinder);
  }
  lighthouse(a,x+10,7,-70,entry==='armed-drop'?2.5:1.35);
  weathered(a.bake());
}

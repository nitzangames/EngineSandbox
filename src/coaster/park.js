import * as T from 'three';
import {forms,v,tau,sign,randomSequence} from './forms.js';
const cream='#f4ddb0',teal='#275c57',gilt='#d7ab59',red='#b34e40',wood='#895c40';
export const lanes=[
 {x:-13,z:2,dx:0,dz:1,length:78},{x:-46,z:38,dx:1,dz:0,length:16},
 {x:-38,z:-43,dx:1,dz:0,length:42},{x:-29,z:44,dx:1,dz:0,length:26},
 {x:-12,z:-105,dx:1,dz:0,length:64},{x:8,z:-35,dx:1,dz:0,length:23}
];
function roof(f,x,y,z,w,d,rise,tint){
 for(const s of [-1,1]){
  const span=Math.hypot(w/2,rise);
  f.box(x+s*w/4,y+rise/2,z,span,.22,d,tint,[0,0,-s*Math.atan2(rise,w/2)]);
  for(let p=-d/2+.15;p<d/2;p+=.78)f.beam(v(x,y+rise+.13,z+p),v(x+s*w/2,y+.13,z+p),.042,gilt);
 }
 f.box(x,y+rise+.12,z,.16,.19,d+.25,gilt);
}
function fence(f,a,b,height=.95){
 const d=a.distanceTo(b),n=Math.ceil(d/2.5);
 for(let i=0;i<=n;i++){const p=a.clone().lerp(b,i/n);f.beam(p,p.clone().add(v(0,height,0)),.065,teal);f.put('ball',p.clone().add(v(0,height+.05,0)),v(.105,.11,.105),gilt);}
 for(const h of [.28,height-.11])f.beam(a.clone().add(v(0,h,0)),b.clone().add(v(0,h,0)),.046,teal);
}
function station(scene,f){
 for(const x of [-65.05,-58.95])f.box(x,1.19,31,3.25,2.74,30,'#ae9176');
 f.box(-62,.69,31,2.85,.24,30,'#77746a');
 for(let z=16;z<46;z+=1.5){
  f.box(-62,1.59,z,2.7,.19,.16,teal);
  for(const x of [-65.05,-58.95])f.box(x,3.003,z,3.21,.018,.018,'#9e7554');
 }
 // Track trough stays open along the station centre.
 f.box(-65.05,2.81,31,3.25,.37,31,wood);f.box(-58.95,2.81,31,3.25,.37,31,wood);
 for(let z=16;z<=46;z+=3.75){
  for(const x of [-65.95,-58.05]){
   f.box(x,5.43,z,.22,4.95,.22,teal);f.box(x,3.42,z,.34,.82,.34,'#e6cb9b');
   for(const s of [-1,1])f.beam(v(x,6.8,z),v(x,7.84,z+s*.96),.09,teal);
  }
  f.beam(v(-66.4,7.73,z),v(-57.6,7.73,z),.1,teal);
  f.beam(v(-62,7.88,z),v(-62,7.28,z),.025,teal);f.put('cone',v(-62,7.22,z),v(.31,.18,.31),gilt);f.put('ball',v(-62,7.12,z),v(.16,.1,.16),'#ffe8bd');
  f.beam(v(-66.4,7.73,z),v(-62,9.67,z),.09,teal);f.beam(v(-57.6,7.73,z),v(-62,9.67,z),.09,teal);
 }
 roof(f,-62,7.91,31,10.1,31.6,2,'#397a72');
 for(const z of [15.1,46.9]){
  f.box(-62,7.75,z,10.1,.35,.22,cream);
  for(let i=-4;i<=4;i++)f.put('ball',v(-62+i,7.45,z),v(.095,.095,.095),gilt);
 }
 sign(scene,'LAKE ORIOLE',-62,8.36,46.92,5.1,1.02);
 for(let i=0;i<18;i++)f.box(-56.65+i*.32,1.48-i*.084,38,.35,2.93-i*.167,3.2,cream);
 fence(f,v(-66.62,3,16),v(-66.62,3,46));
 for(const z of [16.2,45.8]){f.put('rod',v(-62,9.65,z),v(.05,2.3,.05),gilt);f.put('ball',v(-62,10.89,z),v(.17,.27,.17),gilt);}
}
function tent(parent,x,z,r,h,colors){
 const geo=new T.BufferGeometry(),pos=[],col=[];const count=32;
 for(let i=0;i<count;i++){
  const color=new T.Color(colors[Math.floor(i/2)%colors.length]);
  function pt(k,j){const a=tau*k/count,R=[.04,r*.40,r*.76,r][j],Y=[h+r*.55,h+r*.22,h+.4,h][j];return [x+R*Math.cos(a),Y,z+R*Math.sin(a)];}
  for(let j=0;j<3;j++)for(const [k,l] of [[i,j],[i+1,j+1],[i+1,j],[i,j],[i,j+1],[i+1,j+1]]){pos.push(...pt(k,l));col.push(color.r,color.g,color.b);}
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.computeVertexNormals();
 const m=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.93}));m.castShadow=m.receiveShadow=true;parent.add(m);
}
function wheel(scene,f,x,z){
 const h=18,r=15.4,turn=new T.Group();turn.position.set(x,h,z);scene.add(turn);const wf=forms(turn),gondolas=[];
 for(const s of [-1,1]){
  const dz=s*2.55;
  for(const foot of [-8,8]){f.beam(v(x+foot,.05,z+dz*1.8),v(x,h,z+dz),.35,teal);f.put('box',v(x+foot,.25,z+dz*1.8),v(1.3,.6,1.3),cream);}
  const p=(i,radius,offset=0)=>{const a=i*tau/48+offset;return v(Math.cos(a)*radius,Math.sin(a)*radius,dz*.63);};
  for(let i=0;i<48;i++){
   wf.beam(p(i,r),p(i+1,r),.097,cream);
   wf.beam(p(i,r-.78),p(i+1,r-.78),.065,gilt);
   wf.beam(p(i,r),p(i+1,r-.78),.053,teal);
   if(i%2===0){wf.beam(p(i,1),p(i,r),.039,cream);wf.beam(p(i,1.1),p(i+1,r-.78),.028,gilt);}
  }
 }
 for(let i=0;i<16;i++){
  const a=tau*i/16,cabin=new T.Group();cabin.position.set(r*Math.cos(a),r*Math.sin(a),0);turn.add(cabin);gondolas.push(cabin);
  const cab=forms(cabin),tint=[teal,red,'#d89b49','#598c9a'][i%4];
  cab.box(0,-1.62,0,1.27,.57,2.23,tint);cab.box(0,-.6,0,1.47,.12,2.36,cream);
  cab.box(0,-1.98,0,1.13,.18,1.93,gilt);
  for(const dx of [-.54,.54])for(const dz of [-.94,.94])cab.beam(v(dx,-1.5,dz),v(dx,-.58,dz),.033,gilt);
  for(const dz of [-1,1])cab.beam(v(0,.04,dz),v(0,-.55,dz),.058,teal);cab.flush();
 }
 wf.put('ball',v(0,0,0),v(1.23,1.23,2.02),gilt);wf.flush();
 return t=>{turn.rotation.z=t*.058;for(const cab of gondolas)cab.rotation.z=-turn.rotation.z;};
}
function carousel(scene,f,x,z){
 const turn=new T.Group();turn.position.set(x,0,z);scene.add(turn);const seats=forms(turn);
 f.put('disk',v(x,.27,z),v(7.7,.63,7.7),wood); f.put('disk',v(x,5.32,z),v(7.45,.62,7.45),cream);
 tent(scene,x,z,7.8,5.52,[red,cream,teal,cream]);
 f.put('rod',v(x,3.1,z),v(1.5,5.2,1.5),teal);f.put('ball',v(x,10.0,z),v(.32,.63,.32),gilt);
 for(let i=0;i<24;i++){
  const a=i*tau/24,dx=Math.cos(a),dz=Math.sin(a);
  f.put('ball',v(x+7.46*dx,5.31,z+7.46*dz),v(.16,.16,.16),'#ffcf72');
  if(i%2)continue;
  const p=v(dx*5.45,1.65,dz*5.45),tan=v(-dz,0,dx);
  seats.beam(v(p.x,.48,p.z),v(p.x,5.13,p.z),.062,gilt);
  const rot=[0,-a,0];const c=i%4?cream:'#ae7654';
  seats.put('ball',p,v(.39,.44,.78),c,rot);
  const neck=p.clone().addScaledVector(tan,.63).add(v(0,.37,0));seats.put('ball',neck,v(.27,.42,.27),c);
  seats.put('ball',neck.clone().addScaledVector(tan,.12).add(v(0,.34,0)),v(.19,.22,.35),c,rot);
  for(const s of [-1,1])for(const side of [-1,1]){const hip=p.clone().addScaledVector(tan,s*.42).addScaledVector(v(dx,0,dz),side*.22);seats.beam(hip,hip.clone().add(v(0,-.62,0)).addScaledVector(tan,-s*.18),.074,c);}
  seats.put('ball',p.clone().add(v(0,.31,0)),v(.4,.16,.34),red,rot);
 }
 seats.flush();return t=>turn.rotation.y=t*.17;
}
function market(scene,f,x,z,label,tint,yaw=0){
 const group=new T.Group();group.position.set(x,0,z);group.rotation.y=yaw;scene.add(group);const kit=forms(group);
 kit.box(0,1.57,0,4.9,3.2,3.35,tint);kit.box(0,.35,0,5.15,.67,3.52,teal);
 kit.box(0,2.02,1.69,4.14,1.29,.12,'#574737');kit.box(0,1.31,1.91,4.63,.16,.68,wood);
 for(const s of [-1,1])kit.box(s*2.32,1.83,1.71,.19,3.05,.18,cream);
 roof(kit,0,3.32,0,5.55,4.05,1.18,teal);
 for(let i=0;i<11;i++){
  const dx=(i-5)*.46;kit.box(dx,2.83,2.39,.46,.11,1.67,i%2?tint:cream,[.21,0,0]);kit.box(dx,2.54,3.16,.46,.25,.08,i%2?tint:cream);
 }
 sign(group,label,0,3.46,1.98,3.88,.72,teal,cream);
 for(let i=0;i<7;i++)kit.put('ball',v(-1.5+i*.47,1.48,1.93),v(.12,.14,.12),[red,'#e8ab58',cream][i%3]);
 kit.flush();
}
function pavement(scene,x,z,w,d){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),rng=randomSequence(34);
 ctx.fillStyle='#a79a83';ctx.fillRect(0,0,256,256);
 for(let j=0;j<8;j++)for(let i=-1;i<5;i++){const n=Math.round(rng()*14);ctx.fillStyle='rgb('+(205+n)+','+(191+n)+','+(163+n)+')';ctx.fillRect(i*64+(j%2)*32+1,j*32+1,62,30);}
 const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/4,d/4);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 const mesh=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map,roughness:.95,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
 mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.035,z);mesh.receiveShadow=true;scene.add(mesh);
}
function gallery(f){
 for(let i=0;i<=18;i++){
  const x=-23+i*1.6,baseY=3.1+(x+23)*.036,point=a=>v(x,baseY+3.9*Math.sin(a),67+3.7*Math.cos(a));
  for(let j=0;j<12;j++){
   const a=j*Math.PI/12,b=(j+1)*Math.PI/12;
   f.beam(point(a),point(b),.14,teal);
   if(i<18){
    const mid=point((a+b)/2);mid.x+=.8;
    f.put('box',mid,v(1.62,.15,1.07),j%2?'#455f5b':'#506863',[Math.PI/2-(a+b)/2,0,0]);
   }
  }
  if(i%3===0)for(const side of [-1,1]){
   f.beam(v(x,-.1,67+3.7*side),v(x,baseY+.1,67+3.7*side),.21,teal);
   f.put('ball',v(x,baseY+1.1,67+3.22*side),v(.19,.31,.19),'#ffcc7e');
  }
 }
}
export function park(scene){
 const f=forms(scene),rng=randomSequence(649);station(scene,f);gallery(f);
 pavement(scene,-13,0,16,99);pavement(scene,-43,38,21,6.6);pavement(scene,-43,-43,49,7);pavement(scene,-32,44.3,36,6.4);
 pavement(scene,-12,-105,85,7.8);pavement(scene,9,-35,34,7.6);
 const spin=wheel(scene,f,12,-46),round=carousel(scene,f,-41,-20);
 for(const [x,z,name,c,yaw] of [[-24,8,'GELATI',red,Math.PI/2],[-24,21,'PÂTISSERIE','#ae8461',Math.PI/2],[-24,-7,'SODA  ·  ICE','#559899',Math.PI/2],[-25,-31,'TICKETS',red,Math.PI/2],[-25,53,'POST CARDS','#71958c',0],[0,-113,'LA LIMONADE','#cf9a59',0],[-27,-113,'ORANGERIE','#68998f',0],[-47,-112,'CRÊPERIE',red,0],[23,-112,'SOUVENIRS',red,0]])market(scene,f,x,z,name,c,yaw);
 function lamp(x,z){f.put('rod',v(x,2.02,z),v(.085,4.16,.085),teal);f.put('rod',v(x,.37,z),v(.22,.8,.22),teal);f.put('disk',v(x,3.85,z),v(.28,.12,.28),gilt);f.put('ball',v(x,4.16,z),v(.27,.34,.27),'#f6e1a8');f.put('cone',v(x,4.54,z),v(.3,.23,.3),teal);}
 for(let z=-44;z<=46;z+=12)for(const x of [-20.6,-5.4])lamp(x,z);
 function bed(x,z,w,d){
  f.box(x,.14,z,w,.36,d,'#d0bc93');f.box(x,.36,z,w-.32,.17,d-.32,'#666945');
  for(let i=0;i<w*d*5;i++){
   const p=v(x+(rng()-.5)*(w-.4),.50+rng()*.16,z+(rng()-.5)*(d-.4));
   f.put('bush',p,v(.21,.24,.21),rng()<.5?'#627941':'#77864b');
   if(i%3)f.put('ball',p.clone().add(v(.02,.21,0)),v(.09,.075,.09),[red,'#cf9246','#f3d49e','#d78d79'][i%4]);
  }
 }
 for(const z of [-32,-18,0,16,32])bed(-5.9,z,1.8,7);
 for(const z of [-26,-9,8,24,39]){
  const x=-19.4;for(let j=0;j<5;j++)f.box(x+j*.13,.51,z,.11,.09,2,wood);
  for(let j=0;j<3;j++)f.box(x-.1,.76+j*.13,z,.1,.09,2,wood);for(const s of [-1,1])f.box(x+.25,.25,z+s*.76,.54,.46,.12,teal);
 }
 for(const z of [-39,-23,-5,13,31,46]){
  const x=.2;tent(scene,x,z,2.83,2.65,z%2?[cream,teal]:[cream,red]);
  f.beam(v(x,0,z),v(x,2.89,z),.067,wood);f.put('disk',v(x,.92,z),v(1.08,.13,1.08),cream);
  for(let j=0;j<4;j++){const a=j*tau/4;f.put('disk',v(x+1.32*Math.cos(a),.59,z+1.32*Math.sin(a)),v(.38,.13,.38),wood);f.put('rod',v(x+1.32*Math.cos(a),.29,z+1.32*Math.sin(a)),v(.07,.56,.07),teal);}
 }
 for(const z of [-29,0,29]){
  for(const x of [-19.8,-5.1])f.beam(v(x,.05,z),v(x,5.22,z),.068,teal);
  let prev;for(let j=0;j<=15;j++){const u=j/15,p=v(-19.8+14.7*u,5.14-2.9*u*(1-u),z);
   if(prev){f.beam(prev,p,.018,wood);const flag=new T.BufferGeometry();flag.setAttribute('position',new T.Float32BufferAttribute([prev.x+.09,prev.y,z,p.x-.1,p.y,z+.04,p.x-.5,p.y-.59,z+.17],3));flag.computeVertexNormals();
    const m=new T.Mesh(flag,new T.MeshStandardMaterial({color:[teal,cream,red,gilt][j%4],side:T.DoubleSide}));scene.add(m);}
   prev=p;
  }
 }
 // Bateau dock and moored sailing dinghies give the low crossing a familiar scale.
 for(let j=0;j<52;j++)f.box(20+j*.38,-.02,4,.35,.23,2.6,wood);
 for(let j=0;j<6;j++)for(const s of [-1,1])f.beam(v(21+j*3.4,-2,4+s*1.18),v(21+j*3.4,.59,4+s*1.18),.13,wood);
 for(const [x,z,yaw] of [[42,13,.56],[49,26,-.6],[68,-11,.4],[63,29,-.3]]){
  const boat=new T.Group();boat.position.set(x,-.47,z);boat.rotation.y=yaw;scene.add(boat);const b=forms(boat);
  b.put('ball',v(),v(.77,.44,2.42),red);b.put('ball',v(0,.17,0),v(.76,.28,2.32),cream);b.put('ball',v(0,.24,0),v(.61,.26,1.79),wood);
  b.beam(v(0,.35,-.57),v(0,4.48,-.57),.046,wood);
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute([.02,4.35,-.57,.13,.96,1.64,.06,.88,-.57,-.03,3.85,-.67,-.1,.90,-2.06,-.02,.99,-.71],3));geom.computeVertexNormals();
  boat.add(new T.Mesh(geom,new T.MeshStandardMaterial({color:cream,side:T.DoubleSide})));b.flush();
 }
 fence(f,v(-5.1,.05,-48),v(-5.1,.05,-36));
 f.flush();return t=>{spin(t);round(t);};
}

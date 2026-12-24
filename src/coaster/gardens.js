import * as T from 'three';
import {v,forms,randomSequence,tau} from './forms.js';
import {groundHeightAt,lakeLevel,noise} from './ground.js';
const stone='#cfbe9e',greens=['#627641','#78874a','#687e46','#8a9859'];
// Curved walks connect the fairground to the station, carousel and lake.
export function gardens(scene){
 const f=forms(scene),rng=randomSequence(9921);
 function walk(points,width,shade){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>v(x,.018,z)));
  const n=Math.ceil(curve.getLength()),pos=[],index=[],cols=[],c=new T.Color(shade);
  for(let j=0;j<=n;j++){
   const p=curve.getPointAt(j/n),t=curve.getTangentAt(j/n),r=v(t.z,0,-t.x);
   for(const k of [-1,1]){
    const q=p.clone().addScaledVector(r,k*width*.5);pos.push(q.x,q.y,q.z);cols.push(c.r,c.g,c.b);
   }if(j){const i=j*2;index.push(i-2,i-1,i,i-1,i+1,i);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(index);g.computeVertexNormals();
  const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,color:'#ffffff',side:T.DoubleSide,roughness:.98}));m.receiveShadow=true;scene.add(m);
 }
 walk([[-48,38],[-42,32],[-45,17],[-45,1],[-43,-11],[-50,-26],[-46,-43]],3.3,'#ccbd9f');
 walk([[-42,8],[-36,6],[-31,2],[-25,-1],[-17,-1]],3.0,'#d1bea3');
 walk([[-21,-43],[-13,-47],[0,-43],[10,-37]],4.5,'#c5b59b');
 walk([[-5,36],[3,40],[13,41],[17,33],[15,20],[17,7],[22,4]],3.05,'#c5b59b');
 // Ribbon beds edged in limestone, with clipped shrubs and layered salvias and marigolds.
 function border(cx,cz,rx,rz,phase){
  const n=90;
  for(let j=0;j<n;j++){
   const a=tau*j/n,b=tau*(j+1)/n;
   const rim=v(cx+rx*Math.cos(a),.24,cz+rz*Math.sin(a)),next=v(cx+rx*Math.cos(b),.24,cz+rz*Math.sin(b));
   f.beam(rim,next,.24,stone,'box',.17);
   for(let k=0;k<3;k++){
    const ang=a+rng()*.075,rr=.82+rng()*.12,p=v(cx+rx*rr*Math.cos(ang),.34+rng()*.16,cz+rz*rr*Math.sin(ang));
    f.put('bush',p,v(.30,.27,.31),greens[j%4]);f.put('bush',p.clone().add(v(0,.22,0)),v(.145,.18,.145),['#d99b3b','#eab85d','#bf6455','#cd786b'][Math.floor((a+phase)*1.8)%4]);
   }
  }
  for(let i=0;i<12;i++){const a=i*tau/12;f.put('bush',v(cx+rx*.6*Math.cos(a),.65,cz+rz*.6*Math.sin(a)),v(.62,.62,.62),'#657944');}
 }
 border(-53,6,3.8,7.6,1);border(-31,27,4.6,6.1,2);border(-31,-9,3.1,4.1,0);border(8,31,4.8,5.6,1);
 function gazebo(x,z){
  f.put('disk',v(x,.21,z),v(3.78,.57,3.78),stone);f.put('disk',v(x,.54,z),v(3.43,.3,3.43),'#bb9c76');
  for(let i=0;i<8;i++){const a=i*tau/8,px=x+3.14*Math.cos(a),pz=z+3.14*Math.sin(a);
   f.beam(v(px,.68,pz),v(px,3.9,pz),.095,'#e3d2a9');f.put('ball',v(px,3.72,pz),v(.21,.16,.21),stone);
   f.beam(v(px,3.85,pz),v(x,5.3,z),.085,'#81694f');
  }
  f.put('disk',v(x,3.94,z),v(3.65,.22,3.65),'#e1c895');f.put('cone',v(x,4.82,z),v(3.79,1.65,3.79),'#538178');
  f.put('ball',v(x,5.88,z),v(.19,.28,.19),'#c8994c');
 }
 gazebo(-32,12);gazebo(10,10);
 // Cottages and a steeple give the wooded ridges a readable scale beyond the park.
 for(let i=0;i<90;i++){
  const cx=i<46?159:-158,cz=i<46?82:-159,ang=rng()*tau,rad=48*Math.sqrt(rng());
  const x=cx+Math.cos(ang)*rad,z=cz+Math.sin(ang)*rad,y=groundHeightAt(x,z);
  const w=3+rng()*3,h=2.7+rng()*2,d=w*(.7+rng()*.7);
  f.box(x,y+h*.4,z,w,h*1.2,d,['#d8c7a0','#c6bc9d','#dfc7a6'][i%3]);
  for(const side of [-1,1])f.box(x+side*w*.25,y+h+.61,z,w*.6,.15,d+.4,['#a47355','#a55d44','#827969'][i%3],[0,0,-side*.45]);
  for(const side of [-1,1])f.box(x+side*w*.27,y+h*.65,z+d*.5+.02,w*.18,h*.29,.07,'#5d706e');
  if(i%5===0)f.box(x+w*.25,y+h+1.1,z,.55,1.6,.52,'#bda481');
 }
 const y=groundHeightAt(148,78);f.box(148,y+6,78,3.6,13,3.6,stone);f.put('cone',v(148,y+16,78),v(2.9,7,2.9),'#596f73');
 // Outlying balloon envelopes taper to real skirts and wicker baskets.
 for(const [x,y,z,r] of [[108,66,106,5.7],[-139,65,-132,5.2],[197,64,-96,3.1]]){
  const profile=[[.14,-1.19],[.28,-.99],[.65,-.61],[.91,-.18],[1,.25],[.93,.63],[.68,.96],[.26,1.14],[.01,1.17]];
  const pos=[],col=[];
  function pt(k,j){const [rad,alt]=profile[j],a=tau*k/24;return [x+r*rad*Math.cos(a),y+r*alt,z+r*rad*Math.sin(a)];}
  for(let i=0;i<24;i++)for(let j=0;j<profile.length-1;j++){
   const c=new T.Color((j===1||j===5)?'#deb265':['#a94c3d','#d69151','#e5cd97','#53756e'][Math.floor(i/2)%4]);
   for(const [k,n] of [[i,j],[i,j+1],[i+1,j],[i+1,j],[i,j+1],[i+1,j+1]]){pos.push(...pt(k,n));col.push(c.r,c.g,c.b);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();scene.add(new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})));
  f.box(x,y-r*1.62,z,r*.32,r*.26,r*.30,'#947653');
  for(const side of [-1,1])f.beam(v(x+side*r*.15,y-r*1.18,z),v(x+side*r*.12,y-r*1.55,z),.041,'#715c4a');
 }
 // Marsh sedges trace the actual waterline and describe the edge through the lake sweep.
 const grass=[],colors=[];
 for(let i=0;i<5400;i++){
  const a=rng()*tau,k=.89+rng()*.24,x=55+38*k*Math.cos(a),z=8+49*k*Math.sin(a);
  if(noise(x*.12+2,z*.12)<.45||Math.abs(z-4)<2&&x<46)continue;
  const by=groundHeightAt(x,z);
  if(by<lakeLevel-.26 || by>lakeLevel+.32)continue;
  const h=.19+rng()*.64,c=new T.Color(greens[i%4]);
  for(let j=0;j<4;j++){
   const u=rng()*tau,dx=Math.cos(u)*.035,dz=Math.sin(u)*.035;
   grass.push(x-dx,by,z-dz,x+dx,by,z+dz,x+.13*Math.sin(u),by+h*rng()+.16,z+.18*Math.cos(u));
   colors.push(c.r*.54,c.g*.58,c.b*.54,c.r*.6,c.g*.64,c.b*.6,c.r*1.3,c.g*1.3,c.b);
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(grass,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 const reeds=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));scene.add(reeds);f.flush();
}

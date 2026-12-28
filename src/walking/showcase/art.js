import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import {randomSource} from './random.js';
export {randomSource};

// Bake rigid scenery by primitive, retaining small separate groups for
// things the shoulder camera needs to fade independently.
const cube=new T.BoxGeometry(), round=new RoundedBoxGeometry(1,1,1,1,.042);
const ball=new T.IcosahedronGeometry(.5,0), crown=new T.IcosahedronGeometry(.5,1);
const cylinder=new T.CylinderGeometry(.5,.5,1,12), spike=new T.CylinderGeometry(.09,.5,1,8);
const up=new T.Vector3(0,1,0);
export function batch(parent,shadows=true) {
  const list=new Map(),tr=new T.Object3D(),dir=new T.Vector3(),paint=new T.Color();
  function add(geo,color) {
    let row=list.get(geo);
    if(!row)list.set(geo,row={matrices:[],colors:[]});
    tr.updateMatrix();
    row.matrices.push(...tr.matrix.elements);
    paint.set(color);row.colors.push(paint.r,paint.g,paint.b);
  }
  function box(color,x,y,z,w,h,d,rx=0,ry=0,rz=0,geo=cube){
    tr.position.set(x,y,z);tr.scale.set(w,h,d);
    tr.rotation.set(rx,ry,rz,'YXZ');add(geo,color);
  }
  function beam(color,x,y,z,tx,ty,tz,r,geo=cylinder){
    tr.position.set((x+tx)/2,(y+ty)/2,(z+tz)/2);
    dir.set(tx-x,ty-y,tz-z);
    tr.scale.set(r,dir.length(),r);
    tr.quaternion.setFromUnitVectors(up,dir.normalize());
    add(geo,color);
  }
  function bake(){
    const mat=new T.MeshStandardMaterial({roughness:.84});
    for(const [geo,row] of list) {
      const mesh=new T.InstancedMesh(geo,mat,row.colors.length/3);
      mesh.instanceMatrix.array.set(row.matrices);
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(row.colors),3);
      mesh.castShadow=shadows;mesh.receiveShadow=true;
      parent.add(mesh);
    }
    list.clear();
    return mat;
  }
  return {box,beam,bake,ball,round,crown,spike,cylinder};
}

// A fine grain in world units breaks up broad planes. Screen derivatives
// suppress distant masonry joints before they begin to sparkle.
export function weathered(mat,stone=false){
  mat.customProgramCacheKey=()=>stone?'courses':'grain';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vStone;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 wp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
      #endif
      vStone=(modelMatrix*wp).xyz;`);
    shader.fragmentShader='varying vec3 vStone;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 face=abs(cross(dFdx(vStone),dFdy(vStone)));
      vec2 uv=face.y>max(face.x,face.z)?vStone.xz:vec2(face.x>face.z?vStone.z:vStone.x,vStone.y);
      vec2 q=uv*vec2(.98,1.96);
      q.x+=.5*mod(floor(q.y),2.);
      vec2 e=abs(fract(q+.5)-.5);
      float aa=length(fwidth(uv));
      float joint=1.-smoothstep(.004,.018+aa,min(e.x,e.y*.5));
      vec2 cell=floor(q);
      float stain=fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
      float grain=fract(52.982*fract(dot(floor(uv*91.),vec2(.06711,.005837))));
      float nearDetail=1.-smoothstep(.01,.15,aa);
      diffuseColor.rgb*=1.+(grain-.5)*.073*nearDetail
        +${stone?'(stain-.5)*.088-.21*joint*nearDetail':'0.'};`);
  };
  return mat;
}

export function sign(parent,text,x,y,z,w,h,bg='#142d41',ink='#fff3c7',flat=false,angle=0) {
  const c=document.createElement('canvas');c.width=768;c.height=144;
  const g=c.getContext('2d');
  if(bg){g.fillStyle=bg;g.fillRect(0,0,768,144);}
  g.textAlign='center';g.fillStyle=ink;g.font='italic 900 95px Arial';
  g.fillText(text,384,107,706);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,transparent:!bg,depthWrite:!!bg}));
  mesh.receiveShadow=true;mesh.position.set(x,y,z);mesh.rotation.set(flat?-Math.PI/2:0,angle,0,'YXZ');
  parent.add(mesh);
}

export function paving(parent,x,y,z,w,d,colour) {
  const c=document.createElement('canvas');c.width=c.height=1024;
  const g=c.getContext('2d'),rand=randomSource(9);
  g.fillStyle='#857872';g.fillRect(0,0,1024,1024);
  for(let row=0;row<16;row++)for(let col=-1;col<8;col++){
    const u=col*128+row%2*64,v=row*64;
    const l=64+rand()*15;
    g.fillStyle='hsl(35 17% '+l+'%)';g.fillRect(u+1,v+1,126,62);
    g.fillStyle='#fff5';g.fillRect(u+1,v+1,126,1.5);g.fillRect(u+1,v+1,1.6,62);
    for(let i=0;i<30;i++){
      g.fillStyle=rand()>.5?'#8c765d14':'#ffffff1c';g.fillRect(u+rand()*126,v+rand()*62,rand()*8,rand()*4);
    }
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/6.4,d/6.4);
  const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({color:colour,map,roughness:.86}));
  m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.receiveShadow=true;parent.add(m);
}

// Curved fronds built as separate leaflets with two planes of light.
export function palm(a,x,y,z,h,seed){
  const {box,beam,crown,cylinder}=a,angle=seed*1.26;
  let px=x,py=y,pz=z;
  for(let j=1;j<=8;j++){
    const t=j/8,dx=x+.11*h*t*t*Math.sin(angle),dz=z+.11*h*t*t*Math.cos(angle);
    beam(j%2?0x936548:0xab7651,px,py,pz,dx,y+h*t,dz,h*(.058-.018*t));
    px=dx;pz=dz;py=y+h*t;
    box(0x6a4c37,px,py,pz,h*(.059-.018*t),.07,h*(.059-.018*t),0,0,0,cylinder);
  }
  const greens=[0x206544,0x367e43,0x57a134,0x87c442,0xbed650];
  for(let j=0;j<13;j++){
    const theta=j*2.4+angle,dx=Math.cos(theta),dz=Math.sin(theta),len=Math.min(4,h*.49)*(1-j*.028);
    let ax=px,ay=py,az=pz;
    for(let n=1;n<=6;n++){
      const t=n/6,r=len*t,xx=px+dx*r,zz=pz+dz*r,yy=py+len*t*(.78-t+j*.076);
      const hue=greens[Math.floor((j+n%3)*.31)];
      beam(hue,ax,ay,az,xx,yy,zz,len*.022);
      for(const s of [-1,1]){
        const width=len*(.155-.075*t)*Math.sin((t+.06)*2.65);
        box(hue,(ax+xx)/2+s*dz*width*.4,(ay+yy)/2-width*.24,(az+zz)/2-s*dx*width*.4,
          len*.32,len*.035,width*1.52,.41*s,-theta-s*.38,Math.atan2(yy-ay,len/6),a.ball);
      }
      ax=xx;ay=yy;az=zz;
    }
  }
  box(0x7a542c,px,py,pz,.86,.74,.86,0,angle,0,crown);
}

export function garden(a,x,y,z,w,seed) {
  const rand=randomSource(seed+490),{box,crown,spike}=a;
  for(let j=0;j<7;j++){
    const dx=x+(rand()-.5)*w, dz=z+(rand()-.5)*.88, r=.55+rand()*.7;
    box([0x316e44,0x669b37,0x227451,0x9bb842][j%4],dx,y+r*.23,dz,r,r*.84,r,0,rand()*6,0,crown);
    for(let n=0;n<4;n++){
      const u=rand()*6.28;
      box(n===0?0xe73864:n===1?0xff825a:0xa0cc3f,dx+Math.sin(u)*.32,y+r*.48,dz+Math.cos(u)*.32,
        .23,.45,.19,.8,u,0,spike);
    }
  }
}

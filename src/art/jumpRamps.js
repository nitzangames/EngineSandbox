import * as THREE from 'three';
import { jumpRamps } from '../carJumps.js';

const navy='#142c4a',white='#f5faff';
function paint(w,h,scale){
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/w,canvas.height/h);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  return {ctx,map};
}

function deck(p) {
  const {w,color,front,back,backY}=p;
  const length=Math.hypot(front-back,backY);
  const {ctx:g,map}=paint(w,length,112);
  g.fillStyle=navy;g.fillRect(0,0,w,length);
  // Painted steel panels with alternating edge blocks and recessed bolts.
  for(let i=0;i<8;i++){
    const y=i*length/8;
    g.fillStyle=i%2?'#2d5076':'#30567c';
    g.fillRect(.48,y+.026,w-.96,length/8-.033);
    g.fillStyle=i%2?color:white;
    for(const x of [.065,w-.42])g.fillRect(x,y+.025,.35,length/8-.05);
    g.fillStyle=navy;
    for(const x of [.64,w-.64])for(const dy of [.15,length/8-.15]){
      g.beginPath();g.arc(x,y+dy,.034,0,Math.PI*2);g.fill();
    }
  }
  for(const x of [.47,w-.54]){g.fillStyle=white;g.fillRect(x,0,.07,length)}
  g.fillStyle=color;g.fillRect(.54,.06,w-1.08,.22);
  g.textAlign='center';g.fillStyle=white;g.font='italic 900 1.22px Arial';
  g.fillText(backY.toFixed(1)+' m',w/2,1.7);
  for(let i=0;i<3;i++){
    const y=2.3+i*(length-2.3)/3;
    g.fillStyle=color;g.beginPath();
    g.moveTo(w/2,y);g.lineTo(w-1.28,y+1.04);g.lineTo(w-1.28,y+1.93);
    g.lineTo(w/2,y+.89);g.lineTo(1.28,y+1.93);g.lineTo(1.28,y+1.04);g.closePath();g.fill();
  }
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,length),new THREE.MeshStandardMaterial({map,roughness:.77}));
  mesh.position.set(p.x,backY/2,(front+back)/2);
  mesh.rotation.x=Math.atan2(backY,front-back)-Math.PI/2;
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

function housing(p){
  const {w,color,front,back,backY:h}=p;
  const length=front-back;
  const {ctx:g,map}=paint(length,h,72);
  g.fillStyle=navy;g.fillRect(0,0,length,h);
  for(let i=0;i<8;i++){
    const x=i*length/8;
    g.fillStyle='#294767';g.fillRect(x+.045,0,length/8-.09,h-.15);
    g.strokeStyle='#45698a';g.lineWidth=.13;
    g.beginPath();g.moveTo(x+.06,h-.14);g.lineTo(x+length/8-.06,(i+1)*h/8);g.stroke();
  }
  g.strokeStyle=color;g.lineWidth=.16;
  g.beginPath();g.moveTo(0,.1);g.lineTo(length,h+.1);g.stroke();
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute([
    -w/2,0,front,-w/2,0,back,-w/2,h,back, w/2,0,front,w/2,0,back,w/2,h,back,
    -w/2,0,back,w/2,0,back,-w/2,h,back,w/2,h,back
  ],3));
  geom.setAttribute('uv',new THREE.Float32BufferAttribute([
    1,0,0,0,0,1, 1,0,0,0,0,1, 0,0,1,0,0,1,1,1
  ],2));
  geom.setIndex([0,2,1,3,4,5,6,8,7,7,8,9]);geom.computeVertexNormals();
  const mesh=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({map,roughness:.84}));
  mesh.position.x=p.x;mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// Run-up stripes and distance marks share one transparent floor decal.
// Keep the far straight of the oval clear between lip and landing zone.
function markings(){
  const {ctx:g,map}=paint(32,122,32);
  g.translate(16,122);
  for(const {x,w,front,back,color} of jumpRamps){
    for(const side of [-1,1]){
      const edge=x+side*(w/2-.32);
      for(let z=front;z< -9;z+=3){
        g.fillStyle=navy;g.fillRect(edge-.13,z,.26,1.96);
        g.fillStyle=color;g.fillRect(edge-.07,z,.14,1.96);
      }
      for(let d=16;d<=80;d+=2){
        const width=d%10===0?1.55:.42;
        const start=side<0?edge:edge-width;
        g.fillStyle=navy;g.fillRect(start,back-d-.09,width,.18);
        if(d%10===0){
          g.fillStyle=color;g.fillRect(start,back-d-.21,width,.12);
          g.fillStyle=navy;g.font='italic 900 .95px Arial';g.textAlign='center';
          g.fillText(String(d),start+width/2,back-d+1.02);
        }
      }
    }
  }
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(32,122),new THREE.MeshStandardMaterial({
    map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }));
  mesh.rotation.x=-Math.PI/2;mesh.position.z=-61;mesh.receiveShadow=true;
  return mesh;
}

export function createJumpRamps(){
  const group=new THREE.Group();
  for(const p of jumpRamps)group.add(deck(p),housing(p));
  group.add(markings());
  return group;
}

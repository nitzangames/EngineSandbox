import * as T from 'three';
import { BARRIER, FENCE, LAMP, laneX } from './motorPark.js';
import { STEP } from './controller.js';

export function paintLane(g,centreZ){
  g.save();
  g.translate(laneX,-centreZ);
  g.fillStyle='#26456372';g.fillRect(-3.36,-59,6.72,61);
  g.strokeStyle='#fff';g.lineWidth=.1;g.setLineDash([]);
  for(const s of [-1,1]){
    g.fillStyle='#193b60';g.fillRect(s*3.35-.13,-59,.26,61);
    g.fillStyle='#ffb233';
    for(let j=-58;j<2;j+=2)g.fillRect(s*3.35-.13,j,.26,1);
  }
  g.textAlign='center';g.textBaseline='middle';
  for(const z of [-17,-27,-38,-52]){
    g.fillStyle='#fff';
    g.font='italic 900 1.2px Arial';g.fillText('0'+([-17,-27,-38,-52].indexOf(z)+1),0,z+3);
    g.lineWidth=.23;
    for(let n=0;n<2;n++){
      g.beginPath();g.moveTo(-1.55,z+4.65+n*.7);g.lineTo(0,z+4.15+n*.7);g.lineTo(1.55,z+4.65+n*.7);g.stroke();
    }
  }
  g.fillStyle='#18385e';g.fillRect(-2.65,-9.7,5.3,1.16);
  g.fillStyle='#ffc440';g.font='italic 900 .71px Arial';g.fillText('SMASH RUN',0,-9.08);
  g.fillStyle='#ffd961';
  for(let i=0;i<19;i++)g.fillRect(-7+i*1.25,-1.24,.7,.11);
  g.translate(0,-77);
  for(const radius of [11,17]){
    g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.strokeStyle='#153556';g.lineWidth=.42;g.stroke();
    g.setLineDash([1.2,1.2]);g.strokeStyle='#ffbd3d';g.lineWidth=.31;g.stroke();g.setLineDash([]);
  }
  g.fillStyle='#203f61';g.beginPath();g.arc(0,0,5,0,Math.PI*2);g.fill();
  g.font='italic 900 1.15px Arial';g.fillStyle='#fff';g.fillText('DRIFT',0,-.55);
  g.font='italic 900 .84px Arial';g.fillStyle='#ffcb4b';g.fillText('CIRCLE',0,.68);
  g.restore();
}

// Author once in the same frame as the solid. All planks, reflective
// strips, feet and lamp fittings share one instanced box draw.
export function parkView(scene,park){
  const pieces=[];
  const navy=0x18314c,yellow=0xffae19,white=0xf5f7ea,orange=0xf5531d;
  for(let i=0;i<park.list.length;i++){
    const {part:p,style}=park.list[i];
    const box=(x,y,z,w,h,d,color,angle=0,body=0)=>
      pieces.push({prop:i,x,y,z,w,h,d,color,angle,body});
    if(style===BARRIER){
      for(const sign of [-1,1]){
        const x=sign*(p.w/2-.37);
        box(x,.39,0,.11,.76,.12,navy,0,sign);
        box(x,.05,0,.4,.1,p.d,navy,0,sign);
        box(x,.99,0,.17,.14,.13,yellow,0,sign);
      }
      box(0,.69,0,p.w,.47,.15,orange);
      box(0,.39,0,p.w,.08,.11,navy);
      for(let n=-3;n<=3;n++)for(const sign of [-1,1])
        box(n*.344,.69,.081*sign,.165,.472,.018,white,-.42);
    }else if(style===FENCE){
      for(const x of [-1.71,1.71])box(x,p.h/2,-.05,.12,p.h,.12,navy,0,Math.sign(x)*14);
      for(const y of [.29,.96])box(0,y,0,p.w,.125,.078,0x90512e,0,y>.5?15:16);
      for(let k=0;k<13;k++){
        const x=(k-6)*.294;
        box(x,.65,.075,.266,p.h-.05,.071,[0xeaa05d,0xcb7942,0xe38b4b][k%3],0,k+1);
        for(const y of [.29,.96])box(x,y,.116,.038,.038,.012,navy,0,k+1);
      }
    }else{
      box(0,.16,0,.42,.32,.42,navy);
      box(0,2.42,0,.148,4.48,.148,navy);
      box(0,.66,0,p.w,.81,p.d,yellow);
      for(const y of [.42,.73,1.04])box(0,y,0,p.w+.01,.115,p.d+.01,navy);
      box(-.38,4.52,0,.97,.12,.14,navy,-.32);
      box(-1.05,4.66,0,.82,.17,.39,navy);
      box(-1.05,4.56,0,.74,.061,.34,0xffed9b);
      box(0,2.87,0,.45,.61,.18,yellow);
      box(0,2.87,.1,.26,.085,.04,navy,-.74);
    }
  }
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.66}),pieces.length);
  mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
  const part=new T.Object3D(),fragment=new T.Object3D(),color=new T.Color();
  for(let k=0;k<pieces.length;k++)mesh.setColorAt(k,color.setHex(pieces[k].color));
  scene.add(mesh);
  const axis=new T.Vector3();
  let moving=true,old=-1;
  return (alpha)=>{
    if(!moving && old===park.smashed)return;
    old=park.smashed;moving=false;
    for(let k=0;k<pieces.length;k++){
      const b=pieces[k],i=b.prop,{part:p,style}=park.list[i];
      const t=Math.min(2.6,Math.max(0,park.age[i]-(1-alpha)*STEP));
      fragment.position.set(p.x,0,p.z);fragment.quaternion.identity();
      part.position.set(b.x,b.y,b.z);part.rotation.set(0,0,b.angle);
      part.scale.set(b.w,b.h,b.d);
      if(park.age[i]){
        moving ||= t<2.6;
        const vx=park.vx[i],vz=park.vz[i],speed=Math.hypot(vx,vz)||1;
        if(style===LAMP){
          const f=Math.min(1,t/.36),bounce=Math.max(0,t-.36);
          // The post shears at its base and glances off the bonnet.
          axis.set(vz+.8*vx,0,-vx+.8*vz).normalize();
          fragment.quaternion.setFromAxisAngle(axis,Math.PI/2*f-.12*Math.max(0,Math.sin(14*bounce))*Math.exp(-6*bounce));
          const fly=1-Math.exp(-7*t);
          fragment.position.set(p.x+(vx*.14-2*vz/speed)*fly,.17*f+.45*fly*(1-fly),p.z+(vz*.14+2*vx/speed)*fly);
        }else{
          const seed=i*3.1+b.body*41.7;
          const fly=Math.min(1,t/(.63+.17*Math.cos(seed)));
          const slide=(1-Math.exp(-2.25*t))*(.32+.09*Math.sin(seed));
          const spread=Math.sin(seed*13)*2.65*fly;
          const cx=style===FENCE && b.body>0 && b.body<=13?(b.body-7)*.294:0;
          part.position.x-=cx;part.position.y-=.65;
          const bounce=.24*Math.abs(Math.sin(14*t))*Math.exp(-3*t);
          fragment.position.set(p.x+cx+vx*slide+spread*vz/speed,
            .65*(1-fly)+(.13+bounce)*fly+fly*(1-fly)*(4+Math.sin(seed)),
            p.z+vz*slide-spread*vx/speed);
          fragment.rotation.set(Math.PI*1.5*fly,0,Math.cos(seed)*2*fly,'YXZ');
          fragment.rotateOnWorldAxis(axis.set(0,1,0),Math.sin(seed)*fly);
        }
      }
      fragment.updateMatrix();part.updateMatrix();
      mesh.setMatrixAt(k,part.matrix.premultiply(fragment.matrix));
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}

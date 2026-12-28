import * as T from 'three';
import { LAUNCHER,SHOTGUN,MACHINE_GUN,muzzleDepth,weapons } from './equipment.js';
import { casingFlight } from './ground.js';
import { capacity,CONCRETE,TARGET } from './impacts.js';

const up=new T.Vector3(0,1,0),front=new T.Vector3(0,0,1);
const clamp=T.MathUtils.clamp;
function pool(root,geometry,material,size){
  const m=new T.InstancedMesh(geometry,material,size);
  m.frustumCulled=false;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.count=0;
  root.add(m);
  return m;
}

// A single draw for wisps from the muzzle and the impact. Rotate soft
// camera-facing quads in view space so neither edge turns into a line.
function clouds(root,limit,light=false){
  const geometry=new T.InstancedBufferGeometry();
  const quad=new T.PlaneGeometry(1,1);
  geometry.setIndex(quad.index);
  geometry.setAttribute('position',quad.attributes.position);
  const point=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
  const tint=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('centerSize',point);
  geometry.setAttribute('tint',tint);
  const m=new T.Mesh(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:light?T.AdditiveBlending:T.NormalBlending,
    vertexShader:`
      attribute vec4 centerSize, tint;
      varying vec2 uvp;
      varying vec4 paint;
      void main(){
        vec4 p=modelViewMatrix*vec4(centerSize.xyz,1.);
        p.xy+=position.xy*centerSize.w;
        uvp=position.xy*2.;
        paint=tint;
        paint.a*=smoothstep(.08,.47,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 uvp;
      varying vec4 paint;
      void main(){
        vec2 v=uvp;
        float r=dot(v,v);
        float a=max(0.,1.-r);
        ${light ? 'a=a*a*a*a;' : `
          vec2 warp=v+vec2(sin(6.*v.y),cos(5.*v.x))*.18;
          float eddy=sin(13.*warp.x+sin(11.*warp.y))*sin(9.*warp.y-5.*warp.x);
          a=a*a*(.81+.15*eddy+.08*sin(warp.x*24.+warp.y*18.));`}
        gl_FragColor=vec4(paint.rgb,paint.a*a);
        #include <colorspace_fragment>
      }`
  }));
  m.frustumCulled=false;m.renderOrder=light?4:3;
  root.add(m);
  let count=0;
  function add(p,size,c,opacity){
    if(count===limit)return;
    point.setXYZW(count,p.x,p.y,p.z,size);
    tint.setXYZW(count++,c.r,c.g,c.b,opacity);
  }
  function flush(){
    m.visible=count>0;geometry.instanceCount=count;
    if(count)point.needsUpdate=tint.needsUpdate=true;
    count=0;
  }
  return {add,flush};
}

function chipMap(){
  const size=64,pixels=new Uint8Array(size*size*4);
  for(let i=0;i<pixels.length;i+=4){
    const x=(i/4%size+.5)/32-1,y=((i>>8)+.5)/32-1;
    const a=Math.atan2(y,x),noise=Math.sin(i*4.3)*Math.cos(i*13.4);
    const r=Math.hypot(x,y)*(1+.12*Math.cos(a*7)+.08*Math.sin(a*13)+noise*.16);
    const chip=r<.42+.09*Math.sin(11*a)+.08*noise;
    const v=r<.27 ? 4 : chip ? 144+noise*68 : 16;
    pixels[i]=pixels[i+1]=pixels[i+2]=v;
    pixels[i+3]=r<.27?255:chip?218:Math.max(0,1-r*1.22)*194;
  }
  const map=new T.DataTexture(pixels,size,size);
  map.needsUpdate=map.generateMipmaps=true;
  map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;
  return map;
}
const scuff=chipMap();
const sand=new T.Color(0xcbbcaa),haze=new T.Color(0x888890),flame=new T.Color(0xff6514),core=new T.Color(0xfff4b6);
const gasSize=[0,.74,1.04,1.38,1.55,.70];
const shellCount=48;
const ejectDelay=[0,.025,.012,.207,0,.012];

export function createShotEffects(root,k,rocket,surfaces){
  const hazePool=clouds(root,120),flare=clouds(root,40,true);
  const marks=pool(root,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:scuff,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }),capacity);
  marks.renderOrder=2;
  const debris=pool(root,new T.OctahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),160);
  const o=new T.Object3D(),dir=new T.Vector3(),n=new T.Vector3(),p=new T.Vector3(),c=new T.Color();
  const h=k.impacts;
  function hits(time){
    let holes=0,bits=0;
    for(let j=h.total-1;j>=Math.max(0,h.total-capacity);j--){
      const i=j%capacity,t=Math.max(0,time-h.time[i]);
      if(t>10)break;
      const dust=h.kind[i]===CONCRETE;
      n.set(h.nx[i],h.ny[i],h.nz[i]);
      p.set(h.x[i],h.y[i],h.z[i]);
      if(h.kind[i]!==TARGET){
        o.position.copy(p).addScaledVector(n,dust?(n.y>.9?.013:.021):.008);
        o.quaternion.setFromUnitVectors(front,n);o.rotateZ(j*2.4);
        const size=(dust?.118:.077)*(1-.11*Math.cos(j))*Math.min(1,10-t);
        o.scale.set(size,size,1);
        o.updateMatrix();marks.setMatrixAt(holes++,o.matrix);
      }
      if(t>.46)continue;
      if(dust){
        o.position.copy(p).addScaledVector(n,.034+.43*t);
        o.position.y+=t*.38;
        hazePool.add(o.position,.26+t*1.19,sand,.65*(1-t/.46)**2);
      }
      const life=dust?.32:.194;
      if(t>=life)continue;
      const fade=1-t/life;
      if(!dust && t<.08)flare.add(p,.35,flame,(1-t/.08)*.84);
      for(let s=0;s<(dust?5:9) && bits<160;s++){
        const u=s*2.4+j*1.42;
        dir.set(Math.sin(u),.31+Math.cos(u*2.7),Math.cos(u));
        dir.addScaledVector(n,.23+.38*Math.cos(u*.52)**2-dir.dot(n)).normalize()
          .multiplyScalar((dust?1.15:3.11)*(1+.52*Math.sin(u*7)));
        o.position.copy(p).addScaledVector(n,.023).addScaledVector(dir,t);
        o.position.y-=t*t*4.9;
        if(o.position.y<0)continue;
        dir.y-=9.8*t;
        o.quaternion.setFromUnitVectors(up,dir.normalize());
        if(dust){
          o.scale.set(.011,.021,.013).multiplyScalar(fade);
          c.copy(sand).multiplyScalar(.64+.49*Math.sin(u));
        }else{
          o.scale.set(.006,.056,.006).multiplyScalar(fade);
          c.setRGB(1,.26+.72*fade,.013+.45*fade**3);
        }
        o.updateMatrix();debris.setMatrixAt(bits,o.matrix);debris.setColorAt(bits++,c);
      }
    }
    marks.count=holes;debris.count=bits;
    if(holes)marks.instanceMatrix.needsUpdate=true;
    if(bits)debris.instanceMatrix.needsUpdate=debris.instanceColor.needsUpdate=true;
  }
  const launch=new T.Vector3(),end=new T.Vector3(),forward=new T.Vector3(0,0,-1);
  const soot=new T.Color(0x635e61);
  function exhaust(time){
    rocket.visible=k.rocket>0;
    if(!rocket.visible && !k.blast)return;
    const t=Math.max(0,k.flight-k.rocket+(k.blast?.53-k.blast:0)+time-k.time);
    end.set(k.toX,k.toY,k.toZ);
    dir.subVectors(end,launch).normalize();
    if(rocket.visible){
      rocket.position.lerpVectors(launch,end,clamp(t/k.flight,0,1));
      rocket.quaternion.setFromUnitVectors(forward,dir);
      p.copy(rocket.position).addScaledVector(dir,-.18);
      for(let j=0;j<5;j++){
        flare.add(p,.21+.021*j,j<2?core:flame,1-j*.13);
        p.addScaledVector(dir,-.052);
      }
    }
    // Pin smoke to points already crossed by the rocket. At impact the
    // trail keeps dispersing while the leading cloud rolls up and out.
    const index=Math.floor(Math.min(t,k.flight)*75);
    for(let j=index;j>=0 && t-j/75<.48;j--){
      const age=t-j/75;
      p.lerpVectors(launch,end,j/(75*k.flight));
      p.y+=age*(.46+.18*Math.cos(j*1.92));
      p.x+=age*.21*Math.sin(j*2.4);
      hazePool.add(p,.41+age*1.28,haze,.63*(1-age/.48));
    }
    if(!k.blast)return;
    const u=clamp((t-k.flight)/.53,0,1),radius=.31+2.15*(1-(1-u)**4);
    flare.add(end,4.7,core,(1-u)**6);
    for(let j=0;j<17;j++){
      const a=j*2.4;
      p.set(Math.sin(a),Math.cos(a*2.3),Math.cos(a)).multiplyScalar(radius*(.69+.3*Math.cos(j))).add(end);
      p.y+=1.05*u*u;
      hazePool.add(p,1+1.6*radius,soot,Math.min(.65,u*5)*(1-u));
      if(u<.7){
        hazePool.add(p,1.1+radius,flame,(1-u/.7)**2);
        flare.add(p,1.46*radius,j%4?flame:core,(1-u/.7)**3);
      }
    }
  }

  // These positions are visual only. Sample the animated port once, then
  // let the brass travel independently of subsequent turns and swaps.
  const body=pool(root,new T.CylinderGeometry(1,1,1,10),new T.MeshStandardMaterial({roughness:.29,metalness:.44}),shellCount);
  const rim=pool(root,new T.CylinderGeometry(1,1,1,10),new T.MeshStandardMaterial({color:0xffcb66,roughness:.3,metalness:.38}),shellCount);
  const id=new Uint8Array(shellCount),born=new Float64Array(shellCount),landing=new Float32Array(shellCount);
  const muzzle=new Float32Array(shellCount*3),axis=new Float32Array(shellCount*3);
  const origin=new Float32Array(shellCount*3),velocity=new Float32Array(shellCount*3);
  let last=0,previousTime=0;
  function pose(pos,rot,a,visible){
    const time=a.time;
    if(k.shots<last || time<previousTime){id.fill(0);last=0;}
    previousTime=time;
    const slot=k.shots%shellCount;
    const r=weapons[k.source-1];
    const fired=r && k.shots!==last && a.item===r.id && visible>.4 && a.shotAge<.4;
    if(fired){
      last=k.shots;
      id[slot]=r.id;born[slot]=k.time-k.carry.shotAge;
      p.set(r.id===LAUNCHER?.042*a.side:0,r.height,-muzzleDepth(r.id)).applyQuaternion(rot).add(pos).toArray(muzzle,slot*3);
      dir.set(0,0,-1).applyQuaternion(rot).toArray(axis,slot*3);
      if(r.id===LAUNCHER)launch.copy(p).addScaledVector(dir,.16);
    }
    // Keep sampling the port until the pump opens, even while strafing.
    if(r && a.item===r.id && id[slot]===r.id && (fired || a.shotAge<=ejectDelay[r.id])){
      const side=Math.sign(a.side)||1;
      p.set(.033*side,r.height,r.id===SHOTGUN?-.092:-.047).applyQuaternion(rot).add(pos).toArray(origin,slot*3);
      dir.set(side*(1.38+.48*Math.sin(last*2.3)),1.25+.41*Math.cos(last*4.5),.58+.43*Math.sin(last))
        .applyQuaternion(rot).toArray(velocity,slot*3);
      landing[slot]=casingFlight(p.x,p.y-(r.id===SHOTGUN?.012:.007),p.z,dir.x,dir.y,dir.z,surfaces);
    }
    let count=0;
    for(let i=0;i<shellCount;i++){
      if(!id[i])continue;
      const age=Math.max(0,time-born[i]),size=gasSize[id[i]];
      if(age>3.1)continue;
      if(age<.54){
        const fade=1-age/.54;
        dir.fromArray(axis,i*3);
        for(let s=0;s<3;s++){
          p.fromArray(muzzle,i*3).addScaledVector(dir,(.028+s*.059+age*(.44+s*.18))*size);
          p.y+=age*(.32+.63*age)+.023*Math.cos(i+s);
          p.x+=Math.sin(s*4+i)*(.027+age*.15);
          hazePool.add(p,(.156+age*.81+s*.026)*size,haze,.53*fade*fade);
        }
      }
      const t=age-ejectDelay[id[i]];
      if(id[i]===LAUNCHER || t<0)continue;
      const shell=id[i]===SHOTGUN;
      const width=shell?.012:.007,length=shell?.067:id[i]===MACHINE_GUN?.047:.025;
      p.fromArray(origin,i*3);dir.fromArray(velocity,i*3);
      const flight=landing[i],ground=p.y+dir.y*flight-4.9*flight*flight;
      const after=clamp(t-flight,0,.24),bounce=clamp(t-flight-.24,0,.09);
      const spin=Math.min(t,flight)+.51*after+.24*bounce;
      // Limit lateral roll on a narrow tread or the lip of a platform.
      o.position.copy(p).addScaledVector(dir,ground>width+.001 ? Math.min(t,flight) : spin);
      o.position.y=t<flight ? p.y+dir.y*t-4.9*t*t : ground+4.9*(after*(.24-after)+bounce*(.09-bounce));
      const rest=Math.PI*(Math.floor(flight*26/Math.PI)+.5);
      o.rotation.set(0,i*2.4+spin*12,T.MathUtils.lerp(spin*26,rest,clamp(after*5,0,1)),'YXZ');
      const fade=clamp((3-t)*3,0,1);
      o.scale.set(width,length,width).multiplyScalar(fade);o.updateMatrix();
      body.setMatrixAt(count,o.matrix);body.setColorAt(count,c.setHex(shell?0xbf2921:0xe9ae46));
      const lip=shell?.014:.004;
      o.translateY((lip-length)*.5*fade);
      o.scale.set(width*1.12,lip,width*1.12).multiplyScalar(fade);o.updateMatrix();
      rim.setMatrixAt(count++,o.matrix);
    }
    body.count=rim.count=count;
    if(count)body.instanceMatrix.needsUpdate=rim.instanceMatrix.needsUpdate=body.instanceColor.needsUpdate=true;
    exhaust(time);
    hits(time);
    if(r && a.item===r.id && visible>.7 && a.shotAge<.066){
      const size=gasSize[r.id]*(1-a.shotAge/.066)**.72;
      const phase=k.shots*2.4;
      for(let i=0;i<11;i++){
        const ray=i>4,theta=phase+i*2.4;
        const d=ray?(.048+.036*Math.sin(i*1.36))*size:0;
        p.set((r.id===LAUNCHER?.042*a.side:0)+d*Math.cos(theta),r.height+d*Math.sin(theta),
          -muzzleDepth(r.id)-(ray?.098+.052*Math.cos(i):.014+i*.056)*size).applyQuaternion(rot).add(pos);
        if(i<5)hazePool.add(p,(.22-.018*i)*size,flame,.83);
        flare.add(p,(ray?.096:.168-.016*i)*size,i<3?core:flame,ray?.66:.91);
      }
      flare.add(p,.55*size,flame,.13);
    }
    hazePool.flush();flare.flush();
  }
  return pose;
}

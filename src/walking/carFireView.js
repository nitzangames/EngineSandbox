import * as T from 'three';
import { tyreEffects } from './tyreView.js';
import { rolloverSeconds } from '../carFire.js';
import { carTypes } from '../cars.js';
import { STEP } from './controller.js';

const {smoothstep}=T.MathUtils;
const seed=(n)=>.5+.5*Math.sin(n*741.72+4.38);

// A tiled noise field breaks up both the flame edge and the billowing smoke.
// Sample at three scales instead of computing noise per fragment per layer.
function turbulence(){
  const bytes=new Uint8Array(64*64);
  let state=2573;
  for(let i=0;i<bytes.length;i++){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    bytes[i]=state>>>24;
  }
  const map=new T.DataTexture(bytes,64,64,T.RedFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function plumes(scene,limit){
  const g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry();
  g.setIndex(quad.index);g.setAttribute('position',quad.attributes.position);
  const at=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
  const style=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
  g.setAttribute('atSize',at);g.setAttribute('style',style);
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{field:{value:turbulence()}},
    vertexShader:`
      attribute vec4 atSize,style;
      varying vec2 q;
      varying vec3 v;
      void main(){
        vec4 p=modelViewMatrix*vec4(atSize.xyz,1.);
        p.xy+=position.xy*atSize.w*vec2(1.,style.w);
        q=position.xy*2.;
        v=style.xyz;
        v.y*=smoothstep(.25,1.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D field;
      varying vec2 q;
      varying vec3 v;
      void main(){
        vec2 uv=q*vec2(.049,.065)+vec2(v.z*.074,-v.z*.19);
        float turbulence=texture2D(field,uv).r*.58+texture2D(field,uv*2.5).r*.28
          +texture2D(field,uv*5.7).r*.14;
        float r=length(q)+.53*(turbulence-.5);
        float a=(1.-smoothstep(.36,.88,r))*(1.-smoothstep(.84,1.,length(q)));
        float heat=v.x;
        vec3 smoke=mix(vec3(.012,.009,.011),vec3(.154,.148,.16),turbulence*.78+.24*q.y);
        if(heat<0.)smoke=mix(vec3(.59,.66,.7),vec3(1.),turbulence);
        float f=heat+.44*(1.-r)-.21*q.y-.24*turbulence;
        vec3 flame=mix(vec3(.68,.025,.001),vec3(1.,.29,.005),smoothstep(.2,.69,f));
        flame=mix(flame,vec3(1.,.99,.6),smoothstep(.62,1.02,f));
        gl_FragColor=vec4(mix(smoke,flame,smoothstep(.03,.34,f)*step(.01,heat)),v.y*a);
        #include <colorspace_fragment>
      }`
  }));
  mesh.frustumCulled=false;mesh.renderOrder=5;scene.add(mesh);
  let count=0;
  function puff(x,y,z,width,heat,opacity,t,aspect=1){
    if(opacity<.01 || count>=limit)return;
    at.setXYZW(count,x,y,z,width);
    style.setXYZW(count++,heat,opacity,t,aspect);
  }
  function flush(){
    mesh.visible=count>0;g.instanceCount=count;
    if(count)at.needsUpdate=style.needsUpdate=true;
    count=0;
  }
  return {puff,flush};
}

function finish(car){
  const originals=new Map();
  car.traverse(o=>{
    if(o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial){
      const m=o.material;
      originals.set(m,{color:m.color.clone(),emissive:m.emissive.clone(),roughness:m.roughness});
    }
  });
  let charred=false;
  return (destroyed)=>{
    if(charred===destroyed)return;
    charred=destroyed;
    for(const [m,base] of originals){
      m.color.copy(base.color);m.emissive.copy(base.emissive);m.roughness=base.roughness;
      if(charred){
        m.color.multiplyScalar(.045).addScalar(.016);m.emissive.set(0);m.roughness=.95;
      }
    }
  };
}

export function createCarFireView(scene,models,lot){
  const {d,spawns}=lot,n=spawns.length;
  const tracks=tyreEffects(scene,d);
  const smoke=plumes(scene,n*310),paint=models.map(finish);
  const debris=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),n*(56+6*14));
  const bit=new T.Object3D(),color=new T.Color();
  debris.frustumCulled=false;debris.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(debris);
  const glow=models.map(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const g=canvas.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);
    r.addColorStop(0,'#fff');r.addColorStop(.5,'#ffffff88');r.addColorStop(1,'#ffffff00');
    g.fillStyle=r;g.fillRect(0,0,128,128);
    const m=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
      map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false
    }));
    m.rotation.x=-Math.PI/2;m.renderOrder=2;scene.add(m);
    return m;
  });
  return (alpha)=>{
    let count=0;
    tracks(alpha,smoke.puff);
    for(const v of spawns){
      const i=v.id,dead=!!d.wreck[i],light=glow[i],pos=models[i].position;
      paint[i](dead);
      for(let j=i*6;j<i*6+6;j++){
        const age=d.shardAge[j];
        if(!age)continue;
        for(let k=0;k<14;k++){
          const a=k*2.4,r=age*(.5+2.7*seed(j+k)),y=d.shardY[j]+age*(3.4*seed(k+8)-6*age);
          if(y<=.01)continue;
          bit.position.set(d.shardX[j]+r*Math.cos(a),y,d.shardZ[j]+r*Math.sin(a));
          bit.rotation.set(a+age*8,age*23,a-age*12);
          bit.scale.set(.024,.065,.009);bit.updateMatrix();
          debris.setMatrixAt(count,bit.matrix);
          debris.setColorAt(count++,color.setHex(k%2?0xa4efff:0xeafaff));
        }
      }
      light.visible=dead || d.fuse[i]>0;
      const failing=!light.visible && !d.inverted[i] && d.damage[i]>.45;
      if(!light.visible && !d.inverted[i] && !failing)continue;
      const lag=(1-alpha)*STEP;
      const age=dead?d.blastAge[i]:d.burnDuration[i]-d.fuse[i];
      const t=Math.max(0,age-lag);
      const hood=carTypes[v.body].axle;
      const x=dead?d.blastX[i]:pos.x-Math.sin(models[i].rotation.y)*hood;
      const z=dead?d.blastZ[i]:pos.z-Math.cos(models[i].rotation.y)*hood;
      const y=dead?d.blastY[i]:d.y[i]+.85;
      // Use the same plume through ignition. Roof damage increases its
      // density and height before any fire, sparks or reflected light.
      const smokeAge=failing?d.clock-lag:d.inverted[i] && !dead?d.damage[i]*rolloverSeconds+age-lag:t;
      const density=failing?.84*smoothstep(d.damage[i],.45,.98):dead?1-smoothstep(t,1,5):light.visible?1:smoothstep(smokeAge/rolloverSeconds,.12,1);
      if(density>0)for(let k=0;k<14;k++){
        const u=(k/14+smokeAge*.54)%1,a=k*2.4,size=1.25+u*2.8;
        if(!dead && u*1.85>smokeAge)continue;
        const trail=dead?0:Math.min(.55,u*1.85);
        const scale=light.visible?1:.55+.45*density;
        smoke.puff(x+Math.sin(a)*.47+u*u*1.6-trail*d.vx[i],y+.5+u*5*scale,z+Math.cos(a)*.5-trail*d.vz[i],
          size*scale,0,(1-u)*.83*density,k+smokeAge*.45);
      }
      if(!light.visible)continue;
      const growth=dead?1:smoothstep(t,0,.42);
      const flash=dead?Math.max(0,1-t*2.2):0;
      const flicker=.5+.26*Math.sin(31*t)+.18*Math.sin(47*t);
      light.position.set(x,.014,z);
      light.scale.setScalar(dead?7.8+flash*5:4.8+flicker);
      light.material.color.setHex(dead && !flash?0x171519:0xff7310);
      light.material.opacity=dead?.82:growth*(.44+flicker*.21);
      if(dead && t>6)continue;
      if(dead && t<3.3){
        const spread=1-Math.exp(-6*t);
        for(let k=0;k<24;k++){
          const a=k*2.4,h=seed(k),r=spread*(.8+2.6*seed(k+31));
          const heat=Math.max(0,1-t*(1.4+h*.6));
          smoke.puff(x+Math.sin(a)*r,y+spread*h*3+t*1.2,z+Math.cos(a)*r,
            1.8+spread*2.7,heat,(1-smoothstep(t,.55,3.3))*.94,k+t*.65);
        }
        smoke.puff(x,y+.5,z,5+spread*5,1.55,flash,7+t);
      }
      if(!dead || t<1.8){
        for(let k=0;k<18;k++){
          const a=k*2.4,u=(k/18+t*1.62)%1,r=.73*(1-.65*u);
          smoke.puff(x+r*Math.cos(a),y+.14+u*(1.2+seed(k)*.95),z+r*Math.sin(a),
            1.11-.62*u,.95-.67*u,(1-u*u)*(dead?1-smoothstep(t,.55,1.8):growth),k+t,1.86);
        }
      }
      for(let k=0;k<56;k++){
        const a=2.4*k,u=dead?t:(t+seed(k))%1;
        const spark=!dead || k%3!==0;
        if(!dead && k>=17)break;
        if(!dead && u>t)continue;
        const r=dead?(.7+10*seed(k))*u:.7+.4*u;
        const h=dead?(1+9*seed(k+22))*u-6*u*u:u*2.8;
        if(y+h<.02 || u>1.85)continue;
        const w=spark?.015:.076;
        bit.position.set(x+Math.cos(a)*r,y+h,z+Math.sin(a)*r);
        bit.rotation.set(6*u+a,11*u-a,4*u);
        bit.scale.set(w,w*.62,w*(spark?4.5:1.8));bit.updateMatrix();
        debris.setMatrixAt(count,bit.matrix);
        debris.setColorAt(count++,color.setHex(spark?(k%2?0xffc046:0xff5710):0x241f23));
      }
    }
    debris.visible=!!count;debris.count=count;
    if(count)debris.instanceMatrix.needsUpdate=debris.instanceColor.needsUpdate=true;
    smoke.flush();
  };
}

import * as THREE from 'three';
import { marksPerCar } from '../carShots.js';
import { damageSamples, damageStride, damageTuning } from '../cars.js';

const {clamp,smoothstep}=THREE.MathUtils;

// The batches share car-space coordinates, including the two door skins.
// Sample scratches in that frame so they follow an opened door and never
// slide along the body when a damaged car is driven away.
function scuffedFinish(material,holes){
  material.onBeforeCompile=shader=>{
    shader.uniforms.holes={value:holes};
    shader.vertexShader='attribute float crush; varying vec4 panel;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n panel=vec4(position,crush);');
    shader.fragmentShader=`
      uniform vec4 holes[${marksPerCar}];
      varying vec4 panel;
      float grit(vec2 p){
        vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float streak(vec2 p){
        vec2 i=floor(p),u=smoothstep(vec2(0.),vec2(1.),fract(p));
        return mix(mix(grit(i),grit(i+vec2(1,0)),u.x),
                   mix(grit(i+vec2(0,1)),grit(i+vec2(1)),u.x),u.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float worn=0.;
      // Project along the struck face so the perforation hugs curved metal.
      for(int i=0;i<${marksPerCar};i++){
        vec4 hole=holes[i];
        if(hole.w==0.)break;
        vec3 d=panel.xyz-hole.xyz;
        vec3 q=hole.w==1.?d.yzx:hole.w==2.?d.xzy:d;
        if(abs(q.z)>.28)continue;
        float radius=length(q.xy)+.008*(grit(floor(q.xy*340.))-.5);
        float edge=1.-smoothstep(.034,.041,radius);
        vec3 metal=mix(vec3(.006),vec3(.58,.57,.49),smoothstep(.019,.026,radius));
        diffuseColor.rgb=mix(diffuseColor.rgb,metal,edge);
        totalEmissiveRadiance*=1.-edge;
      }
      if(panel.w>.015){
        float along=panel.x+panel.z;
        vec2 q=vec2(along,panel.y+.042*along+.012*sin(16.*along));
        float grain=streak(q*vec2(12.,160.));
        float chip=streak(q*vec2(42.,78.));
        float mark=streak(q*vec2(4.,14.));
        float wear=sqrt(panel.w)*.52+.37*grain+.24*mark+.19*chip;
        worn=smoothstep(.835,.97,wear);
        vec3 metal=mix(vec3(.046,.043,.042),vec3(.36,.39,.42),smoothstep(.72,.96,grain));
        diffuseColor.rgb=mix(diffuseColor.rgb,metal,worn);
        totalEmissiveRadiance*=1.-worn;
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.8,worn);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 crease=cross(dFdx(vViewPosition),dFdy(vViewPosition));
      if(panel.w>.01 && dot(crease,crease)>1.e-16)
        normal=normalize(mix(normal,normalize(crease),min(.86,panel.w*2.6)));
    `);
  };
}

function profile(data,base,u){
  const k=clamp(u+.5,0,1)*(damageSamples-1);
  const a=Math.min(damageSamples-2,Math.floor(k));
  return THREE.MathUtils.lerp(data[base+a],data[base+a+1],k-a);
}

// Keep a pristine copy and rebuild only on a new impact or repair. Body
// panels, seams, stripes, lamps and trim all use the same displacement.
function panelMesh(mesh,spec,holes){
  const geometry=mesh.geometry,position=geometry.getAttribute('position');
  const rest=position.array.slice(),wear=new THREE.BufferAttribute(new Float32Array(position.count),1);
  geometry.setAttribute('crush',wear);
  scuffedFinish(mesh.material,holes);
  const half=spec.length/2,side=spec.width/2;
  return (data,base,repair)=>{
    position.array.set(rest);wear.array.fill(0);
    if(!repair)for(let i=0;i<position.count;i++){
      const x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2];
      const dx=side-Math.abs(x),dz=half-Math.abs(z);
      if(y>spec.deck+.19 || (dx>.34 && dz>.77))continue;
      const band=1-smoothstep(y,spec.deck-.05,spec.deck+.19);
      const end=profile(data,base+(z<0?0:1)*damageSamples,x/spec.width)*(1-smoothstep(dz,.02,.77))*band;
      const door=profile(data,base+(x<0?2:3)*damageSamples,z/spec.length)*(1-smoothstep(dx,.025,.34))*band;
      const dent=Math.max(door,end);
      if(!dent)continue;
      const crease=Math.sin(11*x+8*z+4*y);
      const high=smoothstep(y,spec.deck-.33,spec.deck-.03);
      // Fold the hood behind the bumper. The contact edge itself bends down.
      const ridge=.295-.18*Math.abs(x)+.036*crease;
      const fold=high*(.156*Math.max(0,1-Math.abs(dz-ridge)*5.3)-.04);
      const push=1+.075*crease+.045*Math.sin(26*y-4*z);
      position.setXYZ(i,x-Math.sign(x)*door*damageTuning.crushSide*push,
        y+end*fold+dent*.016*crease,z-Math.sign(z)*end*damageTuning.crushEnd*push);
      wear.setX(i,dent*(1-.66*high));
    }
    position.needsUpdate=wear.needsUpdate=true;
  };
}

export function createCarDamageView(model,spec){
  const holes=new Float32Array(marksPerCar*4);
  let lastCount=0;
  const panels=[];
  function add(node){
    if(node instanceof THREE.Mesh && !node.material.transparent &&
      !/seats|cabin|liner/.test(node.material.name))panels.push(panelMesh(node,spec,holes));
  }
  // Skip the wheel assemblies and the occupant.
  for(const node of model.children)add(node);
  for(const door of model.userData.doors)door.traverse(add);
  let revision=0;
  return (d,i)=>{
    if(lastCount!==d.markCount[i]){
      lastCount=d.markCount[i];
      for(let k=0;k<holes.length;k++)holes[k]=d.marks[i*holes.length+k];
    }
    if(revision===d.damageRevision[i])return;
    revision=d.damageRevision[i];
    for(const apply of panels)apply(d.crush,i*damageStride,revision===0);
  };
}

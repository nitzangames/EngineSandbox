import * as T from 'three';
import {groundHeightAt, groundSpacing, landHeight, lakeRadius, lakeLevel, noise, smooth} from './ground.js';
import {randomSequence} from './forms.js';
import {surfaceNoise} from './surface-noise.js';

// Longer grass occupies the seldom-cut verges. Leave the walks and lawns mown.
const verges = [
  {x:-32,z:-75,rx:37,rz:16}, {x:3,z:-81,rx:27,rz:12},
  {x:91,z:19,rx:13,rz:29}, {x:60,z:59,rx:18,rz:8}
];
function vergeCover(x,z) {
  let inside=0;
  for (const v of verges) {
    const dx=(x-v.x)/v.rx, dz=(z-v.z)/v.rz;
    inside=Math.max(inside,1-dx*dx-dz*dz);
  }
  return smooth(.07,.8,inside + .43*(noise(x*.13,z*.13)-.5));
}

function plantVerges(scene) {
  const random=randomSequence(68129);
  const position=[],color=[];
  const base=new T.Color(),tip=new T.Color(),green=new T.Color('#738044'),straw=new T.Color('#a89b61');
  for (const area of verges) {
    const patches=Math.ceil(area.rx*area.rz*.83);
    for (let i=0;i<patches;i++) {
      const x=area.x+(2*random()-1)*area.rx, z=area.z+(2*random()-1)*area.rz;
      const cover=vergeCover(x,z);
      const ground=groundHeightAt(x,z);
      if (random()>.80*cover || ground<lakeLevel+.37) continue;
      const radius=.26+random()*.92;
      const strawMix=.10+.48*noise(x*.19,z*.19)+.21*random();
      for (let tuft=0;tuft<11;tuft++) {
        const angle=random()*Math.PI*2,r=Math.sqrt(random())*radius;
        const bx=x+r*Math.cos(angle),bz=z+r*Math.sin(angle),by=groundHeightAt(bx,bz)-.012;
        if (by<lakeLevel+.29) continue;
        const height=(.12+.26*random())*cover*(1.1-.32*r/radius);
        base.copy(green).lerp(straw,strawMix).multiplyScalar(.56+.12*random());
        tip.copy(green).lerp(straw,strawMix+.11).multiplyScalar(1.05);
        for (let blade=0;blade<7;blade++) {
          const az=random()*Math.PI*2, dx=Math.cos(az),dz=Math.sin(az),w=.009+random()*.010;
          const bladeHeight=height*(.58+.65*random()), spread=.018+random()*.034;
          const sx=bx+dx*spread,sz=bz+dz*spread;
          position.push(sx-dz*w,by,sz+dx*w,sx+dz*w,by,sz-dx*w,
                        sx+bladeHeight*(.31+.38*dx),by+bladeHeight,sz+bladeHeight*.47*dz);
          color.push(base.r,base.g,base.b,base.r,base.g,base.b,tip.r,tip.g,tip.b);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  const normals=new Float32Array(position.length);
  for(let i=1;i<normals.length;i+=3)normals[i]=1;
  geo.setAttribute('normal',new T.BufferAttribute(normals,3));
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  // Grass receives skylight on either face when viewed against the sun.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  const grass=new T.Mesh(geo,material);grass.receiveShadow=true;scene.add(grass);
}

export function buildMeadow(scene) {
  const span = 1230;
  const geo = new T.PlaneGeometry(span,span,span/groundSpacing,span/groundSpacing);
  geo.rotateX(-Math.PI/2);
  const pos = geo.attributes.position;
  const color = new T.Color(), turf = new T.Color('#598244'), dry = new T.Color('#a4a25e');
  const understory = new T.Color('#456743'), outcrop = new T.Color('#96917b');
  const colors = new Float32Array(pos.count*3), shore = new Float32Array(pos.count);
  for (let i=0; i<pos.count; i++) {
    pos.setY(i,landHeight(pos.getX(i),pos.getZ(i)));
  }
  geo.computeVertexNormals();
  for (let i=0; i<pos.count; i++) {
    const x=pos.getX(i), z=pos.getZ(i), y=pos.getY(i);
    const edge=Math.hypot(x/116,z/120);
    const wood=smooth(1.02,1.55,edge)*smooth(.28,.58,noise(x*.023,z*.023));
    // Wind-exposed slopes dry first. The warp lets moisture follow broad,
    // irregular hollows across the flat portion of the park as well.
    const warp=37*(noise(x*.021-6,z*.021+3)-.5);
    const pasture=noise((.84*x-.54*z+warp)*.034+12,(.54*x+.84*z-warp)*.026-9);
    const exposure=.5*geo.attributes.normal.getX(i)-.35*geo.attributes.normal.getZ(i);
    const dryness=smooth(.28,.84,pasture+.19*exposure+.0013*y);
    color.copy(turf).lerp(dry,.055+.57*dryness+.19*vergeCover(x,z)).lerp(understory,.72*wood);
    color.lerp(outcrop,.59*smooth(.095,.32,1-geo.attributes.normal.getY(i)));
    colors.set([color.r,color.g,color.b],i*3);
    shore[i]=lakeRadius(x,z);
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  geo.setAttribute('shoreRadius',new T.BufferAttribute(shore,1));
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
  material.onBeforeCompile=shader=>{
    shader.uniforms.lakeLevel={value:lakeLevel};
    const varyings='varying vec3 groundPoint; varying float radialDistance;\n';
    shader.vertexShader='attribute float shoreRadius;\n'+varyings+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ngroundPoint=position; radialDistance=shoreRadius;');
    shader.fragmentShader='uniform float lakeLevel;\n'+varyings+surfaceNoise+shader.fragmentShader.replace(
      '#include <color_fragment>', /* glsl */`#include <color_fragment>
      vec2 p=groundPoint.xz;
      vec2 warp=vec2(field(p*.057+15.).x,field(p*.071-13.).x);
      vec2 tuftPoint=p+.65*warp;
      float hummock=field(tuftPoint*.45).x;
      float tufts=field(tuftPoint*2.17+8.2).x*resolved(tuftPoint*2.17);
      // The finer fibres also have irregular lengths and ends.
      vec2 fibres=vec2(p.x*.66-p.y*.75,p.x*.75+p.y*.66)*vec2(8.3,22.7);
      float thatch=field(fibres+warp*.82).x*resolved(fibres);
      diffuseColor.rgb*=1.+.10*hummock+.12*tufts+.16*thatch;
      float aboveWater=groundPoint.y-lakeLevel;
      float bank=1.-smoothstep(1.035,1.105,radialDistance+.016*hummock+.009*tufts);
      float wet=1.-smoothstep(-.035,.30,aboveWater+.035*hummock);
      vec3 gravel=mix(vec3(.37,.30,.19),vec3(.14,.116,.077),wet);
      vec2 pebbleUV=p*15.3;
      gravel*=1.+.12*hummock+.10*tufts+.20*field(pebbleUV).x*resolved(pebbleUV);
      diffuseColor.rgb=mix(diffuseColor.rgb,gravel,bank);`);
  };
  const terrain=new T.Mesh(geo,material);
  terrain.receiveShadow=true;
  scene.add(terrain);
  plantVerges(scene);
}

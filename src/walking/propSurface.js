import * as T from 'three';

// A local art grid shared by the five silhouettes. +u points forward,
// +v points up. The conversion to actor space happens once at export.
export function swatch(rgb,gloss=.57,metal=.16,grain=0) {
  return {color:new T.Color(rgb),gloss,metal,grain};
}

// A single tiled detail map. The red channel holds scuffs, the green
// channel holds flowing grain, and blue breaks up the reflected light.
function surfaceDetail(){
  const size=256, data=new Uint8Array(size*size*4);
  let seed=17;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  for(let y=0;y<size;y++) {
    const row=random();
    for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      const u=x*Math.PI*2/size,v=y*Math.PI*2/size;
      const line=22*v+4*Math.sin(u+2*v)+1.3*Math.cos(3*u-v)+.6*Math.sin(2*u+7*v);
      data[i]=Math.round(167+random()*70+row*16);
      data[i+1]=Math.round(150+Math.sin(line)*39+Math.sin(line*3)*18+Math.cos(line*5)*20+random()*26);
      data[i+2]=Math.round(random()*255);data[i+3]=255;
    }
  }
  for(let i=0;i<250;i++){
    const x=random()*size,y=random()*size,d=random()*1.5-.75,len=random()*13;
    for(let j=0;j<len;j++){
      const k=4*((Math.floor(y+j*d)&255)*size+(Math.floor(x+j)&255));
      data[k]=250;data[k+2]=12;
    }
  }
  const map=new T.DataTexture(data,size,size);
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.needsUpdate=true;
  return map;
}

let shared;
function propFinish() {
  if(shared)return shared;
  const map=surfaceDetail();
  const material=new T.MeshStandardMaterial({vertexColors:true});
  // Preserve the studio's PBR lights, fog and shadow tests. Give small
  // metal bevels a broad sky reflection even on the shaded side.
  material.onBeforeCompile=shader=>{
    shader.uniforms.detailMap={value:map};
    shader.vertexShader='attribute vec4 finish; varying vec4 vFinish; varying vec2 vDetail;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vFinish=finish;
        vDetail=vec2(-position.z+position.x*.47,position.y+position.x*.68)*3.25;`);
    shader.fragmentShader='uniform sampler2D detailMap; varying vec4 vFinish; varying vec2 vDetail;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 pat=texture2D(detailMap,vDetail).rgb;
        diffuseColor.rgb*=mix(.65+.41*pat.r,.42+pat.g*.93,vFinish.z);
        float wear=vFinish.w*(.04+.15*smoothstep(.80,.97,pat.r));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.7,.77),wear);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(1.-vFinish.x+.16*(pat.b-.5),.22,.87);
      `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=vFinish.y;
      `).replace('#include <opaque_fragment>',`
        vec3 eye=normalize(vViewPosition);
        vec3 r=transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
        float fres=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
        float horizon=smoothstep(-.22,.46,r.y);
        float band=1.-smoothstep(.03,.38,abs(dot(r,vec3(.4,.85,-.34))-.42));
        vec3 sky=mix(vec3(.12,.14,.19),vec3(.53,.66,.85),horizon)+.46*band;
        outgoingLight+=sky*(.58*metalnessFactor*diffuseColor.rgb+.032*vFinish.x+
          .21*fres*vFinish.x);
        #include <opaque_fragment>`);
  };
  shared=material;
  return material;
}

export function silhouette(){
  const positions=[],normals=[],colors=[],finishes=[];
  const vertex=(p,n,ink,gain=1,edge=false)=>{
    positions.push(p.x*.001,p.y*.001,p.z*.001);
    normals.push(n.x,n.y,n.z);
    const c=ink.color;
    colors.push(c.r*gain,c.g*gain,c.b*gain);
    finishes.push(ink.gloss,ink.metal,ink.grain,edge ? ink.gloss*(1-ink.grain) : 0);
  };
  const p=new T.Vector3(),n=new T.Vector3();

  // Chamfered graphic outlines retain the same silhouette at the rack,
  // on the player and in the small orthographic inventory portraits.
  function panel(ink,half,outline,bevel=2,x=0,plane='side') {
    const shape=new T.Shape();
    shape.moveTo(outline[0],outline[1]);
    for(let i=2;i<outline.length;i+=2)shape.lineTo(outline[i],outline[i+1]);
    shape.closePath();
    const b=Math.min(bevel,half*.78);
    const geometry=new T.ExtrudeGeometry(shape,{depth:2*(half-b),bevelEnabled:b>0,
      bevelSize:b*.82,bevelThickness:b,bevelSegments:1,steps:1});
    const {position,normal}=geometry.attributes;
    for(let i=0;i<position.count;i++){
      p.set(position.getZ(i)-half+b+x,position.getY(i),-position.getX(i));
      n.set(normal.getZ(i),normal.getY(i),-normal.getX(i));
      const bevel=Math.abs(n.x)>.05 && Math.abs(n.x)<.99;
      if(plane==='end'){
        p.set(-p.z,p.y,p.x); n.set(-n.z,n.y,n.x);
      } else if(plane==='top'){
        p.set(-p.y,p.x,p.z); n.set(-n.y,n.x,n.z);
      }
      const gain=bevel ? 1.34+.23*n.y : .96+.11*n.y;
      vertex(p,n,ink,gain,bevel);
    }
  }

  function end(ink,z,outline,depth=3,bevel=.65) {
    panel(ink,depth/2,outline,bevel,z-depth/2,'end');
  }
  function top(ink,y,outline,depth=3,bevel=.65) {
    panel(ink,depth/2,outline,bevel,y-depth/2,'top');
  }

  // Thin trim follows both faces. Keep it clear of the buried panel
  // surfaces, including around cutaways in the underlying outline.
  function trim(ink,x,outline,b=.55) {
    for(const side of [-1,1])panel(ink,1.7,outline,b,side*(x-1.7));
  }
  function line(ink,x,u,v,du,dv,thickness){
    const k=thickness/(2*Math.hypot(du,dv)),s=-dv*k,t=du*k;
    trim(ink,x,[u-s,v-t,u+du-s,v+dv-t,u+du+s,v+dv+t,u+s,v+t],.24);
  }
  function dot(ink,x,u,v,r,count=8) {
    const outline=[];
    for(let i=0;i<count;i++)outline.push(u+r*Math.cos(i*Math.PI*2/count),v+r*Math.sin(i*Math.PI*2/count));
    trim(ink,x,outline,.28);
  }

  // Sweep a closed, stepped contour around its art axis. Interpolate
  // around each band and keep sharp normals at the contour changes.
  function sweep(y,profile,sides=20,x=0){
    const write=(j,i,tilt,ink)=>{
      const angle=(j+.5)*2*Math.PI/sides, c=Math.cos(angle),s=Math.sin(angle);
      const [u,r]=profile[i];
      p.set(x+c*r,y+s*r,-u);
      n.set(c*Math.cos(tilt),s*Math.cos(tilt),Math.sin(tilt));
      vertex(p,n,ink);
    };
    for(let i=1;i<profile.length;i++){
      const [u0,r0]=profile[i-1],[u1,r1,ink]=profile[i];
      const tilt=Math.atan2(r1-r0,u1-u0);
      for(let j=0;j<sides;j++){
        if(r0>0){write(j,i-1,tilt,ink);write(j,i,tilt,ink);write(j+1,i-1,tilt,ink);}
        if(r1>0){write(j+1,i-1,tilt,ink);write(j,i,tilt,ink);write(j+1,i,tilt,ink);}
      }
    }
  }
  function band(ink,y,a,b,r,edge=2,x=0,sides=20){
    const k=Math.min(edge,r*.38,(b-a)*.35);
    sweep(y,[[a,0,ink],[a,r-k,ink],[a+k,r,ink],[b-k,r,ink],[b,r-k,ink],[b,0,ink]],sides,x);
  }

  function finish(name){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setAttribute('normal',new T.Int16BufferAttribute(normals.map(v=>Math.round(v*32767)),3,true));
    geo.setAttribute('finish',new T.Uint8BufferAttribute(finishes.map(v=>Math.round(v*255)),4,true));
    geo.computeBoundingSphere();
    const group=new T.Group(), mesh=new T.Mesh(geo,propFinish());
    group.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    return group;
  }
  return {panel,end,top,trim,line,dot,sweep,band,finish};
}

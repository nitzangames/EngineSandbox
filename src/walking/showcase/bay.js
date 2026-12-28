import * as T from 'three';
import {batch,randomSource,palm,garden,weathered} from './art.js';

const noise=`
float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float n2(vec2 p){
  vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  return .55*n2(p)+.25*n2(p*2.17+3.)+.13*n2(p*4.3)+.07*n2(p*9.2+17.);
}`;
const vertexShader=`
varying vec3 w;
void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;

export function atmosphere(scene,origin,span,seaLevel,warm){
  const time={value:0};
  const sky=new T.Mesh(new T.SphereGeometry(485,40,22),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{time,warm:{value:Number(warm)}},vertexShader,
    fragmentShader:`varying vec3 w;uniform float time,warm;${noise}
    void main(){
      vec3 d=normalize(w-cameraPosition);
      float h=max(0.,d.y);
      vec3 sun=normalize(vec3(-.68,.4,-.76));
      float s=clamp(dot(d,sun),0.,1.);
      vec3 sky=mix(mix(vec3(.91,.77,.55),vec3(1.,.52,.28),warm),
        mix(vec3(.21,.63,1.),vec3(.64,.5,.8),warm),smoothstep(-.04,.22,h));
      sky=mix(sky,vec3(.026,.265,.75),smoothstep(.07,.78,h));
      vec2 uv=3.3*d.xz/(.2+h)+vec2(.006*time,0.);
      float f=fbm(uv+fbm(uv*.7));
      float cloud=smoothstep(.52,.67,f)*smoothstep(.005,.16,h);
      sky=mix(sky,mix(vec3(.65,.72,.91),vec3(1.,.97,.9),smoothstep(.51,.7,f)),cloud);
      sky+=vec3(.95,.57,.26)*(.5*pow(s,9.)+.8*pow(s,210.)+3.*smoothstep(.998,.9986,s));
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`
  }));
  sky.renderOrder=-9;scene.add(sky);
  const sea=new T.Mesh(new T.PlaneGeometry(740,740),new T.ShaderMaterial({uniforms:{time},vertexShader,
    fragmentShader:`varying vec3 w;uniform float time;${noise}
    void main(){
      vec3 dir=normalize(cameraPosition-w);
      vec2 p=w.xz;
      float v=fbm(p*.075+time*.024);
      float d=distance(cameraPosition,w);
      float streak=n2(p*vec2(1.4,6.)+time*.67);
      float chop=n2(p*vec2(.58,2.)-time*.36);
      vec3 c=mix(vec3(.005,.18,.35),vec3(.018,.82,.7),smoothstep(.18,.7,v));
      c=mix(c,vec3(.04,.32,.58),smoothstep(28.,130.,d)*.85);
      c+=.16*chop*streak+smoothstep(.63,.87,streak*chop)*vec3(.86,.98,1.);
      c=mix(c,vec3(.89,.8,.67),smoothstep(75.,315.,d));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }));
  sea.rotation.x=-Math.PI/2;sea.position.set(origin,seaLevel,-span/2);scene.add(sea);
  const a=batch(scene,false),r=randomSource(402),{box,crown,ball,spike,cylinder}=a;
  // Several receding ridgelines with ochre cliff bands and grassy terraces.
  for(let i=0;i<94;i++){
    const theta=i*2.399,dist=82+r()*156;
    const x=origin+Math.cos(theta)*dist,z=-span/2+Math.sin(theta)*(dist+span*.6);
    const h=8+r()*r()*dist*.41,w=23+r()*64;
    box(0xb87957,x,seaLevel-4,z,w,2*h,w*.8,0,theta,0,ball);
    box(0x517453,x,seaLevel+h*.24,z,w*.9,h*1.5,w*.7,0,theta,0,ball);
    box(0x9db742,x,seaLevel+h*.46,z,w*.71,h*1.18,w*.55,0,theta,0,ball);
  }
  for(let i=0;i<26;i++){
    const x=origin+(i%2?1:-1)*(46+r()*58),z=48-r()*(span+120),h=2+r()*12;
    box(0xffdf91,x,seaLevel-1.3,z,28,3.6,20,0,i,0,crown);
    box(0xb87451,x,seaLevel-1,z,21,h*2,16,0,i,0,crown);
    box(0x94b82b,x,h*.55+seaLevel,z,20,h,14,0,i,0,crown);
    for(let j=0;j<14;j++){
      const dx=(r()-.5)*13,dz=(r()-.5)*10;
      box(j%2?0x17554b:0x26815e,x+dx,seaLevel+h*.84+1,z+dz,1.3+r(),4+r()*5,2,.05,j,0,spike);
    }
  }
  for(let i=0;i<10;i++){
    const x=origin+(i%2?1:-1)*(32+r()*27),z=-span*.32+r()*75-35,y=seaLevel;
    box(0xfff4e0,x,y+.25,z,1.85,.91,5,0,0,0,crown);
    box(0x194267,x,y+.04,z,2,.64,5.3,0,0,0,crown);
    box(0x64433d,x,y+3,z,.09,6,.09);
    for(let j=0;j<2;j++){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute([0,1,0,0,5.86-j,0,.65,1,(j?1:-1)*2.35],3));
      g.computeVertexNormals();
      const sail=new T.Mesh(g,new T.MeshLambertMaterial({color:j?0xff603c:0xfff8df,side:T.DoubleSide}));
      sail.position.set(x,y,z);scene.add(sail);
    }
  }
  a.bake();
  return (camera,dt)=>{sky.position.copy(camera.position);time.value+=dt;};
}

export function lighthouse(a,x,y,z,size=1){
  const {box,beam,cylinder,spike}=a;
  function tier(col,h,w,d){box(col,x,y+h*size,z,w*size,d*size,w*size,0,0,0,cylinder);}
  tier(0x864d40,0,10,4);
  tier(0xfff0cb,7,5,12);
  for(let n=0;n<3;n++)tier(0xe44b32,4+n*3.8,5.06,1.76);
  tier(0x183449,13,6.2,.52);tier(0xffd151,14.45,3.9,2.5);tier(0x293f55,15.8,4.94,.42);
  box(0xbf3c27,x,y+17*size,z,5*size,2.4*size,5*size,0,0,0,spike);
  tier(0xffdf84,18.35,.18,2.5);
  for(let i=0;i<12;i++){
    const ang=i*Math.PI/6;
    box(0x1e3845,x+Math.cos(ang)*size*2,y+14.4*size,z+Math.sin(ang)*size*2,.16*size,2.55*size,.16*size);
  }
}

// Painted seaside shopfronts. Local +Z always faces the promenade.
export function house(a,x,y,z,angle,w,floors,paint,seed){
  const {box,cylinder}=a;
  const trim=0xffe5bc,wood=[0x126779,0x31834f,0x864034,0x214363][seed%4];
  const c=Math.cos(angle),s=Math.sin(angle);
  function b(col,u,v,t,width,h,d,pitch=0){
    box(col,x+c*u+s*t,y+v,z-s*u+c*t,width,h,d,pitch,angle);
  }
  const h=floors*3.18+.36;
  b(paint,0,h*.5,-3.1,w,h,6.2);
  b(trim,0,.3,.06,w+.06,.58,.14);
  b(trim,0,h-.12,-3.1,w+.38,.28,6.64);
  for(const side of [-1,1]){
    b(trim,side*(w*.5-.17),h*.5,.072,.34,h,.17);
    b(0xba4b30,0,h+.59,-3.1+side*1.66,w+.53,.23,3.57,side*.32);
  }
  b(0x8c3726,0,h+1.15,-3.1,w+.64,.26,.28);
  for(let i=0;i<w/.27;i++)b(0xe27340,i*.27-w/2,h+.625,-1.44,.1,.16,3.56,.32);
  b(trim,w*.24,h+1.38,-3.5,.74,1.7,.67);
  b(0x984739,w*.24,h+2.3,-3.5,.93,.19,.91);
  for(let i=0;i<floors;i++){
    const v=1.65+3.18*i;
    b(trim,0,v+1.43,.05,w,.14,.23);
    const count=Math.max(2,Math.floor(w/2.75));
    for(let j=0;j<count;j++){
      const u=((j+.5)/count-.5)*(w-.4);
      const door=i===0 && j===0;
      b(0x794637,u,v-.13,.1,1.59,door?2.96:1.98,.12);
      b(trim,u,v-.02,.15,1.62,door?3.12:1.93,.13);
      b(0x174058,u,v,.236,1.32,door?3:1.65,.064);
      b(0x436c7b,u,v+.38,.275,1.3,.73,.044);
      b(trim,u,v,.316,.067,1.74,.067);
      b(trim,u,v+.03,.316,1.34,.065,.067);
      b(trim,u,v-.99,.24,1.85,.17,.5);
      for(const side of [-1,1]){
        b(wood,u+side*1.01,v,.177,.39,1.83,.12);
        for(let n=0;n<6;n++)b(0x193646,u+side*1.01,v-.65+n*.24,.25,.29,.08,.046);
      }
      if(i && (seed+i+j)%3===0) {
        b(wood,u,v-.85,.52,1.88,.4,.58);
        b(0x488c28,u,v-.62,.55,1.66,.27,.55);
        for(let k=0;k<6;k++)b(0xff4563,u-.68+.265*k,v-.5+.09*Math.sin(k*8),.76,.22,.24,.25);
      }
    }
  }
  for(let j=0;j<11;j++){
    const shade=j%2?0xfff3d0:wood;
    const u=(j-5)*(w-.62)/11;
    b(shade,u,2.71,.9,(w-.62)/11,.095,1.72,.32);
    b(shade,u,2.32,1.69,(w-.62)/11,.31,.08);
  }
}

import * as T from 'three';
import {groundHeightAt, lakeRadius, noise} from './ground.js';
import {buildMeadow} from './meadow.js';
import {buildLake} from './lake.js';
import {v,forms,tau,randomSequence} from './forms.js';
export const sunDirection=v(-.64,.57,.79).normalize();
function sky(scene,renderer){
 // Bake a shallow volume of sunlit cumulus into the environment once at startup.
 const dim=64,rng=randomSequence(6437),noiseData=new Uint8Array(dim**3);
 for(let i=0;i<noiseData.length;i++)noiseData[i]=rng()*256;
 const cloudNoise=new T.Data3DTexture(noiseData,dim,dim,dim);cloudNoise.format=T.RedFormat;
 cloudNoise.wrapS=cloudNoise.wrapT=cloudNoise.wrapR=T.RepeatWrapping;
 cloudNoise.minFilter=cloudNoise.magFilter=T.LinearFilter;cloudNoise.needsUpdate=true;
 const backdrop=new T.Scene(),material=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{sun:{value:sunDirection},cloudNoise:{value:cloudNoise}},vertexShader:`
  varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,fragmentShader:`
  precision highp sampler3D;
  varying vec3 ray;uniform vec3 sun;uniform sampler3D cloudNoise;
  float billows(vec3 p){
   vec3 uv=p/64.;
   return texture(cloudNoise,uv).r*.53+texture(cloudNoise,uv*2.11+.32).r*.27+
    texture(cloudNoise,uv*4.29+.61).r*.134+texture(cloudNoise,uv*8.73+.21).r*.066;
  }
  float density(vec3 p){
   float layer=smoothstep(.00,.14,p.y)*(1.-smoothstep(.66,1.,p.y));
   return max(0.,(billows(p*vec3(1.65,2.14,1.65)+vec3(5.3,16.2,8.5))-.587)*6.9)*layer;
  }
  void main(){
   vec3 d=normalize(ray);float y=max(.0,d.y),s=max(0.,dot(d,sun));
   vec3 sky=mix(vec3(.68,.80,.90),vec3(.073,.24,.49),smoothstep(0.,.32,y));
   sky=mix(sky,vec3(.033,.116,.32),smoothstep(.17,.96,y));sky+=vec3(.23,.12,.04)*pow(s,9.);
   sky+=vec3(1.,.77,.40)*(pow(s,72.)*.24+smoothstep(.99980,.99995,s)*5.);
   float vis=smoothstep(.055,.19,y),mu=max(.10,y),stepSize=1./(24.*mu),tr=1.;
   vec3 light=vec3(0.),p=d*(1.6/mu);p.y=0.;
   for(int i=0;i<24;i++){
    p+=d*stepSize;
    float den=density(p);if(den>.001){
     float shadow=.43*density(p+sun*.14)+.34*density(p+sun*.36)+.23*density(p+sun*.69);
     vec3 c=mix(vec3(.39,.47,.58),vec3(1.70,1.57,1.36),exp(-shadow*3.1));
     float alpha=1.-exp(-den*stepSize*4.);
     light+=tr*alpha*c;tr*=1.-alpha;if(tr<.025)break;
    }
   }
   gl_FragColor=vec4(mix(sky,light+tr*sky,vis),1.);
  }`});
 backdrop.add(new T.Mesh(new T.SphereGeometry(10,48,24),material));
 const target=new T.WebGLCubeRenderTarget(768,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
 const camera=new T.CubeCamera(.1,20,target);camera.update(renderer,backdrop);
 scene.background=scene.environment=target.texture;scene.environmentIntensity=.36;
 material.dispose();backdrop.children[0].geometry.dispose();cloudNoise.dispose();
}
// Each leaf card is a spray of individual pointed leaves, drawn once into a transparent atlas tile.
function leafSpray(rng){
 const c=document.createElement('canvas');c.width=c.height=192;const ctx=c.getContext('2d');
 for(let cl=0;cl<75;cl++){
   const a=rng()*tau,rad=Math.sqrt(rng()),cx=96+Math.cos(a)*rad*66,cy=95+Math.sin(a)*rad*69;
   const blob=12+rng()*17;
   for(let i=0;i<82;i++){
    const a2=rng()*tau,rr=Math.sqrt(rng()),xx=Math.cos(a2)*rr,yy=Math.sin(a2)*rr;
    const shine=Math.max(0,.55-.32*xx-.63*yy+(rng()-.5)*.58);
    const tint=55+shine*113+(1-cy/192)*23;
    ctx.fillStyle='rgb('+Math.round(tint*.91)+','+Math.round(tint*1.04)+','+Math.round(tint*.61)+')';
    ctx.save();ctx.translate(cx+xx*blob,cy+yy*blob*.83);ctx.rotate(a2+.35);ctx.beginPath();ctx.ellipse(0,0,1.5+rng()*3.3,.95+rng()*1.9,0,0,tau);ctx.fill();ctx.restore();
   }
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
function plantWorld(scene){
 const rng=randomSequence(3247),f=forms(scene),leafCards=[],planted=[];
 function tree(x,z,h,slender=false,distant=false){
  const y=groundHeightAt(x,z),r=h*(slender?.25:.42),base=v(x,y-.12,z),pivot=v(x+.1,y+h*.41,z+.1);
  f.beam(base,pivot,h*(distant?.022:.028),'#655c4b');
  const count=distant?7:18,tints=['#bacc86','#c8c88d','#aac392','#c5d89b','#a3be88','#abb58a'];
  const tint=tints[Math.floor(rng()*tints.length)],off=rng()*tau;
  for(let j=0;j<count;j++){
   const a=j*2.4+off,k=Math.sqrt(j/count),radius=r*k*.77*(.7+rng()*.35);
   const center=v(x+Math.cos(a)*radius,y+h*(.9-.36*k*k+rng()*.105),z+Math.sin(a)*radius);
   const size=r*(1.15+rng()*.60);
   if(!distant&&j%3===0)f.beam(pivot,center,h*.012,'#716654');
   // Crossing photographed-style sprays preserve the perforated silhouette from overhead as well as the path.
   for(let k=0;k<(distant?2:3);k++)leafCards.push([center,a+k*Math.PI/(distant?2:3),k===2?-1.04:.15+rng()*.27,size,tint]);
  }
 }
 for(let i=0;i<6700;i++){
  const a=rng()*tau,r=108+Math.pow(rng(),1.16)*423,x=Math.cos(a)*r,z=Math.sin(a)*r;
  if(Math.hypot(x/113,z/123)<1.01 ||noise(x*.023,z*.023)<.38)continue;
  tree(x,z,4+rng()*8,rng()<.26,true);
 }
 // The formal borders leave the coaster clearance, pedestrian lanes and water open.
 for(const [x,z,h,s] of [[-33,29,9],[-34,11,7],[-33,-14,8],[-35,-32,10],[-36,-50,8],[-78,2,10],[-81,22,11],[-80,40,10],[-76,-49,13],[6,16,7],[5,32,8],[9,48,10],[-33,50,6],[-4,-62,8],[10,-55,7],[-17,-61,10],[24,-57,8],[85,59,9],[77,67,7],[96,1,9],[15,76,9],[-44,74,7]] )tree(x,z,h,s);
 for(let i=0;i<190;i++){
  const a=rng()*tau,r=83+rng()*30,x=r*Math.cos(a),z=r*Math.sin(a);
  if(lakeRadius(x,z)<1.15||Math.abs(x+62)<6||z< -60&&x> -70&&x<59||z>56&&z<74&&x<79||Math.abs(x-70)<11&&z>12)continue;
  if(planted.some(([xx,zz])=>Math.hypot(x-xx,z-zz)<5))continue;
  planted.push([x,z]);tree(x,z,5+rng()*9,rng()<.28);
 }
 f.flush();
 const leaves=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshLambertMaterial({map:leafSpray(rng),alphaTest:.39,side:T.DoubleSide}),leafCards.length);
 const obj=new T.Object3D();
 leafCards.forEach(([p,yaw,tilt,size,col],i)=>{obj.position.copy(p);obj.rotation.set(tilt,yaw,0,'YXZ');obj.scale.setScalar(size);obj.updateMatrix();leaves.setMatrixAt(i,obj.matrix);leaves.setColorAt(i,new T.Color(col).multiplyScalar(1.35));});
 leaves.castShadow=leaves.receiveShadow=true;scene.add(leaves);
}
export function landscape(scene,renderer){
 sky(scene,renderer);scene.fog=new T.FogExp2('#c0d3df',.0034);buildMeadow(scene);
 const sun=new T.DirectionalLight('#ffe1ad',2.5);sun.position.copy(sunDirection).multiplyScalar(195);
 sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);
 Object.assign(sun.shadow.camera,{left:-121,right:121,top:119,bottom:-119,near:22,far:395});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.bias=-.00012;sun.shadow.normalBias=.045;scene.add(sun);
 scene.add(new T.HemisphereLight('#dae9f6','#aa9876',.78));
 const lake=buildLake(scene,sunDirection);plantWorld(scene);return time=>{lake.material.uniforms.time.value=time*.65;};
}

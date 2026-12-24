import * as T from 'three';

// Ram-air canopy. Cross sections run from the thin trailing edge to the
// open nose. The suspension lines attach to the seams between fabric cells.
const cells=11, radius=5.1, chord=2.7, height=5.75;
const navy=0x12355a,orange=0xff5517,ivory=0xfff6de,blue=0x097fc2;
function seam(u,t,billow=0,top=false){
  const a=u*.78, z=(t-.5)*chord*(1-.18*u*u)-.22*u*u;
  const loft=Math.sqrt(t)*(1.04-.7*t*t);
  const thickness=.045+loft*(.75+.24*billow);
  const r=radius+.14*Math.sin(Math.PI*t)-.12*z+(top?1:-1)*thickness*.5;
  return new T.Vector3(r*Math.sin(a),r*Math.cos(a)-radius,z);
}
function canopyMesh(){
  const vertices=[],colours=[];
  const tint=new T.Color();
  function quad(a,b,c,d,colour){
    tint.setHex(colour);
    for(const v of [a,b,c,a,c,d]){
      vertices.push(v.x,v.y,v.z);
      colours.push(tint.r,tint.g,tint.b);
    }
  }
  const fabric=[navy,blue,ivory,orange,orange,orange,orange,orange,ivory,blue,navy];
  const steps=6;
  for(let i=0;i<cells;i++){
    const colour=fabric[i];
    for(let j=0;j<steps;j++){
      const u=2*(i+j/steps)/cells-1,v=u+2/(cells*steps);
      const l=Math.sin(Math.PI*j/steps),r=Math.sin(Math.PI*(j+1)/steps);
      for(const top of [false,true]){
        const cross=top?colour:colour===orange?0xf34212:colour;
        for(let k=0;k<8;k++){
          const back=k/8,front=(k+1)/8;
          const a=seam(u,back,l,top),b=seam(v,back,r,top);
          const c=seam(v,front,r,top),d=seam(u,front,l,top);
          if(top)quad(a,d,c,b,cross);
          else quad(a,b,c,d,cross);
        }
      }
      quad(seam(u,0,l),seam(u,0,l,true),seam(v,0,r,true),seam(v,0,r),colour);
      quad(seam(u,1,l),seam(v,1,r),seam(v,1,r,true),seam(u,1,l,true),0x102844);
    }
  }
  for(let i=0;i<=cells;i++){
    const colour=fabric[Math.min(i,cells-1)];
    for(let k=0;k<8;k++){
      const u=2*i/cells-1;
      quad(seam(u,k/8),seam(u,(k+1)/8),seam(u,(k+1)/8,0,true),seam(u,k/8,0,true),colour);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.82,side:T.DoubleSide}));
  mesh.castShadow=true;
  return mesh;
}

export function createParachute(scene,actor){
  const group=new T.Group(),wing=canopyMesh(),pack=new T.Group();
  group.name='Pilot parachute';
  group.add(wing,pack);scene.add(group);group.visible=false;
  function panel(x,y,z,w,h,d,colour){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:colour}));
    mesh.position.set(x,y,z);mesh.castShadow=true;pack.add(mesh);
  }
  panel(0,0,-.19,.39,.51,.19,navy);
  panel(0,.085,-.286,.34,.21,.026,orange);
  panel(0,-.081,-.29,.31,.045,.02,ivory);
  for(const side of [-1,1]){
    panel(.135*side,.12,-.012,.057,.37,.34,navy);
    panel(.135*side,.13,.16,.062,.069,.022,orange);
  }
  const anchors=[];
  for(const side of [1,-1])for(let i=0;i<=5;i++){
    const u=side*(1-i*2/cells);
    anchors.push(seam(u,.21),seam(u,.82));
  }
  const lines=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,5),new T.MeshBasicMaterial({color:navy}),anchors.length+4);
  lines.frustumCulled=false;group.add(lines);
  const hips=actor.getObjectByName('hips');
  const arms=['forearm_L','forearm_R'].map(name=>actor.getObjectByName(name));
  const point=new T.Vector3(),tip=new T.Vector3(),axis=new T.Vector3(),up=new T.Vector3(0,1,0);
  const across=new T.Vector3(),vertical=new T.Vector3(),front=new T.Vector3(),basis=new T.Matrix4();
  const cord=new T.Object3D(),riser=new T.Vector3();
  let fill=0,bank=0;
  function line(j,a,b,width){
    axis.subVectors(b,a);
    cord.scale.set(width,axis.length(),width);
    cord.quaternion.setFromUnitVectors(up,axis.normalize());
    cord.position.addVectors(a,b).multiplyScalar(.5);
    cord.updateMatrix();lines.setMatrixAt(j,cord.matrix);
  }
  function sample(f,alpha){
    const chute=f.parachute;
    fill=T.MathUtils.lerp(chute.previousFill,chute.fill,alpha);
    bank=T.MathUtils.lerp(chute.previousBank,chute.bank,alpha);
    group.visible=f.bailed || fill>0;
  }
  function draw(w){
    if(!group.visible)return;
    // Fit the pack to the posed torso, including the prone free-fall pose.
    hips.getWorldPosition(point);
    arms[0].parent.getWorldPosition(tip);
    arms[1].parent.getWorldPosition(across);
    vertical.addVectors(tip,across).multiplyScalar(.5).sub(point);
    across.subVectors(tip,across).normalize();
    front.crossVectors(across,vertical).normalize();
    vertical.crossVectors(front,across).normalize();
    pack.quaternion.setFromRotationMatrix(basis.makeBasis(across,vertical,front));
    pack.position.copy(point).addScaledVector(vertical,.26);
    lines.visible=wing.visible=fill>.005;
    if(!wing.visible)return;
    const span=T.MathUtils.smoothstep(fill,.12,1);
    const rise=T.MathUtils.smoothstep(fill,0,.87);
    wing.scale.set(.035+.965*span,fill,.06+.94*fill);
    wing.rotation.set(0,w.yaw,.27*bank,'YXZ');
    wing.position.set(-.8*bank,height,-.25*(1-span)).applyAxisAngle(up,w.yaw);
    wing.position.x+=w.x;wing.position.z+=w.z;wing.position.y+=w.groundY+w.y;
    wing.position.lerp(pack.position,1-rise);
    wing.updateMatrix();
    const half=anchors.length/2;
    for(let i=0;i<2;i++){
      arms[i].parent.getWorldPosition(point);
      arms[i].children[0].getWorldPosition(riser);
      riser.lerp(point,1-span);
      line(anchors.length+2*i,point,riser,.025);
      tip.copy(riser).addScaledVector(up,.25*fill);
      line(anchors.length+2*i+1,riser,tip,.021);
      riser.copy(tip);
      for(let j=i*half;j<(i+1)*half;j++){
        tip.copy(anchors[j]).applyMatrix4(wing.matrix);
        line(j,riser,tip,.0085);
      }
    }
    lines.instanceMatrix.needsUpdate=true;
  }
  return {sample,draw,get fill(){return fill;},get bank(){return bank;}};
}

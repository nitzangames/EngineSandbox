import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carTypes, doorFit, glazingFit } from '../cars.js';
import { rimRadius } from '../carShots.js';

// A blockout of the same contact volumes used by the driving, entry,
// breakable glass and tyre tests. Keep positions in the car's local frame
// so damage deforms the doors and the shell with the same displacement.
export function practiceCar(v) {
  const spec=carTypes[v.body],fit=doorFit[v.body],g=glazingFit[v.body];
  const car=new T.Group(), half=spec.length/2, side=spec.width/2;
  const {deck,roof,tyreWidth,radius:r,axle}=spec;
  const paint=new T.MeshStandardMaterial({color:v.color,roughness:1,name:'paint'});
  const dark=new T.MeshStandardMaterial({color:0x273548,roughness:1,name:'cabin'});
  const rim=new T.MeshStandardMaterial({color:0x9caec2,roughness:1});
  const tyre=new T.MeshStandardMaterial({color:0x192231,roughness:1,name:'tire rubber'});
  const tail=new T.MeshStandardMaterial({color:0x92272b,emissive:0xff2a11});
  const glass=new T.MeshStandardMaterial({color:0x294c69,roughness:1,transparent:true,
    opacity:.8,side:T.DoubleSide,depthWrite:false});
  const panes=Array.from({length:6},()=>glass.clone());
  function add(to,geo,mat) {
    const mesh=new T.Mesh(geo,mat);
    mesh.castShadow=mesh.receiveShadow=!mat.transparent;
    to.add(mesh);
  }
  function box(x,y,z,w,h,d){
    return new T.BoxGeometry(w,h,d,Math.ceil(w/.22),Math.ceil(h/.25),Math.ceil(d/.25)).translate(x,y,z);
  }
  const inner=spec.track/2-tyreWidth/2-.035,arch=2*r+.045;
  const shell=[
    box(0,(deck+.16)/2,(-half+g.z0)/2,2*inner,deck-.16,half+g.z0),
    box(0,(deck+.16)/2,(half+g.z1)/2,2*inner,deck-.16,half-g.z1),
    box(0,roof-.036,(g.top0+g.top1)/2,2*g.width,.072,g.top1-g.top0)
  ];
  const doors=[],wheels=[];
  const top=roof-.072;
  const cut=g.top0+(g.top1-g.top0)*(fit.back-g.z0)/(g.z1-g.z0);
  // One surface per independently breakable pane.
  function pane(to,index,vertices){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setIndex([0,1,2,0,2,3]);
    geo.computeVertexNormals();
    add(to,geo,panes[index]);
  }
  add(car,box(0,.187,(g.z0+g.z1)/2,2*inner,.054,g.z1-g.z0),dark);
  for(const sign of [-1,1]){
    const x=sign*(side+inner)/2,w=side-inner,j=sign<0?0:1;
    // Leave actual openings around both axles and beneath the moving door.
    function section(start,end,low,high=deck){
      if(end>start && high>low)shell.push(box(x,(high+low)/2,(start+end)/2,w,high-low,end-start));
    }
    const gap=r+.052;
    section(-half,-axle-gap,.16);
    section(-axle-gap,-axle+gap,arch);
    section(-axle+gap,fit.front,.16);
    section(fit.front,fit.back,.16,fit.sill);
    section(fit.back,axle-gap,.16);
    section(axle-gap,axle+gap,arch);
    section(axle+gap,half,.16);
    const pivot=new T.Group(),door=new T.Group();
    pivot.position.set(sign*fit.x,0,fit.front);
    door.position.copy(pivot.position).negate();
    pivot.add(door);car.add(pivot);doors.push(pivot);
    add(door,box(sign*(side-.045),(deck+fit.sill)/2,(fit.front+fit.back)/2,
      .09,deck-fit.sill-.012,fit.back-fit.front-.018),paint);
    add(door,box(sign*(side+.009),fit.handleY,fit.handleZ,.018,.041,.19),dark);
    const a=sign*g.base,b=sign*g.width;
    pane(door,j,[a,deck,g.z0,a,deck,fit.back,b,top,cut,b,top,g.top0]);
    pane(car,j+2,[a,deck,fit.back,a,deck,g.z1,b,top,g.top1,b,top,cut]);
    const lowZ=sign<0?g.z0:g.z1,highZ=sign<0?g.top0:g.top1;
    pane(car,j+4,[-g.base,deck,lowZ,g.base,deck,lowZ,g.width,top,highZ,-g.width,top,highZ]);
    for(const edge of [-1,1]){
      const from=new T.Vector3(edge*g.base,deck,lowZ),to=new T.Vector3(edge*g.width,top,highZ);
      const column=new T.BoxGeometry(.056,from.distanceTo(to),.056);
      column.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),to.clone().sub(from).normalize()));
      shell.push(column.translate(...from.lerp(to,.5).toArray()));
    }
    add(car,box(sign*fit.seatX,fit.seatY-.07,fit.seatZ,.42,.1,.45),dark);
    add(car,box(sign*fit.seatX,fit.seatY+.18,fit.seatZ+.2,.42,.5,.085),dark);
    add(car,box(sign*inner*.7,deck-.14,half+.01,.29,.1,.02),tail);
    add(car,box(sign*inner*.7,deck-.14,-half-.01,.29,.1,.02),rim);
    for(const end of [-1,1]){
      const pivot=new T.Group(),wheel=new T.Group();
      pivot.position.set(sign*spec.track/2,r,end*axle);
      car.add(pivot);pivot.add(wheel);
      const drum=(radius,width)=>new T.CylinderGeometry(radius,radius,width,16).rotateZ(Math.PI/2);
      add(wheel,drum(r,tyreWidth),tyre);
      add(wheel,drum(rimRadius(spec),tyreWidth+.012),rim);
      add(wheel,box(sign*(tyreWidth/2+.012),r*.32,0,.012,r*.56,.048),dark);
      wheels.push({pivot,wheel,front:end<0,side:sign,radius:r});
    }
  }
  add(car,mergeGeometries(shell),paint);
  car.userData={wheels,doors,glass,panes,tail};
  return car;
}

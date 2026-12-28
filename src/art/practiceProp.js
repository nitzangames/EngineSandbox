import * as T from 'three';
import { slings } from '../walking/sling.js';
import { weapons, PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER, UZI } from '../walking/equipment.js';

// Practice silhouettes share the carry origin, firing axis and detachable
// action/ammo names with the detailed props kept in walking/rangeProps.js.
export function buildWeapon(id) {
  const item=weapons[id-1],root=new T.Group();
  root.name=item.name;
  const ink=new T.MeshStandardMaterial({color:0x233448,roughness:1});
  const body=new T.MeshStandardMaterial({color:0x607d96,roughness:1});
  const tag=new T.MeshStandardMaterial({color:item.color,roughness:1});
  function box(mat,w,h,y,from,to,name=''){
    const geo=new T.BoxGeometry(w,h,to-from).toNonIndexed();
    geo.translate(0,y,-(from+to)/2);
    const mesh=new T.Mesh(geo,mat);
    mesh.name=name;
    mesh.castShadow=true;
    root.add(mesh);
  }
  const {tip,height:y,support}=item;
  const tube=id===LAUNCHER, short=id===PISTOL || id===UZI;
  const sling=slings[id];
  const rear=short?-.044:sling.rear;
  const end=short?tip-.05:sling.end;
  const w=short?.047:sling.width;
  box(body,w,w,y,rear,end);
  box(ink,.034,.094+y-w/2,(y-w/2-.094)/2,-.022,.027);
  if(tube){
    box(tag,.088,.088,y,end,tip,'Ammo');
    box(ink,.048,.107,y-.111,support-.03,support+.03);
  }else{
    box(ink,.031,.031,y,end,tip);
    if(id===PISTOL)box(tag,.043,.022,y+w/2+.011,rear,.16,'Action');
    if(id===SHOTGUN)box(tag,.062,.046,y-.0605,support-.08,support+.08,'Action');
    if(id===MACHINE_GUN || id===UZI)box(tag,.03,.15,y-w/2-.075,.064,.119,'Ammo');
    if(!short)box(ink,.062,.068,y-.0715,rear,-.085);
  }
  return root;
}

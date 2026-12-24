import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Mesh, Quaternion, Triangle, Vector3 } from 'three';
import { createItemView } from '../src/walking/rangeView.js';
import { createCarry, createEquipment, labParts, weapons, MACHINE_GUN, LAUNCHER, UZI } from '../src/walking/equipment.js';
import { addRangeRail, batch, buildWeapon } from '../src/walking/rangeModels.js';

// Two coplanar triangles may touch. A shared edge is fine, a shared
// patch can flicker. Check the edge half-planes in both directions.
function separated(a,b,n) {
  const outward=new Vector3();
  for(const [p,q] of [[a.a,a.b],[a.b,a.c],[a.c,a.a]]) {
    outward.subVectors(q,p).normalize().cross(n);
    const limit=outward.dot(p)-1e-6;
    if([b.a,b.b,b.c].every(v=>outward.dot(v)>=limit)) return true;
  }
  return false;
}

function checkFaces(model) {
  const planes=new Map();
  for(const mesh of model.children) {
    assert.ok(mesh instanceof Mesh && !mesh.geometry.index);
    const vertices=mesh.geometry.attributes.position;
    for(let i=0;i<vertices.count;i+=3) {
      const t=new Triangle().setFromAttributeAndIndices(vertices,i,i+1,i+2);
      const n=t.getNormal(new Vector3());
      if(!n.lengthSq()) continue;
      const normal=n.toArray().map(v=>Math.round(v*1000)).join(',');
      const faces=planes.get(normal) ?? [];
      for(const other of faces) {
        if(Math.abs(n.dot(other.a)-n.dot(t.a))>.0001) continue;
        if(separated(t,other,n) || separated(other,t,n)) continue;
        assert.fail('Overlapping faces near '+t.getMidpoint(new Vector3()).toArray().join(', '));
      }
      faces.push(t);
      planes.set(normal,faces);
    }
  }
}

for(const r of weapons) test(r.name+' has no competing surfaces',t=>{
  const model=buildWeapon(r.id);
  checkFaces(model);
  let bytes=0, triangles=0;
  for(const mesh of model.children) {
    assert.ok(mesh instanceof Mesh);
    const {attributes}=mesh.geometry;
    triangles+=attributes.position.count/3;
    for(const attribute of Object.values(attributes)) {
      assert.equal(attribute.count,attributes.position.count);
      assert.ok(attribute.array.every(Number.isFinite));
      bytes+=attribute.array.byteLength;
    }
  }
  t.diagnostic(r.name+' · '+triangles+' triangles · '+bytes+' vertex bytes · meshes '+model.children.length);
});

test('weapon silhouettes reach the flash and magazines stay narrower than the receiver',()=>{
  for(const r of weapons){
    const model=buildWeapon(r.id);
    const bounds=new Box3().setFromObject(model,true);
    assert.ok(Math.abs(bounds.min.z+r.tip)<.002,r.name+' muzzle offset');
    if(r.id!==MACHINE_GUN && r.id!==UZI)continue;
    const mag=new Box3().setFromObject(model.getObjectByName('Ammo'),true).getSize(new Vector3());
    const body=new Box3().setFromObject(model.children[0],true).getSize(new Vector3());
    assert.ok(mag.x<body.x && mag.z<mag.y,r.name+' oversized magazine');
  }
});

test('reload removes the attached magazine or round, then seats the replacement',()=>{
  const models=weapons.map(r=>buildWeapon(r.id));
  const kit=createEquipment(false,true);
  const view=createItemView(new Group(),models,kit);
  const grip={position:new Vector3(),rotation:new Quaternion(),sockets:[],visibility:1,scale:1,
    token:new Vector3(),tokenRotation:new Quaternion(),tokenSize:0};
  for(const slot of [MACHINE_GUN,UZI,LAUNCHER]){
    const carry=createCarry(),part=models[slot-1].getObjectByName('Ammo');
    carry.item=slot;
    view.pose(grip,carry);
    assert.ok(part.visible);
    if(slot===LAUNCHER){
      const axis=new Vector3();
      for(const side of [1,.1,0,-.1,-1]){
        carry.side=side;
        view.pose(grip,carry);
        models[slot-1].localToWorld(axis.set(.042,0,0));
        assert.ok(Math.abs(axis.x-.042*side)<.0001,'launcher jumped on shoulder swap');
      }
    }
    kit.ammo[slot]=0;
    view.pose(grip,carry);
    assert.equal(part.visible,slot!==LAUNCHER);
    carry.loading=1;
    carry.cycle=.45;
    grip.tokenSize=1;
    view.pose(grip,carry);
    assert.ok(!part.visible);
    carry.cycle=.81;
    grip.tokenSize=0;
    view.pose(grip,carry);
    assert.ok(part.visible);
  }
});

test('the range rail has one visible top at the vault height',()=>{
  const rail=labParts.find(p=>p.kind==='rail');
  const g=new Group();
  addRangeRail(g,rail);
  batch(g);
  assert.ok(Math.abs(new Box3().setFromObject(g).max.y-(rail.y+rail.h))<1e-6);
  checkFaces(g);
});

import assert from 'node:assert/strict';
import { Mesh, Triangle, Vector3 } from 'three';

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

export function checkFaces(model) {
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

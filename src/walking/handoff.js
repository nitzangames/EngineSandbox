import { MathUtils, Quaternion, Vector3 } from 'three';

// A vehicle poses a rig of its own. Whichever figure takes over starts from
// what the other last showed and eases into its own pose.
export const HANDOFF = 10/60;

export function createHandoff(runner, driver) {
  const names = [];
  driver.getObjectByName('hips').traverse(o => {
    if (!o.isMesh && o.name && runner.getObjectByName(o.name)) names.push(o.name);
  });
  const rigs = [runner, driver].map(root => names.map(name => root.getObjectByName(name)));
  const shown = new Float32Array(names.length*4), kept = new Float32Array(names.length*4);
  const facing = new Quaternion(), own = new Quaternion(), parent = new Quaternion(), q = new Quaternion();
  const at = new Vector3(), here = new Vector3(), place = new Vector3();
  let to = null, age = HANDOFF, blended = null;

  // Undo the last blend before either rig is posed again. A mixer only
  // rewrites a joint whose clip value has changed.
  function restore() {
    if (!blended) return;
    for (let i=0;i<names.length;i++) blended[i].quaternion.fromArray(kept, i*4);
    blended[0].position.copy(place);
    blended = null;
  }
  // Note what one rig shows, for the other to start from.
  function take(fromRunner) {
    restore();
    const from = rigs[fromRunner ? 0 : 1];
    for (let i=0;i<names.length;i++) from[i].quaternion.toArray(shown, i*4);
    from[0].getWorldPosition(at);
    from[0].getWorldQuaternion(facing);
    to = rigs[fromRunner ? 1 : 0];
    age = 0;
  }
  // Call after the incoming rig has been posed.
  function apply(dt) {
    if (age >= HANDOFF) return;
    age += dt;
    const weight = 1 - MathUtils.smootherstep(age/HANDOFF, 0, 1);
    const hips = to[0];
    hips.getWorldPosition(here);
    // A reset or a bail out is a cut, not a hand-over.
    if (!weight || here.distanceTo(at) > 1) { age = HANDOFF; return; }
    for (let i=0;i<names.length;i++) to[i].quaternion.toArray(kept, i*4);
    place.copy(hips.position);
    blended = to;
    hips.getWorldQuaternion(own);
    for (let i=1;i<names.length;i++) to[i].quaternion.slerp(q.fromArray(shown, i*4), weight);
    hips.parent.getWorldQuaternion(parent).invert();
    hips.quaternion.copy(parent.multiply(own.slerp(facing, weight)));
    hips.position.copy(hips.parent.worldToLocal(here.lerp(at, weight)));
  }
  return {take, restore, apply};
}

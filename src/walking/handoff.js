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
  const at = new Vector3(), here = new Vector3(), home = new Vector3();
  let to = null, age = HANDOFF, blended = null;
  // Thigh, calf and foot of each leg, and where each shoe was last shown.
  const legs = ['L', 'R'].map(side => ['thigh_', 'calf_', 'foot_'].map(part => names.indexOf(part+side)));
  const stood = [new Vector3(), new Vector3()];
  const hipAt = new Vector3(), kneeAt = new Vector3(), footAt = new Vector3(), goal = new Vector3();
  const along = new Vector3(), pole = new Vector3(), bend = new Vector3();
  const swing = new Quaternion(), flat = new Quaternion();

  // Turn a bone so that the joint at its end lies towards the point.
  function aim(bone, end, point) {
    bone.getWorldPosition(hipAt);
    end.getWorldPosition(along).sub(hipAt).normalize();
    swing.setFromUnitVectors(along, pole.copy(point).sub(hipAt).normalize());
    bone.getWorldQuaternion(own);
    bone.parent.getWorldQuaternion(parent).invert();
    bone.quaternion.copy(parent.multiply(swing.multiply(own)));
  }
  function place(thigh, calf, foot, point) {
    foot.getWorldQuaternion(flat);
    thigh.getWorldPosition(hipAt);
    calf.getWorldPosition(kneeAt);
    foot.getWorldPosition(footAt);
    const upper = hipAt.distanceTo(kneeAt), lower = kneeAt.distanceTo(footAt);
    const span = MathUtils.clamp(hipAt.distanceTo(point), Math.abs(upper-lower)+.001, upper+lower-.001);
    // The knee keeps to the side it already bends to.
    along.copy(point).sub(hipAt).normalize();
    bend.copy(kneeAt).sub(hipAt).addScaledVector(along, -bend.dot(along)).normalize();
    const reach = (upper*upper - lower*lower + span*span)/(2*span);
    kneeAt.copy(hipAt).addScaledVector(along, reach)
      .addScaledVector(bend, Math.sqrt(Math.max(0, upper*upper - reach*reach)));
    aim(thigh, calf, kneeAt);
    aim(calf, foot, point);
    calf.getWorldQuaternion(parent).invert();
    foot.quaternion.copy(parent.multiply(flat));
  }
  // A blend of two standing poses slides the shoes over the floor. Hold them,
  // and step across one after the other.
  function step(planted, done) {
    for (let i=0;i<2;i++) {
      const thigh = to[legs[i][0]], calf = to[legs[i][1]], foot = to[legs[i][2]];
      const end = planted[i];
      const far = Math.hypot(end.x-stood[i].x, end.z-stood[i].z);
      // Further apart, or off the floor, it is a move and not a slide.
      if (far > .1 || Math.abs(end.y-stood[i].y) > .05) continue;
      const s = MathUtils.smootherstep(done*2-i, 0, 1);
      goal.copy(stood[i]).lerp(end, s);
      goal.y += .025*Math.min(1, far/.02)*Math.sin(Math.PI*s);
      place(thigh, calf, foot, goal);
    }
  }
  const planted = [new Vector3(), new Vector3()];

  // Undo the last blend before either rig is posed again. A mixer only
  // rewrites a joint whose clip value has changed.
  function restore() {
    if (!blended) return;
    for (let i=0;i<names.length;i++) blended[i].quaternion.fromArray(kept, i*4);
    blended[0].position.copy(home);
    blended = null;
  }
  // Note what one rig shows, for the other to start from.
  function take(fromRunner) {
    restore();
    const from = rigs[fromRunner ? 0 : 1];
    for (let i=0;i<names.length;i++) from[i].quaternion.toArray(shown, i*4);
    from[0].getWorldPosition(at);
    for (let i=0;i<2;i++) from[legs[i][2]].getWorldPosition(stood[i]);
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
    home.copy(hips.position);
    for (let i=0;i<2;i++) to[legs[i][2]].getWorldPosition(planted[i]);
    blended = to;
    hips.getWorldQuaternion(own);
    for (let i=1;i<names.length;i++) to[i].quaternion.slerp(q.fromArray(shown, i*4), weight);
    hips.parent.getWorldQuaternion(parent).invert();
    hips.quaternion.copy(parent.multiply(own.slerp(facing, weight)));
    hips.position.copy(hips.parent.worldToLocal(here.lerp(at, weight)));
    // Only the runner stands on its own floor. The driver rides the vehicle.
    if (to === rigs[0]) step(planted, age/HANDOFF);
  }
  return {take, restore, apply};
}

// Joint centres are authored in garment coordinates, in millimetres. The
// rest frame has parallel axes, +Z forward, +X on the wearer's left.
export function studioJoints() {
  const joints = [];
  function joint(name, parent, x, y, z) {
    joints.push({ name, parent, at: [x, y, z].map(mm => mm / 1000) });
    return name;
  }
  joint('hips', null, 0, 945, 0);
  joint('spine', 'hips', 0, 1050, 0);
  joint('spine1', 'spine', 0, 1175, -8);
  joint('chest', 'spine1', 0, 1300, -12);
  joint('neck', 'chest', 0, 1505, -12);
  joint('head', 'neck', 0, 1615, 8);
  for (const s of [1, -1]) {
    const end = s > 0 ? '_L' : '_R';
    const leg = joint('thigh'+end, 'hips', s*94, 931, 0);
    const knee = joint('calf'+end, leg, s*96, 505, 9);
    const ankle = joint('foot'+end, knee, s*100, 84, -8);
    joint('toe'+end, ankle, s*116, 34, 126);
    const collar = joint('shoulder'+end, 'chest', s*56, 1415, -14);
    const arm = joint('upperarm'+end, collar, s*182, 1437, -11);
    const elbow = joint('forearm'+end, arm, s*387, 1221, 8);
    const wrist = joint('hand'+end, elbow, s*590, 1023, 82);
    // Each finger has its own proximal, middle and distal phalanges.
    for (const [digit, offset, reach, length] of digits) {
      let parent = wrist;
      for (let k = 0; k < 3; k++) {
        const distance = reach + [0, .45, .76][k] * length;
        const depth = offset + (digit === 'thumb' ? k*12 : k*offset*.08);
        parent = joint(digit+'_0'+(k+1)+end, parent,
          s*(590 + .68*distance), 1023 - .68*distance, 82 + .27*distance + depth);
      }
    }
  }
  return joints;
}

export const digits = [
  ['thumb', 34, 30, 58], ['index', 28, 77, 74], ['middle', 9, 82, 81],
  ['ring', -10, 78, 75], ['pinky', -28, 68, 61]
];

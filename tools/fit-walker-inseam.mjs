// Repair the overlapping inner panels of the studio walker's jeans in bind space.
// UV splits share a fitting vertex so the fabric stays sewn through the stride.
import { MathUtils, Vector3 } from 'three';

export function fitWalkerInseam({ geometry, points, packed, welded, charts, thighs }) {
  const { position, normal, uv, skinIndex, skinWeight } = geometry.attributes;
  const faces = geometry.index.array;
  const neighbors = new Map();
  const triangles = [];
  for (let k = 0; k < faces.length; k += 3) {
    const tri = [welded[faces[k]], welded[faces[k + 1]], welded[faces[k + 2]]];
    // Only the jeans intersect this band of the bind pose.
    if (tri.some(i => points[i].y <= 0.38 || points[i].y >= 0.82)) continue;
    triangles.push(tri);
    for (let j = 0; j < 3; j++) {
      const id = tri[j];
      if (!neighbors.has(id)) neighbors.set(id, new Set());
      neighbors.get(id).add(tri[(j + 1) % 3]).add(tri[(j + 2) % 3]);
    }
  }

  const fork = 0.737;
  const smooth = MathUtils.smoothstep;
  const fitted = new Map(), legSide = new Map();
  for (const side of [-1, 1]) {
    // Follow each tube up to the first shared row. Some damaged vertices
    // reach 16 cm into the opposite leg, making their x sign unreliable.
    const seedPoint = new Vector3(side * 0.17, 0.63, 0);
    let seed, nearest = Infinity;
    for (const id of neighbors.keys()) {
      const distance = points[id].distanceToSquared(seedPoint);
      if (distance < nearest) { nearest = distance; seed = id; }
    }
    const leg = new Set([seed]);
    for (const id of leg) {
      for (const next of neighbors.get(id)) if (points[next].y < fork) leg.add(next);
    }

    // Interpolate angle, height and radius from the intact edges of the panel.
    // Interpolating Cartesian positions would flatten the inside of the thigh.
    const axisX = 0.093, axisZ = -0.001;
    const polar = p => new Vector3(Math.atan2(p.z-axisZ, axisX-side*p.x),
      p.y, Math.hypot(axisX-side*p.x, p.z-axisZ));
    const patch = [], coordinates = new Map();
    for (const id of leg) {
      const p = points[id];
      legSide.set(id, side);
      coordinates.set(id, polar(p));
      if (p.y > 0.563 && p.y < 0.719 && side*p.x < 0.054) patch.push(id);
    }
    const mean = new Vector3();
    for (let pass = 0; pass < 250; pass++) {
      let largest = 0;
      for (const id of patch) {
        mean.set(0,0,0);
        const adjacent = neighbors.get(id);
        for (const n of adjacent) mean.add(coordinates.get(n) ?? polar(points[n]));
        mean.divideScalar(adjacent.size);
        largest = Math.max(largest, mean.distanceToSquared(coordinates.get(id)));
        coordinates.get(id).copy(mean);
      }
      if (largest < 1e-14) break;
    }
    for (const id of patch) {
      const { x: angle, y, z: radius } = coordinates.get(id);
      fitted.set(id, new Vector3(side*(axisX-radius*Math.cos(angle)), y, axisZ+radius*Math.sin(angle)));
    }
    for (const id of leg) {
      const p = fitted.get(id) ?? points[id];
      const medial = 1-smooth(side*p.x, 0, 0.063);
      const clearance = 0.014 * smooth(p.y, 0.41, 0.55) * (1-smooth(p.y, 0.67, fork));
      const x = Math.max(side*p.x, 0) + medial*clearance;
      if (x !== side*p.x) fitted.set(id, new Vector3(side*x, p.y, p.z));
    }
  }

  // Ease the join into the seat, where the two separate leg tubes become one.
  const saddle = [...neighbors.keys()].filter(id => {
    const p = fitted.get(id) ?? points[id];
    return p.y > 0.70 && p.y < 0.798 && Math.abs(p.x) < 0.055;
  });
  const relaxed = new Map();
  for (let pass = 0; pass < 12; pass++) {
    for (const id of saddle) {
      const p = fitted.get(id) ?? points[id], bind = points[id];
      const influence = smooth(bind.y, 0.70, 0.725) * (1-smooth(bind.y, 0.775, 0.798))
        * (1-smooth(Math.abs(bind.x), 0.02, 0.055));
      const average = new Vector3();
      for (const n of neighbors.get(id)) average.add(fitted.get(n) ?? points[n]);
      average.divideScalar(neighbors.get(id).size);
      relaxed.set(id, p.clone().lerp(average, 0.45*influence));
    }
    for (const [id, value] of relaxed) fitted.set(id, value);
  }

  // The inside was unwrapped as dozens of slivers touching other colors in
  // the atlas. Map those entire UV islands to a continuous area of clean denim.
  const keepUV = new Set();
  for (let i = 0; i < points.length; i++) {
    const p = fitted.get(welded[i]) ?? points[i];
    if (p.y < 0.54 || p.y > 0.81 || Math.abs(p.x) > 0.063) keepUV.add(charts[i]);
  }
  for (let i = 0; i < points.length; i++) {
    if (keepUV.has(charts[i])) continue;
    const p = fitted.get(welded[i]) ?? points[i];
    uv.setXY(i, 0.30 + 0.40*(p.y-0.54), 0.317 + 0.12*p.z);
  }

  // Angle-weighted normals keep the long inseam triangles from dominating
  // small adjoining faces. Accumulate across UV splits on the repaired patch.
  const normals = new Map(), edited = new Set();
  for (const tri of triangles) if (tri.some(id => fitted.has(id))) for (const id of tri) edited.add(id);
  const edge = new Vector3(), next = new Vector3(), faceNormal = new Vector3();
  for (const tri of triangles) {
    const p = tri.map(id => fitted.get(id) ?? points[id]);
    for (let j = 0; j < 3; ++j) {
      const id = tri[j];
      if (!edited.has(id)) continue;
      edge.subVectors(p[(j + 1) % 3], p[j]);
      next.subVectors(p[(j + 2) % 3], p[j]);
      faceNormal.crossVectors(edge, next);
      if (faceNormal.lengthSq() < 1e-18) continue;
      if (!normals.has(id)) normals.set(id, new Vector3());
      normals.get(id).addScaledVector(faceNormal.normalize(), edge.angleTo(next));
    }
  }
  const local = new Vector3();
  for (let i = 0; i < points.length; i++) {
    const id = welded[i], target = fitted.get(id), n = normals.get(id);
    // Below the fork, opening one leg should carry its fabric with it.
    // Retain the shared influences progressively where the two panels join.
    const side = legSide.get(id);
    if (side) {
      const own = thighs[side > 0 ? 1 : 0], other = thighs[side > 0 ? 0 : 1];
      let ownSlot = -1, otherSlot = -1;
      for (let slot = 0; slot < 4; slot++) {
        const joint = skinIndex.getComponent(i, slot);
        if (joint === own) ownSlot = slot;
        if (joint === other) otherSlot = slot;
      }
      if (ownSlot >= 0 && otherSlot >= 0) {
        const otherWeight = skinWeight.getComponent(i, otherSlot);
        const blend = 1 - smooth((target ?? points[i]).y, 0.698, fork);
        const transfer = Math.round(255 * otherWeight * blend) / 255;
        skinWeight.setComponent(i, ownSlot, skinWeight.getComponent(i, ownSlot) + transfer);
        skinWeight.setComponent(i, otherSlot, otherWeight - transfer);
      }
    }
    if (target) {
      local.copy(target).applyMatrix4(packed);
      position.setXYZ(i,local.x,local.y,local.z);
    }
    if (n) {
      local.copy(n).normalize();
      normal.setXYZ(i,local.x,local.y,local.z);
    }
  }
}

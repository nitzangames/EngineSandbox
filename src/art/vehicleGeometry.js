import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

/** Author-time mesh sampler. The winding is explicit so closed surfaces keep their normals. */
export function surface(sample, nu, nv, flip = false,
  normal) {
  const positions = new Float32Array((nu + 1) * (nv + 1) * 3);
  const normals = normal ? new Float32Array(positions.length) : null;
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const indices = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, at = j * (nu + 1) + i;
    positions.set(sample(u, v), at * 3);
    if (normal && normals) normals.set(normal(u, v), at * 3);
    uv[at * 2] = u; uv[at * 2 + 1] = v;
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) indices.push(a, c, b, b, c, d);
    else indices.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(indices);
  if (normals) g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  else g.computeVertexNormals();
  return g;
}

export function outwardNormal(sample, u, v, flip = false) {
  const d = .0001, a = sample(u - d, v), b = sample(u + d, v);
  const c = sample(u, v - d), e = sample(u, v + d);
  const x = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const y = new THREE.Vector3(e[0] - c[0], e[1] - c[1], e[2] - c[2]);
  x.cross(y).normalize().multiplyScalar(flip ? -1 : 1);
  return [x.x, x.y, x.z];
}

/** Shape-preserving Hermite curves: a long specular highlight does not overshoot a station. */
export function stationCurve(rows, column) {
  const slopes = rows.slice(1).map((r, i) => (r[column] - rows[i][column]) / (r[0] - rows[i][0]));
  const tangents = rows.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === slopes.length) return slopes[i - 1];
    const a = slopes[i - 1], b = slopes[i];
    return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b);
  });
  return (z) => {
    if (z <= rows[0][0]) return rows[0][column];
    if (z >= rows[rows.length - 1][0]) return rows[rows.length - 1][column];
    let right = 1;
    while (rows[right][0] < z) right++;
    const left = right - 1, span = rows[right][0] - rows[left][0];
    const t = (z - rows[left][0]) / span, s = 1 - t;
    return s * s * (1 + 2 * t) * rows[left][column] + t * t * (3 - 2 * t) * rows[right][column]
      + span * (s * s * t * tangents[left] - s * t * t * tangents[right]);
  };
}

export function transform(position = [0, 0, 0], scale = [1, 1, 1],
  rotation = [0, 0, 0]) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale));
}

/** All static fittings of the same finish become one draw, at construction time only. */
export class Batches {
  buckets = new Map();
  add(geometry, material, matrix) {
    if (matrix) geometry.applyMatrix4(matrix);
    let list = this.buckets.get(material);
    if (!list) this.buckets.set(material, list = []);
    list.push(geometry);
  }
  ellipsoid(material, position, scale, rotation,
    segments = 24, rings = 16) {
    this.add(new THREE.SphereGeometry(1, segments, rings), material, transform(position, scale, rotation));
  }
  tube(material, points, radius,
    segments = 24, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
    this.add(new THREE.TubeGeometry(curve, segments, radius, 8, closed), material);
  }
  rod(material, from, to, radius, endRadius = radius, sides = 12) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), delta = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());
    const mat = new THREE.Matrix4().compose(a.add(b).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1));
    this.add(new THREE.CylinderGeometry(endRadius, radius, delta.length(), sides), material, mat);
  }
  finish(root, prefix) {
    for (const [material, pieces] of this.buckets) {
      const normalized = pieces.map(original => {
        const g = original.index ? original.toNonIndexed() : original.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        if (!g.attributes.normal) g.computeVertexNormals();
        return g;
      });
      const merged = mergeGeometries(normalized, false);
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `${prefix}/${material.name}`;
      mesh.castShadow = true; mesh.receiveShadow = true;
      root.add(mesh);
      for (const g of normalized) g.dispose();
      for (const g of pieces) g.dispose();
    }
    this.buckets.clear();
  }
}

export function finish(color, roughness, metalness = 0,
  name = 'finish') {
  const m = new THREE.MeshStandardMaterial({color, roughness, metalness}); m.name = name; return m;
}

export function coatedPaint(color, name = 'paint') {
  const m = new THREE.MeshPhysicalMaterial({color, metalness: .38, roughness: .29,
    clearcoat: 1, clearcoatRoughness: .15}); m.name = name; return m;
}

export function glazing() {
  const m = new THREE.MeshPhysicalMaterial({color: 0x3b5c66, roughness: .11, metalness: .15,
    clearcoat: 1, clearcoatRoughness: .08, transparent: true, opacity: .80, depthWrite: false,
    side: THREE.DoubleSide}); m.name = 'curved glazing'; return m;
}

export function lamp(color, name, intensity = .55) {
  const m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: intensity,
    roughness: .21, metalness: .18}); m.name = name; return m;
}

export function roundedPanel(width, height, radius, depth = .015) {
  const x = -width / 2, y = -height / 2, s = new THREE.Shape();
  s.moveTo(x + radius, y); s.lineTo(x + width - radius, y);
  s.quadraticCurveTo(x + width, y, x + width, y + radius);
  s.lineTo(x + width, y + height - radius); s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  s.lineTo(x + radius, y + height); s.quadraticCurveTo(x, y + height, x, y + height - radius);
  s.lineTo(x, y + radius); s.quadraticCurveTo(x, y, x + radius, y);
  return new THREE.ExtrudeGeometry(s, {depth, bevelEnabled: true, bevelSize: .004,
    bevelThickness: .004, bevelSegments: 2, curveSegments: 10, steps: 1});
}

/** Elliptical longitudinal loft. Angle zero is the crown, pi/2 is the right side. */
export function loftPoint(rows, square = 2) {
  const w = stationCurve(rows, 1), h = stationCurve(rows, 2), cy = stationCurve(rows, 3);
  const exponent = stationCurve(rows, 4);
  return (z, angle) => {
    const c = Math.cos(angle), s = Math.sin(angle), e = square === 2 ? 1 : 2 / exponent(z);
    return [w(z) * Math.sign(s) * Math.abs(s) ** e,
      cy(z) + h(z) * Math.sign(c) * Math.abs(c) ** e, z];
  };
}

export function loft(b, rows, material,
  around = 40, along = 60) {
  const point = loftPoint(rows), from = rows[0][0], length = rows[rows.length - 1][0] - from;
  b.add(surface((u, v) => point(from + u * length, v * TAU), along, around), material);
}

/** Revolved tire with rounded shoulders; its spin axis is local X. */
export function wheel(radius, width, side, spokes = 7) {
  const root = new THREE.Group(); root.name = 'spinning wheel';
  const b = new Batches(), rubber = finish(0x202526, .91, 0, 'tire rubber');
  const sidewall = rubber;
  const alloy = finish(0xb7c0be, .28, .83, 'machined alloy');
  const inset = finish(0x343e41, .38, .7, 'wheel recess');
  const brake = finish(0x77817e, .58, .76, 'brake disc');
  const profile = [
    [-.5, .69], [-.53, .77], [-.51, .88], [-.44, .968], [-.31, .995], [-.16, 1],
    [.16, 1], [.31, .995], [.44, .968], [.51, .88], [.53, .77], [.5, .69]
  ];
  const pr = stationCurve(profile, 1);
  b.add(surface((u, v) => {
    const x = -.53 + 1.06 * u, r = radius * pr(x), a = TAU * v;
    return [x * width / 1.06, Math.cos(a) * r, Math.sin(a) * r];
  }, 20, 64, true), rubber);
  // Subtle twin tread grooves and sidewall moulding remain geometry at chase distance.
  for (const dx of [-.21, .21]) {
    const g = new THREE.TorusGeometry(radius - .003, .0025, 4, 64);
    g.rotateY(Math.PI / 2); g.translate(width * dx, 0, 0); b.add(g, sidewall);
  }
  const outerX = side * width * .479, rimR = radius * .69;
  for (const r of [rimR, rimR * .93]) {
    const g = new THREE.TorusGeometry(r, .008, 6, 48); g.rotateY(Math.PI / 2); g.translate(outerX, 0, 0); b.add(g, alloy);
  }
  // Open barrel: a filled disc here would hide the brake and turn the wheel into a badge.
  b.add(surface((u, v) => {
    const a = v * TAU, x = outerX - side * mixValue(.065, .015, u);
    return [x, Math.cos(a) * rimR * .94, Math.sin(a) * rimR * .94];
  }, 1, 48, side > 0), inset);
  b.rod(brake, [outerX - side * .058, 0, 0], [outerX - side * .053, 0, 0], rimR * .86, rimR * .86, 40);
  for (let i = 0; i < spokes; i++) for (const split of [-1, 1]) {
    const a = i / spokes * TAU, a2 = a + split * .105;
    b.tube(alloy, [[outerX + side * .003, Math.cos(a) * .055, Math.sin(a) * .055],
      [outerX + side * .009, Math.cos(a + split * .035) * rimR * .62, Math.sin(a + split * .035) * rimR * .62],
      [outerX, Math.cos(a2) * rimR * .96, Math.sin(a2) * rimR * .96]], .010, 6);
  }
  b.rod(alloy, [outerX, 0, 0], [outerX + side * .015, 0, 0], .047, .043, 24);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU;
    b.rod(inset, [outerX + side * .014, Math.cos(a) * .031, Math.sin(a) * .031],
      [outerX + side * .021, Math.cos(a) * .031, Math.sin(a) * .031], .005, .005, 6);
  }
  b.finish(root, 'wheel');
  return root;
}

function mixValue(a, b, t) { return a + (b - a) * t; }

/** NACA-like finite-thickness foil, including the rounded leading edge and closed tip. */
export function airfoil(b, material, opts) {
  const {span, chord, tipChord, y, z, sweep = .12, dihedral = .08, thickness = .12, camber = .018, side = 1, roundTip = true} = opts;
  const point = (u, v) => {
    const a = v * TAU, t = (1 - Math.cos(a)) / 2;
    const c = chord + (tipChord - chord) * u;
    const thick = 5 * thickness * c * (.2969 * Math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1036 * t ** 4);
    const crown = camber * c * 4 * t * (1 - t);
    const tipOffset = roundTip && u > .96 ? .065 * (u - .96) / .04 * Math.sin(Math.PI * t) : 0;
    return [side * (u * span + tipOffset), y + u * dihedral + crown + Math.sign(Math.sin(a)) * thick,
      z - c * .5 + c * t + sweep * u];
  };
  b.add(surface(point, 26, 56, side > 0), material);
  b.add(surface((u, v) => {
    const p = point(1, v), a = point(1, 0);
    return [a[0] + (p[0] - a[0]) * u, a[1] + (p[1] - a[1]) * u, a[2] + (p[2] - a[2]) * u];
  }, 1, 56, side < 0), material);
}

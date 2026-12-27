// The colours of a crowd model, from the whole outfit it stands for (crowd.mjs). Each of its vertices
// gets the mean, in linear light and by area, of the source's visible outside surface that is nearer
// to it than to any other vertex and faces its way. (The colour of the one point a vertex lands on
// spreads a thin trim over whole triangles.) Within that patch the colour that covers most of it
// counts for more: a stripe only tints, and a coat stays a coat up to its hem.
const SAMPLE = 0.006;                // metres between the points the source is read at
const REACH = 0.03, CELL = 0.02;     // a layer this far over a point hides it
export const FAVOUR = 0.25;          // how unlike the main colour (cube-root light) counts half; Infinity: the plain mean

const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

// source: { position, normal, colour (linear, 0 to 1): n * 3, uv: n * 2 (0 to 1), index,
//   texture: { data: RGB bytes, width, height } } -> the visible points: { at, normal, rgb, area, count }
export function surface({ position, normal, colour, uv, index, texture }) {
  const count = index.length / 3, grid = new Map(), face = new Float32Array(count * 3), size = new Float32Array(count);
  const cell = (v) => Math.floor(v / CELL);
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  for (let t = 0; t < count; t++) {
    const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3;
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    if (!l) continue;
    // the side its own normals call the outside
    const out = [a, b, c].reduce((s, i) => s + normal[i] * x + normal[i + 1] * y + normal[i + 2] * z, 0) < 0 ? -1 : 1;
    face.set([out * x / l, out * y / l, out * z / l], t * 3);
    size[t] = l / 2;
    const lo = [0, 1, 2].map((k) => cell(Math.min(position[a + k], position[b + k], position[c + k])));
    const hi = [0, 1, 2].map((k) => cell(Math.max(position[a + k], position[b + k], position[c + k])));
    for (let i = lo[0]; i <= hi[0]; i++) {
      for (let j = lo[1]; j <= hi[1]; j++) {
        for (let k = lo[2]; k <= hi[2]; k++) {
          const at = key(i, j, k);
          let list = grid.get(at);
          if (!list) grid.set(at, list = []);
          list.push(t);
        }
      }
    }
  }
  // is there, within reach along n, a triangle other than `self` facing the same way?
  const covered = (px, py, pz, nx, ny, nz, self) => {
    for (let step = 0; step <= 3; step++) {
      const s = (REACH * step) / 3;
      const list = grid.get(key(cell(px + nx * s), cell(py + ny * s), cell(pz + nz * s)));
      if (!list) continue;
      for (const t of list) {
        if (t === self || nx * face[t * 3] + ny * face[t * 3 + 1] + nz * face[t * 3 + 2] < 0.3) continue;
        const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3;
        const e1x = position[b] - position[a], e1y = position[b + 1] - position[a + 1], e1z = position[b + 2] - position[a + 2];
        const e2x = position[c] - position[a], e2y = position[c + 1] - position[a + 1], e2z = position[c + 2] - position[a + 2];
        const hx = ny * e2z - nz * e2y, hy = nz * e2x - nx * e2z, hz = nx * e2y - ny * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (Math.abs(det) < 1e-12) continue;
        const tx = px - position[a], ty = py - position[a + 1], tz = pz - position[a + 2];
        const u = (tx * hx + ty * hy + tz * hz) / det;
        if (u < -0.001 || u > 1.001) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (nx * qx + ny * qy + nz * qz) / det;
        if (v < -0.001 || u + v > 1.001) continue;
        const along = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (along > 0.0003 && along < REACH) return true;
      }
    }
    return false;
  };
  const at = [], normals = [], rgb = [], area = [];
  const { data, width, height } = texture;
  for (let t = 0; t < count; t++) {
    if (!size[t]) continue;
    // a triangle cut into n * n equal ones, each read at its middle
    const n = Math.max(1, Math.round(Math.sqrt(size[t] * 2) / SAMPLE));
    const i = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
    const nx = face[t * 3], ny = face[t * 3 + 1], nz = face[t * 3 + 2];
    for (let row = 0; row < n; row++) {
      for (let k = 0; k < 2 * (n - row) - 1; k++) {
        const u = (Math.floor(k / 2) + (k & 1 ? 2 : 1) / 3) / n, v = (row + (k & 1 ? 2 : 1) / 3) / n, w = 1 - u - v;
        const mix = (a, s, c) => w * a[i[0] * s + c] + u * a[i[1] * s + c] + v * a[i[2] * s + c];
        const x = mix(position, 3, 0), y = mix(position, 3, 1), z = mix(position, 3, 2);
        if (covered(x, y, z, nx, ny, nz, t)) continue;
        const px = Math.min(width - 1, Math.max(0, Math.floor(mix(uv, 2, 0) * width)));
        const py = Math.min(height - 1, Math.max(0, Math.floor(mix(uv, 2, 1) * height)));
        const texel = (py * width + px) * 3;
        at.push(x, y, z);
        normals.push(nx, ny, nz);
        for (let c = 0; c < 3; c++) rgb.push(linear[data[texel + c]] * mix(colour, 3, c));
        area.push(size[t] / (n * n));
      }
    }
  }
  return { at: Float32Array.from(at), normal: Float32Array.from(normals), rgb: Float32Array.from(rgb), area: Float32Array.from(area), count: area.length };
}

// points: of surface(); position, normal: the small model's vertices, n * 3 -> their colours, linear RGBA bytes
export function colours(points, position, normal, favour = FAVOUR) {
  const count = position.length / 3, patches = Array.from({ length: count }, () => []);
  const { at, rgb, area } = points, face = points.normal;
  const nearest = new Float32Array(count).fill(Infinity), closest = new Int32Array(count);
  for (let s = 0; s < points.count; s++) {
    let best = -1, distance = Infinity;
    const x = at[s * 3], y = at[s * 3 + 1], z = at[s * 3 + 2];
    for (let v = 0; v < count; v++) {
      const dx = position[v * 3] - x, dy = position[v * 3 + 1] - y, dz = position[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz;
      if (d < nearest[v]) { nearest[v] = d; closest[v] = s; }
      if (d < distance && face[s * 3] * normal[v * 3] + face[s * 3 + 1] * normal[v * 3 + 1] + face[s * 3 + 2] * normal[v * 3 + 2] > 0) { distance = d; best = v; }
    }
    if (best >= 0) patches[best].push(s);
  }
  const out = new Uint8Array(count * 4).fill(255);
  const seen = Float32Array.from(rgb, Math.cbrt);   // nearer to how unlike two colours look
  for (let v = 0; v < count; v++) {
    // a vertex with no surface of its own (deep in a fold): the point nearest to it
    const patch = patches[v].length ? patches[v] : [closest[v]];
    // the main colour: that of the fullest box of like colours, then moved to where its likes lie
    const boxes = new Map();
    let main = null, most = 0;
    for (const s of patch) {
      const box = [0, 1, 2].reduce((k, c) => k * 8 + Math.min(7, Math.floor(seen[s * 3 + c] * 8)), 0);
      let b = boxes.get(box);
      if (!b) boxes.set(box, b = [0, 0, 0, 0]);
      for (let c = 0; c < 3; c++) b[c] += seen[s * 3 + c] * area[s];
      b[3] += area[s];
      if (b[3] > most) { most = b[3]; main = b; }
    }
    const centre = [main[0] / most, main[1] / most, main[2] / most];
    const weight = (s) => area[s] / (1 + ((seen[s * 3] - centre[0]) ** 2 + (seen[s * 3 + 1] - centre[1]) ** 2 + (seen[s * 3 + 2] - centre[2]) ** 2) / favour ** 2);
    for (let again = 0; again < 3 && favour < Infinity; again++) {
      const sum = [0, 0, 0, 0];
      for (const s of patch) {
        const w = weight(s);
        for (let c = 0; c < 3; c++) sum[c] += seen[s * 3 + c] * w;
        sum[3] += w;
      }
      for (let c = 0; c < 3; c++) centre[c] = sum[c] / sum[3];
    }
    const sum = [0, 0, 0, 0];
    for (const s of patch) {
      const w = favour < Infinity ? weight(s) : area[s];
      for (let c = 0; c < 3; c++) sum[c] += rgb[s * 3 + c] * w;
      sum[3] += w;
    }
    for (let c = 0; c < 3; c++) out[v * 4 + c] = Math.round(Math.min(1, sum[c] / sum[3]) * 255);
  }
  return out;
}

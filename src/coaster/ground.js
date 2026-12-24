// Metres in park coordinates. The terrain and water meshes share this grid.
export const groundSpacing = 3;
export const lakeLevel = -.56;
export function smooth(a, b, value) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function hash(x, z) {
  let h = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967295;
}
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const u = smooth(0, 1, x - ix), w = smooth(0, 1, z - iz);
  const a = hash(ix, iz), b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return (a + (b - a) * u) * (1 - w) + (c + (d - c) * u) * w;
}

export function lakeRadius(x, z) {
  // Small inlets interrupt the bank. Keep the dock on the western shore.
  const inlet = .08 * (noise(x * .061 + 23, z * .061) - .5)
              + .12 * (noise(z * .028, x * .028 - 17) - .5);
  return Math.hypot((x - 55) / 38, (z - 8) / 49) + inlet;
}

export function landHeight(x, z) {
  const edge = Math.hypot(x / 116, z / 120);
  const hills = 3 + 31 * noise(x * .006, z * .006) + 17 * noise(x * .016, z * .016)
                + 6 * noise(x * .04, z * .04);
  return -.12 + smooth(.94, 1.85, edge) * hills - 2.9 * (1 - smooth(.83, 1.08, lakeRadius(x, z)));
}

// Between vertices the renderer draws two planar triangles in each grid cell.
// Use those same triangles for anything resting on a steep bank.
export function groundHeightAt(x,z) {
  const x0=Math.floor(x/groundSpacing)*groundSpacing, z0=Math.floor(z/groundSpacing)*groundSpacing;
  const u=(x-x0)/groundSpacing, v=(z-z0)/groundSpacing;
  const b=landHeight(x0+groundSpacing,z0), c=landHeight(x0,z0+groundSpacing);
  if (u+v<=1) return (1-u-v)*landHeight(x0,z0)+u*b+v*c;
  return (u+v-1)*landHeight(x0+groundSpacing,z0+groundSpacing)+(1-v)*b+(1-u)*c;
}

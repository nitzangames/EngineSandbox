// Fixed scenery lives in one cell per centre. Expand the lookup by the
// largest half extent so a wall across a seam is visited exactly once.
// Moving doors and hulls stay in a separate list and never need re-binning.
export function createSpatialGrid(parts, size = 48) {
  let left = 0, right = 0, top = 0, bottom = 0, extent = 0;
  for (const p of parts) {
    if (p.moving) continue;
    const x = Math.floor(p.x / size), z = Math.floor(p.z / size);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, z); bottom = Math.max(bottom, z);
    extent = Math.max(extent, Math.hypot(p.w, p.d) / 2);
  }
  const cols = right - left + 1, rows = bottom - top + 1;
  const start = new Uint32Array(cols * rows + 1);
  const cell = p => (Math.floor(p.z / size) - top) * cols + Math.floor(p.x / size) - left;
  for (const p of parts) if (!p.moving) start[cell(p) + 1]++;
  for (let i = 1; i < start.length; i++) start[i] += start[i-1];
  const next = start.slice(), ids = new Uint32Array(parts.length);
  const fixed = start[start.length - 1];
  let moving = fixed;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    ids[p.moving ? moving++ : next[cell(p)]++] = i;
  }
  return { left, top, size, cols, rows, extent, fixed, start, ids, nearby: new Uint32Array(parts.length) };
}

// Scratch indices are valid until the next query on this grid.
export function queryGrid(grid, x, z, radius) {
  const {left, top, size, cols, rows, start, ids, nearby} = grid;
  const r = radius + grid.extent;
  const minX = Math.max(0, Math.floor((x-r)/size) - left);
  const maxX = Math.min(cols-1, Math.floor((x+r)/size) - left);
  const minZ = Math.max(0, Math.floor((z-r)/size) - top);
  const maxZ = Math.min(rows-1, Math.floor((z+r)/size) - top);
  let count = 0;
  if (minX <= maxX) for (let row = minZ; row <= maxZ; row++) {
    const end = start[row*cols+maxX+1];
    for (let j = start[row*cols+minX]; j < end; j++) nearby[count++] = ids[j];
  }
  for (let j = grid.fixed; j < ids.length; j++) nearby[count++] = ids[j];
  return count;
}

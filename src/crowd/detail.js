// Fraction of viewport height occupied by a standing player at this depth.
// Squared comparisons avoid a square root. Separate entry/exit boundaries
// keep a zoom or a shoulder-camera bob from toggling a whole row each frame.
export const HIDDEN = 3;

export function crowdTier(heightSquared, previous, quality) {
  if (quality === 'reference') return 0;
  const low = quality === 'low';
  const near = previous === 0 ? .19 : .22;
  const far = (previous === 0 || previous === 1 ? .066 : .078) * (low ? 1.6 : 1);
  if (!low && heightSquared >= near * near) return 0;
  return heightSquared >= far * far ? 1 : 2;
}

// Slot indices are stable. Games write their interpolated transforms and
// normalized clip phase into these columns before presenting a frame.
export function crowdFrame(capacity) {
  const column = () => new Float32Array(capacity);
  return {
    count: capacity, x: column(), y: column(), z: column(), yaw: column(),
    scale: column().fill(1), phase: column(), motion: new Uint8Array(capacity),
    active: new Uint8Array(capacity).fill(1)
  };
}

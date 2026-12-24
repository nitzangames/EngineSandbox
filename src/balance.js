export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const smooth = (a, b, n) => { const t = clamp((n - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const angle = (n) => Math.atan2(Math.sin(n), Math.cos(n));
export const approach = (n, to, rate, dt) => n + (to - n) * (1 - Math.exp(-rate * dt));

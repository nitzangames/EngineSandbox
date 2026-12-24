import { SWING } from '../walking/traversal.js';
import { KONG_VAULT, LAZY_VAULT, VAULT_END } from '../walking/vault.js';
import { yardX, yardFinish, yardLane, yardLip, yardHeight, yardGaps, yardPlaza, yardRails, swingLine } from './layout.js';

// A run starts at the edge of the common plaza. Crossing over in the
// middle is legal. The outer return path never counts towards a record.
export const yardStart = -yardPlaza.back;
export function createYardRun() {
  return { ticks:0, first:-1, second:-1, bars:0, kong:false, gap:false, invalid:false, finished:false };
}
export function resetYardRun(r) {
  r.ticks=r.bars=0;
  r.first=r.second=-1;
  r.kong=r.gap=r.invalid=r.finished=false;
}

export function advanceYardRun(r, prev, w) {
  const s=-w.z, from=-prev.z, offset=w.x-yardX;
  if (s<yardStart) {
    if (r.ticks) resetYardRun(r);
    return;
  }
  if (r.finished || r.invalid) return;
  if (!r.ticks && (from>=yardStart || Math.abs(offset)>8.5 || w.groundY+w.y<yardHeight-.15)) return;
  r.ticks++;
  if (Math.abs(offset)>8.5 || w.groundY+w.y<yardHeight-.44) { r.invalid=true; return; }
  const lane=Math.round(offset/yardLane);
  if (s<30.7) {
    if (lane===-1 && w.balance>.85 && s>26.5) r.first=0;
    if (lane===0 && w.vaultTime<VAULT_END && w.vaultHandZ===yardRails[0].z && !w.vaultOnto) r.first=1;
    if (lane===1 && w.slide && s>26.55 && s<27.5) r.first=2;
  } else if (s>yardLip && r.first===-1) {
    r.invalid=true;
  }
  if (lane===-1 && w.action===SWING && prev.action!==SWING) {
    const next=yardLip+swingLine.entry+r.bars*swingLine.spacing;
    if (Math.abs(-w.poleZ-next)<.01) r.bars++;
    if (r.bars===swingLine.count) r.second=0;
  }
  if (!lane && w.vaultTime<VAULT_END && !w.vaultOnto) {
    if (w.vaultStyle===KONG_VAULT && w.vaultHandZ===yardRails[1].z) r.kong=true;
    if (r.kong && w.vaultStyle===LAZY_VAULT && w.vaultHandZ===yardRails[2].z) r.second=1;
  }
  if (lane===1 && !w.y && w.groundY===yardHeight && prev.y) {
    if (s>yardGaps[0] && s<yardGaps[1]) r.gap=true;
    if (s>yardGaps[1] && r.gap) r.second=2;
  }
  if (s>=yardFinish && w.groundY===yardHeight && !w.action && !w.y) {
    r.invalid = r.first<0 || r.second<0;
    r.finished = !r.invalid;
  }
}

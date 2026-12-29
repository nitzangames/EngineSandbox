import { advanceYardRun, createYardRun, resetYardRun } from '../parkour/yardRun.js';
import { STEP } from './controller.js';

const first = ['Beam', 'Speed', 'Slide'], second = ['Swings', 'Lazy', 'Jumps'];
const time = (ticks) => (ticks * STEP).toFixed(2) + ' s';

export function yardClock(version) {
  const run = createYardRun();
  const button = document.querySelector('#yard-time');
  const prefix = 'yard.' + version + '.';
  // Only runs ending in the centre lane have a different set of obstacles.
  const recordKey = slot => prefix + (slot%3===1 ? 'diagonal.' : '') + slot;
  const records = new Uint32Array(9);
  try {
    for (let i=0; i<records.length; i++) records[i] = Number(localStorage.getItem(recordKey(i))) || 0;
  } catch { /* Private storage is optional. */ }
  let enabled = new URLSearchParams(location.search).get('trial') === '1';
  let best = false;
  function show() {
    let label = 'Time trial';
    if (enabled) {
      if (run.invalid) label = 'Return to the start';
      else if (!run.ticks) label = 'Ready   ·   Cross the start stripe';
      else {
        label = (first[run.first] ?? 'Yard') + (run.second>=0 ? ' + '+second[run.second] : '') + '   ·   ' + time(run.ticks);
        if (run.finished && records[3*run.first+run.second]) label += best ? '   ·   New best' : '   ·   Best '+time(records[3*run.first+run.second]);
      }
    }
    if (label !== button.textContent) button.textContent = label;
    button.classList.toggle('record',enabled && best);
  }
  function reset() { resetYardRun(run); best=false; show(); }
  function toggle() {
    enabled = !enabled;
    button.setAttribute('aria-pressed', String(enabled));
    show();
    button.blur();
  }
  button.onclick = toggle;
  button.hidden = false;
  button.setAttribute('aria-pressed', String(enabled));
  show();
  function tick(prev, w) {
    const finished = run.finished;
    advanceYardRun(run,prev,w);
    if (!run.ticks) best=false;
    if (enabled && run.finished && !finished) {
      const slot=3*run.first+run.second;
      best=!records[slot] || run.ticks<records[slot];
      if (best) {
        records[slot]=run.ticks;
        try { localStorage.setItem(recordKey(slot),String(run.ticks)); } catch { /* Keep the session record. */ }
      }
    }
    if (enabled) show();
  }
  return {toggle, reset, tick};
}

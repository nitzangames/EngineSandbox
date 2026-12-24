import { tape, LIMIT } from './race.js';

export function readRecord(key) {
  const best = { time: 0, flow: 0, tape: tape() };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return best;
    const record = JSON.parse(raw);
    const bytes = Uint8Array.from(atob(record.replay), (x) => x.charCodeAt(0));
    // Tapes made before gamepad support used 16-bit digital controls.
    const wide = record.keyBytes === 4;
    const stride = wide ? 8 : 6;
    if (!Number.isInteger(record.time) || record.time < 1 || bytes.length % stride || bytes.length > LIMIT * stride) return best;
    if (!Number.isSafeInteger(record.flow) || record.flow < 0) return best;
    const size = bytes.length / stride;
    const headings = new Float32Array(bytes.buffer, 0, size);
    if (size > record.time || !headings.every(Number.isFinite)) return best;
    const Words = wide ? Uint32Array : Uint16Array;
    best.tape.keys.set(new Words(bytes.buffer, 4 * size, size));
    best.tape.heading.set(headings);
    best.tape.version = record.version ?? 1;
    best.tape.length = size;
    best.time = record.time;
    best.flow = record.flow;
  } catch {
    /* A private session or obsolete tape can start fresh. */
  }
  return best;
}

export function saveRecord(key, time, flow, t) {
  const size = t.length, keyBytes = t.keys.BYTES_PER_ELEMENT,
    data = new Uint8Array(size * (4 + keyBytes));
  data.set(new Uint8Array(t.heading.buffer, 0, size * 4));
  data.set(new Uint8Array(t.keys.buffer, 0, size * keyBytes), size * 4);
  let raw = '';
  for (let i = 0; i < data.length; i += 4096) raw += String.fromCharCode(...data.subarray(i, i + 4096));
  try {
    localStorage.setItem(key, JSON.stringify({ version: t.version, time, flow, keyBytes, replay: btoa(raw) }));
    return true;
  } catch {
    return false;
  }
}

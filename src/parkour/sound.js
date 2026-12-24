import { JOG_CONTACT, RUN_CONTACT, WALK_CONTACT, mixGaits } from '../walking/controller.js';
import { VAULT_END } from '../walking/vault.js';
import { WALL, SWING, HANG } from '../walking/traversal.js';
import { FINISHED, CAUGHT } from './race.js';

// Build the small effect bank on the first user gesture that enables sound.
// Pick events from the same contact clock that plants the shoes on screen.
export function createEffects() {
  const ctx = new AudioContext();
  const bus = ctx.createGain();
  bus.gain.value = 0.32;
  bus.connect(ctx.destination);
  function sample(duration, frequency, noise, sweep) {
    const clip = ctx.createBuffer(1, Math.ceil(duration * ctx.sampleRate), ctx.sampleRate);
    const data = clip.getChannelData(0);
    let phase = 0,
      air = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate,
        u = t / duration;
      phase += (2 * Math.PI * (frequency + sweep * u)) / ctx.sampleRate;
      air += 0.24 * (Math.random() * 2 - 1 - air);
      data[i] = Math.min(1, t / 0.004) * Math.exp(-5 * u) * ((1 - noise) * Math.sin(phase) + air * noise);
    }
    return clip;
  }
  const bell = sample(0.32, 870, 0.02, 0),
    step = sample(0.14, 117, 0.73, -66);
  const catchGrip = sample(0.12, 215, 0.56, -95),
    glide = sample(0.71, 78, 0.96, -34);
  const bump = sample(0.32, 93, 0.56, -66);
  function play(clip, gain, speed = 1, delay = 0) {
    const source = ctx.createBufferSource(),
      amp = ctx.createGain();
    source.buffer = clip;
    source.playbackRate.value = speed;
    amp.gain.value = gain;
    source.connect(amp);
    amp.connect(bus);
    source.start(ctx.currentTime + delay);
  }
  function update(prev, a) {
    const w = a.walker;
    if (a.status === FINISHED) {
      play(bell, 0.34, 0.75);
      play(bell, 0.3, 1, 0.1);
      play(bell, 0.28, 1.25, 0.2);
    } else if (a.status === CAUGHT) play(bump, 0.76, 0.6);
    else if (a.eventAt === a.time && a.event === 1) play(bell, 0.29, 1 + a.combo * 0.045);
    if (w.action !== prev.action && (w.action === HANG || w.action === SWING)) play(catchGrip, 0.52);
    if (!prev.slide && w.slide) play(glide, 0.6);
    if (!prev.impact && w.impact) play(bump, 0.65);
    else if (!w.y && prev.y > 0 && !w.action) play(step, 0.71, 0.8);
    else if (!w.slide && !w.impact && w.vaultTime === VAULT_END && ((!w.action && !w.y) || w.action === WALL)) {
      const left = mixGaits(WALK_CONTACT.left, JOG_CONTACT.left, RUN_CONTACT.left, w.jog, w.run);
      if (Math.floor((w.phase - left) * 2) > Math.floor((prev.phase - left) * 2))
        play(step, 0.17 + w.weight * 0.29, 1.04 + 0.05 * Math.sin(w.phase * 7));
    }
  }
  return {
    update,
    enable(on) {
      if (on) {
        void ctx.resume();
        play(bell, 0.16);
      } else void ctx.suspend();
    },
    close: () => ctx.close()
  };
}

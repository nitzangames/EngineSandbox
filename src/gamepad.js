// Browser standard layout, expressed as actions before entering either scene.
// The main loop polls once per rendered frame. Presses survive a frame with
// no physics tick, and only the first tick consumes them during catch-up.
export const Pad = {
  jump: 1, crouch: 2, lower: 4, orbit: 16, strafe: 32, run: 64,
  retry: 128, menu: 256, interact: 512, up: 1024, down: 2048, left: 4096, right: 8192,
  equip: 16384, fire: 32768, previousWeapon: 65536, nextWeapon: 131072
};
// Select a layout for the scene, including while holstered or climbing.
// A bumper must never send both a weapon press and a traversal action.
const traversalButtons = [Pad.jump, Pad.lower, Pad.interact, 0, Pad.orbit, Pad.jump,
  Pad.strafe, 0, Pad.retry, Pad.menu, Pad.run, Pad.crouch, Pad.up, Pad.down, Pad.left, Pad.right];
const equipmentButtons = [Pad.jump, Pad.lower, Pad.interact, Pad.equip, Pad.previousWeapon, Pad.nextWeapon,
  Pad.strafe, Pad.fire, Pad.retry, Pad.menu, Pad.run, Pad.crouch, Pad.orbit, Pad.down, Pad.left, Pad.right];
const xbox = {
  jump: 'A', crouch: 'RS click', lower: 'B', interact: 'X', leftBumper: 'LB', rightBumper: 'RB',
  run: 'LS click', strafe: 'LT', equip:'Y', fire:'RT', retry: 'View', menu: 'Menu', center: 'D-pad →'
};
const sony = {
  jump: '×', crouch: 'R3', lower: '○', interact: '□', leftBumper: 'L1', rightBumper: 'R1',
  run: 'L3', strafe: 'L2', equip:'△', fire:'R2', retry: 'Share', menu: 'Options', center: 'D-pad →'
};
function readButtons(p, previous, equipment) {
  const buttons = equipment ? equipmentButtons : traversalButtons;
  let bits = 0;
  for (let i = 0; i < buttons.length; i++) {
    const b = p.buttons[i], action = buttons[i];
    // Separate engage/release thresholds stop a feathered trigger flickering.
    if (b && (b.pressed || b.value >= (previous & action ? .28 : .48))) bits |= action;
  }
  return bits;
}

function magnitude(x, y, dead) {
  return Math.min(1, Math.max(0, (Math.hypot(x,y) - dead) / (.96 - dead)));
}
function moving(p,equipment) {
  return readButtons(p, 0, equipment) || magnitude(p.axes[0], p.axes[1], .16) || magnitude(p.axes[2], p.axes[3], .13);
}

export class GamepadInput {
  equipment;
  constructor(equipment=false) { this.equipment=equipment; }
  index = -1;
  id = '';
  waitForRelease = false;
  raw = 0;
  masked = 0;
  active = false;
  labels = xbox;
  x = 0;
  forward = 0;
  rawX = 0;
  rawY = 0;
  throttle = 0;
  reverse = 0;
  yawRate = 0;
  pitchRate = 0;
  held = 0;
  pressed = 0;
  pending = 0;
  sprinting = false;
  autoRun = false;
  repeatRun = 0;
  neutralTime = 0;

  stopSprint() {
    this.sprinting = this.autoRun = false;
    this.neutralTime = this.repeatRun = 0;
    this.pending &= ~Pad.run;
  }
  clear() {
    this.stopSprint();
    this.rawX = this.rawY = 0;
    this.throttle = this.reverse = this.x = this.forward = this.yawRate = this.pitchRate = 0;
    this.masked = this.pending = this.pressed = this.held = 0;
  }
  suspend() {
    this.clear();
    this.waitForRelease = true;
  }
  consume(dt = 0) {
    const taps = this.pending;
    this.pending = 0;
    // Click once per run. A quick reversal passes through neutral without
    // losing sprint. Menu input is drained without advancing the latch.
    if (dt) {
      this.repeatRun=Math.max(0,this.repeatRun-dt);
      if (this.autoRun && (this.forward<-.2 || Math.abs(this.x)>.35 ||
          (taps & (Pad.run | Pad.crouch | Pad.lower | Pad.menu)) ||
          (this.held & (Pad.strafe | Pad.fire)))) this.stopSprint();
      else if (taps & Pad.run) {
        // Reserve the double click for equipment drills. Race tapes
        // still record only the movement produced by the original latch.
        this.autoRun = this.equipment && this.repeatRun>0;
        this.sprinting = this.autoRun || !this.sprinting;
        this.repeatRun = this.autoRun ? 0 : .30;
      }
      this.neutralTime = this.sprinting && !this.autoRun && !this.x && !this.forward ? this.neutralTime + dt : 0;
      if (this.neutralTime >= .15) this.sprinting = false;
    }
    return taps;
  }
  // Keep buttons used to select or dismiss a menu out of gameplay
  // until release, without interrupting a held direction or trigger.
  dismiss() {
    this.masked |= this.held & (Pad.lower | Pad.jump | Pad.crouch | Pad.interact | Pad.right);
    this.held &= ~this.masked;
    this.pressed = this.pending = 0;
  }
  sample(pads) {
    let pad;
    for (const p of pads) {
      if (!p || !p.connected || p.mapping !== 'standard' || p.axes.length < 4) continue;
      if (p.index === this.index && p.id === this.id && moving(p,this.equipment)) { pad = p; break; }
      if (!pad || (!moving(pad,this.equipment) && (moving(p,this.equipment) || p.index === this.index))) pad = p;
    }
    if (!pad) {
      this.clear();
      this.index = -1;
      this.id = '';
      this.raw = 0;
      this.waitForRelease = this.active = false;
      return;
    }
    if (this.index !== pad.index || this.id !== pad.id) {
      this.clear();
      this.id = pad.id;
      this.index = pad.index;
      this.labels = /dualshock|dualsense|playstation|054c|wireless controller/i.test(pad.id) &&
        !/xbox/i.test(pad.id) ? sony : xbox;
      this.raw = 0;
      this.active = true;
    }

    const bits = readButtons(pad, this.raw, this.equipment);
    const [x,y,rx,ry] = pad.axes;
    const move = magnitude(x,y,.16);
    const look = magnitude(rx,ry,.13);
    if (this.waitForRelease) {
      this.raw = bits;
      if (!bits && !move && !look) this.waitForRelease = false;
      return;
    }
    // Preserve analogue trigger travel separately from the on-foot fire and aim edges.
    this.throttle = Math.max(0,((pad.buttons[7]?.value??0)-.06)/.94);
    this.reverse = Math.max(0,((pad.buttons[6]?.value??0)-.06)/.94);
    this.masked &= bits;
    this.pressed = bits & ~this.raw;
    this.raw = bits;
    this.held = bits & ~this.masked;
    this.pending |= this.pressed;
    if (this.pressed || (move && !this.x && !this.forward) || (look && !this.yawRate && !this.pitchRate))
      this.active = true;

    // Remove small cross-axis deflections near a cardinal. Preserve the
    // radius so lining up with a wall or a narrow beam never costs speed.
    const ax = Math.sign(x) * Math.max(0, Math.abs(x) - .09 * Math.abs(y));
    const ay = Math.sign(y) * Math.max(0, Math.abs(y) - .09 * Math.abs(x));
    const gain = move ? move / Math.hypot(ax,ay) : 0;
    // Movement saturates at .96. A deliberate ledge release needs the
    // original vertical travel, before scaling or replay quantization.
    this.rawX = x;
    this.rawY = y;
    this.x = ax * gain;
    this.forward = -ay * gain;
    // Speeds are radians per second. A softer centre allows fine aiming.
    const turn = look ? look * (.30 + .70 * look) / Math.hypot(rx,ry) : 0;
    this.yawRate = -rx * turn * 3.35;
    this.pitchRate = ry * turn * 1.85;
  }
}

// One listener set per live scene. A blocked Gamepad API must leave the
// keyboard, mouse and touch controls usable.
export function connectGamepad(onChange, equipment=false) {
  const input = new GamepadInput(equipment);
  let shown = null;
  let available = typeof navigator.getGamepads === 'function';
  const keyboard = () => { input.active = false; input.stopSprint(); };
  const pointer = (e) => {
    if (e.pointerType === 'touch' || e.target instanceof HTMLCanvasElement) keyboard();
  };
  const blur = () => { if (input.index >= 0) input.suspend(); };
  window.addEventListener('keydown', keyboard, true);
  window.addEventListener('pointerdown', pointer, true);
  window.addEventListener('blur', blur);
  import.meta.hot?.dispose(() => {
    window.removeEventListener('keydown', keyboard, true);
    window.removeEventListener('pointerdown', pointer, true);
    window.removeEventListener('blur', blur);
  });
  return {
    input,
    poll() {
      if (available && document.hasFocus() && !document.hidden) {
        try { input.sample(navigator.getGamepads()); }
        catch { available = false; input.sample([]); }
      } else if (input.index >= 0) input.suspend();
      const labels = input.active ? input.labels : null;
      if (shown !== labels) {
        shown = labels;
        document.body.classList.toggle('gamepad', !!labels);
        if (labels) for (const e of document.querySelectorAll('[data-pad]')) {
          e.textContent = labels[e.dataset.pad];
        }
        onChange(labels);
      }
    }
  };
}

// Convert the keyboard cues once per displayed change. Replace whole key
// names in one pass so the Xbox A button is never read as "strafe left".
export function gamepadCue(input) {
  let source = '', result = '', layout = null;
  return (text) => {
    if (!input.active) return text;
    const l = input.labels;
    if (source !== text || l !== layout) {
      source = text;
      layout = l;
      const names = {
        Space:l.jump, C:l.crouch, F:l.lower, R:l.retry, Backspace:l.retry, Shift:l.run, Alt:'Light tilt', E:l.jump, Q:l.strafe,
        'Hold Shift + W':`Stick up + ${l.run}`, 'Shift + W':`Stick up + ${l.run}`,
        'S or C':'Stick fully down or '+l.crouch,
        'Add A':'Aim up-left', 'W + A':'Stick up-left', 'Release A':'Push forward',
        W:'stick up', S:'stick down', A:'stick left', D:'stick right',
        'A / D':'Stick ← / →', 'A/D':'Stick ← / →', 'W / S':'Stick ↑ / ↓',
        'Drag':'Right stick', 'Drag to pivot':'Right stick to pivot',
        'Drag to orbit':'Right stick to orbit'
      };
      result = text.replace(/\b(?:(?:Hold )?Shift \+ W|S or C|Add A|W \+ A|Release A|Drag to (?:pivot|orbit)|A ?\/ ?D|W \/ S|Drag|Space|Backspace|Shift|Alt|[CFRWASDEQ])\b/g,
        key => names[key] ?? key);
    }
    return result;
  };
}

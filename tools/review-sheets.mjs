// Page side of DENSE mode in animation-review. Reads the posed skeleton at the
// render hook and lays sampled ticks out as contact sheets.
// Passed to Playwright's addInitScript, so it must stay self-contained.
export function sheetInit() {
  const names = ['hips', 'spine', 'spine1', 'chest', 'neck', 'head'];
  for (const side of ['L', 'R']) {
    for (const bone of ['thigh', 'calf', 'foot', 'toe', 'shoulder', 'upperarm', 'forearm', 'hand']) names.push(bone + '_' + side);
    for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) names.push(digit + '_01_' + side);
  }
  const at = name => names.indexOf(name);
  const sheet = document.createElement('canvas');
  sheet.width = 1920;
  sheet.height = 1080;
  const ctx = sheet.getContext('2d');
  const rigs = new WeakMap();

  function rig(model) {
    let found = rigs.get(model);
    if (!found) {
      const bones = names.map(name => {
        const bone = model.getObjectByName(name);
        if (!bone) throw Error('Missing bone ' + name);
        return bone;
      });
      const parents = bones.map(bone => {
        for (let up = bone.parent; up; up = up.parent) if (bones.includes(up)) return bones.indexOf(up);
        return -1;
      });
      rigs.set(model, found = { bones, parents });
    }
    return found;
  }

  const round = n => Math.round(n * 1e5) / 1e5;
  function readJoints(model) {
    const { bones, parents } = rig(model);
    const v = bones[0].position.clone(), q = bones[0].quaternion.clone();
    const pos = [], quat = [], wquat = [];
    for (const bone of bones) {
      bone.getWorldPosition(v);
      pos.push(round(v.x), round(v.y), round(v.z));
      quat.push(round(bone.quaternion.x), round(bone.quaternion.y), round(bone.quaternion.z), round(bone.quaternion.w));
      bone.getWorldQuaternion(q);
      wquat.push(round(q.x), round(q.y), round(q.z), round(q.w));
    }
    model.getWorldDirection(v);
    const yaw = Math.atan2(v.x, v.z);
    model.getWorldPosition(v);
    return { bones: names, parents, root: [round(v.x), round(v.y), round(v.z), round(yaw)], pos, quat, wquat };
  }

  // Joint positions plus the crown, fingertips, toe tips and soles.
  function outline(model) {
    const { bones } = rig(model);
    const points = bones.map(bone => bone.getWorldPosition(bone.position.clone()));
    const q = bones[0].quaternion.clone();
    const head = bones[at('head')];
    points.push(head.position.clone().set(0, .24, 0).applyQuaternion(head.getWorldQuaternion(q)).add(points[at('head')]));
    for (const side of ['L', 'R']) {
      const hand = points[at('hand_' + side)], knuckle = points[at('middle_01_' + side)];
      points.push(knuckle.clone().sub(hand).multiplyScalar(1.3).add(knuckle));
      const toe = points[at('toe_' + side)], ankle = points[at('foot_' + side)];
      const tip = toe.clone().sub(ankle).multiplyScalar(.6).add(toe);
      points.push(tip);
      for (const p of [ankle, toe]) {
        const sole = p.clone();
        sole.y -= .06;
        points.push(sole);
      }
    }
    return points;
  }

  const actions = ['', 'reach', 'hang', 'lower', 'wall', 'up', 'swing', 'ledge jump', 'climb', 'passage'];
  const impacts = ['', 'soft', 'deep', 'roll', 'shoulder', 'hard', 'precision', 'stumble'];
  const styles = ['', 'speed', 'kong', 'lazy', 'hurdle', 'window', 'stair', 'wallpull'];
  const ontos = ['', 'handvault', 'stepup', 'climbover', 'mantle'];
  const passageNames = ['', 'squeeze', 'sidle', 'crawl', 'duck', 'descent'];
  function stateText(s, subject) {
    if (subject !== undefined) return 'rival hp ' + s.duel.enemyHP + (s.duel.fall ? ' fall ' + s.duel.fall.toFixed(2) : '');
    const out = [];
    if (s.flight && s.flight.pilot >= 0) return 'pilot';
    if (s.cars && s.cars.stage !== 'walk') out.push('car ' + s.cars.stage);
    if (s.flight && s.flight.bailed) out.push('bail ' + s.flight.parachute.fill.toFixed(2));
    if (s.vaultTime < .96) out.push((styles[s.vaultStyle] || ontos[s.vaultOnto] || 'vault') + ' ' + s.vaultTime.toFixed(2));
    if (s.tideGrip) out.push(['', 'rope', 'beam', 'wheel'][s.tideGrip]);
    else if (s.zipSpeed > 0) out.push('zip');
    else if (s.action) out.push(passageNames[s.passage] || actions[s.action] || 'act ' + s.action);
    if (s.impact) out.push(impacts[s.impact]);
    if (s.y > .01 && !s.action && !(s.vaultTime < .96)) out.push('air');
    if (s.slide > .5) out.push('slide');
    else if (s.crouch > .5) out.push('crouch');
    if (s.duel && s.duel.hp < 100) out.push('hp ' + s.duel.hp);
    if (s.equipment && s.equipment.reload) out.push('reload');
    else if (s.equipment && s.equipment.focus > .5) out.push('aim');
    if (!out.length) out.push(s.run > .5 ? 'run' : s.jog > .5 ? 'jog' : s.speed > .2 ? 'walk' : 'stand');
    return out.join(' ');
  }

  function basics(s, subject) {
    if (subject !== undefined) {
      const d = s.duel;
      return { action: 0, impact: 0, vaultTime: d.vault ? 0 : .96, vaultStyle: 0, vaultOnto: 0, slide: 0,
        crouch: d.crouch, speed: null, run: null, jog: null, y: d.y, groundY: d.groundY, passage: 0, fall: d.fall };
    }
    const e = s.equipment;
    return { action: s.action, impact: s.impact, vaultTime: s.vaultTime, vaultStyle: s.vaultStyle, vaultOnto: s.vaultOnto,
      slide: s.slide, crouch: s.crouch, speed: s.speed, run: s.run, jog: s.jog, y: s.y, groundY: s.groundY, passage: s.passage,
      tideGrip: s.tideGrip, item: e && e.draw > .05 ? e.item : 0, draw: e ? e.draw : 0, focus: e ? e.focus : 0,
      reload: e ? e.reload : 0, fall: s.duel ? s.duel.fall : 0 };
  }

  // Whether scenery hides most of the runner from a witness position: the trunk,
  // or five of nine joints. A rail seen end-on does not count.
  const keyJoints = ['hips', 'chest', 'head', 'hand_L', 'hand_R', 'calf_L', 'calf_R', 'foot_L', 'foot_R'].map(at);
  function scenery(scene, model) {
    const meshes = [];
    (function visit(o) {
      if (o === model || !o.visible) return;
      if (o.isMesh && [o.material].flat().some(m => m.visible && !(m.transparent && m.opacity < .2))) meshes.push(o);
      for (const child of o.children) visit(child);
    })(scene);
    return meshes;
  }
  function hidden(meshes, from, points) {
    const ray = new window.__THREE.Raycaster();
    let total = 0, trunk = 0;
    keyJoints.forEach((joint, k) => {
      const way = points[joint].clone().sub(from), far = way.length();
      ray.set(from, way.normalize());
      ray.far = far - .25;
      if (!ray.intersectObjects(meshes, false).length) return;
      total++;
      if (k < 3) trunk++;
    });
    return trunk > 1 || total > 4;
  }

  // The last clear side view, kept so the sheet does not swap sides needlessly.
  let sideTurn = Math.PI / 2, rivalTurn = .75;
  function drawColumn(renderer, scene, camera, model, inside, req, s) {
    const screen = renderer.domElement, w = screen.width, h = screen.height;
    const points = outline(model);
    const hips = points[0];
    const x = req.col * 320;
    const yaw = (() => {
      const heading = model.getWorldDirection(hips.clone());
      return Math.atan2(heading.x, heading.z);
    })();
    const margin = .12;
    let minY = Infinity, maxY = -Infinity;
    for (const p of points) {
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }

    const masks = new Map();
    const include = o => { masks.set(o, o.layers.mask); o.layers.enable(27); };
    scene.traverse(o => { if (o.isLight) include(o); });
    model.traverse(include);
    const meshes = scenery(scene, model);
    const door = location.search.includes('start=doors');
    const from = turn => hips.clone().set(hips.x + Math.sin(yaw + turn) * 3.55, hips.y + .2,
      hips.z + Math.cos(yaw + turn) * 3.55);
    // Draw only the runner when the scenery is in the way from every position.
    let blind = inside || !!req.isolate;
    // A runner drawn alone needs no such search, so the side never flips.
    const clear = blind ? sideTurn : [sideTurn, -sideTurn].find(turn => !hidden(meshes, from(turn), points));
    if (clear !== undefined) sideTurn = clear;
    const views = [
      { turn: sideTurn, iso: blind || clear === undefined },
      { turn: 0, iso: blind || hidden(meshes, from(0), points) }
    ];

    for (let row = 0; row < 2; row++) {
      // Row 0 looks from the side, row 1 from the front.
      const { turn, iso } = views[row];
      const a = yaw + turn;
      const rx = Math.cos(a), rz = -Math.sin(a);
      let lo = Infinity, hi = -Infinity;
      for (const p of points) {
        const across = (p.x - hips.x) * rx + (p.z - hips.z) * rz;
        lo = Math.min(lo, across);
        hi = Math.max(hi, across);
      }
      let half = Math.max(req.half || 1.18, (maxY - minY) / 2 + margin, ((hi - lo) / 2 + margin) * 9 / 8);
      // Keep the hips centred until the body would leave the cell.
      const shift = hi + margin > half * 8 / 9 || lo - margin < -half * 8 / 9 ? (lo + hi) / 2 : 0;
      const cy = Math.max(maxY + margin - half, Math.min(minY - margin + half, hips.y + .08));
      const centre = hips.clone().set(hips.x + rx * shift, cy, hips.z + rz * shift);
      const lens = camera.clone();
      // The door leaf hides the hand from one side only.
      if (iso || (door && row)) lens.layers.set(27);
      lens.up.set(0, 1, 0);
      lens.position.set(Math.sin(a) * 3.55, .19, Math.cos(a) * 3.55).add(centre);
      lens.lookAt(centre);
      // Widen only if perspective still pushes a limb past the crop.
      for (let pass = 0; pass < 2; pass++) {
        lens.fov = 2 * Math.atan(half / 3.55) * 180 / Math.PI;
        lens.updateProjectionMatrix();
        lens.updateMatrixWorld();
        let need = 0;
        for (const p of points) {
          const n = p.clone().project(lens);
          need = Math.max(need, Math.abs(n.y), Math.abs(n.x) / (h * 8 / 9 / w));
        }
        if (need <= .97) break;
        half *= need / .96;
      }
      renderer.render(scene, lens);
      ctx.drawImage(screen, w / 2 - h * 4 / 9, 0, h * 8 / 9, h, x, row * 360, 320, 360);
      views[row].tag = row ? (iso ? 'iso' : '') : (turn > 0 ? 'from left' : 'from right') + (iso ? ', iso' : '');
      if (iso && !inside) {
        const ground = hips.clone().set(hips.x, s.groundY, hips.z).project(lens);
        const gy = row * 360 + (1 - ground.y) * 180;
        if (gy > row * 360 + 2 && gy < row * 360 + 358) {
          ctx.fillStyle = 'rgba(20,28,40,.75)';
          ctx.fillRect(x, gy, 320, 1.5);
        }
      }
    }
    for (const [object, mask] of masks) object.layers.mask = mask;
    for (let row = 0; row < 2; row++) {
      if (!views[row].tag) continue;
      ctx.font = '12px sans-serif';
      const width = ctx.measureText(views[row].tag).width;
      ctx.fillStyle = 'rgba(12,19,30,.6)';
      ctx.fillRect(x + 313 - width, row * 360 + 339, width + 6, 17);
      ctx.fillStyle = 'white';
      ctx.fillText(views[row].tag, x + 316 - width, row * 360 + 352);
    }

    // Follow view, cropped around the runner so the figure stays large and the
    // contact object stays in frame.
    if (req.subject !== undefined) {
      // The follow camera watches the player, so a rival gets a raised 3/4 view.
      const lens = camera.clone(), centre = hips.clone();
      const above = turn => centre.clone().set(centre.x + Math.sin(yaw + turn) * 3.2, centre.y + 1.3,
        centre.z + Math.cos(yaw + turn) * 3.2);
      rivalTurn = [rivalTurn, .75, -.75, 2.4, -2.4].find(turn => !hidden(meshes, above(turn), points)) ?? rivalTurn;
      lens.up.set(0, 1, 0);
      lens.position.copy(above(rivalTurn));
      lens.lookAt(centre);
      lens.fov = 40;
      lens.updateProjectionMatrix();
      renderer.render(scene, lens);
      ctx.drawImage(screen, w / 2 - h * 4 / 9, 0, h * 8 / 9, h, x, 720, 320, 360);
      return;
    }
    renderer.render(scene, camera);
    camera.updateMatrixWorld();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const p of points) {
      const n = p.clone().project(camera);
      const px = (n.x + 1) * w / 2, py = (1 - n.y) * h / 2;
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
    }
    const ch = Math.min(h, Math.max(h * .5, (bottom - top) * 1.3, (right - left) * 1.25 * 9 / 8));
    const cw = ch * 8 / 9;
    const cx = Math.max(cw / 2, Math.min(w - cw / 2, (left + right) / 2));
    const cy = Math.max(ch / 2, Math.min(h - ch / 2, (top + bottom) / 2));
    ctx.drawImage(screen, cx - cw / 2, cy - ch / 2, cw, ch, x, 720, 320, 360);
  }

  function label(req, s, subject) {
    const x = req.col * 320;
    const tick = 't' + String(req.tick).padStart(3, '0');
    const text = stateText(s, subject);
    for (let row = 0; row < 3; row++) {
      const y = row * 360;
      ctx.font = 'bold 17px sans-serif';
      const tw = ctx.measureText(tick).width;
      ctx.font = '13px sans-serif';
      ctx.fillStyle = 'rgba(12,19,30,.82)';
      ctx.fillRect(x + 3, y + 3, tw + ctx.measureText(text).width + 22, 23);
      ctx.fillStyle = 'white';
      ctx.fillText(text, x + tw + 17, y + 19);
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText(tick, x + 8, y + 20);
      if (!req.col) {
        ctx.font = '13px sans-serif';
        ctx.fillStyle = 'rgba(12,19,30,.7)';
        ctx.fillRect(x + 3, y + 337, 50, 20);
        ctx.fillStyle = 'white';
        ctx.fillText(['side', 'front', req.subject === undefined ? 'follow' : '3/4'][row], x + 9, y + 351);
      }
      ctx.fillStyle = 'rgba(12,19,30,.55)';
      ctx.fillRect(x, y, 1, 360);
      ctx.fillRect(x, y + 359, 320, 1);
    }
    // A jump in time between columns is marked in yellow.
    if (req.gap) {
      ctx.fillStyle = '#ffd43b';
      ctx.fillRect(x, 0, 4, 1080);
    }
  }

  window.sheetCapture = (renderer, scene, camera, model, inside, req) => {
    const s = window.__walking.sample(), subject = req.subject;
    const out = { joints: readJoints(model), state: basics(s, subject) };
    if (req.col !== undefined) {
      if (!req.col) {
        ctx.fillStyle = '#10161f';
        ctx.fillRect(0, 0, 1920, 1080);
      }
      drawColumn(renderer, scene, camera, model, inside, req, subject === undefined ? s : { ...s, groundY: s.duel.groundY });
      label(req, s, subject);
      if (req.flush) out.sheet = sheet.toDataURL('image/jpeg', .88).split(',')[1];
    }
    return out;
  };
}

import { Pad } from '../gamepad.js';
import { runnerFor, runners } from './runner.js';
import './runnerPicker.css';

export function installRunnerPicker(params) {
  let runner = runnerFor(params.get('character'));
  const trigger = document.getElementById('character');
  const cards = import.meta.env.BASE_URL + 'characters/cards/';
  trigger.disabled = true;
  function urlFor(href, choice) {
    const url = new URL(href);
    if (choice === runners[0]) url.searchParams.delete('character');
    else url.searchParams.set('character', choice.id);
    return url;
  }
  function updateLinks() {
    trigger.title = 'Change character · ' + runner.name;
    trigger.style.setProperty('--portrait', 'url("' + cards + runner.id + '.webp")');
    trigger.style.setProperty('--tint', runner.color);
    const label = document.querySelector('.studio-label');
    if (label) label.textContent = runner.name;
    for (const link of document.querySelectorAll('[data-keep-character]')) {
      link.href = urlFor(link.href, runner);
    }
  }
  updateLinks();

  const dialog = document.createElement('dialog');
  dialog.id = 'characters';
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-labelledby', 'roster-title');
  dialog.setAttribute('aria-describedby', 'roster-note');
  dialog.innerHTML = `
    <div class="roster-heading">
      <h2 id="roster-title">Choose a character <span class="roster-count">${runners.length}</span></h2>
      <button type="button" class="roster-jump">Mascots ↓</button>
      <button type="button" class="roster-close" aria-label="Close character picker">×</button>
    </div>
    <div class="roster">
      ${runners.map(r => `<a style="--tint:${r.color}">
        <span><img alt=""></span>
        <strong>${r.name}</strong><small>${r.theme ?? r.gender}</small>
      </a>`).join('')}
    </div>
    <p id="roster-note" role="status"></p>`;
  document.body.append(dialog);
  const grid = dialog.querySelector('.roster');
  const choices = Array.from(dialog.querySelectorAll('a'));
  const note = dialog.querySelector('#roster-note');
  let current = choices[runners.indexOf(runner)];
  current.setAttribute('aria-current', 'true');
  let pending;
  dialog.onclose = () => {
    pending?.abort();
    pending = undefined;
  };
  dialog.querySelector('.roster-close').onclick = () => dialog.close();
  const jump = dialog.querySelector('.roster-jump');
  const firstMascot = choices[runners.findIndex(r => r.theme)];
  const atMascots = () => grid.scrollTop >= firstMascot.offsetTop - 10;
  grid.onscroll = () => {
    jump.textContent = atMascots() ? 'Runners ↑' : 'Mascots ↓';
  };
  jump.onclick = () => {
    const target = atMascots() ? choices[0] : firstMascot;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  };
  trigger.onclick = () => {
    choices.forEach((link, i) => {
      link.href = urlFor(location.href, runners[i]);
      const image = link.querySelector('img');
      if (!image.src) image.src = cards + runners[i].id + '.webp';
    });
    note.textContent = 'Switch characters without moving the camera.';
    dialog.showModal();
    current.focus({ preventScroll: true });
    current.scrollIntoView({ block: 'nearest' });
  };

  function connect(swap, resume) {
    trigger.disabled = false;
    choices.forEach((link, i) => {
      link.onclick = async e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (link === current) return dialog.close();
        pending?.abort();
        pending = new AbortController();
        const { signal } = pending;
        const next = runners[i];
        note.textContent = 'Loading ' + next.name + '…';
        try {
          await swap(next, signal);
        } catch {
          if (!signal.aborted) note.textContent = 'Could not load ' + next.name + '. Try again or choose another character.';
          return;
        }
        if (signal.aborted) return;
        runner = next;
        current.removeAttribute('aria-current');
        current = link;
        current.setAttribute('aria-current', 'true');
        history.replaceState(history.state, '', urlFor(location.href, runner));
        updateLinks();
        dialog.close();
        resume?.();
      };
    });
  }

  function move(dx, dy) {
    const index = choices.indexOf(document.activeElement);
    if (index < 0) return current.focus();
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const last = choices.length - 1;
    let next = index + dx + dy * columns;
    if (dy) {
      // Keep the column when wrapping past the last (possibly partial) row.
      if (next > last) next = index % columns;
      if (next < 0) next = index + Math.floor((last - index) / columns) * columns;
    }
    const link = choices[(next + choices.length) % choices.length];
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'nearest' });
  }
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  dialog.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      choices.at(e.key === 'Home' ? 0 : -1).focus();
    } else if (Object.hasOwn(arrows, e.key)) {
      e.preventDefault();
      move(...arrows[e.key]);
    }
  };
  function navigate(pad) {
    const pressed = pad.pressed;
    pad.dismiss();
    if (pressed & (Pad.lower | Pad.menu)) dialog.close();
    else if (pressed & Pad.jump) document.activeElement.click();
    else if (pressed & Pad.left) move(-1, 0);
    else if (pressed & Pad.right) move(1, 0);
    // In equipment drills the physical up button is mapped to orbit.
    else if (pressed & (pad.equipment ? Pad.orbit : Pad.up)) move(0, -1);
    else if (pressed & Pad.down) move(0, 1);
  }
  return { get runner() { return runner; }, dialog, navigate, connect };
}

// A failed model request should leave a usable route back to the default skin.
export function showLoadError(status, message) {
  status.textContent = message;
  const url = new URL(location.href);
  if (url.searchParams.has('character')) {
    url.searchParams.delete('character');
    const link = document.createElement('a');
    link.href = url.href;
    link.textContent = 'Return to ' + runners[0].name;
    status.append(link);
  }
}

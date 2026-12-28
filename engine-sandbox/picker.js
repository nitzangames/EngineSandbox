// Keep ordinary links for touch, browser history, and keyboard activation.
// Arrow keys and a standard gamepad follow the two responsive grids.
const cards = [...document.querySelectorAll('main a')];

function navigate(key) {
  const current = document.activeElement;
  const index = cards.indexOf(current);
  if (index < 0) return cards[0].focus();
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const dir = key === 'ArrowLeft' ? -1 : 1;
    return cards[(index + dir + cards.length) % cards.length].focus();
  }
  const rect = current.getBoundingClientRect();
  const dir = key === 'ArrowUp' ? -1 : 1;
  let closest, distance = Infinity;
  for (const card of cards) {
    const other = card.getBoundingClientRect();
    const dy = (other.top - rect.top) * dir;
    if (dy <= 1) continue;
    const score = dy + Math.abs(other.left - rect.left);
    if (score < distance) { closest = card; distance = score; }
  }
  closest?.focus();
}

document.addEventListener('keydown', e => {
  if (!e.key.startsWith('Arrow') || e.ctrlKey || e.altKey || e.metaKey) return;
  e.preventDefault();
  navigate(e.key);
});

let previous;
function readPad() {
  const pad = Array.from(navigator.getGamepads()).find(p => p?.mapping === 'standard');
  if (!pad) { previous = undefined; return; }
  const [x, y] = pad.axes;
  const pressed = i => pad.buttons[i]?.pressed;
  const action = pressed(0) ? 'play' :
    pressed(14) || x < -.6 ? 'ArrowLeft' : pressed(15) || x > .6 ? 'ArrowRight' :
    pressed(12) || y < -.6 ? 'ArrowUp' : pressed(13) || y > .6 ? 'ArrowDown' : '';
  if (action && action !== previous && document.hasFocus()) {
    if (action === 'play') (cards.includes(document.activeElement) ? document.activeElement : cards[0]).click();
    else navigate(action);
  }
  previous = action;
  requestAnimationFrame(readPad);
}
if (navigator.getGamepads) {
  window.addEventListener('gamepadconnected', () => {
    if (previous === undefined) readPad();
  });
  readPad();
}

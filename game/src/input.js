// Keyboard and pointer input. Held keys give a thrust vector; one-shot presses (start,
// pause, mute, sell) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice.
//
// S is a dual-purpose key: it is the DOWN thrust key, and pressing it while docked at the
// station sells the cargo. Both halves must fire on the same press: the keydown handler
// below adds S to the held keys AND queues ACTION_SELL on the same branch, instead of
// letting an if/else chain trap S in the DOWN branch and swallow the sell.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_SELL = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const MINE = new Set(['KeyE']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let clickPoint = null;

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (UP.has(code)) held.add('up');
    else if (DOWN.has(code)) {
      held.add('down');
      // S sells as well as thrusting down: both, on the same press, not either/or.
      if (code === 'KeyS' && !event.repeat) actions |= ACTION_SELL;
    } else if (LEFT.has(code)) held.add('left');
    else if (RIGHT.has(code)) held.add('right');
    else if (MINE.has(code)) held.add('mine');
    else if (CONFIRM.has(code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const code = event.code;
    if (UP.has(code)) held.delete('up');
    else if (DOWN.has(code)) held.delete('down');
    else if (LEFT.has(code)) held.delete('left');
    else if (RIGHT.has(code)) held.delete('right');
    else if (MINE.has(code)) held.delete('mine');
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => held.clear());
  // A click on the map is both a confirm (starts the game from the title screen) and an
  // autopilot target (the loop only uses the target while playing, so the two never clash).
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    clickPoint = {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Thrust vector, each axis -1..1, diagonals normalised. */
    vector() {
      const tx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      const ty = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      const len = Math.hypot(tx, ty);
      if (len <= 1) return { tx, ty };
      return { tx: tx / len, ty: ty / len };
    },
    /** True while the mining key (E) is held. */
    mining() {
      return held.has('mine');
    },
    /** The last clicked map point, or null when there is none. */
    autopilotTarget() {
      return clickPoint;
    },
    clearAutopilot() {
      clickPoint = null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

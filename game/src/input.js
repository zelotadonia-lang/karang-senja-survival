// Keyboard and mouse input. Held keys steer the keeper; one-shot presses (gather, eat, cook,
// drink, craft, spear, pause) are queued as flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. A mouse click aims the keeper
// and, on a nearby resource or structure, uses it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const keys = { left: false, right: false, up: false, down: false };
  let actions = 0;
  let interact = false;
  let eat = false;
  let cook = false;
  let drink = false;
  let attack = false;
  let craftKey = null;
  let aim = null;
  let muted = false;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) keys.left = true;
    else if (RIGHT.has(event.code)) keys.right = true;
    else if (UP.has(event.code)) keys.up = true;
    else if (DOWN.has(event.code)) keys.down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) {
        actions |= ACTION_CONFIRM;
        if (event.code === 'Space') attack = true;
      }
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyE') {
      if (!event.repeat) interact = true;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) eat = true;
    } else if (event.code === 'KeyF') {
      if (!event.repeat) cook = true;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) drink = true;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) muted = !muted;
    } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(event.code)) {
      if (!event.repeat) craftKey = event.code.slice(-1);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) keys.left = false;
    else if (RIGHT.has(event.code)) keys.right = false;
    else if (UP.has(event.code)) keys.up = false;
    else if (DOWN.has(event.code)) keys.down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    keys.left = keys.right = keys.up = keys.down = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    // Aim in the canvas's own pixel space, so the loop can map it to the 1280x720 field.
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    aim = { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
    attack = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Steering direction, -1/0/1 on each axis. */
    direction() {
      return {
        x: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
        y: (keys.down ? 1 : 0) - (keys.up ? 1 : 0),
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The frame's one-shot presses, cleared when taken. */
    takePresses() {
      const taken = { interact, eat, cook, drink, attack, craftKey, aim };
      interact = eat = cook = drink = attack = false;
      craftKey = null;
      aim = null;
      return taken;
    },
    isMuted() {
      return muted;
    },
  };
}

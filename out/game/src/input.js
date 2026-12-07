// STREET FLOODLIGHTS — keyboard and pointer input. Held keys give a steering vector;
// one-shot presses (start, pass, switch player, pause) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never counted twice.
// Space is special: held it charges the shot, released it shoots — so the loop reads both
// the held state and the release edge.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SWITCH = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SHOOT = new Set(['Space']);
const PASS = new Set(['KeyX']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const SWITCH = new Set(['Tab']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const held = { left: false, right: false, up: false, down: false, shoot: false, sprint: false };
  let actions = 0;
  let shootReleased = false;
  let mouseY = 0.5;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (SHOOT.has(event.code)) {
      if (!event.repeat) held.shoot = true;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SPRINT.has(event.code)) held.sprint = true;
    else if (SWITCH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWITCH;
      event.preventDefault();
      return;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (SHOOT.has(event.code)) {
      held.shoot = false;
      shootReleased = true;
    } else if (SPRINT.has(event.code)) held.sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.left = false;
    held.right = false;
    held.up = false;
    held.down = false;
    held.shoot = false;
    held.sprint = false;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouseY = (event.clientY - rect.top) / Math.max(1, rect.height);
  });

  return {
    /** Move vector, each axis -1..1. */
    vector() {
      return {
        mx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        my: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    shootHeld() {
      return held.shoot;
    },
    sprintHeld() {
      return held.sprint;
    },
    /** -1 (top of the goal) to 1 (bottom), from the pointer's height on screen. */
    aimY() {
      return (mouseY - 0.5) * 2;
    },
    /** True once after Space is released; consumed by the loop. */
    takeShootRelease() {
      const taken = shootReleased;
      shootReleased = false;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

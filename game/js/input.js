// Keyboard and mouse input for Nebula Cartographer: thrust keys, action
// keys, and click-to-target on the canvas. The autopilot drives the same
// key state, so demo flights play through the real input path.

const THRUST_KEYS = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

/** Create the shared input state the game loop reads every frame. */
export function createInputState() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    surveyHeld: false,
  };
}

/** Clear every held key (used on docking and when a demo ends). */
export function clearInputState(input) {
  input.up = false;
  input.down = false;
  input.left = false;
  input.right = false;
  input.surveyHeld = false;
}

/**
 * Wire keyboard and canvas mouse events.
 * `actions` carries the game's action handlers; `screenToWorld` converts a
 * click on the canvas into map coordinates for nav targeting.
 */
export function attachInputListeners(input, actions, screenToWorld) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const thrust = THRUST_KEYS[event.code];
    if (thrust) {
      input[thrust] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyE') input.surveyHeld = true;
    if (event.code === 'KeyJ') actions.jump();
    if (event.code === 'KeyM') actions.toggleChart();
    if (event.code === 'KeyU') actions.toggleUpgrades();
    if (event.code === 'KeyP') actions.togglePause();
    if (event.code === 'KeyL') actions.toggleLog();
  });

  window.addEventListener('keyup', (event) => {
    const thrust = THRUST_KEYS[event.code];
    if (thrust) input[thrust] = false;
    if (event.code === 'KeyE') input.surveyHeld = false;
  });

  window.addEventListener('blur', () => clearInputState(input));

  const canvas = document.getElementById('game-canvas');
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(event.clientX - rect.left, event.clientY - rect.top);
    actions.clickTarget(world.x, world.y);
  });
}

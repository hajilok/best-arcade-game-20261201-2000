// Keyboard + mouse + touch input, normalised to one steering vector per frame.
// Arrow keys / WASD steer; holding the mouse (or a finger) pulls the skiff toward it.
// Space / click launches from the title screen and restarts after game over.
// In play, holding Space / J (or the mouse) fires solar bolts. R restarts
// instantly at any time. P pauses.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    steerX: 0,
    steerY: 0,
    pointerDown: false,
    pointerX: 0,
    pointerY: 0,
    launchPressed: false,
    restartPressed: false,
    pausePressed: false,
    usingPointer: false,
    fireHeld: false,
  };

  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
  };

  function press(code) {
    if (code === 'Space' || code === 'Enter') input.launchPressed = true;
    if (code === 'KeyR') input.restartPressed = true;
    if (code === 'KeyP') input.pausePressed = true;
  }

  const FIRE_CODES = ['Space', 'KeyJ', 'ShiftLeft', 'ShiftRight'];
  window.addEventListener('keydown', (event) => {
    if (FIRE_CODES.includes(event.code)) {
      keys.add('fire');
      event.preventDefault();
    }
    if (KEYMAP[event.code]) {
      keys.add(KEYMAP[event.code]);
      event.preventDefault();
    }
    if (['Space', 'Enter', 'KeyR', 'KeyP'].includes(event.code)) {
      if (!event.repeat) press(event.code);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (KEYMAP[event.code]) keys.delete(KEYMAP[event.code]);
    if (FIRE_CODES.includes(event.code)) keys.delete('fire');
  });
  window.addEventListener('blur', () => keys.clear());

  function pointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.pointerX = event.clientX - rect.left;
    input.pointerY = event.clientY - rect.top;
    input.usingPointer = true;
  }
  canvas.addEventListener('pointerdown', (event) => {
    input.pointerDown = true;
    pointerMove(event);
    input.launchPressed = true;
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', pointerMove);
  window.addEventListener('pointerup', () => { input.pointerDown = false; });
  canvas.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });

  // Fold the raw state into one steering vector, in canvas pixels per frame.
  input.poll = function poll(scale, offsetX, offsetY) {
    let x = 0;
    let y = 0;
    if (keys.has('left')) x -= 1;
    if (keys.has('right')) x += 1;
    if (keys.has('up')) y -= 1;
    if (keys.has('down')) y += 1;
    if (x === 0 && y === 0 && input.pointerDown) {
      // Steer toward the pointer in field coordinates.
      const px = (input.pointerX - offsetX) / scale;
      const py = (input.pointerY - offsetY) / scale;
      input.targetX = px;
      input.targetY = py;
      input.steerToPointer = true;
    } else {
      input.steerToPointer = false;
    }
    input.steerX = x;
    input.steerY = y;
    input.fireHeld = keys.has('fire') || input.pointerDown;
  };

  // One-shot buttons: consumed by the game loop the frame they are read.
  input.consumeLaunch = function consumeLaunch() {
    const value = input.launchPressed;
    input.launchPressed = false;
    return value;
  };
  input.consumeRestart = function consumeRestart() {
    const value = input.restartPressed;
    input.restartPressed = false;
    return value;
  };
  input.consumePause = function consumePause() {
    const value = input.pausePressed;
    input.pausePressed = false;
    return value;
  };

  return input;
}

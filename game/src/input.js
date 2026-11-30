// EMBERFALL input: keyboard and mouse, turned into the small command object
// world.step() eats each frame. The canvas reports clicks in screen pixels;
// this module converts them to world coordinates with the camera.
import { VIEW } from './config.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys hit since the last frame was read
  let mouse = { x: VIEW.width / 2, y: VIEW.height / 2, inside: false };
  let click = null; // { x, y } in canvas pixels, consumed by the next frame
  let clickWorld = null;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
      inside: true,
    };
  }

  function onMouseDown(event) {
    onMouseMove(event);
    click = { x: mouse.x, y: mouse.y };
  }

  function onBlur() {
    keys.clear();
  }

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    /** Movement vector from the held WASD / arrow keys. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const dir = MOVE_KEYS[code];
        if (dir) { x += dir[0]; y += dir[1]; }
      }
      return { x, y };
    },

    /** True if the key was pressed since the last read, then clears it. */
    wasPressed(code) {
      const hit = pressed.has(code);
      pressed.delete(code);
      return hit;
    },

    /** A click this frame, in canvas pixels, or null. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },

    /** The mouse position in canvas pixels. */
    mouse() {
      return mouse;
    },

    /**
     * Convert a canvas-pixel click to world coordinates with the camera.
     * Stored so the render pass can draw the placement ghost at the same spot.
     */
    clickToWorld(canvasClick, camera) {
      if (!canvasClick) return null;
      clickWorld = {
        x: canvasClick.x + camera.x,
        y: canvasClick.y + camera.y,
      };
      return clickWorld;
    },

    /** The last click in world coordinates (for the placement ghost). */
    lastClickWorld() {
      return clickWorld;
    },
  };
}

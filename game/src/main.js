// EMBERFALL entry point: the loop, the camera, the screens, and the keys.
// ?shot=start|play|night|build stages one screenshot scene and holds it.
// ?seed=N picks the world. ?debug=1 exposes window.__emberfall for testing.
import { WORLD, VIEW } from './config.js';
import { hashSeed } from './random.js';
import {
  createWorld, resetWorld, stepWorld,
  EVENT_GATHER, EVENT_CRAFT, EVENT_HURT, EVENT_WOLF_DOWN,
  EVENT_DEAD, EVENT_DUSK, EVENT_DAWN, EVENT_EAT,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER,
  debugGrant, debugSetTime, debugSpawnWolves, debugForceRain,
} from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam === null ? 20261201 : (Number(seedParam) || hashSeed(seedParam));
const shotName = params.get('shot');
const debug = params.get('debug') === '1';

const state = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio();
const statusEl = document.getElementById('status');

const camera = { x: 0, y: 0 };
let paused = false;
let lastTime = performance.now();
let elapsed = 0;

function clampCamera() {
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, state.player.x - VIEW.width / 2));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, state.player.y - VIEW.height / 2));
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function playEventSound(events) {
  if (events & EVENT_GATHER) audio.chop();
  if (events & EVENT_CRAFT) audio.craft();
  if (events & EVENT_HURT) audio.hurt();
  if (events & EVENT_WOLF_DOWN) audio.wolfDown();
  if (events & EVENT_DUSK) audio.dusk();
  if (events & EVENT_DAWN) audio.dawn();
  if (events & EVENT_EAT) audio.eat();
  if (events & EVENT_DEAD) audio.gameOver();
}

/** Read this frame's keys and clicks into one world command. */
function readCommand() {
  const move = input.move();
  const rawClick = input.takeClick();
  const click = rawClick ? input.clickToWorld(rawClick, camera) : null;
  let craft = null;
  if (input.wasPressed('Digit1')) craft = 'torch';
  else if (input.wasPressed('Digit2')) craft = 'spear';
  else if (input.wasPressed('Digit3')) craft = 'campfire';
  else if (input.wasPressed('Digit4')) craft = 'wall';
  const eat = input.wasPressed('KeyE');
  const cook = input.wasPressed('KeyC');
  return { moveX: move.x, moveY: move.y, click, craft, eat, cook };
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  // Space starts, and restarts after death.
  if (input.wasPressed('Space')) {
    audio.unlock();
    if (state.screen === SCREEN_TITLE) {
      state.screen = SCREEN_PLAY;
      setStatus('Emberfall: day one. Gather wood, stone, berries and fibre before night.');
    } else if (state.screen === SCREEN_OVER) {
      resetWorld(state);
      state.screen = SCREEN_PLAY;
      setStatus('Emberfall: a new day one.');
    }
  }
  if (input.wasPressed('KeyP') && state.screen === SCREEN_PLAY) {
    paused = !paused;
    setStatus(paused ? 'Paused.' : 'Playing.');
  }
  if (input.wasPressed('KeyM')) {
    const muted = audio.toggleMute();
    setStatus(muted ? 'Sound off.' : 'Sound on.');
  }
  if (input.wasPressed('Escape')) state.placing = null;

  if (!paused && state.screen === SCREEN_PLAY) {
    const events = stepWorld(state, dt, readCommand());
    playEventSound(events);
    // A campfire crackles while the player stands near one.
    const nearFire = state.campfires.some(
      (f) => Math.hypot(f.x - state.player.x, f.y - state.player.y) < 200,
    );
    if (nearFire) audio.startCrackle();
    else audio.stopCrackle();
    if (state.screen === SCREEN_OVER) {
      setStatus(`You fell on day ${state.day}. Score ${state.score}. Press Space to try again.`);
    }
  } else {
    // Drain one-off presses so they do not leak into the next frame.
    readCommand();
  }

  clampCamera();
  render(ctx, state, camera, input.mouse(), elapsed, paused);
  requestAnimationFrame(frame);
}

// ---- screenshot mode: stage one scene and hold the frame ----
if (shotName) {
  const staged = stageShot(shotName, state);
  state.screen = staged.screen;
  clampCamera();
  // Centre the camera on the action for the shot.
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, state.player.x - VIEW.width / 2));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, state.player.y - VIEW.height / 2));
  render(ctx, state, camera, { x: VIEW.width / 2, y: VIEW.height / 2, inside: false }, 12, false);
  document.title = `EMBERFALL - shot ${shotName}`;
  window.__emberfallShot = { shot: shotName, ready: true };
} else {
  requestAnimationFrame(frame);
}

// ---- debug hooks for the automated playtest (?debug=1) ----
if (debug) {
  window.__emberfall = {
    state,
    camera,
    get screen() { return state.screen; },
    get paused() { return paused; },
    start() {
      if (state.screen === SCREEN_TITLE) state.screen = SCREEN_PLAY;
    },
    restart() {
      resetWorld(state);
      state.screen = SCREEN_PLAY;
    },
    setTime(seconds) { debugSetTime(state, seconds); },
    grant(inv) { debugGrant(state, inv); },
    spawnWolves(count) { debugSpawnWolves(state, count); },
    forceRain() { debugForceRain(state); },
    setHp(hp) { state.player.hp = hp; },
    setTorch(v) { state.hasTorch = v; },
    setHunger(hunger) { state.player.hunger = hunger; },
    teleport(x, y) { state.player.x = x; state.player.y = y; },
    nearestNode(kind) {
      const p = state.player;
      let best = null;
      let bestD = Infinity;
      for (const node of state.nodes) {
        if (!node.alive) continue;
        if (kind && node.kind !== kind) continue;
        const d = Math.hypot(node.x - p.x, node.y - p.y);
        if (d < bestD) { bestD = d; best = node; }
      }
      return best ? { kind: best.kind, x: best.x, y: best.y, dist: bestD, hitsLeft: best.hitsLeft } : null;
    },
    nearestWolf() {
      const p = state.player;
      let best = null;
      let bestD = Infinity;
      for (const wolf of state.wolves) {
        const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
        if (d < bestD) { bestD = d; best = wolf; }
      }
      return best ? { x: best.x, y: best.y, dist: bestD, hp: best.hp } : null;
    },
    screenPos(wx, wy) {
      return { x: wx - camera.x, y: wy - camera.y };
    },
  };
}

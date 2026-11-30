// EMBERFALL screenshot scenes: each one plays the real rules forward from a
// fresh world, steered by a small autopilot, so the frame is what a short
// game really looks like and the same seed always gives the same frame.
// start: the title over a morning world. play: daytime gathering.
// night: night, a campfire burning, wolves closing in. build: campfire and
// walls going up in the rain.
import { DAY_SECONDS, PLAYER } from './config.js';
import {
  resetWorld, stepWorld, isNight,
  debugGrant, debugSetTime, debugSpawnWolves, debugForceRain,
  SCREEN_TITLE, SCREEN_PLAY,
} from './world.js';

const STEP = 1 / 30;
const START_SECONDS = 6;

/** The nearest living node of any kind, or null. */
function nearestNode(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    if (!node.alive) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return { node: best, dist: bestD };
}

/**
 * Walk toward the nearest node and chop it when close, until `gathered`
 * resources are in the pack or the time budget runs out.
 */
function autopilotGather(state, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const { node, dist } = nearestNode(state);
    if (!node) break;
    const p = state.player;
    let moveX = 0;
    let moveY = 0;
    let click = null;
    if (dist > PLAYER.interactRange - 30) {
      const a = Math.atan2(node.y - p.y, node.x - p.x);
      moveX = Math.cos(a);
      moveY = Math.sin(a);
    } else {
      click = { x: node.x, y: node.y };
    }
    stepWorld(state, STEP, { moveX, moveY, click, craft: null, eat: false, cook: false });
    if (state.stats.gathered >= 12) break;
    if (state.screen !== SCREEN_PLAY) break;
  }
}

/** Walk the player to a point, then stop. */
function autopilotWalkTo(state, tx, ty, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const p = state.player;
    const d = Math.hypot(tx - p.x, ty - p.y);
    if (d < 12) break;
    const a = Math.atan2(ty - p.y, tx - p.x);
    stepWorld(state, STEP, {
      moveX: Math.cos(a), moveY: Math.sin(a),
      click: null, craft: null, eat: false, cook: false,
    });
  }
}

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * The scenes stock the pack and place buildings through the same craft and
 * place paths the player uses, so the frame shows real game state.
 */
export function stageShot(name, state) {
  resetWorld(state);
  state.screen = SCREEN_PLAY;
  if (name === 'start') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      stepWorld(state, STEP, { moveX: 0, moveY: 0, click: null, craft: null, eat: false, cook: false });
    }
    state.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    autopilotGather(state, 26);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    debugGrant(state, { wood: 12, stone: 8, fiber: 4, berry: 5 });
    // Build a campfire beside the player, then jump to nightfall.
    const p = state.player;
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: null, craft: 'campfire', eat: false, cook: false });
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: { x: p.x + 70, y: p.y - 30 }, craft: null, eat: false, cook: false });
    debugSetTime(state, DAY_SECONDS + 14);
    debugSpawnWolves(state, 3);
    // Let the wolves close in for a few seconds so they are on screen.
    for (let i = 0; i < 5 / STEP; i += 1) {
      stepWorld(state, STEP, { moveX: 0, moveY: 0, click: null, craft: null, eat: false, cook: false });
      if (!isNight(state)) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'build') {
    debugGrant(state, { wood: 14, stone: 8, fiber: 4, berry: 3 });
    const p = state.player;
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: null, craft: 'campfire', eat: false, cook: false });
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: { x: p.x + 60, y: p.y + 40 }, craft: null, eat: false, cook: false });
    // A ring of walls around the fire.
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: null, craft: 'wall', eat: false, cook: false });
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: { x: p.x - 90, y: p.y - 60 }, craft: null, eat: false, cook: false });
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: null, craft: 'wall', eat: false, cook: false });
    stepWorld(state, STEP, { moveX: 0, moveY: 0, click: { x: p.x + 130, y: p.y - 70 }, craft: null, eat: false, cook: false });
    debugSetTime(state, 58); // late afternoon light
    debugForceRain(state);
    // Stand clear beside the fire, not behind its flame, so the shot reads.
    const fire = state.campfires[0];
    autopilotWalkTo(state, fire.x + 110, fire.y + 95, 3);
    for (let i = 0; i < 2 / STEP; i += 1) {
      stepWorld(state, STEP, { moveX: 0, moveY: 0, click: null, craft: null, eat: false, cook: false });
    }
    return { screen: SCREEN_PLAY };
  }
  return { screen: SCREEN_TITLE };
}

/** The scenes the game knows, in screenshot order. */
export const SHOT_NAMES = ['start', 'play', 'night', 'build'];

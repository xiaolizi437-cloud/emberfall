// EMBERFALL rules: the world state and one fixed step of it. Rendering never
// touches these numbers except to draw them, and input never touches them
// except through step(), so the screenshot scenes can drive the same rules
// the player plays.
import {
  WORLD, DAY_LENGTH, DAY_SECONDS, PLAYER, NODE, COUNTS, RECIPES,
  CAMPFIRE, TORCH, SPEAR_DAMAGE, WOLF, FOOD, RAIN,
} from './config.js';
import { makeRng, range, rangeInt } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_GATHER = 1;
export const EVENT_CRAFT = 2;
export const EVENT_HURT = 4;
export const EVENT_WOLF_DOWN = 8;
export const EVENT_DEAD = 16;
export const EVENT_DUSK = 32;
export const EVENT_DAWN = 64;
export const EVENT_EAT = 128;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const YIELD_NAME = { tree: 'wood', rock: 'stone', bush: 'berry', grass: 'fiber' };
const YIELD_LABEL = { wood: '木头', stone: '石头', berry: '浆果', fiber: '纤维' };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makeNode(rng, kind) {
  const margin = 90;
  let x = range(rng, margin, WORLD.width - margin);
  let y = range(rng, margin, WORLD.height - margin);
  // Keep the pond clear of resource nodes.
  let guard = 0;
  while (
    Math.abs(x - WORLD.pond.x) / WORLD.pond.rx < 1.15 &&
    Math.abs(y - WORLD.pond.y) / WORLD.pond.ry < 1.15 &&
    guard < 12
  ) {
    x = range(rng, margin, WORLD.width - margin);
    y = range(rng, margin, WORLD.height - margin);
    guard += 1;
  }
  return {
    kind, x, y,
    hitsLeft: NODE[kind].hits,
    maxHits: NODE[kind].hits,
    regrowT: 0,
    alive: true,
    wobble: 0,
  };
}

/** A fresh world from a seed. */
export function createWorld(seed) {
  const rng = makeRng(seed);
  const state = {
    seed,
    rng,
    screen: SCREEN_TITLE,
    time: 20, // mid-morning, so the first day feels long
    day: 1,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2 + 120,
      hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
      facing: 1, moving: false, swingT: 0, hurtT: 0, stepT: 0,
    },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, cooked: 0 },
    hasTorch: false,
    hasSpear: false,
    nodes: [],
    campfires: [],
    walls: [],
    wolves: [],
    particles: [],
    floaters: [],
    rain: { active: false, timeLeft: 0, drops: [] },
    fireflies: [],
    stats: { gathered: 0, built: 0, wolvesBeaten: 0, daysSurvived: 0 },
    score: 0,
    wolvesSpawnedTonight: false,
    placing: null, // 'campfire' | 'wall' while choosing where to build
    message: null,
    messageT: 0,
    shake: 0,
    nightT: 0,
  };
  for (const kind of Object.keys(COUNTS)) {
    for (let i = 0; i < COUNTS[kind]; i += 1) state.nodes.push(makeNode(rng, kind));
  }
  for (let i = 0; i < 26; i += 1) {
    state.fireflies.push({
      x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height),
      phase: range(rng, 0, Math.PI * 2), speed: range(rng, 0.4, 1.2),
    });
  }
  return state;
}

/** Reset a world to a fresh day one, keeping its seed. */
export function resetWorld(state) {
  const fresh = createWorld(state.seed);
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
}

export function isNight(state) {
  return state.time >= DAY_SECONDS;
}

/** 0 at dawn, 1 at dusk, then back through the night. */
export function daylight(state) {
  if (state.time < DAY_SECONDS) return 1 - state.time / DAY_SECONDS;
  return (state.time - DAY_SECONDS) / (DAY_LENGTH - DAY_SECONDS);
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1.2 });
}

function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const v = range(state.rng, speed * 0.4, speed);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: range(state.rng, 0.4, 0.9), maxLife: 0.9, color, size: range(state.rng, 2, 5),
    });
  }
}

function toast(state, text) {
  state.message = text;
  state.messageT = 2.4;
}

function scoreOf(state) {
  return state.stats.daysSurvived + state.stats.wolvesBeaten + state.stats.gathered + state.stats.built;
}

function spawnWolves(state, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng() * Math.PI * 2;
    const radius = range(state.rng, 520, 720);
    const x = Math.max(40, Math.min(WORLD.width - 40, state.player.x + Math.cos(angle) * radius));
    const y = Math.max(40, Math.min(WORLD.height - 40, state.player.y + Math.sin(angle) * radius));
    state.wolves.push({ x, y, hp: WOLF.hp, biteT: 0, mode: 'chase', wanderA: state.rng() * Math.PI * 2, hurtT: 0 });
  }
}

function canAfford(state, recipe) {
  return Object.entries(recipe).every(([key, need]) => {
    if (key === 'label' || key === 'hint') return true;
    return (state.inv[key] ?? 0) >= need;
  });
}

function payFor(state, recipe) {
  for (const [key, need] of Object.entries(recipe)) {
    if (key === 'label' || key === 'hint') continue;
    state.inv[key] -= need;
  }
}

function craftOrPlace(state, kind) {
  const recipe = RECIPES[kind];
  if (!canAfford(state, recipe)) {
    const missing = Object.entries(recipe)
      .filter(([key]) => key !== 'label' && key !== 'hint')
      .map(([key, need]) => `${YIELD_LABEL[key]}${need}`)
      .join(' ');
    toast(state, `材料不够：需要 ${missing}`);
    return EVENT_NONE;
  }
  if (kind === 'torch') {
    if (state.hasTorch) { toast(state, '已经举着火把了'); return EVENT_NONE; }
    payFor(state, recipe);
    state.hasTorch = true;
    toast(state, '点燃火把：照亮黑夜，狼不敢靠近');
  } else if (kind === 'spear') {
    if (state.hasSpear) { toast(state, '已经有长矛了'); return EVENT_NONE; }
    payFor(state, recipe);
    state.hasSpear = true;
    toast(state, '磨好长矛：点击狼造成 22 点伤害');
  } else if (kind === 'campfire' || kind === 'wall') {
    state.placing = state.placing === kind ? null : kind;
    return EVENT_NONE;
  }
  state.stats.built += 1;
  state.score = scoreOf(state);
  burst(state, state.player.x, state.player.y - 10, '#ffd23f', 10, 90);
  return EVENT_CRAFT;
}

function placeBuilding(state, kind, x, y) {
  const recipe = RECIPES[kind];
  if (!canAfford(state, recipe)) {
    toast(state, '材料不够');
    state.placing = null;
    return EVENT_NONE;
  }
  if (dist(x, y, state.player.x, state.player.y) > PLAYER.placeRange) {
    toast(state, '太远了，靠近一点再放');
    return EVENT_NONE;
  }
  payFor(state, recipe);
  if (kind === 'campfire') {
    state.campfires.push({ x, y, flame: state.rng() * Math.PI * 2 });
    toast(state, '营火升起来了：附近回血，狼不敢靠近');
  } else {
    state.walls.push({ x, y, angle: state.rng() * Math.PI });
    toast(state, '木墙立好了：挡住狼');
  }
  state.stats.built += 1;
  state.score = scoreOf(state);
  state.placing = null;
  burst(state, x, y, '#ffb347', 12, 110);
  return EVENT_CRAFT;
}

function eatFood(state) {
  const p = state.player;
  if (state.inv.cooked > 0) {
    state.inv.cooked -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.cooked.hunger);
    p.hp = Math.min(PLAYER.maxHp, p.hp + FOOD.cooked.hp);
    addFloater(state, p.x, p.y - 30, '烤浆果 +35 饱食', '#ffb347');
    return EVENT_EAT;
  }
  if (state.inv.berry > 0) {
    state.inv.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berry.hunger);
    addFloater(state, p.x, p.y - 30, '浆果 +18 饱食', '#ff7a6b');
    return EVENT_EAT;
  }
  toast(state, '没有能吃的东西：点灌木摘浆果');
  return EVENT_NONE;
}

function cookBerries(state) {
  const nearFire = state.campfires.some((f) => dist(f.x, f.y, state.player.x, state.player.y) < 170);
  if (!nearFire) { toast(state, '要在营火边才能烤浆果'); return EVENT_NONE; }
  if (state.inv.berry <= 0) { toast(state, '没有浆果可烤'); return EVENT_NONE; }
  state.inv.berry -= 1;
  state.inv.cooked += 1;
  addFloater(state, state.player.x, state.player.y - 30, '烤熟了 +1 熟浆果', '#ffd23f');
  burst(state, state.player.x, state.player.y - 10, '#ff8c1a', 8, 70);
  return EVENT_CRAFT;
}

function hitNode(state, node) {
  node.hitsLeft -= 1;
  node.wobble = 1;
  const kind = node.kind;
  burst(state, node.x, node.y - 10, kind === 'tree' ? '#8a6b45' : kind === 'rock' ? '#9a9aa2' : kind === 'bush' ? '#c0392b' : '#b8c25a', 6, 80);
  if (node.hitsLeft > 0) return EVENT_GATHER;
  const res = YIELD_NAME[kind];
  const amount = NODE[kind].yield;
  state.inv[res] += amount;
  state.stats.gathered += amount;
  state.score = scoreOf(state);
  addFloater(state, node.x, node.y - 34, `+${amount} ${YIELD_LABEL[res]}`, '#ffe9a8');
  node.alive = false;
  node.regrowT = NODE[kind].regrow;
  return EVENT_GATHER;
}

function hitWolf(state, wolf) {
  const dmg = state.hasSpear ? SPEAR_DAMAGE : PLAYER.punchDamage;
  wolf.hp -= dmg;
  wolf.hurtT = 0.25;
  const a = Math.atan2(wolf.y - state.player.y, wolf.x - state.player.x);
  wolf.x += Math.cos(a) * 26;
  wolf.y += Math.sin(a) * 26;
  burst(state, wolf.x, wolf.y, '#ff5a3c', 8, 120);
  addFloater(state, wolf.x, wolf.y - 26, `-${dmg}`, '#ff8a7a');
  state.player.swingT = 0.28;
  if (wolf.hp <= 0) {
    state.wolves = state.wolves.filter((w) => w !== wolf);
    state.stats.wolvesBeaten += 1;
    state.score = scoreOf(state);
    burst(state, wolf.x, wolf.y, '#b8b8c0', 16, 140);
    addFloater(state, wolf.x, wolf.y - 30, '打跑了狼！', '#ffe9a8');
    return EVENT_WOLF_DOWN;
  }
  return EVENT_GATHER;
}

/**
 * One step of the rules. `input` is { moveX, moveY, click: {x, y} | null,
 * craft: 'torch'|'spear'|'campfire'|'wall'|null, eat: bool, cook: bool }.
 * Returns a bitmask of events for sound and feedback.
 */
export function stepWorld(state, dt, input) {
  if (state.screen !== SCREEN_PLAY) return EVENT_NONE;
  let events = EVENT_NONE;
  const p = state.player;
  const night = isNight(state);

  // --- clock: day rolls into night, night rolls into a new day ---
  const wasNight = night;
  state.time += dt;
  if (state.time >= DAY_LENGTH) {
    state.time -= DAY_LENGTH;
    state.day += 1;
    state.stats.daysSurvived += 1;
    state.score = scoreOf(state);
    state.wolvesSpawnedTonight = false;
    for (const wolf of state.wolves) wolf.mode = 'flee';
    events |= EVENT_DAWN;
    toast(state, `第 ${state.day} 天：活下来了！`);
  }
  if (!wasNight && isNight(state) && !state.wolvesSpawnedTonight) {
    state.wolvesSpawnedTonight = true;
    spawnWolves(state, WOLF.baseCount + (state.day - 1));
    events |= EVENT_DUSK;
    toast(state, `天黑了：${WOLF.baseCount + (state.day - 1)} 只狼来了！`);
  }

  // --- movement ---
  const len = Math.hypot(input.moveX, input.moveY);
  if (len > 0.01) {
    const nx = p.x + (input.moveX / len) * PLAYER.speed * dt;
    const ny = p.y + (input.moveY / len) * PLAYER.speed * dt;
    p.x = Math.max(24, Math.min(WORLD.width - 24, nx));
    p.y = Math.max(24, Math.min(WORLD.height - 24, ny));
    p.facing = input.moveX < -0.1 ? -1 : input.moveX > 0.1 ? 1 : p.facing;
    p.moving = true;
    p.stepT += dt;
  } else {
    p.moving = false;
  }

  // --- click: place a building, chop a node, or strike a wolf ---
  if (input.click) {
    const { x, y } = input.click;
    if (state.placing) {
      events |= placeBuilding(state, state.placing, x, y);
    } else {
      let acted = false;
      // Wolves first: the closest wolf in reach takes the hit.
      let bestWolf = null;
      let bestD = PLAYER.interactRange + 40;
      for (const wolf of state.wolves) {
        const d = dist(x, y, wolf.x, wolf.y);
        if (d < bestD && dist(p.x, p.y, wolf.x, wolf.y) < PLAYER.interactRange + 50) {
          bestWolf = wolf;
          bestD = d;
        }
      }
      if (bestWolf) {
        events |= hitWolf(state, bestWolf);
        acted = true;
      }
      if (!acted) {
        let bestNode = null;
        let bestNd = PLAYER.interactRange + 30;
        for (const node of state.nodes) {
          if (!node.alive) continue;
          const d = dist(x, y, node.x, node.y);
          if (d < bestNd && dist(p.x, p.y, node.x, node.y) < PLAYER.interactRange + 40) {
            bestNode = node;
            bestNd = d;
          }
        }
        if (bestNode) {
          events |= hitNode(state, bestNode);
          p.swingT = 0.22;
          acted = true;
        }
      }
      if (!acted) {
        // A click on empty ground swings at the air: a small whiff, nothing more.
        p.swingT = 0.18;
      }
    }
  }

  // --- keys: craft, eat, cook ---
  if (input.craft) events |= craftOrPlace(state, input.craft);
  if (input.eat) events |= eatFood(state);
  if (input.cook) events |= cookBerries(state);

  // --- hunger and health ---
  p.hunger -= (night ? PLAYER.hungerNight : PLAYER.hungerDay) * dt;
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.hp -= PLAYER.starveHpPerSecond * dt;
  }
  const nearFire = state.campfires.some((f) => dist(f.x, f.y, p.x, p.y) < CAMPFIRE.healRadius);
  if (nearFire && p.hp > 0) p.hp = Math.min(PLAYER.maxHp, p.hp + CAMPFIRE.healPerSecond * dt);

  // --- resource nodes regrow where they were cut ---
  for (const node of state.nodes) {
    if (!node.alive) {
      node.regrowT -= dt;
      if (node.regrowT <= 0) {
        node.alive = true;
        node.hitsLeft = node.maxHits;
        burst(state, node.x, node.y - 10, '#7ec850', 6, 50);
      }
    }
    if (node.wobble > 0) node.wobble = Math.max(0, node.wobble - dt * 4);
  }

  // --- wolves: prowl, chase, bite, flee at dawn ---
  for (const wolf of [...state.wolves]) {
    if (wolf.biteT > 0) wolf.biteT -= dt;
    if (wolf.hurtT > 0) wolf.hurtT -= dt;
    const dPlayer = dist(wolf.x, wolf.y, p.x, p.y);
    const nearFire = state.campfires.some((f) => dist(f.x, f.y, wolf.x, wolf.y) < CAMPFIRE.wolfKeepAway);
    let vx = 0;
    let vy = 0;
    if (wolf.mode === 'flee' || !night) {
      wolf.mode = 'flee';
      const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      vx = Math.cos(a);
      vy = Math.sin(a);
    } else if (p.hp <= 0) {
      wolf.wanderA += (state.rng() - 0.5) * dt * 2;
      vx = Math.cos(wolf.wanderA) * 0.4;
      vy = Math.sin(wolf.wanderA) * 0.4;
    } else if (state.hasTorch && dPlayer < TORCH.wolfKeepAway) {
      const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      vx = Math.cos(a) * 0.9;
      vy = Math.sin(a) * 0.9;
    } else if (nearFire) {
      // Circle the fire at a wary distance instead of rushing the player.
      const fire = state.campfires.find((f) => dist(f.x, f.y, wolf.x, wolf.y) < CAMPFIRE.wolfKeepAway + 80);
      const a = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.7;
      const tx = fire.x + Math.cos(a) * (CAMPFIRE.wolfKeepAway + 30);
      const ty = fire.y + Math.sin(a) * (CAMPFIRE.wolfKeepAway + 30);
      vx = (tx - wolf.x) / Math.max(1, dist(tx, ty, wolf.x, wolf.y));
      vy = (ty - wolf.y) / Math.max(1, dist(tx, ty, wolf.x, wolf.y));
    } else {
      const a = Math.atan2(p.y - wolf.y, p.x - wolf.x);
      vx = Math.cos(a);
      vy = Math.sin(a);
    }
    wolf.x += vx * WOLF.speed * dt;
    wolf.y += vy * WOLF.speed * dt;
    wolf.x = Math.max(20, Math.min(WORLD.width - 20, wolf.x));
    wolf.y = Math.max(20, Math.min(WORLD.height - 20, wolf.y));
    // Walls stop wolves: push them back out of the log circle.
    for (const wall of state.walls) {
      const d = dist(wolf.x, wolf.y, wall.x, wall.y);
      if (d < 34 && d > 0.01) {
        wolf.x = wall.x + ((wolf.x - wall.x) / d) * 34;
        wolf.y = wall.y + ((wolf.y - wall.y) / d) * 34;
      }
    }
    // Bite when close enough and the cooldown is ready.
    if (wolf.mode === 'chase' && dPlayer < 34 && wolf.biteT <= 0 && p.hp > 0) {
      wolf.biteT = WOLF.biteCooldown;
      p.hp -= WOLF.bite;
      p.hurtT = 0.5;
      state.shake = 0.35;
      burst(state, p.x, p.y - 8, '#ff5a3c', 8, 110);
      events |= EVENT_HURT;
    }
    if (wolf.mode === 'flee' && dPlayer > 700) {
      state.wolves = state.wolves.filter((w) => w !== wolf);
    }
  }

  // --- rain comes and goes ---
  if (state.rain.active) {
    state.rain.timeLeft -= dt;
    if (state.rain.timeLeft <= 0) state.rain.active = false;
  } else if (state.rng() < RAIN.chancePerSecond * dt) {
    state.rain.active = true;
    state.rain.timeLeft = range(state.rng, RAIN.minLength, RAIN.maxLength);
  }
  if (state.rain.active) {
    while (state.rain.drops.length < 90) {
      state.rain.drops.push({
        x: p.x + range(state.rng, -700, 700),
        y: p.y + range(state.rng, -420, 420),
        speed: range(state.rng, 520, 700),
      });
    }
  } else {
    state.rain.drops.length = 0;
  }
  for (const drop of state.rain.drops) {
    drop.y += drop.speed * dt;
    drop.x -= drop.speed * 0.22 * dt;
    if (drop.y > p.y + 430) {
      drop.y = p.y - 420;
      drop.x = p.x + range(state.rng, -700, 700);
    }
  }

  // --- fireflies drift near the player at night ---
  if (night) {
    for (const fly of state.fireflies) {
      fly.phase += dt * fly.speed;
      fly.x += Math.cos(fly.phase * 0.7) * 14 * dt;
      fly.y += Math.sin(fly.phase * 0.9) * 14 * dt;
      const d = dist(fly.x, fly.y, p.x, p.y);
      if (d > 800) {
        const a = state.rng() * Math.PI * 2;
        fly.x = p.x + Math.cos(a) * range(state.rng, 200, 500);
        fly.y = p.y + Math.sin(a) * range(state.rng, 200, 500);
      }
    }
  }

  // --- timers, particles, floating text ---
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
  if (state.messageT > 0) {
    state.messageT -= dt;
    if (state.messageT <= 0) state.message = null;
  }
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 160 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const fl of state.floaters) {
    fl.y -= 34 * dt;
    fl.life -= dt;
  }
  state.floaters = state.floaters.filter((fl) => fl.life > 0);
  for (const fire of state.campfires) fire.flame += dt * 9;

  // --- death ---
  if (p.hp <= 0) {
    p.hp = 0;
    state.screen = SCREEN_OVER;
    state.score = scoreOf(state);
    burst(state, p.x, p.y, '#e8b98a', 20, 160);
    return events | EVENT_DEAD;
  }
  return events;
}

// ---- helpers the screenshot scenes and the debug hooks use ----

/** Give the player a stocked pack (staging only, never in normal play). */
export function debugGrant(state, inv) {
  Object.assign(state.inv, inv);
}

/** Jump the clock (staging only). */
export function debugSetTime(state, seconds) {
  state.time = seconds;
  state.wolvesSpawnedTonight = isNight(state);
}

/** Bring wolves in at once (staging only). */
export function debugSpawnWolves(state, count) {
  spawnWolves(state, count);
}

/** Start a shower now (staging only). */
export function debugForceRain(state) {
  state.rain.active = true;
  state.rain.timeLeft = 60;
  while (state.rain.drops.length < 90) {
    state.rain.drops.push({
      x: state.player.x + range(state.rng, -700, 700),
      y: state.player.y + range(state.rng, -420, 420),
      speed: range(state.rng, 520, 700),
    });
  }
}

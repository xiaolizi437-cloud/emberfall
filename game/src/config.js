// EMBERFALL tuning and palette. Every number the rules use lives here, so
// balancing the game means editing this file and nothing else.
export const WORLD = {
  width: 2560,
  height: 1800,
  // The pond in the north-east corner, a landmark and a water source to look at.
  pond: { x: 2180, y: 300, rx: 260, ry: 150 },
};

export const VIEW = { width: 1280, height: 720 };

// One full day: 120 seconds, 62% of it daylight, then night.
export const DAY_LENGTH = 120;
export const DAY_FRACTION = 0.62;
export const DAY_SECONDS = DAY_LENGTH * DAY_FRACTION;

export const PLAYER = {
  radius: 16,
  speed: 230,
  maxHp: 100,
  maxHunger: 100,
  // Hunger drains slowly by day, faster at night; starving eats health.
  hungerDay: 0.32,
  hungerNight: 0.62,
  starveHpPerSecond: 2,
  punchDamage: 6,
  interactRange: 110,
  placeRange: 190,
};

export const NODE = {
  tree: { hits: 3, yield: 2, regrow: 50, radius: 26 },
  rock: { hits: 2, yield: 2, regrow: 60, radius: 24 },
  bush: { hits: 1, yield: 3, regrow: 40, radius: 22 },
  grass: { hits: 1, yield: 2, regrow: 30, radius: 18 },
};

export const COUNTS = { tree: 42, rock: 22, bush: 26, grass: 38 };

export const RECIPES = {
  torch: { wood: 1, fiber: 1, label: 'Torch', hint: 'light + scares wolves' },
  spear: { wood: 2, stone: 1, label: 'Spear', hint: '22 damage' },
  campfire: { wood: 3, stone: 2, label: 'Campfire', hint: 'light + heal + wolves keep away' },
  wall: { wood: 2, label: 'Wall', hint: 'blocks wolves' },
};

export const CAMPFIRE = { light: 260, wolfKeepAway: 170, healRadius: 130, healPerSecond: 3 };
export const TORCH = { light: 230, wolfKeepAway: 140 };
export const SPEAR_DAMAGE = 22;
export const WOLF = {
  hp: 30,
  speed: 165,
  bite: 9,
  biteCooldown: 1.0,
  radius: 15,
  // How many wolves the night brings: 2 on night one, one more each night.
  baseCount: 2,
};

export const FOOD = {
  berry: { hunger: 18, hp: 0 },
  cooked: { hunger: 35, hp: 8 },
};

// Rain comes and goes on its own; a shower lasts a while, then clears.
export const RAIN = { chancePerSecond: 0.012, minLength: 18, maxLength: 45 };

// A warm ember palette for the world, cold blue for the night over it.
export const PALETTE = {
  grassA: '#5d7a3a',
  grassB: '#527031',
  grassC: '#6b8a42',
  dirt: '#8a6b45',
  trunk: '#6b4a2b',
  leaf: '#3e6b2f',
  leafLight: '#548c3c',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c0392b',
  bushLeaf: '#2f5d2a',
  fiber: '#b8c25a',
  pond: '#3f7d9e',
  pondDeep: '#2c5f7d',
  pondEdge: '#6fa8bf',
  playerCloak: '#7a4a2b',
  playerHood: '#5d3820',
  playerSkin: '#e8b98a',
  playerScarf: '#e8641f',
  wolf: '#7d7d88',
  wolfDark: '#5c5c66',
  wolfEye: '#ff5a3c',
  fireCore: '#ffd23f',
  fireMid: '#ff8c1a',
  fireEdge: '#e64a19',
  wallWood: '#9a6b3f',
  wallDark: '#7a5230',
  hudBg: 'rgba(20, 16, 10, 0.72)',
  hudBorder: '#c98a3d',
  hudText: '#f2e3c6',
  hudDim: '#b8a67e',
  barHp: '#d94f3d',
  barHunger: '#e8a13c',
  barBg: 'rgba(0, 0, 0, 0.55)',
  night: 'rgba(8, 14, 42, 0.62)',
  dusk: 'rgba(64, 32, 64, 0.28)',
  title: '#ffb347',
};

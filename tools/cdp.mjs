// EMBERFALL CDP driver: drives headless Chrome over the DevTools protocol
// (Node's built-in WebSocket, no dependencies). Takes the 4 screenshots and
// runs the scripted playtest: start, move, gather, eat, craft, build, night
// wolves, fight, death, restart. Prints PASS/FAIL per step.
import { spawn } from 'node:child_process';
import { writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = '/opt/meta-chromium/chrome';
const PORT = 9222;
// Local testing loads the game straight from disk: this build's hardened
// local-network checks block http://localhost/ navigations, but file://
// with --allow-file-access-from-files works. The submitted entry is still
// served over plain HTTP by any static server.
const BASE = 'file:///home/hatch/workspace/makefun-survival-game-v2/game';
const SHOTS_DIR = new URL('../screenshots/', import.meta.url).pathname;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let idSeq = 0;
const pending = new Map();
let ws;
let consoleErrors = [];

function send(method, params = {}) {
  const id = ++idSeq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function connectWs(url) {
  ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message}`));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(`EXCEPTION: ${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description ?? ''}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(`CONSOLE ERROR: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
  };
}

async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`evaluate failed: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ''}`);
  return r.result.value;
}

async function navigate(url) {
  await send('Page.navigate', { url });
  await sleep(1200);
}

async function key(code, keyName, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName, windowsVirtualKeyCode: vk });
  await sleep(60);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: vk });
  await sleep(60);
}

async function holdKey(code, keyName, vk, ms) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key: keyName, windowsVirtualKeyCode: vk });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: vk });
}

async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(50);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(120);
}

async function screenshot(file, quality = 80) {
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality });
  const buf = Buffer.from(data, 'base64');
  const path = join(SHOTS_DIR, file);
  writeFileSync(path, buf);
  return { path, bytes: buf.length };
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function takeShot(name, query, file) {
  await navigate(`${BASE}/index.html?${query}`);
  await sleep(600);
  let shot = await screenshot(file, 80);
  if (shot.bytes > 262144) {
    shot = await screenshot(file, 62);
  }
  if (shot.bytes > 262144) {
    shot = await screenshot(file, 45);
  }
  check(`screenshot ${file}`, shot.bytes <= 262144, `${shot.bytes} bytes`);
  return shot;
}

async function gather(kind, hits) {
  const node = await evalJs(`window.__emberfall.nearestNode('${kind}')`);
  if (!node) throw new Error(`no ${kind} node found`);
  await evalJs(`window.__emberfall.teleport(${node.x - 50}, ${node.y})`);
  await sleep(200);
  for (let i = 0; i < hits; i += 1) {
    const pos = await evalJs(`window.__emberfall.screenPos(${node.x}, ${node.y})`);
    await clickAt(Math.round(pos.x), Math.round(pos.y));
    await sleep(150);
  }
}

async function playtest() {
  await navigate(`${BASE}/index.html?debug=1&seed=20261201`);
  await sleep(500);

  check('loads with title screen', (await evalJs(`window.__emberfall.screen`)) === 'title');

  // Start with Space.
  await key('Space', ' ', 32);
  await sleep(300);
  check('Space starts the game', (await evalJs(`window.__emberfall.screen`)) === 'play');

  // Move up with W: y must decrease.
  const y0 = await evalJs(`window.__emberfall.state.player.y`);
  await holdKey('KeyW', 'w', 87, 600);
  const y1 = await evalJs(`window.__emberfall.state.player.y`);
  check('WASD moves the player', y1 < y0 - 50, `y ${y0.toFixed(0)} -> ${y1.toFixed(0)}`);

  // Gather a tree: teleport beside it, click 3 times.
  await gather('tree', 3);
  const wood = await evalJs(`window.__emberfall.state.inv.wood`);
  check('clicking a tree 3 times yields wood', wood >= 2, `wood=${wood}`);

  // Gather a bush for berries, then eat one.
  await gather('bush', 1);
  const berry = await evalJs(`window.__emberfall.state.inv.berry`);
  check('clicking a bush yields berries', berry >= 3, `berry=${berry}`);
  await evalJs(`window.__emberfall.setHunger(50)`);
  await key('KeyE', 'e', 69);
  await sleep(200);
  const hunger = await evalJs(`window.__emberfall.state.player.hunger`);
  check('E eats a berry', hunger > 60, `hunger=${hunger.toFixed(0)}`);

  // Gather fibre, craft a torch (1 wood + 1 fibre).
  await gather('grass', 1);
  await key('Digit1', '1', 49);
  await sleep(200);
  check('1 crafts a torch (1 wood + 1 fibre)', await evalJs(`window.__emberfall.state.hasTorch`) === true);

  // Top up wood and stone, craft a spear (2 wood + 1 stone).
  await gather('tree', 3);
  await gather('rock', 2);
  await key('Digit2', '2', 50);
  await sleep(200);
  check('2 crafts a spear (2 wood + 1 stone)', await evalJs(`window.__emberfall.state.hasSpear`) === true);

  // Top up again, build a campfire with 3 + click.
  await gather('tree', 3);
  await gather('rock', 2);
  await key('Digit3', '3', 51);
  await sleep(150);
  const pp = await evalJs(`({ x: window.__emberfall.state.player.x, y: window.__emberfall.state.player.y })`);
  const cpos = await evalJs(`window.__emberfall.screenPos(${pp.x + 60}, ${pp.y - 30})`);
  await clickAt(Math.round(cpos.x), Math.round(cpos.y));
  await sleep(200);
  check('3 + click builds a campfire', (await evalJs(`window.__emberfall.state.campfires.length`)) === 1);

  // Build a wall with 4 + click.
  await gather('tree', 3);
  await key('Digit4', '4', 52);
  await sleep(150);
  const wpos = await evalJs(`window.__emberfall.screenPos(${pp.x - 80}, ${pp.y + 50})`);
  await clickAt(Math.round(wpos.x), Math.round(wpos.y));
  await sleep(200);
  check('4 + click builds a wall', (await evalJs(`window.__emberfall.state.walls.length`)) === 1);

  // Cook a berry at the campfire with C (standing beside the fire).
  const fire = await evalJs(`window.__emberfall.state.campfires[0]`);
  await evalJs(`window.__emberfall.teleport(${fire.x + 40}, ${fire.y + 40})`);
  await sleep(200);
  await key('KeyC', 'c', 67);
  await sleep(200);
  check('C cooks a berry at the campfire', (await evalJs(`window.__emberfall.state.inv.cooked`)) >= 1);

  // Pause toggle.
  await key('KeyP', 'p', 80);
  await sleep(150);
  const paused = await evalJs(`window.__emberfall.paused`);
  await key('KeyP', 'p', 80);
  await sleep(150);
  check('P pauses and resumes', paused === true && (await evalJs(`window.__emberfall.paused`)) === false);

  // Night: jump the clock, spawn wolves, fight one with the spear.
  await evalJs(`window.__emberfall.setTime(79.4)`);
  await evalJs(`window.__emberfall.spawnWolves(2)`);
  await sleep(300);
  check('night brings wolves', (await evalJs(`window.__emberfall.state.wolves.length`)) === 2);
  let beaten = 0;
  for (let attempt = 0; attempt < 12 && beaten === 0; attempt += 1) {
    const wolf = await evalJs(`window.__emberfall.nearestWolf()`);
    if (!wolf) break;
    const wpos2 = await evalJs(`window.__emberfall.screenPos(${wolf.x}, ${wolf.y})`);
    // Walk toward the wolf so the click lands in reach.
    await evalJs(`window.__emberfall.teleport(${wolf.x - 70}, ${wolf.y})`);
    await sleep(150);
    const wpos3 = await evalJs(`window.__emberfall.screenPos(${wolf.x}, ${wolf.y})`);
    await clickAt(Math.round(wpos3.x), Math.round(wpos3.y));
    await sleep(250);
    beaten = await evalJs(`window.__emberfall.state.stats.wolvesBeaten`);
  }
  check('spear clicks kill a wolf (22 dmg)', beaten >= 1, `wolvesBeaten=${beaten}`);

  // Death: put the torch away so a wolf will close in, drop to 9 HP with a
  // wolf on the way, wait for the bite.
  await evalJs(`window.__emberfall.setTorch(false)`);
  await evalJs(`window.__emberfall.setHp(9)`);
  await evalJs(`window.__emberfall.spawnWolves(1)`);
  let dead = false;
  for (let i = 0; i < 40; i += 1) {
    await sleep(500);
    if ((await evalJs(`window.__emberfall.screen`)) === 'over') { dead = true; break; }
  }
  check('a wolf bite at low HP kills the player', dead);

  // Restart with Space.
  await key('Space', ' ', 32);
  await sleep(300);
  const restarted = (await evalJs(`window.__emberfall.screen`)) === 'play'
    && (await evalJs(`window.__emberfall.state.player.hp`)) === 100;
  check('Space restarts after death', restarted);
}

async function main() {
  const policySha = 'c5c85869591ff8b3491450f49cfd62912c6dd41e5cecada4e831191d3185035e';
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`,
    '--window-size=1280,720', '--no-sandbox', '--disable-dev-shm-usage',
    '--hide-scrollbars', '--force-device-scale-factor=1', '--mute-audio',
    '--user-data-dir=/tmp/emberfall-chrome',
    '--allow-file-access-from-files',
    '--hatch-webgl-allowed-domains-file=/tmp/webgl-policy.txt',
    `--hatch-webgl-allowed-domains-sha256=${policySha}`,
    `${BASE}/index.html`,
  ], { stdio: 'ignore' });

  try {
    // Wait for the DevTools endpoint.
    let targets = null;
    for (let i = 0; i < 30; i += 1) {
      await sleep(500);
      try {
        const res = await fetch(`http://127.0.0.1:${PORT}/json`);
        targets = await res.json();
        break;
      } catch { /* not up yet */ }
    }
    if (!targets) throw new Error('Chrome DevTools endpoint never came up');
    const page = targets.find((t) => t.type === 'page');
    await connectWs(page.webSocketDebuggerUrl);
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

    await takeShot('start', 'shot=start&seed=20261201', '1-start.jpg');
    await takeShot('play', 'shot=play&seed=20261201', '2-play.jpg');
    await takeShot('night', 'shot=night&seed=20261201', '3-night.jpg');
    await takeShot('build', 'shot=build&seed=20261201', '4-build.jpg');
    await playtest();

    check('no console errors or exceptions during the run', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  } finally {
    if (ws) ws.close();
    chrome.kill('SIGKILL');
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('DRIVER ERROR:', err);
  process.exit(1);
});

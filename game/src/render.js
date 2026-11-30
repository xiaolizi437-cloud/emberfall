// EMBERFALL rendering: the world, its light, and the HUD, all drawn on one
// 2D canvas in the same warm ember style. Nothing here changes the rules;
// it only reads the state world.js owns.
import { WORLD, VIEW, DAY_LENGTH, DAY_SECONDS, PLAYER, NODE, RECIPES, CAMPFIRE, TORCH, PALETTE } from './config.js';
import { isNight, daylight, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './world.js';

// A deterministic hash of a grid cell, so grass tufts and flowers sit in the
// same place every frame without storing them.
function cellHash(cx, cy) {
  let h = (cx * 374761393 + cy * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW.width;
lightCanvas.height = VIEW.height;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = PALETTE.barBg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = color;
    roundRect(ctx, x + 2, y + 2, Math.max(4, (w - 4) * frac), h - 4, (h - 4) / 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

function drawTree(ctx, node) {
  const sway = node.wobble > 0 ? Math.sin(node.wobble * 14) * 3 * node.wobble : 0;
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(node.x - 5, node.y - 6, 10, 22);
  ctx.fillStyle = PALETTE.leaf;
  ctx.beginPath();
  ctx.arc(node.x + sway, node.y - 26, 24, 0, Math.PI * 2);
  ctx.arc(node.x - 16 + sway, node.y - 12, 16, 0, Math.PI * 2);
  ctx.arc(node.x + 16 + sway, node.y - 12, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.leafLight;
  ctx.beginPath();
  ctx.arc(node.x - 6 + sway, node.y - 32, 12, 0, Math.PI * 2);
  ctx.fill();
  if (node.hitsLeft < node.maxHits) {
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${node.hitsLeft}/${node.maxHits}`, node.x, node.y - 52);
  }
}

function drawRock(ctx, node) {
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.moveTo(node.x - 22, node.y + 8);
  ctx.lineTo(node.x - 12, node.y - 18);
  ctx.lineTo(node.x + 10, node.y - 20);
  ctx.lineTo(node.x + 22, node.y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.moveTo(node.x - 16, node.y + 6);
  ctx.lineTo(node.x - 8, node.y - 14);
  ctx.lineTo(node.x + 10, node.y - 14);
  ctx.lineTo(node.x + 16, node.y + 6);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, node) {
  ctx.fillStyle = PALETTE.bushLeaf;
  ctx.beginPath();
  ctx.arc(node.x - 12, node.y - 4, 13, 0, Math.PI * 2);
  ctx.arc(node.x + 10, node.y - 6, 14, 0, Math.PI * 2);
  ctx.arc(node.x, node.y - 14, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.berry;
  for (const [dx, dy] of [[-12, -8], [8, -12], [2, -2], [14, -2]]) {
    ctx.beginPath();
    ctx.arc(node.x + dx, node.y + dy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrass(ctx, node) {
  ctx.strokeStyle = PALETTE.fiber;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const dx of [-8, 0, 8]) {
    ctx.moveTo(node.x + dx, node.y + 6);
    ctx.quadraticCurveTo(node.x + dx + 3, node.y - 8, node.x + dx + 6, node.y - 14);
  }
  ctx.stroke();
}

function drawNode(ctx, node) {
  if (!node.alive) {
    // A stump waits to regrow.
    ctx.fillStyle = PALETTE.trunk;
    ctx.beginPath();
    ctx.ellipse(node.x, node.y + 4, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(node.x, node.y + 2, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (node.kind === 'tree') drawTree(ctx, node);
  else if (node.kind === 'rock') drawRock(ctx, node);
  else if (node.kind === 'bush') drawBush(ctx, node);
  else drawGrass(ctx, node);
}

function drawCampfire(ctx, fire, time) {
  const flicker = 1 + Math.sin(fire.flame) * 0.12 + Math.sin(fire.flame * 2.7) * 0.06;
  ctx.fillStyle = PALETTE.rockDark;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(fire.x + Math.cos(a) * 20, fire.y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#4a2f18';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(fire.x - 12, fire.y + 4);
  ctx.lineTo(fire.x + 12, fire.y - 4);
  ctx.moveTo(fire.x - 12, fire.y - 4);
  ctx.lineTo(fire.x + 12, fire.y + 4);
  ctx.stroke();
  const h = 30 * flicker;
  ctx.fillStyle = PALETTE.fireEdge;
  ctx.beginPath();
  ctx.moveTo(fire.x - 11, fire.y);
  ctx.quadraticCurveTo(fire.x - 8, fire.y - h, fire.x, fire.y - h - 6);
  ctx.quadraticCurveTo(fire.x + 8, fire.y - h, fire.x + 11, fire.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.fireMid;
  ctx.beginPath();
  ctx.moveTo(fire.x - 7, fire.y);
  ctx.quadraticCurveTo(fire.x - 5, fire.y - h * 0.62, fire.x, fire.y - h * 0.72);
  ctx.quadraticCurveTo(fire.x + 5, fire.y - h * 0.62, fire.x + 7, fire.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.fireCore;
  ctx.beginPath();
  ctx.arc(fire.x, fire.y - 4, 5 * flicker, 0, Math.PI * 2);
  ctx.fill();
}

function drawWall(ctx, wall) {
  ctx.save();
  ctx.translate(wall.x, wall.y);
  ctx.rotate(wall.angle);
  ctx.fillStyle = PALETTE.wallDark;
  ctx.fillRect(-26, -8, 52, 16);
  ctx.fillStyle = PALETTE.wallWood;
  ctx.fillRect(-26, -12, 52, 8);
  ctx.fillRect(-26, 2, 52, 8);
  ctx.fillStyle = '#5d3d22';
  for (const x of [-18, 0, 18]) ctx.fillRect(x - 2, -12, 4, 24);
  ctx.restore();
}

function drawPlayer(ctx, p, hasTorch, hasSpear, time) {
  const bob = p.moving ? Math.sin(p.stepT * 11) * 2 : Math.sin(time * 2) * 0.8;
  const hurt = p.hurtT > 0 ? Math.sin(p.hurtT * 40) * 3 : 0;
  ctx.save();
  ctx.translate(p.x + hurt, p.y + bob * 0.4);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.moveTo(-13, 14);
  ctx.quadraticCurveTo(-15, -6, -8, -12);
  ctx.lineTo(8, -12);
  ctx.quadraticCurveTo(15, -6, 13, 14);
  ctx.quadraticCurveTo(0, 18, -13, 14);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = PALETTE.playerHood;
  ctx.beginPath();
  ctx.arc(0, -16, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.playerSkin;
  ctx.beginPath();
  ctx.arc(p.facing * 3, -15, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Ember scarf.
  ctx.fillStyle = PALETTE.playerScarf;
  ctx.fillRect(-9, -8, 18, 4);
  // Spear over the shoulder.
  if (hasSpear) {
    ctx.strokeStyle = '#8a6b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-p.facing * 14, 10);
    ctx.lineTo(p.facing * 16, -26);
    ctx.stroke();
    ctx.fillStyle = '#c8c8d0';
    ctx.beginPath();
    ctx.moveTo(p.facing * 16, -26);
    ctx.lineTo(p.facing * 22, -34);
    ctx.lineTo(p.facing * 12, -30);
    ctx.closePath();
    ctx.fill();
  }
  // Swing arc while chopping or striking.
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,233,168,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.facing * 10, -6, 22, -0.9, 0.9);
    ctx.stroke();
  }
  // Torch flame in hand.
  if (hasTorch) {
    const fl = 1 + Math.sin(time * 11) * 0.15;
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.facing * 14, 4);
    ctx.lineTo(p.facing * 20, -12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.arc(p.facing * 20, -18, 6 * fl, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.arc(p.facing * 20, -18, 3 * fl, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWolf(ctx, wolf, time) {
  const run = Math.sin(time * 14 + wolf.x) * 3;
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  const dir = wolf.mode === 'flee' ? 1 : -1;
  // Tail.
  ctx.strokeStyle = PALETTE.wolfDark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(dir * 14, -4);
  ctx.quadraticCurveTo(dir * 24, -8 + run, dir * 22, -2);
  ctx.stroke();
  // Body.
  ctx.fillStyle = PALETTE.wolf;
  ctx.beginPath();
  ctx.ellipse(0, -4, 17, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = PALETTE.wolfDark;
  ctx.lineWidth = 3;
  for (const [lx, ph] of [[-10, 0], [-3, 1], [5, 1], [11, 0]]) {
    ctx.beginPath();
    ctx.moveTo(lx, 2);
    ctx.lineTo(lx + Math.sin(time * 14 + ph * 2) * 4, 10);
    ctx.stroke();
  }
  // Head, ears, snout.
  ctx.fillStyle = PALETTE.wolf;
  ctx.beginPath();
  ctx.arc(dir * -16, -12, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(dir * -20, -18);
  ctx.lineTo(dir * -24, -26);
  ctx.lineTo(dir * -14, -20);
  ctx.moveTo(dir * -12, -18);
  ctx.lineTo(dir * -10, -27);
  ctx.lineTo(dir * -6, -19);
  ctx.fill();
  ctx.fillStyle = PALETTE.wolfDark;
  ctx.beginPath();
  ctx.ellipse(dir * -24, -10, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes glow red at night.
  ctx.fillStyle = PALETTE.wolfEye;
  ctx.beginPath();
  ctx.arc(dir * -18, -14, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Hurt flash.
  if (wolf.hurtT > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, -6, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Health pips above a wounded wolf.
  if (wolf.hp < 30) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-14, -34, 28, 4);
    ctx.fillStyle = '#e0523d';
    ctx.fillRect(-14, -34, 28 * Math.max(0, wolf.hp / 30), 4);
  }
  ctx.restore();
}

function drawGround(ctx, cam, seed) {
  // Grass base with a checker of two tones, then deterministic tufts.
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(cam.x, cam.y, VIEW.width, VIEW.height);
  const cell = 160;
  const x0 = Math.floor(cam.x / cell);
  const y0 = Math.floor(cam.y / cell);
  for (let cy = y0; cy <= y0 + VIEW.height / cell + 1; cy += 1) {
    for (let cx = x0; cx <= x0 + VIEW.width / cell + 1; cx += 1) {
      const h = cellHash(cx, cy);
      if (h < 0.5) {
        ctx.fillStyle = h < 0.25 ? PALETTE.grassB : PALETTE.grassC;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(cx * cell, cy * cell, cell, cell);
        ctx.globalAlpha = 1;
      }
      // Tufts and tiny flowers, same place every frame.
      for (let i = 0; i < 3; i += 1) {
        const t = cellHash(cx * 7 + i, cy * 7 + i);
        const tx = cx * cell + t * cell;
        const ty = cy * cell + cellHash(cx + i, cy - i) * cell;
        if (tx < cam.x - 20 || tx > cam.x + VIEW.width + 20 || ty < cam.y - 20 || ty > cam.y + VIEW.height + 20) continue;
        if (t < 0.12) {
          ctx.fillStyle = '#e8a13c';
          ctx.beginPath();
          ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(0,0,0,0.18)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + 2, ty - 7);
          ctx.moveTo(tx + 4, ty);
          ctx.lineTo(tx + 6, ty - 6);
          ctx.stroke();
        }
      }
    }
  }
  // World border: a darker forest edge.
  ctx.strokeStyle = 'rgba(30,50,20,0.8)';
  ctx.lineWidth = 26;
  ctx.strokeRect(13, 13, WORLD.width - 26, WORLD.height - 26);
  // The pond in the north-east corner.
  const pond = WORLD.pond;
  ctx.fillStyle = PALETTE.pondEdge;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx + 10, pond.ry + 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pond;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pondDeep;
  ctx.beginPath();
  ctx.ellipse(pond.x - 30, pond.y + 10, pond.rx * 0.6, pond.ry * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(pond.x - 40, pond.y - 30, 60, 18, -0.3, 0.2, 1.4);
  ctx.stroke();
  ctx.fillStyle = 'rgba(242,227,198,0.9)';
  ctx.font = 'italic 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('静水塘', pond.x, pond.y + pond.ry + 24);
}

function drawLighting(ctx, state, cam) {
  const night = isNight(state);
  const dayFrac = daylight(state);
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'source-over';
  // Darkness: full at night, a purple dusk while the sun goes down.
  const darkness = night ? 0.62 : (1 - dayFrac) * 0.28;
  if (darkness > 0.01) {
    lctx.fillStyle = night ? `rgba(8,14,42,${darkness})` : `rgba(64,32,64,${darkness})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  // Punch holes of warm light where fires and the torch burn.
  lctx.globalCompositeOperation = 'destination-out';
  const holes = [];
  for (const fire of state.campfires) {
    holes.push({ x: fire.x - cam.x, y: fire.y - cam.y, r: CAMPFIRE.light });
  }
  if (state.hasTorch) holes.push({ x: state.player.x - cam.x, y: state.player.y - cam.y, r: TORCH.light });
  if (!night) holes.push({ x: state.player.x - cam.x, y: state.player.y - cam.y, r: 320 });
  for (const hole of holes) {
    const g = lctx.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    lctx.fill();
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm glow drawn additively over the fires, so they feel hot.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const fire of state.campfires) {
    const flicker = 1 + Math.sin(fire.flame) * 0.1;
    const g = ctx.createRadialGradient(fire.x, fire.y, 4, fire.x, fire.y, 120 * flicker);
    g.addColorStop(0, 'rgba(255,140,26,0.28)');
    g.addColorStop(1, 'rgba(255,140,26,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fire.x, fire.y, 120 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRain(ctx, state, cam) {
  if (!state.rain.active) return;
  ctx.strokeStyle = 'rgba(174,194,224,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const drop of state.rain.drops) {
    const sx = drop.x - cam.x;
    const sy = drop.y - cam.y;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 4, sy + 14);
  }
  ctx.stroke();
}

function drawFireflies(ctx, state, cam, time) {
  if (!isNight(state)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const fly of state.fireflies) {
    const d = Math.hypot(fly.x - state.player.x, fly.y - state.player.y);
    if (d > 700) continue;
    const glow = 0.35 + 0.35 * Math.sin(fly.phase * 2 + time);
    if (glow <= 0.05) continue;
    ctx.fillStyle = `rgba(190,255,120,${glow})`;
    ctx.beginPath();
    ctx.arc(fly.x - cam.x, fly.y - cam.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, state, cam) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - cam.x - pt.size / 2, pt.y - cam.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state, cam) {
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  for (const fl of state.floaters) {
    ctx.globalAlpha = Math.min(1, fl.life);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x - cam.x, fl.y - cam.y);
  }
  ctx.globalAlpha = 1;
}

function drawPlacementGhost(ctx, state, cam, mouse) {
  if (!state.placing || !mouse || !mouse.inside) return;
  const wx = mouse.x + cam.x;
  const wy = mouse.y + cam.y;
  const inRange = Math.hypot(wx - state.player.x, wy - state.player.y) <= PLAYER.placeRange;
  ctx.save();
  ctx.globalAlpha = inRange ? 0.75 : 0.35;
  ctx.strokeStyle = inRange ? '#ffd23f' : '#ff5a3c';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(state.player.x - cam.x, state.player.y - cam.y, PLAYER.placeRange, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (state.placing === 'campfire') {
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.arc(wx - cam.x, wy - cam.y, 14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = PALETTE.wallWood;
    ctx.fillRect(wx - cam.x - 26, wy - cam.y - 8, 52, 16);
  }
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(inRange ? '点击放置' : '太远了', wx - cam.x, wy - cam.y - 26);
  ctx.restore();
}

function drawDayDial(ctx, state) {
  const cx = 52;
  const cy = 52;
  const r = 34;
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.stroke();
  // Sky inside the dial: day blue, night dark.
  const night = isNight(state);
  ctx.fillStyle = night ? '#101a3a' : '#7ec3e8';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // Sun / moon rides the arc from dawn (left) to dusk (right).
  const frac = state.time / DAY_LENGTH;
  const ang = Math.PI * (1 - frac);
  const bx = cx + Math.cos(ang) * (r - 10);
  const by = cy - Math.sin(ang) * (r - 10);
  if (night) {
    ctx.fillStyle = '#e8e4d0';
    ctx.beginPath();
    ctx.arc(bx, by, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#101a3a';
    ctx.beginPath();
    ctx.arc(bx + 3, by - 2, 7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * 12, by + Math.sin(a) * 12);
      ctx.lineTo(bx + Math.cos(a) * 16, by + Math.sin(a) * 16);
      ctx.stroke();
    }
  }
  // Ground line and stars.
  ctx.strokeStyle = night ? '#2c3a6b' : '#4a7a3a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + 8);
  ctx.lineTo(cx + r, cy + 8);
  ctx.stroke();
  if (night) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (const [sx, sy] of [[-18, -14], [10, -20], [20, -6], [-6, -22]]) {
      ctx.fillRect(cx + sx, cy + sy, 2, 2);
    }
  }
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`第 ${state.day} 天`, 104, 40);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px sans-serif';
  ctx.fillText(night ? '夜晚 · 狼出没' : '白天 · 采集时间', 104, 60);
  if (state.rain.active) ctx.fillText('下雨了', 104, 78);
}

function drawHud(ctx, state, time) {
  // Top-left: day dial, health, hunger.
  drawDayDial(ctx, state);
  const p = state.player;
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, 12, 104, 220, 64, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('生命', 22, 124);
  bar(ctx, 62, 112, 158, 14, p.hp / PLAYER.maxHp, PALETTE.barHp);
  ctx.fillText('饥饿', 22, 148);
  bar(ctx, 62, 136, 158, 14, p.hunger / PLAYER.maxHunger, PALETTE.barHunger);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px sans-serif';
  ctx.fillText(`${Math.ceil(p.hp)} / ${Math.ceil(p.hunger)}`, 62, 164);

  // Top-right: score and tallies.
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, VIEW.width - 212, 12, 200, 78, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.title;
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`得分 ${state.score}`, VIEW.width - 24, 38);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px sans-serif';
  ctx.fillText(`存活 ${state.stats.daysSurvived} 天 · 打狼 ${state.stats.wolvesBeaten}`, VIEW.width - 24, 60);
  ctx.fillText(`采集 ${state.stats.gathered} · 建造 ${state.stats.built}`, VIEW.width - 24, 78);

  // Bottom-left: the pack.
  const items = [
    ['木', state.inv.wood, '#8a6b45'],
    ['石', state.inv.stone, '#9a9aa2'],
    ['浆', state.inv.berry, '#c0392b'],
    ['纤', state.inv.fiber, '#b8c25a'],
    ['熟', state.inv.cooked, '#e8a13c'],
  ];
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, 12, VIEW.height - 62, 262, 50, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('背包', 22, VIEW.height - 44);
  items.forEach(([label, count, color], i) => {
    const x = 62 + i * 40;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 10, VIEW.height - 37, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 10, VIEW.height - 33);
    ctx.fillStyle = count > 0 ? PALETTE.hudText : PALETTE.hudDim;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(String(count), x + 10, VIEW.height - 18);
  });
  // Torch / spear badges.
  let bx = 12;
  ctx.textAlign = 'left';
  if (state.hasTorch) {
    ctx.fillStyle = '#ff8c1a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('🔥 火把', 280, VIEW.height - 44);
    bx = 340;
  }
  if (state.hasSpear) {
    ctx.fillStyle = '#c8c8d0';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('🗡 长矛 22伤', bx === 12 ? 280 : bx, VIEW.height - 44);
  }

  // Bottom-centre: the build bar, keys 1-4.
  const builds = [
    ['1', 'torch', '火把', '1木 1纤'],
    ['2', 'spear', '长矛', '2木 1石'],
    ['3', 'campfire', '营火', '3木 2石'],
    ['4', 'wall', '木墙', '2木'],
  ];
  const bw = 92;
  const totalW = builds.length * bw + (builds.length - 1) * 8;
  const startX = (VIEW.width - totalW) / 2;
  builds.forEach(([key, kind, label, cost], i) => {
    const x = startX + i * (bw + 8);
    const y = VIEW.height - 62;
    const recipe = RECIPES[kind];
    const afford = Object.entries(recipe).every(([k, need]) => k === 'label' || k === 'hint' || (state.inv[k] ?? 0) >= need);
    const selected = state.placing === kind;
    const owned = (kind === 'torch' && state.hasTorch) || (kind === 'spear' && state.hasSpear);
    ctx.fillStyle = selected ? 'rgba(201,138,61,0.9)' : PALETTE.hudBg;
    roundRect(ctx, x, y, bw, 50, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23f' : PALETTE.hudBorder;
    ctx.lineWidth = selected ? 2.5 : 1.5;
    roundRect(ctx, x, y, bw, 50, 10);
    ctx.stroke();
    ctx.fillStyle = afford || owned ? PALETTE.hudText : PALETTE.hudDim;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${key}] ${label}`, x + 8, y + 20);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px sans-serif';
    ctx.fillText(owned ? '已拥有' : cost, x + 8, y + 38);
  });

  // Toast message under the top bar.
  if (state.message) {
    ctx.globalAlpha = Math.min(1, state.messageT);
    ctx.fillStyle = PALETTE.hudBg;
    const w = ctx.measureText(state.message).width + 28;
    roundRect(ctx, (VIEW.width - w) / 2, 12, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, VIEW.width / 2, 32);
    ctx.globalAlpha = 1;
  }

  // Low health warning.
  if (p.hp > 0 && p.hp <= 25) {
    const pulse = 0.25 + 0.15 * Math.sin(time * 6);
    ctx.fillStyle = `rgba(217,79,61,${pulse})`;
    ctx.fillRect(0, 0, VIEW.width, 10);
    ctx.fillRect(0, VIEW.height - 10, VIEW.width, 10);
    ctx.fillRect(0, 0, 10, VIEW.height);
    ctx.fillRect(VIEW.width - 10, 0, 10, VIEW.height);
  }
  // Hurt flash.
  if (p.hurtT > 0) {
    ctx.fillStyle = `rgba(217,79,61,${p.hurtT * 0.35})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(10,8,6,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.title;
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERFALL', VIEW.width / 2, 220);
  ctx.fillStyle = '#ff8c1a';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('余烬求生 · 在天黑之前活下来', VIEW.width / 2, 262);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px sans-serif';
  ctx.fillText('白天采集木头、石头、浆果和纤维，合成火把、长矛、营火和木墙', VIEW.width / 2, 330);
  ctx.fillText('夜里狼群出没 —— 靠火光活到天亮', VIEW.width / 2, 360);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 22px sans-serif';
  const blink = 0.7 + 0.3 * Math.sin(Date.now() / 300);
  ctx.globalAlpha = blink;
  ctx.fillText('按 空格 开始', VIEW.width / 2, 430);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '15px sans-serif';
  ctx.fillText('WASD / 方向键移动 · 鼠标点击采集与战斗 · 1/2/3/4 合成建造', VIEW.width / 2, 500);
  ctx.fillText('E 吃东西 · C 在营火边烤浆果 · P 暂停 · M 静音', VIEW.width / 2, 526);
  ctx.fillStyle = 'rgba(242,227,198,0.6)';
  ctx.font = '13px sans-serif';
  ctx.fillText('EMBERFALL · 原创生存游戏 · 小李子', VIEW.width / 2, 600);
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(8,6,10,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b52';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('你倒下了', VIEW.width / 2, 260);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '22px sans-serif';
  ctx.fillText(`活过了 ${state.stats.daysSurvived} 天 · 打跑 ${state.stats.wolvesBeaten} 只狼`, VIEW.width / 2, 320);
  ctx.fillStyle = PALETTE.title;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`最终得分 ${state.score}`, VIEW.width / 2, 370);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 20px sans-serif';
  const blink = 0.7 + 0.3 * Math.sin(Date.now() / 300);
  ctx.globalAlpha = blink;
  ctx.fillText('按 空格 再活一次', VIEW.width / 2, 440);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,6,10,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('已暂停', VIEW.width / 2, 340);
  ctx.font = '18px sans-serif';
  ctx.fillText('按 P 继续', VIEW.width / 2, 380);
}

/** Draw the whole frame: world under the camera, then light, then HUD. */
export function render(ctx, state, camera, mouse, time, paused) {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 22, (Math.random() - 0.5) * state.shake * 22);
  }
  ctx.translate(-camera.x, -camera.y);
  drawGround(ctx, camera, state.seed);
  // Depth order: everything sorted by its feet.
  const drawables = [];
  for (const node of state.nodes) drawables.push({ y: node.y, draw: () => drawNode(ctx, node) });
  for (const fire of state.campfires) drawables.push({ y: fire.y, draw: () => drawCampfire(ctx, fire, time) });
  for (const wall of state.walls) drawables.push({ y: wall.y, draw: () => drawWall(ctx, wall) });
  for (const wolf of state.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, wolf, time) });
  drawables.push({ y: state.player.y, draw: () => drawPlayer(ctx, state.player, state.hasTorch, state.hasSpear, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  ctx.restore();

  drawLighting(ctx, state, camera);
  drawParticles(ctx, state, camera);
  drawFloaters(ctx, state, camera);
  drawFireflies(ctx, state, camera, time);
  drawRain(ctx, state, camera);
  if (state.screen === SCREEN_PLAY) drawPlacementGhost(ctx, state, camera, mouse);
  if (state.screen !== SCREEN_OVER) drawHud(ctx, state, time);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state);
  if (state.screen === SCREEN_OVER) drawGameOver(ctx, state);
  if (paused) drawPaused(ctx);
}

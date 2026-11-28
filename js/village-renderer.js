/* ==========================================================================
   village-renderer.js — Cozy Minimalist Village, Big Central Fountain,
   Sittable Benches, Enterable House Interiors & Satisfying Stickman Motion!
   ========================================================================== */

import { HOUSES } from './ai-brain.js';

export const WORLD_BOUNDS = { minX: -470, maxX: 470, minY: -235, maxY: 250 };

const CLOUDS = [
  { x: -420, y: -325, w: 125, speed: 5.0 },
  { x: -40,  y: -360, w: 155, speed: 3.8 },
  { x: 340,  y: -315, w: 118, speed: 5.8 },
];

const TREES = [
  { x: -420, y: -155, s: 1.02, hue: '#829d76' },
  { x: -165, y: -185, s: 0.9,  hue: '#8ea881' },
  { x: 165,  y: -185, s: 0.96, hue: '#7e9973' },
  { x: 425,  y: -155, s: 1.0,  hue: '#87a17a' },
  { x: -430, y: 15,   s: 0.88, hue: '#7a956f', fruit: '#d47c5d' },
  { x: 430,  y: 20,   s: 0.92, hue: '#8ca67f' },
  { x: -415, y: 215,  s: 0.94, hue: '#7e9973' },
  { x: 415,  y: 220,  s: 0.98, hue: '#8aa47c' },
];

export const INTERIOR_SEATS = [
  { id: 'in_chair_l', x: -72, y: 42, facing: 1 },
  { id: 'in_chair_r', x: 72,  y: 42, facing: -1 },
  { id: 'in_rug',     x: 0,   y: 95, facing: 1 },
];

export function renderVillage(ctx, width, height, camera, state, time) {
  if (state.activeHouseId) {
    const house = HOUSES.find((h) => h.id === state.activeHouseId);
    if (house) {
      renderHouseInterior(ctx, width, height, house, state, time);
      return;
    }
  }

  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#f3ede0');
  sky.addColorStop(0.42, '#f6f2e9');
  sky.addColorStop(1, '#e7e2d3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2 - camera.x * camera.zoom, height / 2 - camera.y * camera.zoom);
  ctx.scale(camera.zoom, camera.zoom);

  // Soft sun & drifting clouds
  ctx.fillStyle = 'rgba(232, 198, 128, 0.34)';
  ctx.beginPath();
  ctx.arc(280, -315, 46, 0, Math.PI * 2);
  ctx.fill();

  for (const c of CLOUDS) {
    const cx = ((c.x + time * c.speed + 700) % 1400) - 700;
    drawCloud(ctx, cx, c.y, c.w);
  }

  drawHills(ctx);
  drawPaths(ctx);

  // Mirror Pond (bottom-right) + Wooden Bench
  drawPondAndBench(ctx, 210, 175, time);

  // Campfire + Log Benches (bottom-left center)
  drawCampfire(ctx, -65, 185, time);

  // Bakery outdoor café table & chairs
  drawCafeSet(ctx, -205, -62);

  // Dust puffs from footsteps & drops!
  drawDustPuffs(ctx, state.puffs || []);

  // Depth-sorted world: Big Central Fountain, Houses, Windmill, Trees & Outside Villagers!
  const drawables = [];
  drawables.push({ y: 8, draw: () => drawBigFountain(ctx, 0, 10, time) });
  drawables.push({ y: -195, draw: () => drawWindmill(ctx, 0, -215, time) });

  for (const h of HOUSES) {
    const insideCount = state.villagers.filter((v) => v.insideHouseId === h.id).length;
    drawables.push({
      y: h.y + h.h * 0.42,
      draw: () => drawCottage(ctx, h, time, { hovered: state.hoveredHouseId === h.id, insideCount }),
    });
  }
  for (const t of TREES) {
    drawables.push({ y: t.y, draw: () => drawTree(ctx, t, time) });
  }
  for (const v of state.villagers) {
    if (v.insideHouseId) continue;
    drawables.push({
      y: v.y,
      draw: () => drawStickman(ctx, v, time, {
        selected: state.selectedId === v.id,
        controlled: state.controlledId === v.id,
        hovered: state.hoveredId === v.id,
      }),
    });
  }

  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();

  // Floating speech ribbons & falling letters (outside villagers only)
  state.fallingText.draw(ctx);

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
   Cozy Minimalist House Interior Room View!
   ========================================================================== */
function renderHouseInterior(ctx, width, height, house, state, time) {
  ctx.save();
  ctx.fillStyle = '#e9e2d3';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2, height / 2 + 12);
  const s = Math.min(width / 640, height / 460, 1.32);
  ctx.scale(s, s);

  // Room outer shadow
  ctx.fillStyle = 'rgba(34, 33, 30, 0.1)';
  ctx.beginPath();
  ctx.roundRect(-245, -165, 490, 335, 18);
  ctx.fill();

  // Warm cream wall (upper half)
  ctx.fillStyle = '#faf7f0';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-240, -170, 480, 330, 16);
  ctx.fill();
  ctx.stroke();

  // Warm wooden floor (lower half)
  ctx.fillStyle = '#e7d9c2';
  ctx.beginPath();
  ctx.roundRect(-239, -20, 478, 179, [0, 0, 15, 15]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.lineWidth = 1;
  for (let fy = 10; fy < 155; fy += 24) {
    ctx.beginPath();
    ctx.moveTo(-238, fy); ctx.lineTo(238, fy);
    ctx.stroke();
  }

  // Wall baseboard
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-239, -20); ctx.lineTo(239, -20);
  ctx.stroke();

  // Sunlit window looking out at the village sky
  ctx.fillStyle = '#dfeae2';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-48, -135, 96, 68, 8);
  ctx.fill();
  ctx.stroke();
  // Soft cloud in window
  ctx.fillStyle = 'rgba(255,253,248,0.85)';
  ctx.beginPath();
  ctx.arc(-10 + Math.sin(time * 0.4) * 8, -104, 12, 0, Math.PI * 2);
  ctx.arc(4 + Math.sin(time * 0.4) * 8, -107, 14, 0, Math.PI * 2);
  ctx.fill();
  // Window mullions
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -135); ctx.lineTo(0, -67);
  ctx.moveTo(-48, -101); ctx.lineTo(48, -101);
  ctx.stroke();

  // House-specific charming prop on left wall!
  drawInteriorProp(ctx, house);

  // Woven minimalist rug
  ctx.fillStyle = house.rug;
  ctx.strokeStyle = 'rgba(34, 33, 30, 0.14)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 62, 128, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cozy round wooden table & two sittable chairs
  ctx.fillStyle = '#c8aa83';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.6;
  // Left & Right chairs
  for (const cx of [-72, 72]) {
    ctx.beginPath();
    ctx.roundRect(cx - 14, 28, 28, 16, 4);
    ctx.fill(); ctx.stroke();
  }
  // Center table
  ctx.fillStyle = '#d6bc98';
  ctx.beginPath();
  ctx.ellipse(0, 42, 34, 16, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Room title watermark
  ctx.font = '400 18px "Instrument Serif", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(34, 33, 30, 0.52)';
  ctx.fillText(house.name, 0, -146);

  // Draw villagers currently inside this house!
  const insiders = state.villagers.filter((v) => v.insideHouseId === house.id);
  insiders.sort((a, b) => a.y - b.y);
  for (const v of insiders) {
    drawStickman(ctx, v, time, {
      selected: state.selectedId === v.id,
      controlled: state.controlledId === v.id,
      hovered: state.hoveredId === v.id,
      scale: 1.25,
    });
  }

  state.fallingText.draw(ctx);

  ctx.restore();
  ctx.restore();
}

function drawInteriorProp(ctx, house) {
  ctx.save();
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.6;
  if (house.prop === 'oven') {
    ctx.fillStyle = '#d9b5a6';
    ctx.beginPath();
    ctx.roundRect(-195, -108, 66, 88, [14, 14, 2, 2]);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e0894f';
    ctx.beginPath();
    ctx.roundRect(-178, -62, 32, 24, [12, 12, 2, 2]);
    ctx.fill(); ctx.stroke();
  } else if (house.prop === 'books') {
    ctx.fillStyle = '#c8aa83';
    ctx.fillRect(-198, -120, 68, 100);
    ctx.strokeRect(-198, -120, 68, 100);
    for (let row = 0; row < 3; row++) {
      const y = -94 + row * 28;
      ctx.beginPath(); ctx.moveTo(-198, y); ctx.lineTo(-130, y); ctx.stroke();
      ctx.fillStyle = ['#5d7c94', '#c96d51', '#6f8a6e', '#c99b49'][row % 4];
      ctx.fillRect(-190, y - 18, 10, 18);
      ctx.fillRect(-176, y - 20, 12, 20);
      ctx.fillRect(-158, y - 16, 10, 16);
    }
  } else if (house.prop === 'easel') {
    ctx.beginPath();
    ctx.moveTo(-175, -20); ctx.lineTo(-160, -105); ctx.lineTo(-145, -20);
    ctx.stroke();
    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(-182, -98, 44, 38);
    ctx.strokeRect(-182, -98, 44, 38);
    ctx.fillStyle = '#8c7399';
    ctx.beginPath(); ctx.arc(-160, -79, 10, 0, Math.PI * 2); ctx.fill();
  } else {
    // Potted plants
    ctx.fillStyle = '#c96d51';
    ctx.beginPath(); ctx.roundRect(-180, -48, 28, 28, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6f8a6e';
    ctx.beginPath();
    ctx.arc(-166, -62, 16, 0, Math.PI * 2);
    ctx.arc(-176, -54, 11, 0, Math.PI * 2);
    ctx.arc(-156, -54, 11, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/* ==========================================================================
   Minimap Renderer
   ========================================================================== */
export function renderMinimap(mctx, w, h, state, camera) {
  mctx.clearRect(0, 0, w, h);
  mctx.fillStyle = '#c8d6b8';
  mctx.fillRect(0, 0, w, h);

  const mapX = (wx) => ((wx - WORLD_BOUNDS.minX) / (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX)) * (w - 16) + 8;
  const mapY = (wy) => ((wy - WORLD_BOUNDS.minY) / (WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY)) * (h - 16) + 8;

  // Big central fountain blip
  mctx.fillStyle = '#9bb8c4';
  mctx.beginPath();
  mctx.arc(mapX(0), mapY(10), 8, 0, Math.PI * 2);
  mctx.fill();

  // Houses
  mctx.fillStyle = '#8e8474';
  for (const pt of HOUSES) {
    mctx.fillRect(mapX(pt.x) - 3, mapY(pt.y) - 3, 6, 6);
  }

  // Villagers
  for (const v of state.villagers) {
    if (v.insideHouseId) continue;
    const px = mapX(v.x);
    const py = mapY(v.y);
    if (v.isSpeaking) {
      mctx.strokeStyle = v.color;
      mctx.lineWidth = 1.5;
      mctx.beginPath();
      mctx.arc(px, py, 5.5, 0, Math.PI * 2);
      mctx.stroke();
    }
    mctx.fillStyle = v.id === state.controlledId ? '#22211e' : v.color;
    mctx.beginPath();
    mctx.arc(px, py, v.id === state.selectedId || v.id === state.controlledId ? 3.5 : 2.6, 0, Math.PI * 2);
    mctx.fill();
  }

  const halfW = (window.innerWidth / 2) / camera.zoom;
  const halfH = (window.innerHeight / 2) / camera.zoom;
  const x1 = mapX(camera.x - halfW);
  const y1 = mapY(camera.y - halfH);
  const x2 = mapX(camera.x + halfW);
  const y2 = mapY(camera.y + halfH);
  mctx.strokeStyle = 'rgba(34, 33, 30, 0.42)';
  mctx.lineWidth = 1.2;
  mctx.strokeRect(x1, y1, Math.max(8, x2 - x1), Math.max(6, y2 - y1));
}

function drawCloud(ctx, x, y, w) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 253, 248, 0.78)';
  ctx.beginPath();
  ctx.arc(x - w * 0.25, y, w * 0.18, 0, Math.PI * 2);
  ctx.arc(x, y - w * 0.07, w * 0.24, 0, Math.PI * 2);
  ctx.arc(x + w * 0.26, y, w * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHills(ctx) {
  ctx.fillStyle = '#d3ddc4';
  ctx.beginPath();
  ctx.moveTo(-900, -170);
  ctx.quadraticCurveTo(-300, -310, 120, -210);
  ctx.quadraticCurveTo(500, -280, 900, -160);
  ctx.lineTo(900, 560);
  ctx.lineTo(-900, 560);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#c5d3b5';
  ctx.beginPath();
  ctx.moveTo(-900, -110);
  ctx.quadraticCurveTo(-220, -240, 200, -155);
  ctx.quadraticCurveTo(540, -210, 900, -100);
  ctx.lineTo(900, 560);
  ctx.lineTo(-900, 560);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#b9c9a8';
  ctx.beginPath();
  ctx.ellipse(0, 60, 520, 255, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPaths(ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#e4dac5';
  ctx.lineWidth = 30;

  ctx.beginPath();
  ctx.moveTo(-310, -50); ctx.quadraticCurveTo(-155, -20, 0, 12);
  ctx.moveTo(315, -55);  ctx.quadraticCurveTo(160, -20, 0, 12);
  ctx.moveTo(-320, 155); ctx.quadraticCurveTo(-165, 95, 0, 12);
  ctx.moveTo(315, 155);  ctx.quadraticCurveTo(165, 95, 0, 12);
  ctx.moveTo(0, 12);     ctx.lineTo(0, -175);
  ctx.moveTo(0, 12);     ctx.quadraticCurveTo(-35, 115, -65, 185);
  ctx.stroke();

  // Wide cozy stone plaza around the BIG fountain
  ctx.fillStyle = '#e8dfcd';
  ctx.beginPath();
  ctx.ellipse(0, 16, 116, 70, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/* ==========================================================================
   BIG Centerpiece Multi-Tiered Town Square Fountain!
   ========================================================================== */
function drawBigFountain(ctx, x, y, time) {
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(34, 33, 30, 0.1)';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 78, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wide stone sitting basin (outer rim)
  ctx.fillStyle = '#dcd3c1';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, 72, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Shimmering water pool
  ctx.fillStyle = '#8fb3c2';
  ctx.beginPath();
  ctx.ellipse(x, y - 2, 58, 29, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expanding water ripples
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.55)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 2; i++) {
    const r = 14 + ((time * 12 + i * 18) % 36);
    ctx.globalAlpha = (1 - r / 50) * 0.65;
    ctx.beginPath();
    ctx.ellipse(x, y - 2, r, r * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Stone center pillar & upper bowl
  ctx.fillStyle = '#e7dfd0';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 34, 20, 32, 4);
  ctx.fill(); ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(x, y - 32, 26, 11, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#9bbcc9';
  ctx.beginPath();
  ctx.ellipse(x, y - 33, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top finial spout
  ctx.fillStyle = '#e7dfd0';
  ctx.beginPath();
  ctx.roundRect(x - 5, y - 48, 10, 16, 4);
  ctx.fill(); ctx.stroke();

  // Graceful animated water arcs cascading from both tiers!
  const pulse = Math.sin(time * 5.2) * 2.2;
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.88)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    // Upper arcs
    ctx.beginPath();
    ctx.moveTo(x, y - 48);
    ctx.quadraticCurveTo(x + dir * 13, y - 62 - pulse, x + dir * 18, y - 34);
    ctx.stroke();
    // Lower arcs splashing into main basin
    ctx.beginPath();
    ctx.moveTo(x + dir * 22, y - 30);
    ctx.quadraticCurveTo(x + dir * 36, y - 24 - pulse * 0.6, x + dir * 42, y - 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPondAndBench(ctx, x, y, time) {
  ctx.save();
  ctx.fillStyle = '#dcd4be';
  ctx.beginPath();
  ctx.ellipse(x, y, 66, 36, -0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#9bb8c4';
  ctx.beginPath();
  ctx.ellipse(x, y, 58, 30, -0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(250, 247, 240, 0.55)';
  ctx.lineWidth = 1.4;
  const r = 8 + ((time * 8) % 22);
  ctx.globalAlpha = (1 - r / 30) * 0.6;
  ctx.beginPath();
  ctx.ellipse(x + 6, y, r, r * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Sittable wooden park bench cleanly on the grass beside the pond (112..138, 184)
  ctx.fillStyle = '#c8aa83';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(100, 176, 50, 12, 3);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawCafeSet(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = '#efe7d6';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.5;
  // Two café stools
  ctx.beginPath(); ctx.arc(x - 17, y, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 17, y, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Round table
  ctx.fillStyle = '#d6bc98';
  ctx.beginPath(); ctx.arc(x, y - 3, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawCampfire(ctx, x, y, time) {
  ctx.save();
  // Sittable log benches
  ctx.fillStyle = '#a48766';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - 52, y - 4, 22, 9, 4);
  ctx.roundRect(x + 30, y - 4, 22, 9, 4);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#a8a296';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 14, y + Math.sin(a) * 7, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const flick = Math.sin(time * 9) * 2.2;
  ctx.fillStyle = '#e0894f';
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.quadraticCurveTo(x - 4, y - 16 - flick, x, y - 19 - flick);
  ctx.quadraticCurveTo(x + 5, y - 15 - flick, x + 7, y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f5d27a';
  ctx.beginPath();
  ctx.moveTo(x - 3.5, y);
  ctx.quadraticCurveTo(x, y - 10 - flick * 0.5, x + 3.5, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWindmill(ctx, x, y, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath(); ctx.ellipse(x, y + 36, 32, 9, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#f7f3e9';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 22, y + 34); ctx.lineTo(x - 14, y - 28);
  ctx.lineTo(x + 14, y - 28); ctx.lineTo(x + 22, y + 34);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#c99b49';
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 26); ctx.lineTo(x, y - 46); ctx.lineTo(x + 18, y - 26);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  ctx.save();
  ctx.translate(x, y - 20);
  ctx.rotate(time * 0.55);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = '#2c2a26'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -38); ctx.stroke();
    ctx.fillStyle = 'rgba(248, 244, 236, 0.85)';
    ctx.fillRect(2, -36, 9, 24);
    ctx.strokeRect(2, -36, 9, 24);
  }
  ctx.fillStyle = '#2c2a26';
  ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawCottage(ctx, c, time, { hovered = false, insideCount = 0 } = {}) {
  ctx.save();
  const { x, y, w, h, roof, wall } = c;

  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.46, w * 0.6, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chimney smoke
  const cx = x + w * 0.24;
  const cy = y - h * 0.72;
  ctx.fillStyle = '#d4c9b8';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.fillRect(cx, cy, 11, 20);
  ctx.strokeRect(cx, cy, 11, 20);
  for (let i = 0; i < 2; i++) {
    const p = ((time * 0.45 + i * 0.5) % 1);
    ctx.fillStyle = `rgba(250, 247, 240, ${(1 - p) * 0.55})`;
    ctx.beginPath();
    ctx.arc(cx + 5 + Math.sin(p * 4 + i) * 5, cy - 6 - p * 24, 3.5 + p * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = wall;
  ctx.strokeStyle = hovered ? roof : '#2c2a26';
  ctx.lineWidth = hovered ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 5);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = roof;
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 9, y - h / 2 + 2);
  ctx.lineTo(x, y - h / 2 - 36);
  ctx.lineTo(x + w / 2 + 9, y - h / 2 + 2);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Door (warms up on hover to invite clicking inside!)
  ctx.fillStyle = hovered ? '#7a5d42' : '#5c4e41';
  ctx.beginPath();
  ctx.roundRect(x - 9, y + h / 2 - 26, 18, 26, [9, 9, 0, 0]);
  ctx.fill();

  ctx.fillStyle = insideCount > 0 ? '#ffe599' : '#f3d999';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x + w * 0.16, y - 6, 16, 16, 3);
  ctx.fill(); ctx.stroke();

  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = hovered ? '#22211e' : 'rgba(34, 33, 30, 0.52)';
  const tag = hovered ? `Click to enter ${c.name}` : (insideCount > 0 ? `${c.name} (${insideCount} inside)` : c.name);
  ctx.fillText(tag, x, y + h / 2 + 16);
  ctx.restore();
}

function drawTree(ctx, t, time) {
  ctx.save();
  const sway = Math.sin(time * 1.4 + t.x * 0.03) * 2.2;
  ctx.translate(t.x, t.y);
  ctx.scale(t.s, t.s);
  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath(); ctx.ellipse(0, 3, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a4036'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(sway * 0.4, -26); ctx.stroke();
  ctx.fillStyle = t.hue; ctx.strokeStyle = '#2c2a26'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(sway, -40, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (t.fruit) {
    ctx.fillStyle = t.fruit;
    ctx.beginPath();
    ctx.arc(sway - 7, -36, 3.2, 0, Math.PI * 2);
    ctx.arc(sway + 8, -44, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDustPuffs(ctx, puffs) {
  ctx.save();
  for (const p of puffs) {
    ctx.globalAlpha = p.alpha * 0.45;
    ctx.fillStyle = '#faf7f0';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ==========================================================================
   R.E.P.O. Flapping Stickman with Springy Hop-Step, Sitting Pose & Pick-Up!
   ========================================================================== */
export function drawStickman(ctx, v, time, { selected = false, controlled = false, hovered = false, scale = 1 } = {}) {
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.scale(scale, scale);

  const picked = !!v.isPickedUp;
  const sitting = !picked && !!v.isSitting;
  const liftY = picked ? 20 : 0;
  const moving = !picked && !sitting && Math.hypot((v.targetX ?? v.x) - v.x, (v.targetY ?? v.y) - v.y) > 3;
  const hop = moving ? Math.abs(Math.sin(v.walkPhase || 0)) : 0;
  const stride = picked ? Math.sin(time * 16) * 0.85 : (moving ? Math.sin(v.walkPhase || 0) : 0);
  const bob = picked ? Math.sin(time * 8) * 1.4 : (moving ? hop * 4.6 : Math.sin(time * 2.4 + (v.x || 0) * 0.05) * 0.8);
  const dir = v.facing >= 0 ? 1 : -1;

  // Subtle squash & stretch on springy footsteps!
  const scaleX = moving ? 1 + (0.5 - hop) * 0.08 : 1;
  const scaleY = moving ? 1 - (0.5 - hop) * 0.08 : 1;

  // Ground shadow
  ctx.fillStyle = picked ? 'rgba(34, 33, 30, 0.09)' : 'rgba(34, 33, 30, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 2, picked ? 9 : 12, picked ? 3.2 : 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (v.isSpeaking) {
    const pulse = (time * 1.8) % 1;
    ctx.strokeStyle = v.color;
    ctx.globalAlpha = (1 - pulse) * 0.55;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 2, 15 + pulse * 14, 6 + pulse * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (selected || controlled || hovered) {
    ctx.strokeStyle = controlled ? '#6f8a6e' : (selected ? v.color : 'rgba(34, 33, 30, 0.25)');
    ctx.lineWidth = selected || controlled ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, 17, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.scale(scaleX, scaleY);

  const sitDrop = sitting ? 6 : 0;
  const hipY = -16 - bob - liftY + sitDrop;
  const shoulderY = -31 - bob - liftY + sitDrop;
  const headY = -44 - bob - liftY + sitDrop;
  const headR = 12.5;

  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs (sitting bent knees, dangling kick, or springy walk!)
  ctx.beginPath();
  if (sitting) {
    const swing = Math.sin(time * 2.8 + (v.x || 0)) * 2.2;
    // Left bent leg
    ctx.moveTo(0, hipY); ctx.lineTo(dir * 7, hipY + 3); ctx.lineTo(dir * 9 + swing, hipY + 12);
    // Right bent leg
    ctx.moveTo(0, hipY); ctx.lineTo(dir * 4, hipY + 4); ctx.lineTo(dir * 5 - swing, hipY + 12);
  } else {
    ctx.moveTo(0, hipY); ctx.lineTo(-stride * 7.5 - 2.5, -liftY);
    ctx.moveTo(0, hipY); ctx.lineTo(stride * 7.5 + 2.5, -liftY);
  }
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.moveTo(0, hipY); ctx.lineTo(0, shoulderY);
  ctx.stroke();

  // Arms
  const talkWave = v.isSpeaking ? Math.sin(time * 11) * 4.5 : 0;
  ctx.beginPath();
  if (picked) {
    const flail = Math.sin(time * 18) * 3.5;
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(-10, shoulderY - 6 + flail);
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(10, shoulderY - 6 - flail);
  } else if (sitting) {
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(-6, shoulderY + 11);
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(dir * 8, shoulderY + 10 + talkWave * 0.5);
  } else {
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(-8 - stride * 4.5, shoulderY + 13 - talkWave * 0.5);
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(8 + stride * 4.5, shoulderY + 13 + talkWave);
  }
  ctx.stroke();

  // Thinking dots while MIMIC synthesizes
  if (v.isThinking && !v.isSpeaking) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const bounce = Math.sin(time * 6 - i * 0.7) * 2.5;
      ctx.fillStyle = 'rgba(34, 33, 30, 0.55)';
      ctx.beginPath();
      ctx.arc(-6 + i * 6, headY - 22 + bounce, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (v.accessory === 'scarf') {
    ctx.fillStyle = v.color;
    ctx.strokeStyle = '#22211e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-7, shoulderY - 1, 14, 5, 2.5);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4 * dir, shoulderY + 3);
    ctx.lineTo(-7 * dir, shoulderY + 12);
    ctx.lineTo(-2 * dir, shoulderY + 11);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Clean R.E.P.O. Hinged Circular Head (NO black fill behind!)
  const flap = Math.max(0, Math.min(1, v.mouthAngle || 0));
  const openRad = flap * 0.8;

  ctx.save();
  ctx.translate(0, headY);

  // Lower jaw
  ctx.fillStyle = '#faf7f0';
  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0.08, Math.PI - 0.08);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Hinged upper dome
  const hingeX = -headR * 0.88 * dir;
  const hingeY = 1.2;
  ctx.save();
  ctx.translate(hingeX, hingeY);
  ctx.rotate(-openRad * dir);
  ctx.translate(-hingeX, -hingeY);

  ctx.fillStyle = '#faf7f0';
  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, headR, Math.PI - 0.08, 0.08);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  const blinking = (v.blinkTimer || 0) < 0.12;
  ctx.fillStyle = '#22211e';
  const eyeX1 = dir * 2.2;
  const eyeX2 = dir * 6.8;
  const eyeY = -3.6;
  if (blinking) {
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(eyeX1 - 1.5, eyeY); ctx.lineTo(eyeX1 + 1.5, eyeY);
    ctx.moveTo(eyeX2 - 1.5, eyeY); ctx.lineTo(eyeX2 + 1.5, eyeY);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(eyeX1, eyeY, 1.55, 0, Math.PI * 2);
    ctx.arc(eyeX2, eyeY, 1.55, 0, Math.PI * 2);
    ctx.fill();
  }

  drawAccessory(ctx, v.accessory, v.color, headR, dir);
  ctx.restore();
  ctx.restore();
  ctx.restore(); // end squash/stretch

  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = 'rgba(248, 244, 236, 0.9)';
  ctx.strokeText(v.name, 0, 16);
  ctx.fillStyle = v.color || '#22211e';
  ctx.fillText(v.name, 0, 16);
  ctx.restore();
}

function drawAccessory(ctx, acc, color, r, dir) {
  if (!acc || acc === 'none' || acc === 'scarf') return;
  ctx.save();
  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 1.6;
  ctx.fillStyle = color;

  if (acc === 'beanie') {
    ctx.beginPath(); ctx.arc(0, -3, r * 0.96, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -r - 2.5, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (acc === 'cap') {
    ctx.beginPath(); ctx.arc(0, -3, r * 0.95, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dir * 2, -4); ctx.lineTo(dir * (r + 5), -3); ctx.lineTo(dir * (r + 3), -6); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (acc === 'beret') {
    ctx.beginPath(); ctx.ellipse(-dir * 2, -r + 1, r * 1.05, 5, -0.18 * dir, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (acc === 'glasses') {
    ctx.strokeStyle = color; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(dir * 2.2, -3.6, 3.2, 0, Math.PI * 2); ctx.arc(dir * 6.8, -3.6, 3.2, 0, Math.PI * 2); ctx.stroke();
  } else if (acc === 'sprout') {
    ctx.strokeStyle = '#557353'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, -r - 7, 3, -r - 10); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(-3.5, -r - 7, 4, 2.2, -0.5, 0, Math.PI * 2); ctx.ellipse(4.5, -r - 9, 4.2, 2.2, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (acc === 'headphones') {
    ctx.strokeStyle = '#22211e'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -1, r + 1.5, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(-r - 3, -5, 4.5, 8, 2); ctx.roundRect(r - 1.5, -5, 4.5, 8, 2); ctx.fill(); ctx.stroke();
  } else if (acc === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-7, -r + 1); ctx.lineTo(-8, -r - 7); ctx.lineTo(-3, -r - 3);
    ctx.lineTo(0, -r - 9); ctx.lineTo(3, -r - 3); ctx.lineTo(8, -r - 7); ctx.lineTo(7, -r + 1);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

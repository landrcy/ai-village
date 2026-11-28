/* ==========================================================================
   village-renderer.js — Expanded Warm Minimalist 2D Village & R.E.P.O. Stickmen
   World size: [-960..960, -450..450] with Town Square Fountain, Windmill Hill,
   Bakery & Café, Grand Archive, Art Studio, Sunlit Greenhouse, Music Gazebo,
   Mirror Pond + Wooden Bridge, Orchard Grove, and Meadow Campfire!
   ========================================================================== */

export const WORLD_BOUNDS = { minX: -920, maxX: 920, minY: -410, maxY: 410 };

const CLOUDS = [
  { x: -780, y: -510, w: 145, speed: 5.5 },
  { x: -320, y: -560, w: 175, speed: 4.2 },
  { x: 180,  y: -520, w: 135, speed: 6.4 },
  { x: 640,  y: -555, w: 160, speed: 4.8 },
  { x: 980,  y: -495, w: 125, speed: 5.8 },
];

const TREES = [
  // Orchard Grove (West)
  { x: -820, y: -30,  s: 1.05, hue: '#7f9a74', fruit: '#d47c5d' },
  { x: -760, y: 85,   s: 0.96, hue: '#8aa47c', fruit: '#d9a452' },
  { x: -690, y: -45,  s: 0.92, hue: '#7b966f', fruit: '#d47c5d' },
  { x: -640, y: 115,  s: 1.02, hue: '#8ca67f', fruit: '#d9a452' },
  { x: -835, y: 155,  s: 0.88, hue: '#7b966f', fruit: '#d47c5d' },
  // Perimeter & Hill Trees
  { x: -530, y: -195, s: 1.08, hue: '#829d76' },
  { x: -465, y: -230, s: 0.84, hue: '#77926b' },
  { x: -245, y: -255, s: 0.95, hue: '#90aa83' },
  { x: 165,  y: -270, s: 1.1,  hue: '#7e9973' },
  { x: 470,  y: -255, s: 0.94, hue: '#8aa47c' },
  { x: 810,  y: -175, s: 1.05, hue: '#7b966f' },
  { x: 840,  y: 35,   s: 0.92, hue: '#8ca67f' },
  { x: 780,  y: 235,  s: 1.0,  hue: '#7a956f' },
  { x: 495,  y: 310,  s: 0.9,  hue: '#8aa47c' },
  { x: -610, y: 300,  s: 0.96, hue: '#7e9973' },
  { x: -310, y: 345,  s: 0.86, hue: '#8fa882' },
  { x: 45,   y: 385,  s: 0.95, hue: '#7c9770' },
];

const COTTAGES = [
  { x: -395, y: -135, w: 104, h: 66, roof: '#c96d51', wall: '#f8f3e8', label: 'Bakery', chimney: true, extra: 'cafe' },
  { x: 405,  y: -175, w: 112, h: 70, roof: '#5d7c94', wall: '#f6f2e8', label: 'Grand Archive', chimney: false, extra: 'bench' },
  { x: -455, y: 135,  w: 94,  h: 60, roof: '#8c7399', wall: '#f8f4ea', label: 'Art Studio', chimney: true, extra: 'easel' },
];

export function renderVillage(ctx, width, height, camera, state, time) {
  ctx.save();

  // 1. Warm paper-cream sky
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#f3ede0');
  sky.addColorStop(0.42, '#f6f2e9');
  sky.addColorStop(1, '#e7e2d3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2 - camera.x * camera.zoom, height / 2 - camera.y * camera.zoom);
  ctx.scale(camera.zoom, camera.zoom);

  // 2. Soft sun & drifting clouds
  ctx.fillStyle = 'rgba(232, 198, 128, 0.34)';
  ctx.beginPath();
  ctx.arc(460, -510, 56, 0, Math.PI * 2);
  ctx.fill();

  for (const c of CLOUDS) {
    const cx = ((c.x + time * c.speed + 1200) % 2400) - 1200;
    drawCloud(ctx, cx, c.y, c.w);
  }

  // 3. Layered soft sage hills across the expanded world
  drawHills(ctx);

  // 4. Winding village lanes connecting all 11 landmarks
  drawPaths(ctx);

  // 5. Expanded Mirror Pond + Wooden Footbridge
  drawPondAndBridge(ctx, 355, 175, time);

  // 6. Town Square Fountain
  drawFountain(ctx, 0, 12, time);

  // 7. Meadow Campfire & Log Benches
  drawCampfire(ctx, -145, 232, time);

  // 8. Wildflower patches in South Meadow & Orchard
  drawWildflowers(ctx, time);

  // 9. Depth-sorted landmarks, trees & villagers
  const drawables = [];
  for (const c of COTTAGES) {
    drawables.push({ y: c.y + c.h * 0.4, draw: () => drawCottage(ctx, c, time) });
  }
  drawables.push({ y: -300, draw: () => drawWindmill(ctx, -70, -335, time) });
  drawables.push({ y: -265, draw: () => drawGreenhouse(ctx, 645, -295) });
  drawables.push({ y: 60,   draw: () => drawGazebo(ctx, 685, 35, time) });

  for (const t of TREES) {
    drawables.push({ y: t.y, draw: () => drawTree(ctx, t, time) });
  }
  for (const v of state.villagers) {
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

  // 10. Crisp floating speech ribbons & falling letters on top!
  state.fallingText.draw(ctx);

  ctx.restore();
  ctx.restore();
}

/* ==========================================================================
   Minimap Renderer (Interactive Bird's-Eye Village Compass)
   ========================================================================== */
export function renderMinimap(mctx, w, h, state, camera) {
  mctx.clearRect(0, 0, w, h);

  // Warm meadow ground
  mctx.fillStyle = '#c8d6b8';
  mctx.fillRect(0, 0, w, h);

  const mapX = (wx) => ((wx - WORLD_BOUNDS.minX) / (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX)) * (w - 16) + 8;
  const mapY = (wy) => ((wy - WORLD_BOUNDS.minY) / (WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY)) * (h - 16) + 8;

  // Pond blip
  mctx.fillStyle = '#9bb8c4';
  mctx.beginPath();
  mctx.ellipse(mapX(355), mapY(175), 11, 6, 0, 0, Math.PI * 2);
  mctx.fill();

  // Town square blip
  mctx.fillStyle = '#e7decb';
  mctx.beginPath();
  mctx.arc(mapX(0), mapY(20), 6, 0, Math.PI * 2);
  mctx.fill();

  // Cottages / structures
  mctx.fillStyle = '#8e8474';
  for (const pt of [[-395, -135], [405, -175], [-455, 135], [-70, -335], [645, -295], [685, 35]]) {
    mctx.fillRect(mapX(pt[0]) - 2.5, mapY(pt[1]) - 2.5, 5, 5);
  }

  // Villager dots
  for (const v of state.villagers) {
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
    mctx.arc(px, py, v.id === state.selectedId || v.id === state.controlledId ? 3.4 : 2.5, 0, Math.PI * 2);
    mctx.fill();
  }

  // Current camera viewport box
  const halfW = (window.innerWidth / 2) / camera.zoom;
  const halfH = (window.innerHeight / 2) / camera.zoom;
  const x1 = mapX(camera.x - halfW);
  const y1 = mapY(camera.y - halfH);
  const x2 = mapX(camera.x + halfW);
  const y2 = mapY(camera.y + halfH);
  mctx.strokeStyle = 'rgba(34, 33, 30, 0.45)';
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
  ctx.moveTo(-1450, -290);
  ctx.quadraticCurveTo(-550, -490, 140, -350);
  ctx.quadraticCurveTo(780, -470, 1450, -280);
  ctx.lineTo(1450, 760);
  ctx.lineTo(-1450, 760);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#c5d3b5';
  ctx.beginPath();
  ctx.moveTo(-1450, -220);
  ctx.quadraticCurveTo(-360, -400, 320, -270);
  ctx.quadraticCurveTo(860, -360, 1450, -200);
  ctx.lineTo(1450, 780);
  ctx.lineTo(-1450, 780);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#b9c9a8';
  ctx.beginPath();
  ctx.ellipse(0, 150, 1020, 390, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPaths(ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#e4dac5';
  ctx.lineWidth = 34;

  // Main East-West avenue: Orchard -> Bakery -> Square -> Gazebo
  ctx.beginPath();
  ctx.moveTo(-740, 40);
  ctx.quadraticCurveTo(-540, -35, -380, -70);
  ctx.quadraticCurveTo(-190, -10, 0, 20);
  ctx.quadraticCurveTo(220, 45, 390, -110);
  ctx.moveTo(0, 20);
  ctx.quadraticCurveTo(320, 75, 680, 75);
  ctx.stroke();

  // Secondary trails to Studio, Campfire, Windmill, Greenhouse, South Meadow
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(-380, -70);
  ctx.quadraticCurveTo(-460, 60, -440, 195);
  ctx.moveTo(0, 20);
  ctx.quadraticCurveTo(-80, 140, -145, 230);
  ctx.moveTo(0, 20);
  ctx.quadraticCurveTo(-35, -135, -70, -285);
  ctx.moveTo(390, -110);
  ctx.quadraticCurveTo(530, -170, 640, -250);
  ctx.moveTo(0, 20);
  ctx.quadraticCurveTo(100, 195, 160, 345);
  ctx.stroke();

  // Town Square plaza
  ctx.fillStyle = '#e7decb';
  ctx.beginPath();
  ctx.ellipse(0, 20, 82, 50, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawFountain(ctx, x, y, time) {
  ctx.save();
  // Outer stone basin
  ctx.fillStyle = '#d9d0be';
  ctx.strokeStyle = '#3b3730';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(x, y, 26, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Water
  ctx.fillStyle = '#9bb8c4';
  ctx.beginPath();
  ctx.ellipse(x, y - 1, 20, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle water arc
  const pulse = Math.sin(time * 4.5) * 1.5;
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.quadraticCurveTo(x - 6, y - 18 - pulse, x - 11, y - 2);
  ctx.moveTo(x, y - 4);
  ctx.quadraticCurveTo(x + 6, y - 18 - pulse, x + 11, y - 2);
  ctx.stroke();
  ctx.restore();
}

function drawPondAndBridge(ctx, x, y, time) {
  ctx.save();
  ctx.fillStyle = '#dcd4be';
  ctx.beginPath();
  ctx.ellipse(x, y, 106, 54, -0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#9bb8c4';
  ctx.beginPath();
  ctx.ellipse(x, y, 96, 46, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Animated ripples
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.55)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 2; i++) {
    const r = 10 + ((time * 8 + i * 14) % 28);
    ctx.globalAlpha = (1 - r / 38) * 0.58;
    ctx.beginPath();
    ctx.ellipse(x - 28 + i * 56, y - 6 + i * 12, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Cozy arched wooden bridge across the north rim of the pond
  ctx.fillStyle = '#c8aa83';
  ctx.strokeStyle = '#3b3730';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 28, y - 48, 56, 18, 4);
  ctx.fill();
  ctx.stroke();
  for (let px = -18; px <= 18; px += 9) {
    ctx.beginPath();
    ctx.moveTo(x + px, y - 48);
    ctx.lineTo(x + px, y - 30);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWindmill(ctx, x, y, time) {
  ctx.save();
  // Shadow
  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(x, y + 40, 36, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tapered minimalist tower
  ctx.fillStyle = '#f7f3e9';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 38);
  ctx.lineTo(x - 16, y - 34);
  ctx.lineTo(x + 16, y - 34);
  ctx.lineTo(x + 26, y + 38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cap roof
  ctx.fillStyle = '#c99b49';
  ctx.beginPath();
  ctx.moveTo(x - 20, y - 32);
  ctx.lineTo(x, y - 54);
  ctx.lineTo(x + 20, y - 32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Door
  ctx.fillStyle = '#5c4e41';
  ctx.beginPath();
  ctx.roundRect(x - 7, y + 16, 14, 22, [7, 7, 0, 0]);
  ctx.fill();

  // Rotating blades!
  ctx.save();
  ctx.translate(x, y - 24);
  ctx.rotate(time * 0.55);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = '#2c2a26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -44);
    ctx.stroke();
    ctx.fillStyle = 'rgba(248, 244, 236, 0.85)';
    ctx.fillRect(2, -42, 10, 28);
    ctx.strokeRect(2, -42, 10, 28);
  }
  ctx.fillStyle = '#2c2a26';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(34, 33, 30, 0.48)';
  ctx.fillText('Windmill Hill', x, y + 54);
  ctx.restore();
}

function drawGreenhouse(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(x, y + 32, 54, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sunlit glass structure
  ctx.fillStyle = 'rgba(225, 240, 234, 0.78)';
  ctx.strokeStyle = '#3b4a42';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 46, y - 16, 92, 48, [26, 26, 4, 4]);
  ctx.fill();
  ctx.stroke();

  // Indoor greenery silhouettes
  ctx.fillStyle = '#7e9b76';
  ctx.beginPath();
  ctx.arc(x - 22, y + 18, 12, Math.PI, 0);
  ctx.arc(x + 2, y + 16, 15, Math.PI, 0);
  ctx.arc(x + 25, y + 19, 11, Math.PI, 0);
  ctx.fill();

  // Glass ribs
  ctx.strokeStyle = 'rgba(59, 74, 66, 0.35)';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 15); ctx.lineTo(x - 16, y + 32);
  ctx.moveTo(x + 16, y - 15); ctx.lineTo(x + 16, y + 32);
  ctx.stroke();

  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(34, 33, 30, 0.48)';
  ctx.fillText('Greenhouse', x, y + 48);
  ctx.restore();
}

function drawGazebo(ctx, x, y, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(x, y + 32, 50, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wooden floor
  ctx.fillStyle = '#d4be9e';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(x, y + 26, 44, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pillars
  ctx.lineWidth = 2.4;
  for (const px of [-32, -12, 12, 32]) {
    ctx.beginPath();
    ctx.moveTo(x + px, y + 22);
    ctx.lineTo(x + px, y - 18);
    ctx.stroke();
  }

  // Roof
  ctx.fillStyle = '#4e7a78';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 46, y - 16);
  ctx.lineTo(x, y - 48);
  ctx.lineTo(x + 46, y - 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm swaying lantern
  const sway = Math.sin(time * 2.2) * 2;
  ctx.fillStyle = '#f5d27a';
  ctx.beginPath();
  ctx.arc(x + sway, y - 8, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(34, 33, 30, 0.48)';
  ctx.fillText('Music Gazebo', x, y + 52);
  ctx.restore();
}

function drawCampfire(ctx, x, y, time) {
  ctx.save();
  // Log benches
  ctx.fillStyle = '#a48766';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x - 44, y - 4, 18, 7, 3);
  ctx.roundRect(x + 26, y - 4, 18, 7, 3);
  ctx.fill();
  ctx.stroke();

  // Stone ring
  ctx.fillStyle = '#a8a296';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 8, 4.2, 0, Math.PI * 2);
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

function drawWildflowers(ctx, time) {
  const spots = [
    [-710, 65, '#d98a73'], [-680, 95, '#e6c36c'], [-755, 20, '#faf7f0'],
    [130, 325, '#e6c36c'], [185, 355, '#d98a73'], [210, 315, '#faf7f0'],
    [-220, 290, '#e6c36c'], [520, 195, '#faf7f0'], [560, 225, '#d98a73'],
  ];
  ctx.save();
  for (const [fx, fy, col] of spots) {
    const sway = Math.sin(time * 2 + fx * 0.05) * 1.2;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(fx + sway, fy, 2.8, 0, Math.PI * 2);
    ctx.arc(fx + 5 + sway, fy + 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCottage(ctx, c, time) {
  ctx.save();
  const { x, y, w, h, roof, wall, chimney, extra } = c;

  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.46, w * 0.6, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  if (chimney) {
    const cx = x + w * 0.24;
    const cy = y - h * 0.72;
    ctx.fillStyle = '#d4c9b8';
    ctx.strokeStyle = '#2c2a26';
    ctx.lineWidth = 1.8;
    ctx.fillRect(cx, cy, 12, 22);
    ctx.strokeRect(cx, cy, 12, 22);

    for (let i = 0; i < 3; i++) {
      const p = ((time * 0.45 + i * 0.33) % 1);
      ctx.fillStyle = `rgba(250, 247, 240, ${(1 - p) * 0.55})`;
      ctx.beginPath();
      ctx.arc(cx + 6 + Math.sin(p * 4 + i) * 6, cy - 6 - p * 28, 4 + p * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = wall;
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 9, y - h / 2 + 2);
  ctx.lineTo(x, y - h / 2 - 36);
  ctx.lineTo(x + w / 2 + 9, y - h / 2 + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#5c4e41';
  ctx.beginPath();
  ctx.roundRect(x - 8, y + h / 2 - 24, 16, 24, [8, 8, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#f3d999';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x + w * 0.16, y - 6, 15, 15, 3);
  ctx.fill();
  ctx.stroke();

  // Charming exterior props
  if (extra === 'cafe') {
    ctx.fillStyle = '#efe7d6';
    ctx.strokeStyle = '#2c2a26';
    ctx.beginPath();
    ctx.arc(x + w * 0.68, y + h * 0.32, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (extra === 'easel') {
    ctx.strokeStyle = '#5c4e41';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.65, y + h * 0.45);
    ctx.lineTo(x + w * 0.72, y + h * 0.12);
    ctx.lineTo(x + w * 0.79, y + h * 0.45);
    ctx.stroke();
    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(x + w * 0.66, y + h * 0.15, 12, 10);
  }

  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(34, 33, 30, 0.48)';
  ctx.fillText(c.label, x, y + h / 2 + 16);
  ctx.restore();
}

function drawTree(ctx, t, time) {
  ctx.save();
  const sway = Math.sin(time * 1.4 + t.x * 0.03) * 2.2;
  ctx.translate(t.x, t.y);
  ctx.scale(t.s, t.s);

  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#4a4036';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(sway * 0.4, -26);
  ctx.stroke();

  ctx.fillStyle = t.hue;
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(sway, -40, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (t.fruit) {
    ctx.fillStyle = t.fruit;
    ctx.beginPath();
    ctx.arc(sway - 7, -36, 3.2, 0, Math.PI * 2);
    ctx.arc(sway + 8, -44, 3.2, 0, Math.PI * 2);
    ctx.arc(sway + 2, -31, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/* ==========================================================================
   R.E.P.O.-Style Hinged Flapping-Head Stickman
   ========================================================================== */
export function drawStickman(ctx, v, time, { selected = false, controlled = false, hovered = false, scale = 1 } = {}) {
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.scale(scale, scale);

  const picked = !!v.isPickedUp;
  const liftY = picked ? 20 : 0;
  const moving = !picked && Math.hypot((v.targetX ?? v.x) - v.x, (v.targetY ?? v.y) - v.y) > 3;
  const stride = picked ? Math.sin(time * 16) * 0.85 : (moving ? Math.sin(v.walkPhase || 0) : 0);
  const bob = picked ? Math.sin(time * 8) * 1.4 : (moving ? Math.abs(Math.cos(v.walkPhase || 0)) * 2.6 : Math.sin(time * 2.4 + (v.x || 0) * 0.05) * 0.9);
  const dir = v.facing >= 0 ? 1 : -1;

  // Ground shadow (shrinks softly when lifted!)
  ctx.fillStyle = picked ? 'rgba(34, 33, 30, 0.09)' : 'rgba(34, 33, 30, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 2, picked ? 9 : 12, picked ? 3.2 : 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle animated ring when speaking!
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

  const hipY = -16 - bob - liftY;
  const shoulderY = -31 - bob - liftY;
  const headY = -44 - bob - liftY;
  const headR = 12.5;

  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs (dangle & kick playfully when picked up like Tomodachi Life!)
  ctx.beginPath();
  ctx.moveTo(0, hipY); ctx.lineTo(-stride * 7 - 2.5, -liftY);
  ctx.moveTo(0, hipY); ctx.lineTo(stride * 7 + 2.5, -liftY);
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.moveTo(0, hipY); ctx.lineTo(0, shoulderY);
  ctx.stroke();

  // Arms (flail up playfully when picked up!)
  const talkWave = v.isSpeaking ? Math.sin(time * 11) * 4.5 : 0;
  ctx.beginPath();
  if (picked) {
    const flail = Math.sin(time * 18) * 3.5;
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(-10, shoulderY - 6 + flail);
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(10, shoulderY - 6 - flail);
  } else {
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(-8 - stride * 4, shoulderY + 13 - talkWave * 0.5);
    ctx.moveTo(0, shoulderY + 3); ctx.lineTo(8 + stride * 4, shoulderY + 13 + talkWave);
  }
  ctx.stroke();

  // Subtle animated thinking dots while MIMIC clones their voice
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
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4 * dir, shoulderY + 3);
    ctx.lineTo(-7 * dir, shoulderY + 12);
    ctx.lineTo(-2 * dir, shoulderY + 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // R.E.P.O. Hinged Circular Head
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
  ctx.fill();
  ctx.stroke();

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
  ctx.fill();
  ctx.stroke();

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

  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = selected || controlled ? '#22211e' : 'rgba(34, 33, 30, 0.65)';
  ctx.fillText(v.name, 0, 15);
  ctx.restore();
}

function drawAccessory(ctx, acc, color, r, dir) {
  if (!acc || acc === 'none' || acc === 'scarf') return;
  ctx.save();
  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 1.6;
  ctx.fillStyle = color;

  if (acc === 'beanie') {
    ctx.beginPath();
    ctx.arc(0, -3, r * 0.96, Math.PI * 1.05, Math.PI * 1.95);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r - 2.5, 3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  } else if (acc === 'cap') {
    ctx.beginPath();
    ctx.arc(0, -3, r * 0.95, Math.PI, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dir * 2, -4); ctx.lineTo(dir * (r + 5), -3); ctx.lineTo(dir * (r + 3), -6);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (acc === 'beret') {
    ctx.beginPath();
    ctx.ellipse(-dir * 2, -r + 1, r * 1.05, 5, -0.18 * dir, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  } else if (acc === 'glasses') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(dir * 2.2, -3.6, 3.2, 0, Math.PI * 2);
    ctx.arc(dir * 6.8, -3.6, 3.2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (acc === 'sprout') {
    ctx.strokeStyle = '#557353';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, -r - 7, 3, -r - 10);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(-3.5, -r - 7, 4, 2.2, -0.5, 0, Math.PI * 2);
    ctx.ellipse(4.5, -r - 9, 4.2, 2.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (acc === 'headphones') {
    ctx.strokeStyle = '#22211e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -1, r + 1.5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-r - 3, -5, 4.5, 8, 2);
    ctx.roundRect(r - 1.5, -5, 4.5, 8, 2);
    ctx.fill(); ctx.stroke();
  } else if (acc === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-7, -r + 1); ctx.lineTo(-8, -r - 7); ctx.lineTo(-3, -r - 3);
    ctx.lineTo(0, -r - 9); ctx.lineTo(3, -r - 3); ctx.lineTo(8, -r - 7); ctx.lineTo(7, -r + 1);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/* ==========================================================================
   village-renderer.js — Warm Minimalist 2D Village & R.E.P.O. Flapping Stickmen
   Circular heads with hinged upper-half talking flap + accessories that
   pivot with the head flap!
   ========================================================================== */

export const WORLD_BOUNDS = { minX: -520, maxX: 520, minY: -220, maxY: 270 };

const CLOUDS = [
  { x: -420, y: -320, w: 120, speed: 6 },
  { x: -90,  y: -355, w: 155, speed: 4.5 },
  { x: 260,  y: -310, w: 110, speed: 7.2 },
  { x: 520,  y: -345, w: 140, speed: 5.1 },
];

const TREES = [
  { x: -455, y: -95, s: 1.05, hue: '#8aa47c' },
  { x: -410, y: -120, s: 0.82, hue: '#7b966f' },
  { x: -205, y: -135, s: 0.95, hue: '#90aa83' },
  { x: 145,  y: -145, s: 1.08, hue: '#7e9973' },
  { x: 430,  y: -105, s: 0.96, hue: '#8ca67f' },
  { x: 470,  y: 25,   s: 0.88, hue: '#7a956f' },
  { x: -475, y: 120,  s: 0.92, hue: '#87a17a' },
  { x: 415,  y: 195,  s: 1.0,  hue: '#7c9770' },
  { x: -245, y: 235,  s: 0.84, hue: '#8fa882' },
];

const COTTAGES = [
  { x: -335, y: -88, w: 96, h: 62, roof: '#c96d51', wall: '#f8f3e8', label: 'Bakery', chimney: true },
  { x: 305,  y: -122, w: 102, h: 66, roof: '#5d7c94', wall: '#f6f2e8', label: 'Archive', chimney: false },
  { x: -375, y: 92,  w: 88, h: 56, roof: '#8c7399', wall: '#f8f4ea', label: 'Studio', chimney: true },
  { x: -45,  y: -195, w: 80, h: 50, roof: '#c99b49', wall: '#f7f3e9', label: 'Lookout', chimney: false },
];

export function renderVillage(ctx, width, height, camera, state, time) {
  ctx.save();

  // 1. Warm paper-cream sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#f3ede0');
  sky.addColorStop(0.45, '#f6f2e9');
  sky.addColorStop(1, '#e7e2d3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Subtle paper grain dots (very light, crisp)
  ctx.save();
  ctx.translate(width / 2 - camera.x * camera.zoom, height / 2 - camera.y * camera.zoom);
  ctx.scale(camera.zoom, camera.zoom);

  // 2. Soft sun & drifting minimalist clouds
  ctx.fillStyle = 'rgba(232, 198, 128, 0.35)';
  ctx.beginPath();
  ctx.arc(320, -320, 48, 0, Math.PI * 2);
  ctx.fill();

  for (const c of CLOUDS) {
    const cx = ((c.x + time * c.speed + 700) % 1400) - 700;
    drawCloud(ctx, cx, c.y, c.w);
  }

  // 3. Layered soft sage meadow hills
  drawHills(ctx);

  // 4. Winding warm cobblestone/sand paths connecting the village
  drawPaths(ctx);

  // 5. Reflective Mirror Pond
  drawPond(ctx, 275, 130, time);

  // 6. Cozy Meadow Campfire
  drawCampfire(ctx, -120, 178, time);

  // 7. Town Square Signpost
  drawSignpost(ctx, 18, 16);

  // 8. Depth-sorted entities: Cottages, Trees, and Villagers!
  const drawables = [];
  for (const c of COTTAGES) {
    drawables.push({ y: c.y + c.h * 0.4, draw: () => drawCottage(ctx, c, time) });
  }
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

  // 9. Floating words & satisfying falling letters on top!
  state.fallingText.draw(ctx);

  ctx.restore();
  ctx.restore();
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
  // Distant soft hill
  ctx.fillStyle = '#d3ddc4';
  ctx.beginPath();
  ctx.moveTo(-950, -140);
  ctx.quadraticCurveTo(-360, -290, 120, -190);
  ctx.quadraticCurveTo(540, -265, 950, -135);
  ctx.lineTo(950, 520);
  ctx.lineTo(-950, 520);
  ctx.closePath();
  ctx.fill();

  // Main warm sage village meadow
  ctx.fillStyle = '#c5d3b5';
  ctx.beginPath();
  ctx.moveTo(-950, -90);
  ctx.quadraticCurveTo(-240, -225, 220, -140);
  ctx.quadraticCurveTo(600, -195, 950, -80);
  ctx.lineTo(950, 560);
  ctx.lineTo(-950, 560);
  ctx.closePath();
  ctx.fill();

  // Foreground gentle meadow swell
  ctx.fillStyle = '#b9c9a8';
  ctx.beginPath();
  ctx.ellipse(0, 120, 620, 250, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPaths(ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#e4dac5';
  ctx.lineWidth = 34;

  // Main winding village lane
  ctx.beginPath();
  ctx.moveTo(-360, 110);
  ctx.quadraticCurveTo(-220, 35, -310, -40);
  ctx.quadraticCurveTo(-150, 10, 0, 42);
  ctx.quadraticCurveTo(155, 65, 285, -60);
  ctx.stroke();

  // Branch to pond & campfire
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(0, 42);
  ctx.quadraticCurveTo(-60, 125, -120, 175);
  ctx.moveTo(0, 42);
  ctx.quadraticCurveTo(135, 115, 225, 125);
  ctx.moveTo(0, 42);
  ctx.quadraticCurveTo(-18, -55, -42, -145);
  ctx.stroke();

  // Town square circle
  ctx.fillStyle = '#e7decb';
  ctx.beginPath();
  ctx.ellipse(0, 42, 68, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawPond(ctx, x, y, time) {
  ctx.save();
  // Soft shore
  ctx.fillStyle = '#dcd4be';
  ctx.beginPath();
  ctx.ellipse(x, y, 76, 40, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // Water
  ctx.fillStyle = '#9bb8c4';
  ctx.beginPath();
  ctx.ellipse(x, y, 68, 34, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // Gentle animated ripples
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.55)';
  ctx.lineWidth = 1.5;
  const r1 = 10 + ((time * 8) % 24);
  const a1 = 1 - r1 / 34;
  ctx.globalAlpha = a1 * 0.6;
  ctx.beginPath();
  ctx.ellipse(x - 14, y - 4, r1, r1 * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();

  const r2 = 8 + (((time * 8) + 12) % 24);
  const a2 = 1 - r2 / 34;
  ctx.globalAlpha = a2 * 0.55;
  ctx.beginPath();
  ctx.ellipse(x + 18, y + 6, r2, r2 * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCampfire(ctx, x, y, time) {
  ctx.save();
  // Stone ring
  ctx.fillStyle = '#a8a296';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 8, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs
  ctx.strokeStyle = '#6f553f';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 3); ctx.lineTo(x + 10, y - 3);
  ctx.moveTo(x - 9, y - 3); ctx.lineTo(x + 9, y + 3);
  ctx.stroke();

  // Warm minimalist flame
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

function drawSignpost(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = '#3b3730';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 28);
  ctx.stroke();

  ctx.fillStyle = '#efe7d6';
  ctx.strokeStyle = '#3b3730';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 16, y - 26, 32, 10, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCottage(ctx, c, time) {
  ctx.save();
  const { x, y, w, h, roof, wall, chimney } = c;

  // Ground shadow
  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.45, w * 0.58, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chimney & soft puffing smoke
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

  // Wall
  ctx.fillStyle = wall;
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.stroke();

  // Roof
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 9, y - h / 2 + 2);
  ctx.lineTo(x, y - h / 2 - 34);
  ctx.lineTo(x + w / 2 + 9, y - h / 2 + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Arched door
  ctx.fillStyle = '#5c4e41';
  ctx.beginPath();
  ctx.roundRect(x - 8, y + h / 2 - 24, 16, 24, [8, 8, 0, 0]);
  ctx.fill();

  // Warm cozy window
  ctx.fillStyle = '#f3d999';
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x + w * 0.16, y - 6, 15, 15, 3);
  ctx.fill();
  ctx.stroke();

  // Subtle cottage label
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(34, 33, 30, 0.45)';
  ctx.fillText(c.label, x, y + h / 2 + 16);

  ctx.restore();
}

function drawTree(ctx, t, time) {
  ctx.save();
  const sway = Math.sin(time * 1.4 + t.x * 0.03) * 2.2;
  ctx.translate(t.x, t.y);
  ctx.scale(t.s, t.s);

  // Shadow
  ctx.fillStyle = 'rgba(34, 33, 30, 0.08)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.strokeStyle = '#4a4036';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(sway * 0.4, -26);
  ctx.stroke();

  // Minimalist layered foliage circles
  ctx.fillStyle = t.hue;
  ctx.strokeStyle = '#2c2a26';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(sway, -40, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 253, 245, 0.16)';
  ctx.beginPath();
  ctx.arc(sway - 5, -45, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* ==========================================================================
   SIGNATURE R.E.P.O.-Style Flapping-Head Stickman Renderer!
   Used both in the main village canvas AND the Import Villager live preview!
   ========================================================================== */
export function drawStickman(ctx, v, time, { selected = false, controlled = false, hovered = false, scale = 1 } = {}) {
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.scale(scale, scale);

  const moving = Math.hypot((v.targetX ?? v.x) - v.x, (v.targetY ?? v.y) - v.y) > 3;
  const stride = moving ? Math.sin(v.walkPhase || 0) : 0;
  const bob = moving ? Math.abs(Math.cos(v.walkPhase || 0)) * 2.6 : Math.sin(time * 2.4 + (v.x || 0) * 0.05) * 0.9;
  const dir = v.facing >= 0 ? 1 : -1;

  // Ground shadow
  ctx.fillStyle = 'rgba(34, 33, 30, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Selection / Controlled ring
  if (selected || controlled || hovered) {
    ctx.strokeStyle = controlled ? '#6f8a6e' : (selected ? v.color : 'rgba(34, 33, 30, 0.25)');
    ctx.lineWidth = selected || controlled ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, 17, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const hipY = -16 - bob;
  const shoulderY = -31 - bob;
  const headY = -44 - bob;
  const headR = 12.5;

  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs
  ctx.beginPath();
  ctx.moveTo(0, hipY);
  ctx.lineTo(-stride * 7 - 2.5, 0);
  ctx.moveTo(0, hipY);
  ctx.lineTo(stride * 7 + 2.5, 0);
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.moveTo(0, hipY);
  ctx.lineTo(0, shoulderY);
  ctx.stroke();

  // Arms (expressive slight gesture when talking!)
  const talkWave = v.isSpeaking ? Math.sin(time * 11) * 4.5 : 0;
  ctx.beginPath();
  ctx.moveTo(0, shoulderY + 3);
  ctx.lineTo(-8 - stride * 4, shoulderY + 13 - talkWave * 0.5);
  ctx.moveTo(0, shoulderY + 3);
  ctx.lineTo(8 + stride * 4, shoulderY + 13 + talkWave);
  ctx.stroke();

  // Scarf sits right at the neck!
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

  // ========================================================================
  // R.E.P.O.-STYLE HINGED CIRCULAR HEAD!
  // Lower jaw/chin stays anchored; upper dome hinges up from the back!
  // ========================================================================
  const flap = Math.max(0, Math.min(1, v.mouthAngle || 0));
  const openRad = flap * 0.78; // Up to ~45 deg snappy R.E.P.O. head flap!

  ctx.save();
  ctx.translate(0, headY);

  // Dark mouth interior visible when hinged open
  if (flap > 0.04) {
    ctx.fillStyle = '#2a2422';
    ctx.beginPath();
    ctx.moveTo(-headR * dir * 0.85, 1.5);
    ctx.lineTo(headR * dir * 0.92, 1.5);
    ctx.lineTo(headR * dir * 0.82, 1.5 - Math.sin(openRad) * headR * 1.65);
    ctx.closePath();
    ctx.fill();
  }

  // Lower half of circular head (chin)
  ctx.fillStyle = '#faf7f0';
  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0.08, Math.PI - 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper half of circular head — HINGES UPWARDS FROM BACK OF HEAD!
  const hingeX = -headR * 0.88 * dir;
  const hingeY = 1.2;
  ctx.save();
  ctx.translate(hingeX, hingeY);
  ctx.rotate(-openRad * dir);
  ctx.translate(-hingeX, -hingeY);

  // Upper dome
  ctx.fillStyle = '#faf7f0';
  ctx.strokeStyle = '#22211e';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, headR, Math.PI - 0.08, 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Expressive blinking eyes on the upper dome (so they tilt up with the flap!)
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

  // Head accessories (pivot right along with the R.E.P.O. head flap!)
  drawAccessory(ctx, v.accessory, v.color, headR, dir);

  ctx.restore(); // end hinged upper dome
  ctx.restore(); // end head

  // Minimalist crisp name tag beneath feet
  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = selected || controlled ? '#22211e' : 'rgba(34, 33, 30, 0.62)';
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
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r - 2.5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'cap') {
    ctx.beginPath();
    ctx.arc(0, -3, r * 0.95, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dir * 2, -4);
    ctx.lineTo(dir * (r + 5), -3);
    ctx.lineTo(dir * (r + 3), -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'beret') {
    ctx.beginPath();
    ctx.ellipse(-dir * 2, -r + 1, r * 1.05, 5, -0.18 * dir, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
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
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, -r - 7, 3, -r - 10);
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
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-7, -r + 1);
    ctx.lineTo(-8, -r - 7);
    ctx.lineTo(-3, -r - 3);
    ctx.lineTo(0, -r - 9);
    ctx.lineTo(3, -r - 3);
    ctx.lineTo(8, -r - 7);
    ctx.lineTo(7, -r + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

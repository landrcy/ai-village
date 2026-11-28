/* ==========================================================================
   app.js — AI Village v3 (Cozy 5-Villager Cast, Big Fountain, Sitting,
   Enterable Houses, Fast Pre-Warmed MIMIC Voices & Tomodachi Drag-and-Drop!)
   ========================================================================== */

import {
  HOUSES,
  SEATS,
  LANDMARKS,
  ACCENT_COLORS,
  ACCESSORIES,
  FOUNDING_IDS,
  createFoundingVillagers,
  addMemory,
  adjustBond,
  nearestLandmark,
  generateDirectReply,
  generateConversation,
  initLocalBrain,
  onBrainStatus,
  isLocalBrainReady,
} from './ai-brain.js';
import { renderVillage, renderMinimap, drawStickman, WORLD_BOUNDS, INTERIOR_SEATS } from './village-renderer.js';
import { FallingTextSystem } from './falling-text.js';
import {
  listMimicVoices,
  getMimicVoice,
  saveQuickMimicVoice,
  previewVoiceProfile,
  stopVoicePreview,
  isPreviewPlaying,
  preloadMimicEngine,
  prewarmMimicVoices,
  getBrowserVoices,
  speakAsVillager,
  stopAllSpeech,
  getActiveSpeakerId,
  onMimicEngineStatus,
} from './mimic-bridge.js';
import {
  loadSettings,
  saveSettings,
  loadLocalVillage,
  saveLocalVillage,
  connectSharedVillage,
  scheduleCloudPush,
  isCloudConnected,
} from './sync.js';
import { unlockAudio, playSfx, playPop, setMuted, isMuted } from './sfx.js';

const canvas = document.getElementById('village-canvas');
const ctx = canvas.getContext('2d');
const miniCanvas = document.getElementById('minimap-canvas');
const miniCtx = miniCanvas.getContext('2d');

const settings = Object.assign(
  { brainMode: 'hybrid', apiKey: '', apiUrl: '', firebaseUrl: '', useMimicEngine: true },
  loadSettings()
);

const state = {
  villagers: [],
  fallingText: new FallingTextSystem(),
  puffs: [],
  selectedId: null,
  hoveredId: null,
  hoveredHouseId: null,
  activeHouseId: null,
  controlledId: null,
  lastSpeakerId: null,
  banterCooldown: 5.5,
  keys: new Set(),
  stepSoundTimer: 0,
};

const camera = {
  x: 0,
  y: 8,
  targetX: null,
  targetY: null,
  zoom: 1.05,
  dragging: false,
  dragStartX: 0,
  dragStartY: 0,
  camStartX: 0,
  camStartY: 0,
  movedDist: 0,
};

/* ==========================================================================
   Persistence, Auto-Trim to 5 Founders + Auto-Dedupe Imported Villagers
   ========================================================================== */
function serializeVillage() {
  return {
    version: 3,
    updatedAt: Date.now(),
    villagers: state.villagers.map((v) => ({
      id: v.id,
      name: v.name,
      role: v.role,
      bio: v.bio,
      color: v.color,
      accessory: v.accessory,
      voice: v.voice,
      home: v.home || 'fountain',
      mood: v.mood || 'Content',
      x: Math.round(v.x),
      y: Math.round(v.y),
      memories: (v.memories || []).slice(0, 24),
      bonds: v.bonds || {},
      chatHistory: (v.chatHistory || []).slice(-20),
      isImported: !!v.isImported,
    })),
  };
}

function hydrateVillage(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.villagers) || snapshot.villagers.length === 0) return false;
  const existingMap = new Map(state.villagers.map((v) => [v.id, v]));

  // Keep the 4 founding NPCs + Landry (auto-removing 'la peace' & duplicate imported names -> 5 total!)
  const importedByName = new Map();
  const kept = [];
  for (const raw of snapshot.villagers) {
    if (raw.isImported) {
      const key = (raw.name || '').trim().toLowerCase();
      if (key.includes('la peace') || key.includes('lapeace')) continue;
      importedByName.set(key, raw); // latest wins!
    } else if (FOUNDING_IDS.has(raw.id)) {
      kept.push(raw);
    }
  }
  for (const imp of importedByName.values()) kept.push(imp);

  // Ensure all 5 founders exist
  const founders = createFoundingVillagers();
  const keptIds = new Set(kept.map((v) => v.id));
  for (const f of founders) {
    if (!keptIds.has(f.id)) kept.push(f);
  }

  state.villagers = kept.map((raw) => {
    const prev = existingMap.get(raw.id);
    const sx = clamp(prev ? prev.x : (raw.x ?? 0), WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    const sy = clamp(prev ? prev.y : (raw.y ?? 45), WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
    return {
      ...raw,
      x: sx,
      y: sy,
      targetX: prev ? prev.targetX : sx,
      targetY: prev ? prev.targetY : sy,
      facing: prev ? prev.facing : 1,
      walkPhase: prev ? prev.walkPhase : Math.random() * 6.28,
      blinkTimer: prev ? prev.blinkTimer : (1 + Math.random() * 4),
      mouthAngle: prev ? prev.mouthAngle : 0,
      mouthTarget: prev ? prev.mouthTarget : 0,
      isSpeaking: prev ? prev.isSpeaking : false,
      isSitting: prev ? prev.isSitting : false,
      seatId: prev ? prev.seatId : null,
      insideHouseId: prev ? prev.insideHouseId : null,
      inConversation: prev ? prev.inConversation : false,
      idleTimer: prev ? prev.idleTimer : (2 + Math.random() * 4),
      memories: raw.memories || [],
      bonds: raw.bonds || {},
      chatHistory: raw.chatHistory || [],
    };
  });

  updateMeta();
  if (state.selectedId) renderChatPanel();
  return true;
}

function persistNow() {
  const snap = serializeVillage();
  saveLocalVillage(snap);
  scheduleCloudPush(snap);
  updateMeta();
}

function updateMeta() {
  const el = document.getElementById('village-meta');
  const syncWord = isCloudConnected() ? 'Shared Live' : 'Local';
  const aiWord = isLocalBrainReady() ? ' · AI Brain Ready' : '';
  el.textContent = `${state.villagers.length} villagers · ${syncWord}${aiWord}`;
}

function setWhisper(text, speakerId = null) {
  const el = document.getElementById('whisper-text');
  if (el) el.textContent = text;
  if (speakerId) state.lastSpeakerId = speakerId;
}

function panTo(wx, wy) {
  camera.targetX = clamp(wx, -360, 360);
  camera.targetY = clamp(wy, -180, 180);
}

function spawnPuff(x, y, count = 2) {
  for (let i = 0; i < count; i++) {
    state.puffs.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 16,
      vy: -6 - Math.random() * 10,
      r: 2.5 + Math.random() * 2.5,
      alpha: 0.9,
    });
  }
}

/* ==========================================================================
   Enter / Exit Cozy House Interiors
   ========================================================================== */
function enterHouse(houseId) {
  const house = HOUSES.find((h) => h.id === houseId);
  if (!house) return;
  state.activeHouseId = houseId;
  state.fallingText.phrases = [];
  state.fallingText.letters = [];
  document.getElementById('btn-exit-house').hidden = false;
  document.querySelector('.minimap-card').hidden = true;
  playSfx('select', { volume: 0.32 });

  // Place any villagers inside neatly onto indoor chairs/rug
  const insiders = state.villagers.filter((v) => v.insideHouseId === houseId);
  insiders.forEach((v, idx) => {
    const seat = INTERIOR_SEATS[idx % INTERIOR_SEATS.length];
    v.x = seat.x;
    v.y = seat.y;
    v.targetX = seat.x;
    v.targetY = seat.y;
    v.facing = seat.facing;
    v.isSitting = seat.id !== 'in_rug';
  });
}

function exitHouse() {
  if (!state.activeHouseId) return;
  state.activeHouseId = null;
  state.fallingText.phrases = [];
  state.fallingText.letters = [];
  document.getElementById('btn-exit-house').hidden = true;
  document.querySelector('.minimap-card').hidden = false;
  playSfx('click', { volume: 0.28 });
}

document.getElementById('btn-exit-house').addEventListener('click', exitHouse);

function sendVillagerIntoHouse(v, house) {
  v.insideHouseId = house.id;
  v.isSitting = true;
  const insiders = state.villagers.filter((x) => x.insideHouseId === house.id && x.id !== v.id);
  const seat = INTERIOR_SEATS[insiders.length % INTERIOR_SEATS.length];
  v.x = seat.x;
  v.y = seat.y;
  v.targetX = seat.x;
  v.targetY = seat.y;
  v.facing = seat.facing;
  v.idleTimer = 18 + Math.random() * 12;
  playSfx('select', { volume: 0.3 });
}

function bringVillagerOutside(v, house) {
  v.insideHouseId = null;
  v.isSitting = false;
  v.seatId = null;
  v.x = house.x + (Math.random() - 0.5) * 30;
  v.y = house.y + house.h * 0.5 + 22;
  v.targetX = v.x;
  v.targetY = v.y + 18;
  v.idleTimer = 4 + Math.random() * 4;
}

/* ==========================================================================
   Synced Speech Trigger (Words & Flapping Start the Exact Moment Audio Plays)
   ========================================================================== */
async function triggerSpeech(villager, text, { whisperPrefix = '' } = {}) {
  const clean = (text || '').trim();
  if (!clean) return;
  villager.isThinking = true;
  setWhisper(whisperPrefix ? `${whisperPrefix}: “${clean}”` : `${villager.name}: “${clean}”`, villager.id);

  let shown = false;
  const showNow = (durationSec = 0) => {
    if (shown) return;
    shown = true;
    villager.isThinking = false;
    playPop();
    state.fallingText.speakPhrase(villager, clean, { accent: villager.color, durationSec });
  };

  await speakAsVillager(villager, clean, {
    useMimicEngine: settings.useMimicEngine !== false,
    onStart: (durationSec) => showNow(durationSec),
    onEnd: () => {
      villager.isThinking = false;
      if (!shown) showNow(0);
      setTimeout(() => state.fallingText.releaseFor(villager.id), 900);
    },
  });
}

/* ==========================================================================
   Canvas Sizing & Coordinate Math
   ========================================================================== */
function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function screenToWorld(sx, sy) {
  if (state.activeHouseId) {
    const s = Math.min(window.innerWidth / 640, window.innerHeight / 460, 1.32);
    return {
      x: (sx - window.innerWidth / 2) / s,
      y: (sy - (window.innerHeight / 2 + 12)) / s,
    };
  }
  return {
    x: (sx - window.innerWidth / 2) / camera.zoom + camera.x,
    y: (sy - window.innerHeight / 2) / camera.zoom + camera.y,
  };
}

function findVillagerAt(wx, wy) {
  let best = null;
  let bestD = 34;
  for (const v of state.villagers) {
    if (state.activeHouseId ? v.insideHouseId !== state.activeHouseId : v.insideHouseId) continue;
    const d = Math.hypot(wx - v.x, wy - (v.y - 24));
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}

function findHouseAt(wx, wy) {
  if (state.activeHouseId) return null;
  for (const h of HOUSES) {
    if (Math.abs(wx - h.x) <= h.w * 0.56 && wy >= h.y - h.h * 0.65 && wy <= h.y + h.h * 0.55) {
      return h;
    }
  }
  return null;
}

function findNearestSeat(wx, wy, maxDist = 42, excludeVillagerId = null) {
  const taken = new Set(
    state.villagers.filter((v) => v.id !== excludeVillagerId && v.seatId && !v.insideHouseId).map((v) => v.seatId)
  );
  let best = null;
  let bestD = maxDist;
  for (const s of SEATS) {
    if (taken.has(s.id)) continue;
    const d = Math.hypot(wx - s.x, wy - s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/* ==========================================================================
   Main Simulation & Animation Loop
   ========================================================================== */
let lastTime = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;

  updateVillagers(dt);
  updatePuffs(dt);
  state.fallingText.update(dt);
  updateAutonomousDirector(dt);

  if (!state.activeHouseId && !camera.dragging) {
    if (state.controlledId) {
      const me = state.villagers.find((v) => v.id === state.controlledId && !v.insideHouseId);
      if (me) {
        camera.x += (me.x - camera.x) * Math.min(1, dt * 4.5);
        camera.y += (me.y - 10 - camera.y) * Math.min(1, dt * 4.5);
      }
    } else if (camera.targetX !== null && camera.targetY !== null) {
      camera.x += (camera.targetX - camera.x) * Math.min(1, dt * 5.2);
      camera.y += (camera.targetY - camera.y) * Math.min(1, dt * 5.2);
      if (Math.hypot(camera.targetX - camera.x, camera.targetY - camera.y) < 3) {
        camera.targetX = null;
        camera.targetY = null;
      }
    }
  }

  renderVillage(ctx, window.innerWidth, window.innerHeight, camera, state, time);
  if (!state.activeHouseId) {
    renderMinimap(miniCtx, miniCanvas.width, miniCanvas.height, state, camera);
  }
  requestAnimationFrame(loop);
}

function updatePuffs(dt) {
  for (let i = state.puffs.length - 1; i >= 0; i--) {
    const p = state.puffs[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += dt * 4.5;
    p.alpha -= dt * 2.1;
    if (p.alpha <= 0.02) state.puffs.splice(i, 1);
  }
}

const OBSTACLES = [
  { x: 0,    y: 10,   rx: 60, ry: 31 },  // Big Fountain pool (leaves rim seats at +/-66, +/-42 clear!)
  { x: 210,  y: 175,  rx: 56, ry: 30 },  // Mirror Pond (leaves Pond Bench at 112..138 clear!)
  { x: -65,  y: 185,  rx: 20, ry: 12 },  // Campfire flames (leaves log benches at -106 & -24 clear!)
  { x: 0,    y: -215, rx: 28, ry: 18 },  // Windmill tower
  ...HOUSES.map((h) => ({ x: h.x, y: h.y + 4, rx: h.w * 0.52, ry: h.h * 0.44 })),
];

function avoidObstacles(x, y) {
  for (const ob of OBSTACLES) {
    const dx = (x - ob.x) / ob.rx;
    const dy = (y - ob.y) / ob.ry;
    const d = Math.hypot(dx, dy);
    if (d < 1.0 && d > 0.0001) {
      x = ob.x + (dx / d) * (ob.rx + 2);
      y = ob.y + (dy / d) * (ob.ry + 2);
    }
  }
  return { x, y };
}

/**
 * Smooth steering with tangent obstacle avoidance + personal-space separation
 * so villagers glide around ponds, benches, houses, and each other without ever glitching!
 */
function computeSteeredVelocity(v, targetX, targetY, baseSpeed) {
  const toX = targetX - v.x;
  const toY = targetY - v.y;
  const dist = Math.hypot(toX, toY);
  if (dist < 0.001) return { vx: 0, vy: 0 };

  let dirX = toX / dist;
  let dirY = toY / dist;

  // 1. Look ahead & steer smoothly around obstacles along their tangent
  for (const ob of OBSTACLES) {
    const padX = ob.rx + 14;
    const padY = ob.ry + 12;
    const relX = (v.x + dirX * 18 - ob.x) / padX;
    const relY = (v.y + dirY * 18 - ob.y) / padY;
    const d = Math.hypot(relX, relY);
    if (d < 1.15 && d > 0.001) {
      const pushX = relX / d;
      const pushY = relY / d;
      const strength = (1.15 - d) * 1.9;
      // Pick the tangent side that aligns better with our goal direction!
      const t1x = -pushY, t1y = pushX;
      const t2x = pushY, t2y = -pushX;
      const useT1 = (t1x * dirX + t1y * dirY) >= (t2x * dirX + t2y * dirY);
      dirX += (pushX * 0.75 + (useT1 ? t1x : t2x) * 1.15) * strength;
      dirY += (pushY * 0.75 + (useT1 ? t1y : t2y) * 1.15) * strength;
    }
  }

  // 2. Personal-space awareness around other villagers
  for (const other of state.villagers) {
    if (other.id === v.id || other.insideHouseId !== v.insideHouseId || other.isPickedUp) continue;
    const ox = v.x - other.x;
    const oy = v.y - other.y;
    const od = Math.hypot(ox, oy);
    if (od < 34 && od > 0.01) {
      const rep = ((34 - od) / 34) * 1.1;
      dirX += (ox / od) * rep;
      dirY += (oy / od) * rep;
    }
  }

  const norm = Math.hypot(dirX, dirY) || 1;
  const speed = dist < 24 ? Math.max(20, baseSpeed * (dist / 24)) : baseSpeed;
  return { vx: (dirX / norm) * speed, vy: (dirY / norm) * speed };
}

function updateVillagers(dt) {
  for (const v of state.villagers) {
    v.blinkTimer -= dt;
    if (v.blinkTimer < 0) v.blinkTimer = 2.6 + Math.random() * 4.2;

    const target = v.isSpeaking ? v.mouthTarget : 0;
    v.mouthAngle += (target - v.mouthAngle) * Math.min(1, dt * 20);

    if (v.isPickedUp || v.inConversation) continue;

    if (v.insideHouseId) {
      if (v.id !== state.selectedId && v.id !== state.controlledId) {
        v.idleTimer -= dt;
        if (v.idleTimer <= 0 && state.activeHouseId !== v.insideHouseId) {
          const h = HOUSES.find((x) => x.id === v.insideHouseId);
          if (h) bringVillagerOutside(v, h);
        }
      }
      continue;
    }

    if (v.id === state.controlledId) {
      let mx = 0, my = 0;
      if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) my -= 1;
      if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) my += 1;
      if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) mx -= 1;
      if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) mx += 1;
      if (mx !== 0 || my !== 0) {
        v.isSitting = false;
        v.seatId = null;
        const len = Math.hypot(mx, my);
        const speed = 155;
        const safe = avoidObstacles(
          clamp(v.x + (mx / len) * speed * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
          clamp(v.y + (my / len) * speed * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
        );
        v.x = safe.x; v.y = safe.y;
        v.targetX = v.x; v.targetY = v.y;
        if (Math.abs(mx) > 0.1) v.facing = mx > 0 ? 1 : -1;
        v.walkPhase += dt * 11;
        state.stepSoundTimer -= dt;
        if (state.stepSoundTimer <= 0) {
          state.stepSoundTimer = 0.32;
          spawnPuff(v.x, v.y, 1);
          playSfx('step', { volume: 0.15, pitchVariance: 0.15 });
        }
        continue;
      }
    }

    const dx = v.targetX - v.x;
    const dy = v.targetY - v.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 4) {
      v.isSitting = false;
      const baseSpeed = v.id === state.controlledId ? 148 : 56;
      const { vx, vy } = computeSteeredVelocity(v, v.targetX, v.targetY, baseSpeed);
      const prevX = v.x, prevY = v.y;
      const safe = avoidObstacles(
        clamp(v.x + vx * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
        clamp(v.y + vy * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
      );
      v.x = safe.x; v.y = safe.y;
      if (Math.abs(v.x - prevX) > 0.25) v.facing = (v.x - prevX) > 0 ? 1 : -1;

      // Stuck detector: if blocked for >1.4s, gracefully abandon target & pick a clean spot
      const moved = Math.hypot(v.x - prevX, v.y - prevY);
      if (moved < 0.25) {
        v.stuckTimer = (v.stuckTimer || 0) + dt;
        if (v.stuckTimer > 1.4) {
          v.stuckTimer = 0;
          v.seatId = null;
          v.targetX = v.x;
          v.targetY = v.y;
          v.idleTimer = 0.5;
        }
      } else {
        v.stuckTimer = 0;
      }

      const prevPhase = v.walkPhase;
      v.walkPhase += dt * (v.id === state.controlledId ? 10 : 7.8);
      if (Math.floor(prevPhase / Math.PI) !== Math.floor(v.walkPhase / Math.PI) && Math.random() < 0.45) {
        spawnPuff(v.x, v.y, 1);
      }
    } else {
      v.stuckTimer = 0;
      if (v.seatId && !v.isSitting) {
        const seat = SEATS.find((s) => s.id === v.seatId);
        if (seat) {
          v.x = seat.x;
          v.y = seat.y;
          v.facing = seat.facing;
          v.isSitting = true;
        }
      }

      if (v.id !== state.controlledId && v.id !== state.selectedId) {
        v.idleTimer -= dt;
        if (v.idleTimer <= 0) {
          v.isSitting = false;
          v.seatId = null;
          const roll = Math.random();
          if (roll < 0.45) {
            const freeSeats = SEATS.filter((s) => !state.villagers.some((o) => o.seatId === s.id));
            if (freeSeats.length) {
              const pickSeat = freeSeats[Math.floor(Math.random() * freeSeats.length)];
              v.seatId = pickSeat.id;
              v.targetX = pickSeat.x;
              v.targetY = pickSeat.y;
              v.idleTimer = 8 + Math.random() * 8;
              continue;
            }
          } else if (roll < 0.56) {
            const h = HOUSES[Math.floor(Math.random() * HOUSES.length)];
            if (state.villagers.filter((x) => x.insideHouseId === h.id).length < 2) {
              sendVillagerIntoHouse(v, h);
              continue;
            }
          }
          v.idleTimer = 4.5 + Math.random() * 6;
          const lm = LANDMARKS[Math.floor(Math.random() * LANDMARKS.length)];
          const safe = avoidObstacles(
            clamp(lm.x + (Math.random() - 0.5) * 90, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
            clamp(lm.y + (Math.random() - 0.5) * 60, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
          );
          v.targetX = safe.x;
          v.targetY = safe.y;
        }
      }
    }
  }
}

/* ==========================================================================
   Locked Multi-Turn Conversations (Villagers NEVER Walk Away Mid-Chat!)
   ========================================================================== */
let conversationToken = 0;

async function runVillagerConversation(a, b, { droppedTogether = false, turns = 3 } = {}) {
  const myToken = ++conversationToken;
  stopAllSpeech();

  // Clear any prior conversation locks
  for (const v of state.villagers) v.inConversation = false;

  a.inConversation = true;
  b.inConversation = true;
  a.facing = b.x >= a.x ? 1 : -1;
  b.facing = a.x >= b.x ? 1 : -1;
  a.targetX = a.x; a.targetY = a.y;
  b.targetX = b.x; b.targetY = b.y;

  try {
    const script = await generateConversation(a, b, state.villagers, settings, { droppedTogether, turns });
    if (myToken !== conversationToken) return;

    for (let i = 0; i < script.length; i++) {
      if (myToken !== conversationToken || a.isPickedUp || b.isPickedUp) return;
      const turn = script[i];
      turn.speaker.facing = turn.listener.x >= turn.speaker.x ? 1 : -1;
      turn.listener.facing = turn.speaker.x >= turn.listener.x ? 1 : -1;
      await triggerSpeech(turn.speaker, turn.text, {
        whisperPrefix: `${turn.speaker.name} → ${turn.listener.name}`,
      });
      if (myToken !== conversationToken) return;
      await new Promise((r) => setTimeout(r, 380));
    }

    if (myToken !== conversationToken) return;
    adjustBond(a, b.name, droppedTogether ? 5 : 3);
    adjustBond(b, a.name, droppedTogether ? 5 : 3);
    const place = nearestLandmark(a).name;
    addMemory(a, `Had a nice chat with ${b.name} near ${place}.`, b.name);
    addMemory(b, `Had a nice chat with ${a.name} near ${place}.`, a.name);
    persistNow();
  } finally {
    a.inConversation = false;
    b.inConversation = false;
    a.idleTimer = 4 + Math.random() * 4;
    b.idleTimer = 4 + Math.random() * 4;
  }
}

function updateAutonomousDirector(dt) {
  if (state.selectedId || getActiveSpeakerId()) return;
  if (state.villagers.some((v) => v.inConversation)) return;

  state.banterCooldown -= dt;
  if (state.banterCooldown > 0) return;
  state.banterCooldown = 10 + Math.random() * 6;

  const candidates = state.villagers.filter((v) =>
    v.id !== state.controlledId &&
    !v.isPickedUp &&
    (state.activeHouseId ? v.insideHouseId === state.activeHouseId : !v.insideHouseId)
  );
  if (candidates.length < 2) return;

  for (let tries = 0; tries < 10; tries++) {
    const a = candidates[Math.floor(Math.random() * candidates.length)];
    const b = candidates.find((x) => x.id !== a.id && Math.hypot(x.x - a.x, x.y - a.y) < 155);
    if (b) {
      runVillagerConversation(a, b, { droppedTogether: false, turns: 2 });
      return;
    }
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/* ==========================================================================
   Canvas Pointer Controls (Pick-Up/Drop Villagers, Sit, Enter Houses!)
   ========================================================================== */
let draggedVillager = null;
let dragGrabDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  const w = screenToWorld(e.clientX, e.clientY);
  const hit = findVillagerAt(w.x, w.y);
  if (hit) {
    draggedVillager = hit;
    dragGrabDist = 0;
    camera.dragStartX = e.clientX;
    camera.dragStartY = e.clientY;
    return;
  }

  if (state.activeHouseId) return;

  camera.dragging = true;
  camera.targetX = null;
  camera.targetY = null;
  camera.dragStartX = e.clientX;
  camera.dragStartY = e.clientY;
  camera.camStartX = camera.x;
  camera.camStartY = camera.y;
  camera.movedDist = 0;
});

window.addEventListener('pointermove', (e) => {
  if (draggedVillager) {
    const dx = e.clientX - camera.dragStartX;
    const dy = e.clientY - camera.dragStartY;
    dragGrabDist = Math.hypot(dx, dy);
    if (dragGrabDist > 7) {
      if (!draggedVillager.isPickedUp) {
        draggedVillager.isPickedUp = true;
        draggedVillager.isSitting = false;
        draggedVillager.seatId = null;
        draggedVillager.inConversation = false;
        playPop();
        canvas.style.cursor = 'grabbing';
      }
      const w = screenToWorld(e.clientX, e.clientY);
      if (state.activeHouseId) {
        draggedVillager.x = clamp(w.x, -210, 210);
        draggedVillager.y = clamp(w.y + 18, 0, 145);
      } else {
        const safe = avoidObstacles(
          clamp(w.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
          clamp(w.y + 18, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
        );
        if (Math.abs(safe.x - draggedVillager.x) > 1.5) {
          draggedVillager.facing = safe.x >= draggedVillager.x ? 1 : -1;
        }
        draggedVillager.x = safe.x;
        draggedVillager.y = safe.y;
        state.hoveredHouseId = findHouseAt(w.x, w.y)?.id || null;
      }
      draggedVillager.targetX = draggedVillager.x;
      draggedVillager.targetY = draggedVillager.y;
    }
    return;
  }

  if (camera.dragging) {
    const dx = e.clientX - camera.dragStartX;
    const dy = e.clientY - camera.dragStartY;
    camera.movedDist = Math.hypot(dx, dy);
    camera.x = clamp(camera.camStartX - dx / camera.zoom, -360, 360);
    camera.y = clamp(camera.camStartY - dy / camera.zoom, -190, 190);
  } else {
    const w = screenToWorld(e.clientX, e.clientY);
    const hit = findVillagerAt(w.x, w.y);
    const house = hit ? null : findHouseAt(w.x, w.y);
    state.hoveredId = hit ? hit.id : null;
    state.hoveredHouseId = house ? house.id : null;
    canvas.style.cursor = hit ? 'grab' : (house ? 'pointer' : 'default');
  }
});

window.addEventListener('pointerup', (e) => {
  if (draggedVillager) {
    const v = draggedVillager;
    draggedVillager = null;
    state.hoveredHouseId = null;
    canvas.style.cursor = 'default';

    if (v.isPickedUp) {
      v.isPickedUp = false;
      spawnPuff(v.x, v.y, 4);
      playSfx('tap', { volume: 0.35 });

      const w = screenToWorld(e.clientX, e.clientY);

      // 1. Dropped onto a house? Send them inside & open the room!
      if (!state.activeHouseId) {
        const dropHouse = findHouseAt(w.x, w.y);
        if (dropHouse) {
          sendVillagerIntoHouse(v, dropHouse);
          persistNow();
          enterHouse(dropHouse.id);
          triggerSpeech(v, `Cozy in here! Welcome to ${dropHouse.name}.`);
          return;
        }
      }

      // 2. Dropped onto a sittable bench / fountain rim / indoor chair? Sit right down!
      if (!state.activeHouseId) {
        const seat = findNearestSeat(v.x, v.y, 44, v.id);
        if (seat) {
          v.x = seat.x;
          v.y = seat.y;
          v.targetX = seat.x;
          v.targetY = seat.y;
          v.facing = seat.facing;
          v.isSitting = true;
          v.seatId = seat.id;
        }
      } else {
        const inSeat = INTERIOR_SEATS.find((s) => Math.hypot(v.x - s.x, v.y - s.y) < 38);
        if (inSeat) {
          v.x = inSeat.x; v.y = inSeat.y;
          v.targetX = inSeat.x; v.targetY = inSeat.y;
          v.facing = inSeat.facing;
          v.isSitting = inSeat.id !== 'in_rug';
        }
      }

      persistNow();

      // 3. Dropped near another villager? Instant locked 3-turn conversation!
      let neighbor = null;
      let bestDist = 135;
      for (const other of state.villagers) {
        if (other.id === v.id || other.isPickedUp) continue;
        if (other.insideHouseId !== v.insideHouseId) continue;
        const d = Math.hypot(other.x - v.x, other.y - v.y);
        if (d < bestDist) { bestDist = d; neighbor = other; }
      }
      if (neighbor) {
        if (bestDist < 46 && !v.isSitting) {
          const sign = v.x >= neighbor.x ? 1 : -1;
          v.x = clamp(neighbor.x + sign * 52, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
          v.targetX = v.x;
        }
        runVillagerConversation(v, neighbor, { droppedTogether: true, turns: 3 });
      } else if (!getActiveSpeakerId()) {
        if (v.isSitting) {
          const seat = SEATS.find((s) => s.id === v.seatId);
          triggerSpeech(v, `Ooh, nice seat by the ${seat ? seat.label : 'table'}!`);
        } else {
          const place = nearestLandmark(v).name;
          triggerSpeech(v, `Whoa! Thanks for the lift over to ${place}!`);
        }
      }
    } else if (dragGrabDist <= 7) {
      openChatPanel(v.id);
    }
    return;
  }

  if (!camera.dragging) return;
  camera.dragging = false;
  if (camera.movedDist < 6) {
    const w = screenToWorld(e.clientX, e.clientY);
    const hit = findVillagerAt(w.x, w.y);
    if (hit) {
      openChatPanel(hit.id);
      return;
    }
    const house = findHouseAt(w.x, w.y);
    if (house) {
      enterHouse(house.id);
      return;
    }
    if (state.controlledId) {
      const me = state.villagers.find((v) => v.id === state.controlledId && !v.insideHouseId);
      if (me) {
        me.isSitting = false;
        me.seatId = null;
        const seat = findNearestSeat(w.x, w.y, 34, me.id);
        if (seat) {
          me.seatId = seat.id;
          me.targetX = seat.x;
          me.targetY = seat.y;
        } else {
          const safe = avoidObstacles(
            clamp(w.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
            clamp(w.y, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
          );
          me.targetX = safe.x;
          me.targetY = safe.y;
        }
        playSfx('step', { volume: 0.16 });
      }
    }
  }
});

canvas.addEventListener('wheel', (e) => {
  if (state.activeHouseId) return;
  e.preventDefault();
  camera.zoom = clamp(camera.zoom - Math.sign(e.deltaY) * 0.08, 0.78, 1.65);
}, { passive: false });

miniCanvas.addEventListener('click', (e) => {
  unlockAudio();
  playSfx('click', { volume: 0.22 });
  const rect = miniCanvas.getBoundingClientRect();
  const u = (e.clientX - rect.left - 8) / (rect.width - 16);
  const v = (e.clientY - rect.top - 8) / (rect.height - 16);
  const wx = WORLD_BOUNDS.minX + clamp(u, 0, 1) * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX);
  const wy = WORLD_BOUNDS.minY + clamp(v, 0, 1) * (WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY);
  if (state.controlledId) setWalkMode(null);
  panTo(wx, wy);
});

document.getElementById('whisper-bar').addEventListener('click', () => {
  const speaker = state.villagers.find((v) => v.id === state.lastSpeakerId);
  if (!speaker) return;
  playSfx('click', { volume: 0.22 });
  if (speaker.insideHouseId) {
    enterHouse(speaker.insideHouseId);
  } else {
    exitHouse();
    if (state.controlledId) setWalkMode(null);
    panTo(speaker.x, speaker.y);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && state.activeHouseId) { exitHouse(); return; }
  if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  state.keys.add(e.code);
});
window.addEventListener('keyup', (e) => state.keys.delete(e.code));

/* ==========================================================================
   Focused Villager Chat, Memories, Bonds & Remove Villager
   ========================================================================== */
const chatPanel = document.getElementById('chat-panel');
const chatLog = document.getElementById('chat-log');
const chatInput = document.getElementById('chat-input');

function openChatPanel(villagerId) {
  state.selectedId = villagerId;
  chatPanel.hidden = false;
  playSfx('select', { volume: 0.3 });
  const v = state.villagers.find((x) => x.id === villagerId);
  if (v && !v.insideHouseId) {
    v.targetX = v.x;
    v.targetY = v.y;
    if (!state.controlledId && !state.activeHouseId) panTo(v.x, v.y);
  }
  renderChatPanel();
  chatInput.focus();
}

function renderChatPanel() {
  const v = state.villagers.find((x) => x.id === state.selectedId);
  if (!v) { chatPanel.hidden = true; return; }

  document.getElementById('chat-dot').style.background = v.color;
  document.getElementById('chat-name').textContent = v.name;
  document.getElementById('chat-role').textContent = v.role;
  const place = nearestLandmark(v).name;
  const sitTag = v.isSitting ? ' · Sitting' : '';
  const voiceTag = v.voice?.mode === 'mimic' ? ' · MIMIC Voice' : '';
  document.getElementById('chat-mood').textContent = `${v.mood} · ${place}${sitTag}${voiceTag}`;
  document.getElementById('mem-count').textContent = String((v.memories || []).length);

  document.getElementById('btn-walk-as').textContent = state.controlledId === v.id ? 'Stop walking' : 'Walk as';
  document.getElementById('btn-delete-villager').hidden = !v.isImported;

  chatLog.innerHTML = '';
  const history = v.chatHistory || [];
  if (history.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'msg msg-ai';
    empty.textContent = `Hi! I'm ${v.name}, the village ${v.role.toLowerCase()}. Say anything or tap a quick prompt below!`;
    chatLog.appendChild(empty);
  } else {
    for (const m of history) {
      const div = document.createElement('div');
      div.className = `msg ${m.from === 'user' ? 'msg-user' : 'msg-ai'}`;
      div.textContent = m.text;
      chatLog.appendChild(div);
    }
  }
  chatLog.scrollTop = chatLog.scrollHeight;

  const memList = document.getElementById('memory-list');
  memList.innerHTML = '';
  for (const m of (v.memories || [])) {
    const li = document.createElement('li');
    li.className = 'memory-item';
    li.innerHTML = `${escapeHtml(m.text)}<span class="memory-meta">With ${escapeHtml(m.withWhom || 'Village')}</span>`;
    memList.appendChild(li);
  }

  const bondList = document.getElementById('bond-list');
  bondList.innerHTML = '';
  const entries = Object.entries(v.bonds || {}).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'memory-item';
    li.textContent = 'Still getting to know everyone around the village.';
    bondList.appendChild(li);
  } else {
    for (const [name, score] of entries) {
      const li = document.createElement('li');
      li.className = 'bond-item';
      li.innerHTML = `<span>${escapeHtml(name)}</span><div class="bond-bar-wrap"><div class="bond-bar" style="width:${score}%"></div></div>`;
      bondList.appendChild(li);
    }
  }
}

document.getElementById('btn-delete-villager').addEventListener('click', () => {
  const idx = state.villagers.findIndex((v) => v.id === state.selectedId);
  if (idx < 0) return;
  playSfx('click', { volume: 0.3 });
  if (state.controlledId === state.selectedId) setWalkMode(null);
  state.villagers.splice(idx, 1);
  state.selectedId = null;
  chatPanel.hidden = true;
  persistNow();
});

async function sendChatMessage(text) {
  unlockAudio();
  const clean = (text || '').trim();
  const v = state.villagers.find((x) => x.id === state.selectedId);
  if (!clean || !v) return;

  conversationToken++;
  stopAllSpeech();
  const controlled = state.villagers.find((x) => x.id === state.controlledId);
  const speakerLabel = controlled && controlled.id !== v.id ? controlled.name : 'You';

  v.chatHistory.push({ from: 'user', text: clean });
  renderChatPanel();

  if (controlled && controlled.id !== v.id) {
    controlled.facing = v.x >= controlled.x ? 1 : -1;
    v.facing = controlled.x >= v.x ? 1 : -1;
    state.fallingText.speakPhrase(controlled, clean, { accent: controlled.color });
  }

  const reply = await generateDirectReply(v, clean, state.villagers, settings, speakerLabel);
  v.chatHistory.push({ from: 'ai', text: reply });
  playSfx('memory', { volume: 0.25 });
  persistNow();
  renderChatPanel();
  await triggerSpeech(v, reply);
}

document.querySelectorAll('.qchip').forEach((btn) => {
  btn.addEventListener('click', () => {
    playSfx('click', { volume: 0.22 });
    sendChatMessage(btn.dataset.q);
  });
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    playSfx('click', { volume: 0.25 });
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    document.getElementById('tab-talk').hidden = tab !== 'talk';
    document.getElementById('tab-memories').hidden = tab !== 'memories';
    document.getElementById('tab-bonds').hidden = tab !== 'bonds';
  });
});

document.getElementById('btn-close-chat').addEventListener('click', () => {
  playSfx('click', { volume: 0.25 });
  state.selectedId = null;
  chatPanel.hidden = true;
});

document.getElementById('btn-walk-as').addEventListener('click', () => {
  playSfx('click', { volume: 0.3 });
  setWalkMode(state.controlledId === state.selectedId ? null : state.selectedId);
  renderChatPanel();
});

document.getElementById('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  chatInput.value = '';
  await sendChatMessage(text);
});

/* ==========================================================================
   Walk / Observe Mode Toggle
   ========================================================================== */
function setWalkMode(villagerId) {
  state.controlledId = villagerId;
  const btn = document.getElementById('btn-mode');
  const label = document.getElementById('mode-label');
  const icon = document.getElementById('mode-icon');
  const hint = document.getElementById('walk-hint');

  if (villagerId) {
    const me = state.villagers.find((v) => v.id === villagerId);
    if (me && me.insideHouseId) {
      const h = HOUSES.find((x) => x.id === me.insideHouseId);
      if (h) bringVillagerOutside(me, h);
    }
    exitHouse();
    btn.classList.add('active-mode');
    icon.textContent = '●';
    label.textContent = me ? `Walking: ${me.name}` : 'Walking';
    document.getElementById('walk-name').textContent = me ? me.name : 'You';
    hint.hidden = false;
  } else {
    btn.classList.remove('active-mode');
    icon.textContent = '◎';
    label.textContent = 'Observe';
    hint.hidden = true;
  }
}

document.getElementById('btn-mode').addEventListener('click', () => {
  unlockAudio();
  playSfx('click', { volume: 0.3 });
  if (state.controlledId) {
    setWalkMode(null);
  } else {
    const preferred = state.villagers.find((v) => v.isImported) || state.villagers[0];
    if (preferred) setWalkMode(preferred.id);
  }
});

document.getElementById('btn-sound').addEventListener('click', () => {
  unlockAudio();
  setMuted(!isMuted());
  document.getElementById('sound-icon').textContent = isMuted() ? '🔇' : '🔊';
  if (!isMuted()) playSfx('click', { volume: 0.3 });
});

/* ==========================================================================
   Mii-Style "+ Import Villager" Modal + Stoppable Voice Previews
   ========================================================================== */
const modalImport = document.getElementById('modal-import');
const previewCanvas = document.getElementById('preview-canvas');
const previewCtx = previewCanvas.getContext('2d');
const importErrEl = document.getElementById('import-error');

const draft = {
  color: ACCENT_COLORS[0],
  accessory: 'beanie',
  voiceMode: 'mimic',
  recordedBlob: null,
  previewVillager: {
    name: 'You', color: ACCENT_COLORS[0], accessory: 'beanie',
    x: 110, y: 175, facing: 1, mouthAngle: 0, mouthTarget: 0, isSpeaking: false, blinkTimer: 2,
  },
};

let previewRaf = 0;

function renderPreviewLoop(now) {
  if (modalImport.hidden) return;
  const pv = draft.previewVillager;
  pv.color = draft.color;
  pv.accessory = draft.accessory;
  pv.name = document.getElementById('inp-v-name').value.trim() || 'You';
  pv.mouthAngle += ((pv.isSpeaking ? pv.mouthTarget : 0) - pv.mouthAngle) * 0.25;
  pv.blinkTimer -= 0.016;
  if (pv.blinkTimer < 0) pv.blinkTimer = 3.2;

  previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  drawStickman(previewCtx, pv, now / 1000, { scale: 2.15 });
  previewRaf = requestAnimationFrame(renderPreviewLoop);
}

const swatchRow = document.getElementById('color-swatches');
ACCENT_COLORS.forEach((hex) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch' + (hex === draft.color ? ' selected' : '');
  b.style.background = hex;
  b.addEventListener('click', () => {
    playSfx('click', { volume: 0.22 });
    draft.color = hex;
    swatchRow.querySelectorAll('.swatch').forEach((s) => s.classList.remove('selected'));
    b.classList.add('selected');
  });
  swatchRow.appendChild(b);
});

const accGrid = document.getElementById('accessory-chips');
ACCESSORIES.forEach((acc) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip' + (acc === draft.accessory ? ' selected' : '');
  b.textContent = acc.charAt(0).toUpperCase() + acc.slice(1);
  b.addEventListener('click', () => {
    playSfx('click', { volume: 0.22 });
    draft.accessory = acc;
    accGrid.querySelectorAll('.chip').forEach((c) => c.classList.remove('selected'));
    b.classList.add('selected');
  });
  accGrid.appendChild(b);
});

function setVoiceModeTab(mode) {
  draft.voiceMode = mode;
  document.querySelectorAll('.vtab').forEach((t) => t.classList.toggle('active', t.dataset.vmode === mode));
  document.getElementById('vpane-mimic').hidden = mode !== 'mimic';
  document.getElementById('vpane-record').hidden = mode !== 'record';
  document.getElementById('vpane-tts').hidden = mode !== 'tts';
}

document.querySelectorAll('.vtab').forEach((btn) => {
  btn.addEventListener('click', () => {
    stopVoicePreview();
    playSfx('click', { volume: 0.22 });
    setVoiceModeTab(btn.dataset.vmode);
  });
});

document.getElementById('rng-pitch').addEventListener('input', (e) => {
  document.getElementById('lbl-pitch').textContent = Number(e.target.value).toFixed(2);
});
document.getElementById('rng-rate').addEventListener('input', (e) => {
  document.getElementById('lbl-rate').textContent = Number(e.target.value).toFixed(2);
});

document.getElementById('btn-test-flap').addEventListener('click', () => {
  unlockAudio();
  const pv = draft.previewVillager;
  pv.isSpeaking = true;
  let step = 0;
  const iv = setInterval(() => {
    pv.mouthTarget = step % 2 === 0 ? 0.92 : 0.14;
    if (step % 2 === 0) playPop();
    step++;
    if (step > 8) { clearInterval(iv); pv.isSpeaking = false; pv.mouthTarget = 0; }
  }, 115);
});

const btnPreviewMimic = document.getElementById('btn-preview-mimic');
btnPreviewMimic.addEventListener('click', async () => {
  unlockAudio();
  if (isPreviewPlaying()) { stopVoicePreview(); return; }
  const id = document.getElementById('sel-mimic-voice').value;
  if (!id) return;
  const profile = await getMimicVoice(id);
  if (profile) {
    btnPreviewMimic.textContent = '■';
    previewVoiceProfile(profile, () => { btnPreviewMimic.textContent = '▶'; });
  }
});

document.getElementById('sel-mimic-voice').addEventListener('change', () => stopVoicePreview());
document.getElementById('btn-refresh-mimic').addEventListener('click', async () => {
  stopVoicePreview();
  playSfx('click', { volume: 0.22 });
  await populateVoiceSelectors();
});

const btnPreviewTts = document.getElementById('btn-preview-tts');
btnPreviewTts.addEventListener('click', () => {
  unlockAudio();
  if (btnPreviewTts.textContent === '■') {
    stopAllSpeech();
    btnPreviewTts.textContent = '▶';
    return;
  }
  const dummy = {
    id: 'preview',
    voice: {
      mode: 'tts',
      voiceName: document.getElementById('sel-tts-voice').value || '',
      pitch: Number(document.getElementById('rng-pitch').value) || 1.0,
      rate: Number(document.getElementById('rng-rate').value) || 1.0,
    },
    isSpeaking: false, mouthTarget: 0,
  };
  btnPreviewTts.textContent = '■';
  speakAsVillager(dummy, 'Hello from AI Village! Nice to meet you.', {
    useMimicEngine: false,
    onEnd: () => { btnPreviewTts.textContent = '▶'; },
  });
});

let quickRec = null;
let quickChunks = [];
const btnQuickRec = document.getElementById('btn-quick-rec');
const quickStatus = document.getElementById('quick-rec-status');

btnQuickRec.addEventListener('click', async () => {
  unlockAudio();
  if (quickRec && quickRec.state === 'recording') { quickRec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    quickChunks = [];
    quickRec = new MediaRecorder(stream);
    quickRec.ondataavailable = (e) => { if (e.data.size > 0) quickChunks.push(e.data); };
    quickRec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      draft.recordedBlob = new Blob(quickChunks, { type: quickRec.mimeType || 'audio/webm' });
      btnQuickRec.textContent = '● Re-record';
      quickStatus.textContent = 'Voice clip recorded — ready to clone!';
      playSfx('select', { volume: 0.35 });
    };
    quickRec.start();
    btnQuickRec.textContent = '■ Stop Recording';
    quickStatus.textContent = 'Recording… speak naturally for 6–12 seconds';
  } catch (err) {
    quickStatus.textContent = `Mic unavailable: ${err.message}`;
  }
});

document.getElementById('inp-upload-voice').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  draft.recordedBlob = file;
  quickStatus.textContent = `Loaded "${file.name}" — ready to clone!`;
  playSfx('select', { volume: 0.3 });
});

async function populateVoiceSelectors() {
  const mimicSel = document.getElementById('sel-mimic-voice');
  const mimicVoices = await listMimicVoices();
  mimicSel.innerHTML = '';
  if (mimicVoices.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No MIMIC voices saved yet — record or upload one!';
    mimicSel.appendChild(opt);
  } else {
    for (const mv of mimicVoices) {
      const opt = document.createElement('option');
      opt.value = mv.id;
      opt.textContent = `${mv.name} (${(mv.duration || 0).toFixed(1)}s MIMIC voice)`;
      mimicSel.appendChild(opt);
    }
  }

  const ttsSel = document.getElementById('sel-tts-voice');
  const bVoices = getBrowserVoices();
  ttsSel.innerHTML = '';
  const def = document.createElement('option');
  def.value = '';
  def.textContent = 'Best Natural System Voice (Auto)';
  ttsSel.appendChild(def);
  for (const bv of bVoices.slice(0, 24)) {
    const opt = document.createElement('option');
    opt.value = bv.name;
    opt.textContent = `${bv.name} (${bv.lang})`;
    ttsSel.appendChild(opt);
  }
}

document.getElementById('btn-add-villager').addEventListener('click', async () => {
  unlockAudio();
  playSfx('click', { volume: 0.3 });
  importErrEl.hidden = true;
  draft.recordedBlob = null;
  quickStatus.textContent = 'Record your voice or upload any short audio clip to clone it on-device.';
  modalImport.hidden = false;
  await populateVoiceSelectors();
  const mimicVoices = await listMimicVoices();
  setVoiceModeTab(mimicVoices.length > 0 ? 'mimic' : 'record');
  cancelAnimationFrame(previewRaf);
  previewRaf = requestAnimationFrame(renderPreviewLoop);
});

document.getElementById('btn-close-import').addEventListener('click', () => {
  stopVoicePreview();
  stopAllSpeech();
  playSfx('click', { volume: 0.25 });
  modalImport.hidden = true;
  cancelAnimationFrame(previewRaf);
});

document.getElementById('btn-create-villager').addEventListener('click', async () => {
  unlockAudio();
  stopVoicePreview();
  stopAllSpeech();
  importErrEl.hidden = true;
  const createBtn = document.getElementById('btn-create-villager');
  createBtn.disabled = true;
  createBtn.textContent = 'Preparing…';

  try {
    if (quickRec && quickRec.state === 'recording') {
      await new Promise((res) => {
        const prev = quickRec.onstop;
        quickRec.onstop = () => { if (prev) prev(); res(); };
        quickRec.stop();
      });
    }

    const name = document.getElementById('inp-v-name').value.trim() || 'Traveler';
    const role = document.getElementById('inp-v-role').value.trim() || 'Newcomer';
    const bio = document.getElementById('inp-v-bio').value.trim() || 'A curious newcomer excited to meet everyone in AI Village.';

    let voice = { mode: 'tts', pitch: 1.0, rate: 1.0 };
    if (draft.voiceMode === 'mimic') {
      const mimicId = document.getElementById('sel-mimic-voice').value;
      if (mimicId) voice = { mode: 'mimic', mimicId, pitch: 1.0, rate: 1.0 };
    } else if (draft.voiceMode === 'record' && draft.recordedBlob) {
      const saved = await saveQuickMimicVoice(name, draft.recordedBlob);
      voice = { mode: 'mimic', mimicId: saved.id, pitch: 1.0, rate: 1.0 };
    } else if (draft.voiceMode === 'tts') {
      voice = {
        mode: 'tts',
        voiceName: document.getElementById('sel-tts-voice').value || '',
        pitch: Number(document.getElementById('rng-pitch').value) || 1.0,
        rate: Number(document.getElementById('rng-rate').value) || 1.0,
      };
    }

    // Replace any existing imported villager with the same name so there are no accidental duplicates!
    state.villagers = state.villagers.filter(
      (v) => !(v.isImported && v.name.trim().toLowerCase() === name.toLowerCase())
    );

    const newVillager = {
      id: 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name, role, bio, color: draft.color, accessory: draft.accessory, voice,
      home: 'fountain', mood: 'Excited',
      x: 0, y: 68, targetX: 0, targetY: 68,
      facing: 1, walkPhase: 0, blinkTimer: 2, mouthAngle: 0, mouthTarget: 0,
      isSpeaking: false, isSitting: false, seatId: null, insideHouseId: null, inConversation: false,
      idleTimer: 4,
      memories: [{ text: `Just arrived in AI Village as the new ${role}!`, withWhom: 'Village', ts: Date.now() }],
      bonds: {}, chatHistory: [], isImported: true,
    };

    state.villagers.push(newVillager);
    document.getElementById('inp-v-name').value = '';
    document.getElementById('inp-v-role').value = '';
    document.getElementById('inp-v-bio').value = '';
    modalImport.hidden = true;
    cancelAnimationFrame(previewRaf);
    exitHouse();
    playSfx('arrive', { volume: 0.45 });
    persistNow();

    if (voice.mode === 'mimic' && settings.useMimicEngine !== false) {
      prewarmMimicVoices([newVillager]);
    }
    if (document.getElementById('chk-walk-immediately').checked) {
      setWalkMode(newVillager.id);
    }
    openChatPanel(newVillager.id);
    triggerSpeech(newVillager, `Hey everyone! I'm ${name}, glad to be here!`);
  } catch (err) {
    importErrEl.textContent = err.message || 'Could not import villager.';
    importErrEl.hidden = false;
  } finally {
    createBtn.disabled = false;
    createBtn.textContent = 'Drop into Village';
  }
});

/* ==========================================================================
   Brain & Shared Village Sync Modal + Live MIMIC Toast
   ========================================================================== */
const modalBrain = document.getElementById('modal-brain');
const selBrainMode = document.getElementById('sel-brain-mode');

function syncBrainFieldsUI() {
  const m = selBrainMode.value;
  document.getElementById('api-key-wrap').hidden = m === 'hybrid';
  document.getElementById('api-url-wrap').hidden = m !== 'openai';
}
selBrainMode.addEventListener('change', syncBrainFieldsUI);

document.getElementById('btn-brain').addEventListener('click', () => {
  unlockAudio();
  playSfx('click', { volume: 0.3 });
  selBrainMode.value = settings.brainMode || 'hybrid';
  document.getElementById('inp-api-key').value = settings.apiKey || '';
  document.getElementById('inp-api-url').value = settings.apiUrl || '';
  document.getElementById('inp-firebase-url').value = settings.firebaseUrl || '';
  document.getElementById('chk-mimic-engine').checked = settings.useMimicEngine !== false;
  syncBrainFieldsUI();
  modalBrain.hidden = false;
});

document.getElementById('btn-close-brain').addEventListener('click', () => {
  playSfx('click', { volume: 0.25 });
  modalBrain.hidden = true;
});

document.getElementById('btn-save-settings').addEventListener('click', async () => {
  playSfx('select', { volume: 0.3 });
  settings.brainMode = selBrainMode.value;
  settings.apiKey = document.getElementById('inp-api-key').value.trim();
  settings.apiUrl = document.getElementById('inp-api-url').value.trim();
  settings.firebaseUrl = document.getElementById('inp-firebase-url').value.trim();
  settings.useMimicEngine = document.getElementById('chk-mimic-engine').checked;
  saveSettings(settings);

  const statusEl = document.getElementById('sync-status-text');
  if (settings.firebaseUrl) {
    statusEl.textContent = 'Connecting to Shared Village…';
    const ok = await connectSharedVillage(
      settings.firebaseUrl,
      (remote) => hydrateVillage(remote),
      (msg) => { statusEl.textContent = msg; }
    );
    if (ok) persistNow();
  } else {
    statusEl.textContent = 'Settings saved — using local browser storage.';
  }
  updateMeta();
});

document.getElementById('btn-export-village').addEventListener('click', () => {
  playSfx('click', { volume: 0.3 });
  const blob = new Blob([JSON.stringify(serializeVillage(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ai-village-snapshot.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.getElementById('inp-import-json').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (hydrateVillage(parsed)) {
      persistNow();
      playSfx('arrive', { volume: 0.4 });
      document.getElementById('sync-status-text').textContent = `Imported ${state.villagers.length} villagers!`;
    }
  } catch (err) {
    document.getElementById('sync-status-text').textContent = `Invalid JSON: ${err.message}`;
  }
  e.target.value = '';
});

onMimicEngineStatus((msg, busy) => {
  const el = document.getElementById('mimic-engine-status');
  if (el && msg) el.textContent = msg;
  const toast = document.getElementById('mimic-toast');
  const toastText = document.getElementById('mimic-toast-text');
  if (busy && msg) {
    toastText.textContent = msg;
    toast.hidden = false;
  } else {
    toast.hidden = true;
  }
});

onBrainStatus((msg, busy) => {
  updateMeta();
  const toast = document.getElementById('mimic-toast');
  const toastText = document.getElementById('mimic-toast-text');
  if (busy && msg) {
    toastText.textContent = msg;
    toast.hidden = false;
  } else {
    toast.hidden = true;
  }
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ==========================================================================
   Bootstrap Village + Pre-Warm Real On-Device AI Brain & MIMIC Voices!
   ========================================================================== */
async function boot() {
  const saved = loadLocalVillage();
  if (!hydrateVillage(saved)) {
    state.villagers = createFoundingVillagers();
  }
  persistNow();

  if (settings.firebaseUrl) {
    connectSharedVillage(
      settings.firebaseUrl,
      (remote) => hydrateVillage(remote),
      (msg) => {
        const el = document.getElementById('sync-status-text');
        if (el) el.textContent = msg;
        updateMeta();
      }
    );
  }

  // Wake up real on-device SmolLM2-360M AI Brain in the background!
  initLocalBrain();

  // Pre-warm Studio HD voice worker & pre-encode any imported MIMIC voices!
  if (settings.useMimicEngine !== false) {
    prewarmMimicVoices(state.villagers);
  }

  updateMeta();
  requestAnimationFrame(loop);

  setTimeout(() => {
    const milo = state.villagers.find((v) => v.id === 'v_milo') || state.villagers[0];
    if (milo && !getActiveSpeakerId()) {
      triggerSpeech(milo, 'Welcome to AI Village! Click a house to go inside, or drag us together to chat.');
    }
  }, 1200);
}

boot();

/* ==========================================================================
   app.js — AI Village v2 Controller
   Expanded 12-villager world, interactive minimap, focused zero-confusion
   talking system, smart natural voices, and reliable MIMIC voice importing!
   ========================================================================== */

import {
  LANDMARKS,
  ACCENT_COLORS,
  ACCESSORIES,
  createFoundingVillagers,
  addMemory,
  adjustBond,
  nearestLandmark,
  generateDirectReply,
  generateConversation,
} from './ai-brain.js';
import { renderVillage, renderMinimap, drawStickman, WORLD_BOUNDS } from './village-renderer.js';
import { FallingTextSystem } from './falling-text.js';
import {
  listMimicVoices,
  getMimicVoice,
  saveQuickMimicVoice,
  previewVoiceProfile,
  stopVoicePreview,
  isPreviewPlaying,
  preloadMimicEngine,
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
  selectedId: null,
  hoveredId: null,
  controlledId: null,
  lastSpeakerId: null,
  banterCooldown: 4.5,
  keys: new Set(),
  stepSoundTimer: 0,
};

const camera = {
  x: 0,
  y: 10,
  targetX: null,
  targetY: null,
  zoom: 0.96,
  dragging: false,
  dragStartX: 0,
  dragStartY: 0,
  camStartX: 0,
  camStartY: 0,
  movedDist: 0,
};

/* ==========================================================================
   Persistence & Shared Sync Helpers
   ========================================================================== */
function serializeVillage() {
  return {
    version: 2,
    updatedAt: Date.now(),
    villagers: state.villagers.map((v) => ({
      id: v.id,
      name: v.name,
      role: v.role,
      bio: v.bio,
      color: v.color,
      accessory: v.accessory,
      voice: v.voice,
      home: v.home || 'square',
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
  state.villagers = snapshot.villagers.map((raw) => {
    const prev = existingMap.get(raw.id);
    return {
      ...raw,
      x: prev ? prev.x : (raw.x ?? 0),
      y: prev ? prev.y : (raw.y ?? 20),
      targetX: prev ? prev.targetX : (raw.x ?? 0),
      targetY: prev ? prev.targetY : (raw.y ?? 20),
      facing: prev ? prev.facing : 1,
      walkPhase: prev ? prev.walkPhase : Math.random() * 6.28,
      blinkTimer: prev ? prev.blinkTimer : (1 + Math.random() * 4),
      mouthAngle: prev ? prev.mouthAngle : 0,
      mouthTarget: prev ? prev.mouthTarget : 0,
      isSpeaking: prev ? prev.isSpeaking : false,
      idleTimer: prev ? prev.idleTimer : (1 + Math.random() * 3),
      memories: raw.memories || [],
      bonds: raw.bonds || {},
      chatHistory: raw.chatHistory || [],
    };
  });

  // Upgrade v1 local saves by adding the 4 new founding villagers without losing imported ones!
  const founders = createFoundingVillagers();
  const haveIds = new Set(state.villagers.map((v) => v.id));
  for (const f of founders) {
    if (!haveIds.has(f.id)) state.villagers.push(f);
  }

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
  el.textContent = `${state.villagers.length} villagers · ${syncWord}`;
}

function setWhisper(text, speakerId = null) {
  const el = document.getElementById('whisper-text');
  if (el) el.textContent = text;
  if (speakerId) state.lastSpeakerId = speakerId;
}

function panTo(wx, wy) {
  camera.targetX = clamp(wx, -780, 780);
  camera.targetY = clamp(wy, -340, 340);
}

/* ==========================================================================
   Focused Speech Trigger (Crisp Speech Ribbon -> Falling Letters + TTS)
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
  return {
    x: (sx - window.innerWidth / 2) / camera.zoom + camera.x,
    y: (sy - window.innerHeight / 2) / camera.zoom + camera.y,
  };
}

function findVillagerAt(wx, wy) {
  let best = null;
  let bestD = 34;
  for (const v of state.villagers) {
    const d = Math.hypot(wx - v.x, wy - (v.y - 26));
    if (d < bestD) { bestD = d; best = v; }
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
  state.fallingText.update(dt);
  updateAutonomousDirector(dt);

  if (!camera.dragging) {
    if (state.controlledId) {
      const me = state.villagers.find((v) => v.id === state.controlledId);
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
  renderMinimap(miniCtx, miniCanvas.width, miniCanvas.height, state, camera);
  requestAnimationFrame(loop);
}

function avoidPond(x, y) {
  // Keep villagers on the shore of Mirror Pond (355, 175)
  const dx = (x - 355) / 104;
  const dy = (y - 175) / 52;
  const d = Math.hypot(dx, dy);
  if (d < 1.0 && d > 0.001) {
    return { x: 355 + (dx / d) * 106, y: 175 + (dy / d) * 54 };
  }
  return { x, y };
}

function updateVillagers(dt) {
  for (const v of state.villagers) {
    v.blinkTimer -= dt;
    if (v.blinkTimer < 0) v.blinkTimer = 2.6 + Math.random() * 4.2;

    const target = v.isSpeaking ? v.mouthTarget : 0;
    v.mouthAngle += (target - v.mouthAngle) * Math.min(1, dt * 20);

    if (v.id === state.controlledId) {
      let mx = 0, my = 0;
      if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) my -= 1;
      if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) my += 1;
      if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) mx -= 1;
      if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) mx += 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        const speed = 155;
        const nx = clamp(v.x + (mx / len) * speed * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
        const ny = clamp(v.y + (my / len) * speed * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
        const safe = avoidPond(nx, ny);
        v.x = safe.x; v.y = safe.y;
        v.targetX = v.x; v.targetY = v.y;
        if (Math.abs(mx) > 0.1) v.facing = mx > 0 ? 1 : -1;
        v.walkPhase += dt * 11;
        state.stepSoundTimer -= dt;
        if (state.stepSoundTimer <= 0) {
          state.stepSoundTimer = 0.34;
          playSfx('step', { volume: 0.16, pitchVariance: 0.15 });
        }
        continue;
      }
    }

    const dx = v.targetX - v.x;
    const dy = v.targetY - v.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 3) {
      const speed = v.id === state.controlledId ? 150 : 52;
      const nx = v.x + (dx / dist) * Math.min(dist, speed * dt);
      const ny = v.y + (dy / dist) * Math.min(dist, speed * dt);
      const safe = avoidPond(nx, ny);
      v.x = safe.x; v.y = safe.y;
      if (Math.abs(dx) > 1.5) v.facing = dx > 0 ? 1 : -1;
      v.walkPhase += dt * (v.id === state.controlledId ? 10 : 7.2);
    } else if (v.id !== state.controlledId && v.id !== state.selectedId) {
      v.idleTimer -= dt;
      if (v.idleTimer <= 0) {
        v.idleTimer = 3.5 + Math.random() * 6.5;
        const lm = LANDMARKS[Math.floor(Math.random() * LANDMARKS.length)];
        const safe = avoidPond(
          clamp(lm.x + (Math.random() - 0.5) * 120, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
          clamp(lm.y + (Math.random() - 0.5) * 80, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
        );
        v.targetX = safe.x;
        v.targetY = safe.y;
      }
    }
  }
}

let conversationToken = 0;

async function runVillagerConversation(a, b, { droppedTogether = false, turns = 3 } = {}) {
  const myToken = ++conversationToken;
  stopAllSpeech();

  // Gently position them facing each other at a comfortable chat spacing
  a.facing = b.x >= a.x ? 1 : -1;
  b.facing = a.x >= b.x ? 1 : -1;
  a.targetX = a.x; a.targetY = a.y;
  b.targetX = b.x; b.targetY = b.y;
  a.idleTimer = 10;
  b.idleTimer = 10;

  const script = await generateConversation(a, b, state.villagers, settings, { droppedTogether, turns });
  if (myToken !== conversationToken) return;

  for (let i = 0; i < script.length; i++) {
    if (myToken !== conversationToken) return;
    if (a.isPickedUp || b.isPickedUp) return;
    const turn = script[i];
    turn.speaker.facing = turn.listener.x >= turn.speaker.x ? 1 : -1;
    turn.listener.facing = turn.speaker.x >= turn.listener.x ? 1 : -1;
    await triggerSpeech(turn.speaker, turn.text, {
      whisperPrefix: `${turn.speaker.name} → ${turn.listener.name}`,
    });
    if (myToken !== conversationToken) return;
    // Brief natural conversational beat between replies
    await new Promise((r) => setTimeout(r, 420));
  }

  if (myToken !== conversationToken) return;
  adjustBond(a, b.name, droppedTogether ? 5 : 3);
  adjustBond(b, a.name, droppedTogether ? 5 : 3);
  const place = nearestLandmark(a).name;
  addMemory(a, `Had a nice chat with ${b.name} near ${place}.`, b.name);
  addMemory(b, `Had a nice chat with ${a.name} near ${place}.`, a.name);
  persistNow();
}

function updateAutonomousDirector(dt) {
  // Pause background chatter while user is actively chatting with a villager!
  if (state.selectedId || getActiveSpeakerId()) return;

  state.banterCooldown -= dt;
  if (state.banterCooldown > 0) return;
  state.banterCooldown = 11 + Math.random() * 6;

  const candidates = state.villagers.filter((v) => v.id !== state.controlledId && !v.isPickedUp);
  if (candidates.length < 2) return;

  let pair = null;
  for (let tries = 0; tries < 14; tries++) {
    const a = candidates[Math.floor(Math.random() * candidates.length)];
    const b = candidates.find((x) => x.id !== a.id && Math.hypot(x.x - a.x, x.y - a.y) < 185);
    if (b) { pair = [a, b]; break; }
  }

  if (!pair) {
    const a = candidates[Math.floor(Math.random() * candidates.length)];
    const b = candidates.find((x) => x.id !== a.id);
    if (a && b) {
      a.targetX = -32; a.targetY = 38;
      b.targetX = 32; b.targetY = 38;
    }
    return;
  }

  runVillagerConversation(pair[0], pair[1], { droppedTogether: false, turns: 2 });
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/* ==========================================================================
   Canvas, Minimap & Whisper Pointer Controls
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
        playPop();
        canvas.style.cursor = 'grabbing';
      }
      const w = screenToWorld(e.clientX, e.clientY);
      const safe = avoidPond(
        clamp(w.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
        clamp(w.y + 18, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
      );
      if (Math.abs(safe.x - draggedVillager.x) > 1.5) {
        draggedVillager.facing = safe.x >= draggedVillager.x ? 1 : -1;
      }
      draggedVillager.x = safe.x;
      draggedVillager.y = safe.y;
      draggedVillager.targetX = safe.x;
      draggedVillager.targetY = safe.y;
    }
    return;
  }

  if (camera.dragging) {
    const dx = e.clientX - camera.dragStartX;
    const dy = e.clientY - camera.dragStartY;
    camera.movedDist = Math.hypot(dx, dy);
    camera.x = clamp(camera.camStartX - dx / camera.zoom, -780, 780);
    camera.y = clamp(camera.camStartY - dy / camera.zoom, -360, 360);
  } else {
    const w = screenToWorld(e.clientX, e.clientY);
    const hit = findVillagerAt(w.x, w.y);
    state.hoveredId = hit ? hit.id : null;
    canvas.style.cursor = hit ? 'grab' : 'default';
  }
});

window.addEventListener('pointerup', (e) => {
  if (draggedVillager) {
    const v = draggedVillager;
    draggedVillager = null;
    canvas.style.cursor = 'default';

    if (v.isPickedUp) {
      v.isPickedUp = false;
      playSfx('tap', { volume: 0.35 });
      persistNow();

      // Tomodachi Life magic: drop two villagers near each other -> instant 3-turn back-and-forth conversation!
      let neighbor = null;
      let bestDist = 135;
      for (const other of state.villagers) {
        if (other.id === v.id || other.isPickedUp) continue;
        const d = Math.hypot(other.x - v.x, other.y - v.y);
        if (d < bestDist) { bestDist = d; neighbor = other; }
      }
      if (neighbor) {
        // Nudge slightly apart if dropped right on top of each other so both heads & ribbons are super clear
        if (bestDist < 46) {
          const sign = v.x >= neighbor.x ? 1 : -1;
          v.x = clamp(neighbor.x + sign * 52, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
          v.targetX = v.x;
        }
        runVillagerConversation(v, neighbor, { droppedTogether: true, turns: 3 });
      } else if (!getActiveSpeakerId()) {
        const place = nearestLandmark(v).name;
        triggerSpeech(v, `Whoa! Thanks for the lift over to ${place}!`);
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
    } else if (state.controlledId) {
      const me = state.villagers.find((v) => v.id === state.controlledId);
      if (me) {
        const safe = avoidPond(
          clamp(w.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
          clamp(w.y, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
        );
        me.targetX = safe.x;
        me.targetY = safe.y;
        playSfx('step', { volume: 0.18 });
      }
    }
  }
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camera.zoom = clamp(camera.zoom - Math.sign(e.deltaY) * 0.08, 0.58, 1.65);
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
  if (speaker) {
    playSfx('click', { volume: 0.22 });
    if (state.controlledId) setWalkMode(null);
    panTo(speaker.x, speaker.y);
  }
});

window.addEventListener('keydown', (e) => {
  if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  state.keys.add(e.code);
});
window.addEventListener('keyup', (e) => state.keys.delete(e.code));

/* ==========================================================================
   Focused Villager Chat & Memory Panel
   ========================================================================== */
const chatPanel = document.getElementById('chat-panel');
const chatLog = document.getElementById('chat-log');
const chatInput = document.getElementById('chat-input');

function openChatPanel(villagerId) {
  state.selectedId = villagerId;
  chatPanel.hidden = false;
  playSfx('select', { volume: 0.3 });
  const v = state.villagers.find((x) => x.id === villagerId);
  if (v) {
    v.targetX = v.x;
    v.targetY = v.y;
    if (!state.controlledId) panTo(v.x, v.y);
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
  const voiceTag = v.voice?.mode === 'mimic' ? ' · MIMIC Cloned Voice' : '';
  document.getElementById('chat-mood').textContent = `${v.mood} · Near ${place}${voiceTag}`;
  document.getElementById('mem-count').textContent = String((v.memories || []).length);

  document.getElementById('btn-walk-as').textContent = state.controlledId === v.id ? 'Stop walking' : 'Walk as';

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

async function sendChatMessage(text) {
  unlockAudio();
  const clean = (text || '').trim();
  const v = state.villagers.find((x) => x.id === state.selectedId);
  if (!clean || !v) return;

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
   Mii-Style "+ Import Villager" Modal + Reliable MIMIC Voice Bridge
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
    name: 'You',
    color: ACCENT_COLORS[0],
    accessory: 'beanie',
    x: 110,
    y: 175,
    facing: 1,
    mouthAngle: 0,
    mouthTarget: 0,
    isSpeaking: false,
    blinkTimer: 2,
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
    if (step > 8) {
      clearInterval(iv);
      pv.isSpeaking = false;
      pv.mouthTarget = 0;
    }
  }, 115);
});

// Preview / Stop saved MIMIC voice
const btnPreviewMimic = document.getElementById('btn-preview-mimic');
btnPreviewMimic.addEventListener('click', async () => {
  unlockAudio();
  if (isPreviewPlaying()) {
    stopVoicePreview();
    return;
  }
  const id = document.getElementById('sel-mimic-voice').value;
  if (!id) return;
  const profile = await getMimicVoice(id);
  if (profile) {
    btnPreviewMimic.textContent = '■';
    btnPreviewMimic.title = 'Stop preview';
    previewVoiceProfile(profile, () => {
      btnPreviewMimic.textContent = '▶';
      btnPreviewMimic.title = 'Hear saved voice clip';
    });
  }
});

document.getElementById('sel-mimic-voice').addEventListener('change', () => stopVoicePreview());

document.getElementById('btn-refresh-mimic').addEventListener('click', async () => {
  stopVoicePreview();
  playSfx('click', { volume: 0.22 });
  await populateVoiceSelectors();
});

// Preview / Stop selected Natural TTS voice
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
    isSpeaking: false,
    mouthTarget: 0,
  };
  btnPreviewTts.textContent = '■';
  speakAsVillager(dummy, 'Hello from AI Village! Nice to meet you.', {
    useMimicEngine: false,
    onEnd: () => { btnPreviewTts.textContent = '▶'; },
  });
});

// Quick built-in mic recorder + Upload Audio File
let quickRec = null;
let quickChunks = [];
const btnQuickRec = document.getElementById('btn-quick-rec');
const quickStatus = document.getElementById('quick-rec-status');

btnQuickRec.addEventListener('click', async () => {
  unlockAudio();
  if (quickRec && quickRec.state === 'recording') {
    quickRec.stop();
    return;
  }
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
  // If user has MIMIC voices saved, default to MIMIC tab; otherwise Natural TTS / Record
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
    // Auto-stop mic if user clicked Drop while still recording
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
      if (mimicId) {
        voice = { mode: 'mimic', mimicId, pitch: 1.0, rate: 1.0 };
      }
    } else if (draft.voiceMode === 'record') {
      if (draft.recordedBlob) {
        const saved = await saveQuickMimicVoice(name, draft.recordedBlob);
        voice = { mode: 'mimic', mimicId: saved.id, pitch: 1.0, rate: 1.0 };
      }
    } else if (draft.voiceMode === 'tts') {
      voice = {
        mode: 'tts',
        voiceName: document.getElementById('sel-tts-voice').value || '',
        pitch: Number(document.getElementById('rng-pitch').value) || 1.0,
        rate: Number(document.getElementById('rng-rate').value) || 1.0,
      };
    }

    const newVillager = {
      id: 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name,
      role,
      bio,
      color: draft.color,
      accessory: draft.accessory,
      voice,
      home: 'square',
      mood: 'Excited',
      x: (Math.random() - 0.5) * 70,
      y: 45 + (Math.random() - 0.5) * 30,
      targetX: 0,
      targetY: 50,
      facing: 1,
      walkPhase: 0,
      blinkTimer: 2,
      mouthAngle: 0,
      mouthTarget: 0,
      isSpeaking: false,
      idleTimer: 3,
      memories: [{ text: `Just arrived in AI Village as the new ${role}!`, withWhom: 'Village', ts: Date.now() }],
      bonds: {},
      chatHistory: [],
      isImported: true,
    };

    state.villagers.push(newVillager);
    document.getElementById('inp-v-name').value = '';
    document.getElementById('inp-v-role').value = '';
    document.getElementById('inp-v-bio').value = '';
    modalImport.hidden = true;
    cancelAnimationFrame(previewRaf);
    playSfx('arrive', { volume: 0.45 });
    persistNow();

    if (voice.mode === 'mimic' && settings.useMimicEngine !== false) {
      preloadMimicEngine();
    }
    if (document.getElementById('chk-walk-immediately').checked) {
      setWalkMode(newVillager.id);
    }
    openChatPanel(newVillager.id);
    triggerSpeech(newVillager, `Hey everyone! I'm ${name}, excited to be in AI Village!`);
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

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ==========================================================================
   Bootstrap Village
   ========================================================================== */
async function boot() {
  const saved = loadLocalVillage();
  if (!hydrateVillage(saved)) {
    state.villagers = createFoundingVillagers();
    persistNow();
  }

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

  updateMeta();
  requestAnimationFrame(loop);

  setTimeout(() => {
    const kip = state.villagers.find((v) => v.id === 'v_kip') || state.villagers[0];
    if (kip && !getActiveSpeakerId()) {
      triggerSpeech(kip, 'Welcome to AI Village! Click any of us to talk, or explore the map.');
    }
  }, 1200);
}

boot();

/* ==========================================================================
   app.js — AI Village Main Controller
   Wires together the minimalist 2D village, R.E.P.O. flapping stickmen,
   falling-letter speech, real Foley SFX, autonomous AI banter, Walk/Observe
   modes, Mii + MIMIC voice importer, and Shared Firebase Village sync.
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
  generateVillageBanter,
} from './ai-brain.js';
import { renderVillage, drawStickman, WORLD_BOUNDS } from './village-renderer.js';
import { FallingTextSystem } from './falling-text.js';
import {
  listMimicVoices,
  saveQuickMimicVoice,
  getBrowserVoices,
  speakAsVillager,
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

/* ==========================================================================
   State
   ========================================================================== */
const canvas = document.getElementById('village-canvas');
const ctx = canvas.getContext('2d');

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
  banterCooldown: 3.5,
  dayStart: Date.now(),
  keys: new Set(),
  stepSoundTimer: 0,
};

const camera = {
  x: 0,
  y: 10,
  zoom: 1.05,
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
      y: prev ? prev.y : (raw.y ?? 30),
      targetX: prev ? prev.targetX : (raw.x ?? 0),
      targetY: prev ? prev.targetY : (raw.y ?? 30),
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

function setWhisper(text) {
  const el = document.getElementById('whisper-text');
  if (el) el.textContent = text;
}

/* ==========================================================================
   Speech Trigger (Coordinates R.E.P.O. Head Flap + Falling Letters + TTS)
   ========================================================================== */
async function triggerSpeech(villager, text, { whisperPrefix = '' } = {}) {
  const clean = (text || '').trim();
  if (!clean) return;
  if (whisperPrefix) setWhisper(`${whisperPrefix}: “${clean}”`);
  else setWhisper(`${villager.name}: “${clean}”`);

  playPop();
  state.fallingText.speakPhrase(villager, clean, { accent: villager.color });

  await speakAsVillager(villager, clean, {
    useMimicEngine: settings.useMimicEngine !== false,
    onEnd: () => {
      setTimeout(() => state.fallingText.releaseFor(villager.id), 450);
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
  let bestD = 32;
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

  // Smooth camera follow when walking as a villager
  if (state.controlledId && !camera.dragging) {
    const me = state.villagers.find((v) => v.id === state.controlledId);
    if (me) {
      camera.x += (me.x - camera.x) * Math.min(1, dt * 4.5);
      camera.y += (me.y - 10 - camera.y) * Math.min(1, dt * 4.5);
    }
  }

  renderVillage(ctx, window.innerWidth, window.innerHeight, camera, state, time);
  requestAnimationFrame(loop);
}

function updateVillagers(dt) {
  for (const v of state.villagers) {
    // Blink timer
    v.blinkTimer -= dt;
    if (v.blinkTimer < 0) v.blinkTimer = 2.6 + Math.random() * 4.2;

    // Snappy spring-interpolated R.E.P.O. head flap!
    const target = v.isSpeaking ? v.mouthTarget : 0;
    v.mouthAngle += (target - v.mouthAngle) * Math.min(1, dt * 20);

    // Player-controlled WASD movement
    if (v.id === state.controlledId) {
      let mx = 0, my = 0;
      if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) my -= 1;
      if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) my += 1;
      if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) mx -= 1;
      if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) mx += 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        const speed = 135;
        v.x = clamp(v.x + (mx / len) * speed * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
        v.y = clamp(v.y + (my / len) * speed * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
        v.targetX = v.x;
        v.targetY = v.y;
        if (Math.abs(mx) > 0.1) v.facing = mx > 0 ? 1 : -1;
        v.walkPhase += dt * 11;
        state.stepSoundTimer -= dt;
        if (state.stepSoundTimer <= 0) {
          state.stepSoundTimer = 0.34;
          playSfx('step', { volume: 0.18, pitchVariance: 0.15 });
        }
        continue;
      }
    }

    // Autonomous or click-to-move walking
    const dx = v.targetX - v.x;
    const dy = v.targetY - v.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 3) {
      const speed = v.id === state.controlledId ? 130 : 48;
      v.x += (dx / dist) * Math.min(dist, speed * dt);
      v.y += (dy / dist) * Math.min(dist, speed * dt);
      if (Math.abs(dx) > 1.5) v.facing = dx > 0 ? 1 : -1;
      v.walkPhase += dt * (v.id === state.controlledId ? 10 : 7.2);
    } else if (v.id !== state.controlledId && v.id !== state.selectedId) {
      v.idleTimer -= dt;
      if (v.idleTimer <= 0) {
        v.idleTimer = 3.5 + Math.random() * 6.5;
        const lm = LANDMARKS[Math.floor(Math.random() * LANDMARKS.length)];
        v.targetX = clamp(lm.x + (Math.random() - 0.5) * 110, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
        v.targetY = clamp(lm.y + (Math.random() - 0.5) * 70, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
      }
    }
  }
}

function updateAutonomousDirector(dt) {
  if (getActiveSpeakerId()) return; // One speaker at a time for crisp clarity
  state.banterCooldown -= dt;
  if (state.banterCooldown > 0) return;
  state.banterCooldown = 8.5 + Math.random() * 6.5;

  // Find a pair of nearby non-controlled villagers to converse!
  const candidates = state.villagers.filter((v) => v.id !== state.controlledId);
  if (candidates.length < 2) return;

  let pair = null;
  for (let tries = 0; tries < 10; tries++) {
    const a = candidates[Math.floor(Math.random() * candidates.length)];
    const b = candidates.find((x) => x.id !== a.id && Math.hypot(x.x - a.x, x.y - a.y) < 165);
    if (b) { pair = [a, b]; break; }
  }

  // If no pair is close, gently nudge two villagers toward Town Square to meet
  if (!pair) {
    const a = candidates[Math.floor(Math.random() * candidates.length)];
    const b = candidates.find((x) => x.id !== a.id);
    if (a && b) {
      a.targetX = -26 + (Math.random() - 0.5) * 20;
      a.targetY = 44 + (Math.random() - 0.5) * 16;
      b.targetX = 26 + (Math.random() - 0.5) * 20;
      b.targetY = 44 + (Math.random() - 0.5) * 16;
    }
    return;
  }

  const [speaker, listener] = pair;
  speaker.facing = listener.x >= speaker.x ? 1 : -1;
  listener.facing = speaker.x >= listener.x ? 1 : -1;
  speaker.targetX = speaker.x; speaker.targetY = speaker.y;
  listener.targetX = listener.x; listener.targetY = listener.y;

  (async () => {
    const line = await generateVillageBanter(speaker, listener, state.villagers, settings);
    adjustBond(speaker, listener.name, 2);
    adjustBond(listener, speaker.name, 2);
    addMemory(listener, `${speaker.name} said to me: "${line}"`, speaker.name);
    persistNow();
    await triggerSpeech(speaker, line, { whisperPrefix: `${speaker.name} → ${listener.name}` });
  })();
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/* ==========================================================================
   Canvas Pointer & Keyboard Controls
   ========================================================================== */
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  camera.dragging = true;
  camera.dragStartX = e.clientX;
  camera.dragStartY = e.clientY;
  camera.camStartX = camera.x;
  camera.camStartY = camera.y;
  camera.movedDist = 0;
});

window.addEventListener('pointermove', (e) => {
  if (camera.dragging) {
    const dx = e.clientX - camera.dragStartX;
    const dy = e.clientY - camera.dragStartY;
    camera.movedDist = Math.hypot(dx, dy);
    camera.x = clamp(camera.camStartX - dx / camera.zoom, -420, 420);
    camera.y = clamp(camera.camStartY - dy / camera.zoom, -220, 220);
  } else {
    const w = screenToWorld(e.clientX, e.clientY);
    const hit = findVillagerAt(w.x, w.y);
    state.hoveredId = hit ? hit.id : null;
    canvas.style.cursor = hit ? 'pointer' : 'grab';
  }
});

window.addEventListener('pointerup', (e) => {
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
        me.targetX = clamp(w.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
        me.targetY = clamp(w.y, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
        playSfx('step', { volume: 0.2 });
      }
    }
  }
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const delta = -Math.sign(e.deltaY) * 0.08;
  camera.zoom = clamp(camera.zoom + delta, 0.72, 1.75);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  state.keys.add(e.code);
});
window.addEventListener('keyup', (e) => state.keys.delete(e.code));

/* ==========================================================================
   Villager Chat & Memory Inspector Panel
   ========================================================================== */
const chatPanel = document.getElementById('chat-panel');
const chatLog = document.getElementById('chat-log');
const chatInput = document.getElementById('chat-input');

function openChatPanel(villagerId) {
  state.selectedId = villagerId;
  chatPanel.hidden = false;
  playSfx('select', { volume: 0.32 });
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
  const voiceTag = v.voice?.mode === 'mimic' ? ' · MIMIC Voice' : '';
  document.getElementById('chat-mood').textContent = `${v.mood} · Near ${place}${voiceTag}`;
  document.getElementById('mem-count').textContent = String((v.memories || []).length);

  const walkBtn = document.getElementById('btn-walk-as');
  walkBtn.textContent = state.controlledId === v.id ? 'Stop walking' : 'Walk as';

  // Talk log
  chatLog.innerHTML = '';
  const history = v.chatHistory || [];
  if (history.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'msg msg-ai';
    empty.textContent = `Hi! I'm ${v.name}, the village ${v.role.toLowerCase()}. Say anything and I'll remember it.`;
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

  // Memories list
  const memList = document.getElementById('memory-list');
  memList.innerHTML = '';
  for (const m of (v.memories || [])) {
    const li = document.createElement('li');
    li.className = 'memory-item';
    li.innerHTML = `${escapeHtml(m.text)}<span class="memory-meta">With ${escapeHtml(m.withWhom || 'Village')}</span>`;
    memList.appendChild(li);
  }

  // Bonds list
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
  if (state.controlledId === state.selectedId) {
    setWalkMode(null);
  } else {
    setWalkMode(state.selectedId);
  }
  renderChatPanel();
});

document.getElementById('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  unlockAudio();
  const text = chatInput.value.trim();
  const v = state.villagers.find((x) => x.id === state.selectedId);
  if (!text || !v) return;

  chatInput.value = '';
  const controlled = state.villagers.find((x) => x.id === state.controlledId);
  const speakerLabel = controlled && controlled.id !== v.id ? controlled.name : 'You';

  v.chatHistory.push({ from: 'user', text });
  renderChatPanel();

  // If user is walking as their own villager, let their stickman flap & speak too!
  if (controlled && controlled.id !== v.id) {
    controlled.facing = v.x >= controlled.x ? 1 : -1;
    v.facing = controlled.x >= v.x ? 1 : -1;
    state.fallingText.speakPhrase(controlled, text, { accent: controlled.color });
  }

  const reply = await generateDirectReply(v, text, state.villagers, settings, speakerLabel);
  v.chatHistory.push({ from: 'ai', text: reply });
  playSfx('memory', { volume: 0.25 });
  persistNow();
  renderChatPanel();
  await triggerSpeech(v, reply);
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
   Mii-Style "+ Import Villager" Modal + MIMIC Voice Bridge
   ========================================================================== */
const modalImport = document.getElementById('modal-import');
const previewCanvas = document.getElementById('preview-canvas');
const previewCtx = previewCanvas.getContext('2d');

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

// Build color swatches & accessory chips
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

// Voice mode tabs
document.querySelectorAll('.vtab').forEach((btn) => {
  btn.addEventListener('click', () => {
    playSfx('click', { volume: 0.22 });
    draft.voiceMode = btn.dataset.vmode;
    document.querySelectorAll('.vtab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('vpane-mimic').hidden = draft.voiceMode !== 'mimic';
    document.getElementById('vpane-record').hidden = draft.voiceMode !== 'record';
    document.getElementById('vpane-tts').hidden = draft.voiceMode !== 'tts';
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

// Quick built-in mic recorder inside Import modal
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
      btnQuickRec.textContent = '● Re-record Clip';
      quickStatus.textContent = 'Voice clip ready — will save to MIMIC!';
      playSfx('select', { volume: 0.35 });
    };
    quickRec.start();
    btnQuickRec.textContent = '■ Stop Recording';
    quickStatus.textContent = 'Recording… speak naturally for 6–12 seconds';
  } catch (err) {
    quickStatus.textContent = `Mic unavailable: ${err.message}`;
  }
});

async function populateVoiceSelectors() {
  const mimicSel = document.getElementById('sel-mimic-voice');
  const mimicVoices = await listMimicVoices();
  mimicSel.innerHTML = '';
  if (mimicVoices.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No MIMIC voices saved yet — open MIMIC or use Record Mic';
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
  def.textContent = 'Auto-matched System TTS Voice';
  ttsSel.appendChild(def);
  for (const bv of bVoices.slice(0, 30)) {
    const opt = document.createElement('option');
    opt.value = bv.name;
    opt.textContent = `${bv.name} (${bv.lang})`;
    ttsSel.appendChild(opt);
  }
}

document.getElementById('btn-add-villager').addEventListener('click', async () => {
  unlockAudio();
  playSfx('click', { volume: 0.3 });
  modalImport.hidden = false;
  await populateVoiceSelectors();
  cancelAnimationFrame(previewRaf);
  previewRaf = requestAnimationFrame(renderPreviewLoop);
});

document.getElementById('btn-close-import').addEventListener('click', () => {
  playSfx('click', { volume: 0.25 });
  modalImport.hidden = true;
  cancelAnimationFrame(previewRaf);
});

document.getElementById('btn-create-villager').addEventListener('click', async () => {
  unlockAudio();
  const name = document.getElementById('inp-v-name').value.trim() || 'Traveler';
  const role = document.getElementById('inp-v-role').value.trim() || 'Newcomer';
  const bio = document.getElementById('inp-v-bio').value.trim() || 'A curious newcomer excited to meet everyone in AI Village.';

  let voice = { mode: 'tts', pitch: 1.0, rate: 1.0 };
  if (draft.voiceMode === 'mimic') {
    const mimicId = document.getElementById('sel-mimic-voice').value;
    if (mimicId) voice = { mode: 'mimic', mimicId, pitch: 1.0, rate: 1.0 };
  } else if (draft.voiceMode === 'record' && draft.recordedBlob) {
    try {
      const saved = await saveQuickMimicVoice(name, draft.recordedBlob);
      voice = { mode: 'mimic', mimicId: saved.id, pitch: 1.0, rate: 1.0 };
    } catch (_) {}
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
    x: (Math.random() - 0.5) * 60,
    y: 35 + (Math.random() - 0.5) * 30,
    targetX: 0,
    targetY: 42,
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
  modalImport.hidden = true;
  cancelAnimationFrame(previewRaf);
  playSfx('arrive', { volume: 0.45 });
  persistNow();

  if (document.getElementById('chk-walk-immediately').checked) {
    setWalkMode(newVillager.id);
  }
  openChatPanel(newVillager.id);
  triggerSpeech(newVillager, `Hey everyone! I'm ${name}, glad to finally be in AI Village!`);
});

/* ==========================================================================
   Brain & Shared Village Sync Modal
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

onMimicEngineStatus((msg) => {
  const el = document.getElementById('mimic-engine-status');
  if (el) el.textContent = msg;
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

  // Welcome line shortly after load so the village immediately feels alive!
  setTimeout(() => {
    const milo = state.villagers[0];
    if (milo && !getActiveSpeakerId()) {
      triggerSpeech(milo, 'Welcome to AI Village! Click any of us to talk, or import your own villager.');
    }
  }, 1300);
}

boot();

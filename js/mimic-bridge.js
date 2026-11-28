/* ==========================================================================
   mimic-bridge.js — MIMIC IndexedDB Voice Bridge + Real-Time TTS & Flap Sync
   Shares `mimic-voice-studio-v1` IndexedDB seamlessly with landrcy.github.io/mimic!
   ========================================================================== */

import { isMuted, playFlapTap } from './sfx.js';
import { decodeTo24kMono, encodeWAV } from './audio.js';

const MIMIC_DB = 'mimic-voice-studio-v1';
const MIMIC_STORE = 'voices';

function openMimicDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MIMIC_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MIMIC_STORE)) {
        db.createObjectStore(MIMIC_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listMimicVoices() {
  try {
    const db = await openMimicDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MIMIC_STORE, 'readonly');
      const req = tx.objectStore(MIMIC_STORE).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
      req.onerror = () => reject(req.error);
    });
  } catch (_) {
    return [];
  }
}

export async function getMimicVoice(id) {
  if (!id) return null;
  try {
    const db = await openMimicDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MIMIC_STORE, 'readonly');
      const req = tx.objectStore(MIMIC_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (_) {
    return null;
  }
}

export async function saveQuickMimicVoice(name, audioBlob) {
  const clean = await decodeTo24kMono(audioBlob, { studioClean: true });
  const id = 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const profile = {
    id,
    name: name.trim() || 'My Voice',
    duration: clean.duration,
    pcm: clean.pcm,
    createdAt: Date.now(),
  };
  const db = await openMimicDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(MIMIC_STORE, 'readwrite');
    tx.objectStore(MIMIC_STORE).put(profile);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return profile;
}

/* ==========================================================================
   On-Device MIMIC Neural Worker (Lazy-loaded only when needed!)
   ========================================================================== */
let worker = null;
let workerReady = false;
let workerLoading = null;
let statusCb = null;
const encodedIds = new Set();
let reqSeq = 1;
const pendingChunks = new Map();

export function onMimicEngineStatus(cb) {
  statusCb = cb;
}

function setEngineStatus(msg) {
  if (statusCb) statusCb(msg);
}

function ensureMimicWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (e) => {
    const { type, data } = e.data || {};
    if (type === 'load:progress') {
      setEngineStatus(`Loading MIMIC voice engine (${data.overallPercent}%)…`);
    } else if (type === 'load:complete') {
      workerReady = true;
      setEngineStatus('MIMIC neural voice engine ready');
    } else if (type === 'encode:complete') {
      encodedIds.add(data.id);
      const p = pendingChunks.get('enc:' + data.id);
      if (p) { pendingChunks.delete('enc:' + data.id); p.resolve(); }
    } else if (type === 'generate:chunk') {
      const p = pendingChunks.get(data.requestId);
      if (p) { pendingChunks.delete(data.requestId); p.resolve(new Float32Array(data.waveform)); }
    } else if (type === 'error') {
      setEngineStatus(`MIMIC error: ${data.message}`);
      if (data.requestId && pendingChunks.has(data.requestId)) {
        const p = pendingChunks.get(data.requestId);
        pendingChunks.delete(data.requestId);
        p.reject(new Error(data.message));
      }
    }
  });
  return worker;
}

async function ensureMimicReady() {
  if (workerReady) return true;
  if (workerLoading) return workerLoading;
  const w = ensureMimicWorker();
  workerLoading = new Promise((resolve, reject) => {
    const onMsg = (e) => {
      if (e.data?.type === 'load:complete') {
        w.removeEventListener('message', onMsg);
        resolve(true);
      } else if (e.data?.type === 'error') {
        w.removeEventListener('message', onMsg);
        reject(new Error(e.data.data?.message || 'Worker failed'));
      }
    };
    w.addEventListener('message', onMsg);
    // Use Fast 18M inside AI Village for snappy real-time conversation!
    w.postMessage({ type: 'load', data: { tier: 'fast' } });
  });
  try {
    return await workerLoading;
  } catch (_) {
    workerLoading = null;
    return false;
  }
}

async function synthesizeWithMimic(voiceProfile, text) {
  const ok = await ensureMimicReady();
  if (!ok || !voiceProfile?.pcm) return null;
  const w = ensureMimicWorker();

  if (!encodedIds.has(voiceProfile.id)) {
    const pcmCopy = new Float32Array(voiceProfile.pcm);
    await new Promise((resolve, reject) => {
      pendingChunks.set('enc:' + voiceProfile.id, { resolve, reject });
      w.postMessage({ type: 'encode_speaker', data: { id: voiceProfile.id, audioBuffer: pcmCopy.buffer } }, [pcmCopy.buffer]);
    });
  }

  const requestId = 'r_' + (reqSeq++);
  const wave = await new Promise((resolve, reject) => {
    pendingChunks.set(requestId, { resolve, reject });
    w.postMessage({
      type: 'generate_chunk',
      data: {
        requestId,
        chunkIndex: 0,
        totalChunks: 1,
        text,
        speakerId: voiceProfile.id,
        exaggeration: 0.42,
        lsdSteps: 3,
      },
    });
  });

  return encodeWAV(wave, 24000);
}

/* ==========================================================================
   Unified Speech Controller (MIMIC Neural Voice OR Browser Web Speech TTS)
   Drives villager.mouthTarget (0..1) for R.E.P.O.-style head flapping!
   ========================================================================== */
let availableVoices = [];
function refreshVoices() {
  if (!('speechSynthesis' in window)) return;
  const v = window.speechSynthesis.getVoices();
  if (v && v.length) {
    availableVoices = v.filter((x) => /^en/i.test(x.lang)).concat(v.filter((x) => !/^en/i.test(x.lang)));
  }
}
if ('speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.onvoiceschanged = refreshVoices;
}

export function getBrowserVoices() {
  refreshVoices();
  return availableVoices;
}

let audioCtx = null;
let currentAudio = null;
let activeSpeakerId = null;

export function getActiveSpeakerId() {
  return activeSpeakerId;
}

export async function speakAsVillager(villager, text, { useMimicEngine = true, onStart, onWord, onEnd } = {}) {
  const clean = (text || '').trim();
  if (!clean) return;

  activeSpeakerId = villager.id;
  villager.isSpeaking = true;

  // 1. Try on-device MIMIC neural voice clone if villager has a MIMIC voice attached!
  if (!isMuted() && useMimicEngine && villager.voice?.mode === 'mimic' && villager.voice.mimicId) {
    try {
      const profile = await getMimicVoice(villager.voice.mimicId);
      if (profile && profile.pcm) {
        const wavBlob = await synthesizeWithMimic(profile, clean);
        if (wavBlob) {
          await playBlobWithFlapSync(villager, wavBlob, clean, { onStart, onWord, onEnd });
          return;
        }
      }
    } catch (err) {
      console.warn('MIMIC synth fallback to browser TTS:', err);
    }
  }

  // 2. Crisp Browser Web Speech TTS (with syllable-synced R.E.P.O. head flapping)
  if (!isMuted() && 'speechSynthesis' in window) {
    await speakWithWebSpeech(villager, clean, { onStart, onWord, onEnd });
    return;
  }

  // 3. Muted / Headless visual-only fallback (still flaps head & drops letters smoothly!)
  await speakVisualOnly(villager, clean, { onStart, onWord, onEnd });
}

function playBlobWithFlapSync(villager, wavBlob, text, { onStart, onWord, onEnd }) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(wavBlob);
    const audio = new Audio(url);
    currentAudio = audio;

    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

    let analyser = null;
    let data = null;
    try {
      const src = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analyser.connect(audioCtx.destination);
      data = new Uint8Array(analyser.frequencyBinCount);
    } catch (_) {}

    const words = text.split(/\s+/);
    let rafId = 0;
    let started = false;
    let lastWordIdx = -1;

    const tick = () => {
      if (audio.paused || audio.ended) return;
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        villager.mouthTarget = Math.min(1, rms * 6.2);
      } else {
        villager.mouthTarget = 0.4 + 0.5 * Math.abs(Math.sin(performance.now() * 0.018));
      }

      if (audio.duration > 0) {
        const idx = Math.min(words.length - 1, Math.floor((audio.currentTime / audio.duration) * words.length));
        if (idx > lastWordIdx) {
          lastWordIdx = idx;
          if (onWord) onWord(idx, words[idx]);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const finish = () => {
      cancelAnimationFrame(rafId);
      URL.revokeObjectURL(url);
      villager.isSpeaking = false;
      villager.mouthTarget = 0;
      if (activeSpeakerId === villager.id) activeSpeakerId = null;
      if (onEnd) onEnd();
      resolve();
    };

    audio.onplay = () => {
      if (!started) {
        started = true;
        if (onStart) onStart();
      }
      rafId = requestAnimationFrame(tick);
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  });
}

function speakWithWebSpeech(villager, text, { onStart, onWord, onEnd }) {
  return new Promise((resolve) => {
    try { window.speechSynthesis.cancel(); } catch (_) {}

    const utter = new SpeechSynthesisUtterance(text);
    const voices = getBrowserVoices();
    if (voices.length) {
      let chosen = null;
      if (villager.voice?.voiceName) {
        chosen = voices.find((v) => v.name === villager.voice.voiceName);
      }
      if (!chosen) {
        const idx = Math.abs(hashStr(villager.id)) % voices.length;
        chosen = voices[idx];
      }
      if (chosen) utter.voice = chosen;
    }
    utter.pitch = villager.voice?.pitch ?? 1.0;
    utter.rate = villager.voice?.rate ?? 1.02;
    utter.volume = 0.92;

    const words = text.split(/\s+/);
    let flapTimer = 0;
    let wordIdx = 0;
    let ended = false;

    const finish = () => {
      if (ended) return;
      ended = true;
      clearInterval(flapTimer);
      villager.isSpeaking = false;
      villager.mouthTarget = 0;
      if (activeSpeakerId === villager.id) activeSpeakerId = null;
      if (onEnd) onEnd();
      resolve();
    };

    utter.onstart = () => {
      if (onStart) onStart();
      let phase = 0;
      flapTimer = setInterval(() => {
        phase += 0.55;
        villager.mouthTarget = Math.max(0.08, Math.abs(Math.sin(phase)) * (0.65 + Math.random() * 0.35));
      }, 75);
    };

    utter.onboundary = (ev) => {
      if (ev.name === 'word') {
        villager.mouthTarget = 0.95;
        if (onWord) onWord(wordIdx, words[wordIdx] || '');
        wordIdx++;
      }
    };

    utter.onend = finish;
    utter.onerror = finish;

    // Safety timeout in case a browser stalls speechSynthesis
    const estMs = Math.max(2400, text.length * 95 + 1600);
    setTimeout(finish, estMs);

    window.speechSynthesis.speak(utter);
  });
}

function speakVisualOnly(villager, text, { onStart, onWord, onEnd }) {
  return new Promise((resolve) => {
    const words = text.split(/\s+/);
    if (onStart) onStart();
    let i = 0;
    const step = () => {
      if (i >= words.length) {
        villager.isSpeaking = false;
        villager.mouthTarget = 0;
        if (activeSpeakerId === villager.id) activeSpeakerId = null;
        if (onEnd) onEnd();
        resolve();
        return;
      }
      villager.mouthTarget = 0.85;
      playFlapTap();
      if (onWord) onWord(i, words[i]);
      setTimeout(() => { villager.mouthTarget = 0.12; }, 110);
      i++;
      setTimeout(step, 210);
    };
    step();
  });
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

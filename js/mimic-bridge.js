/* ==========================================================================
   mimic-bridge.js — Smart Natural TTS Voices + Seamless MIMIC Voice Cloning
   1. Ranks & picks the highest-quality Natural / Neural / Google / Apple voices
      (avoiding robotic/novelty system voices) with distinct per-villager tuning.
   2. Shares `mimic-voice-studio-v1` IndexedDB with MIMIC AND supports direct
      mic recording or WAV/MP3 clip upload with live progress status!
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

export async function saveQuickMimicVoice(name, audioBlobOrFile) {
  const clean = await decodeTo24kMono(audioBlobOrFile, { studioClean: true });
  if (!clean.pcm || clean.pcm.length < 4800) {
    throw new Error('Clip too short — please record or upload at least 1 second of clear speech.');
  }
  const id = 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const profile = {
    id,
    name: (name || 'My Voice').trim(),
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

let previewAudio = null;
let previewUrl = null;
let previewOnStop = null;

export function isPreviewPlaying() {
  return !!(previewAudio && !previewAudio.paused && !previewAudio.ended);
}

export function stopVoicePreview() {
  if (previewAudio) {
    try { previewAudio.pause(); } catch (_) {}
    previewAudio = null;
  }
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  if (previewOnStop) {
    const cb = previewOnStop;
    previewOnStop = null;
    cb();
  }
}

export function previewVoiceProfile(profile, onStop) {
  stopVoicePreview();
  if (!profile?.pcm) return;
  const wav = encodeWAV(profile.pcm, 24000);
  previewUrl = URL.createObjectURL(wav);
  previewOnStop = onStop || null;
  const a = new Audio(previewUrl);
  previewAudio = a;
  a.onended = () => stopVoicePreview();
  a.onerror = () => stopVoicePreview();
  a.play().catch(() => stopVoicePreview());
}

/* ==========================================================================
   On-Device MIMIC Neural Worker (Auto-reuses cached HD or Fast Pocket TTS!)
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

function setEngineStatus(msg, busy = false) {
  if (statusCb) statusCb(msg, busy);
}

async function detectCachedTier() {
  // Always prefer Fast (18M) inside AI Village for snappy 1-2s real-time speech!
  return 'fast';
}

function ensureMimicWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (e) => {
    const { type, data } = e.data || {};
    if (type === 'load:progress') {
      setEngineStatus(`Warming up voice engine (${data.overallPercent}%)…`, true);
    } else if (type === 'load:complete') {
      workerReady = true;
      setEngineStatus('', false);
    } else if (type === 'encode:complete') {
      encodedIds.add(data.id);
      const p = pendingChunks.get('enc:' + data.id);
      if (p) { pendingChunks.delete('enc:' + data.id); p.resolve(); }
    } else if (type === 'generate:chunk') {
      const p = pendingChunks.get(data.requestId);
      if (p) { pendingChunks.delete(data.requestId); p.resolve(new Float32Array(data.waveform)); }
    } else if (type === 'error') {
      setEngineStatus(`MIMIC error: ${data.message}`, false);
      if (data.requestId && pendingChunks.has(data.requestId)) {
        const p = pendingChunks.get(data.requestId);
        pendingChunks.delete(data.requestId);
        p.reject(new Error(data.message));
      }
    }
  });
  return worker;
}

export async function preloadMimicEngine() {
  return ensureMimicReady();
}

/**
 * Pre-warms the Fast 18M voice worker and pre-encodes every MIMIC villager's
 * voice signature in the background on boot so speech starts almost instantly!
 */
export async function prewarmMimicVoices(villagers) {
  const mimicVillagers = (villagers || []).filter((v) => v.voice?.mode === 'mimic' && v.voice.mimicId);
  if (mimicVillagers.length === 0) return;
  const ok = await ensureMimicReady();
  if (!ok) return;
  const w = ensureMimicWorker();
  for (const v of mimicVillagers) {
    if (encodedIds.has(v.voice.mimicId)) continue;
    const profile = await getMimicVoice(v.voice.mimicId);
    if (!profile?.pcm) continue;
    const pcmCopy = new Float32Array(profile.pcm);
    await new Promise((resolve, reject) => {
      pendingChunks.set('enc:' + profile.id, { resolve, reject });
      w.postMessage({ type: 'encode_speaker', data: { id: profile.id, audioBuffer: pcmCopy.buffer } }, [pcmCopy.buffer]);
    }).catch(() => {});
  }
}

async function ensureMimicReady() {
  if (workerReady) return true;
  if (workerLoading) return workerLoading;
  const tier = await detectCachedTier();
  const w = ensureMimicWorker();
  setEngineStatus(`Warming up MIMIC voice (${tier === 'hd' ? 'Studio HD' : 'Fast 18M'})…`, true);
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
    w.postMessage({ type: 'load', data: { tier } });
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
    setEngineStatus(`Learning ${voiceProfile.name}'s voice…`, true);
    const pcmCopy = new Float32Array(voiceProfile.pcm);
    await new Promise((resolve, reject) => {
      pendingChunks.set('enc:' + voiceProfile.id, { resolve, reject });
      w.postMessage({ type: 'encode_speaker', data: { id: voiceProfile.id, audioBuffer: pcmCopy.buffer } }, [pcmCopy.buffer]);
    });
  }

  setEngineStatus(`Speaking in ${voiceProfile.name}'s cloned voice…`, true);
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

  setEngineStatus('', false);
  return encodeWAV(wave, 24000);
}

/* ==========================================================================
   Smart Natural Voice Ranking (Avoids Robotic / Novelty System Voices!)
   ========================================================================== */
const NOVELTY_RE = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|pipe|superstar|trinoids|whisper|wobble|zarvox|ralph|fred|kathy|princess|espeak)\b/i;
const FEMALE_HINT_RE = /\b(aria|jenny|emma|ava|samantha|karen|moira|tessa|serena|victoria|kate|allison|susan|zira|female|fiona|veena|libby|sonia|natasha)\b/i;
const MALE_HINT_RE = /\b(guy|christopher|steffan|brian|andrew|daniel|alex|oliver|ryan|george|david|mark|male|arthur|liam|william)\b/i;

function scoreVoice(v) {
  let s = 0;
  if (/^en[-_](US|GB|AU|CA|IE)/i.test(v.lang)) s += 40;
  else if (/^en/i.test(v.lang)) s += 20;
  else return -100;

  if (NOVELTY_RE.test(v.name)) return -50;
  if (/natural|neural|online/i.test(v.name)) s += 60;
  if (/google/i.test(v.name)) s += 45;
  if (/enhanced|premium|siri/i.test(v.name)) s += 42;
  if (/\b(aria|guy|jenny|emma|brian|andrew|ava|samantha|daniel|karen|moira|serena|tessa|libby|ryan)\b/i.test(v.name)) s += 35;
  if (v.localService === false) s += 15; // Cloud neural voices in Edge/Chrome sound vastly better
  return s;
}

let rankedVoices = [];
function refreshVoices() {
  if (!('speechSynthesis' in window)) return;
  const raw = window.speechSynthesis.getVoices() || [];
  if (!raw.length) return;
  rankedVoices = raw
    .map((v) => ({ v, score: scoreVoice(v) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.v);
}
if ('speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.onvoiceschanged = refreshVoices;
}

export function getBrowserVoices() {
  refreshVoices();
  return rankedVoices;
}

function pickBestVoiceForVillager(villager) {
  const voices = getBrowserVoices();
  if (!voices.length) return null;
  if (villager.voice?.voiceName) {
    const exact = voices.find((v) => v.name === villager.voice.voiceName);
    if (exact) return exact;
  }

  const topPool = voices.slice(0, Math.min(12, voices.length));
  const gender = villager.voice?.gender;
  let filtered = topPool;
  if (gender === 'female') {
    const f = topPool.filter((v) => FEMALE_HINT_RE.test(v.name));
    if (f.length) filtered = f;
  } else if (gender === 'male') {
    const m = topPool.filter((v) => MALE_HINT_RE.test(v.name));
    if (m.length) filtered = m;
  }

  const idx = Math.abs(hashStr(villager.id)) % filtered.length;
  return filtered[idx];
}

/* ==========================================================================
   Unified Speech Controller
   ========================================================================== */
let audioCtx = null;
let activeSpeakerId = null;

export function getActiveSpeakerId() {
  return activeSpeakerId;
}

export function stopAllSpeech() {
  try { window.speechSynthesis.cancel(); } catch (_) {}
  activeSpeakerId = null;
}

export async function speakAsVillager(villager, text, { useMimicEngine = true, onStart, onEnd } = {}) {
  const clean = (text || '').trim();
  if (!clean) return;

  activeSpeakerId = villager.id;
  villager.isSpeaking = true;

  if (!isMuted() && useMimicEngine && villager.voice?.mode === 'mimic' && villager.voice.mimicId) {
    try {
      const profile = await getMimicVoice(villager.voice.mimicId);
      if (profile && profile.pcm) {
        const wavBlob = await synthesizeWithMimic(profile, clean);
        if (wavBlob) {
          await playBlobWithFlapSync(villager, wavBlob, { onStart, onEnd });
          return;
        }
      }
    } catch (err) {
      console.warn('MIMIC synth fallback to natural TTS:', err);
      setEngineStatus('', false);
    }
  }

  if (!isMuted() && 'speechSynthesis' in window) {
    await speakWithWebSpeech(villager, clean, { onStart, onEnd });
    return;
  }

  await speakVisualOnly(villager, clean, { onStart, onEnd });
}

function playBlobWithFlapSync(villager, wavBlob, { onStart, onEnd }) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(wavBlob);
    const audio = new Audio(url);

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

    let rafId = 0;
    let started = false;

    const tick = () => {
      if (audio.paused || audio.ended) return;
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        villager.mouthTarget = Math.min(1, Math.sqrt(sum / data.length) * 6.5);
      } else {
        villager.mouthTarget = 0.4 + 0.5 * Math.abs(Math.sin(performance.now() * 0.018));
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
      if (!started) { started = true; if (onStart) onStart(audio.duration || 0); }
      rafId = requestAnimationFrame(tick);
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  });
}

function speakWithWebSpeech(villager, text, { onStart, onEnd }) {
  return new Promise((resolve) => {
    try { window.speechSynthesis.cancel(); } catch (_) {}

    const utter = new SpeechSynthesisUtterance(text);
    const chosen = pickBestVoiceForVillager(villager);
    if (chosen) utter.voice = chosen;
    utter.pitch = villager.voice?.pitch ?? 1.0;
    utter.rate = villager.voice?.rate ?? 1.0;
    utter.volume = 0.94;

    let flapTimer = 0;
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
        phase += 0.58;
        villager.mouthTarget = Math.max(0.08, Math.abs(Math.sin(phase)) * (0.65 + Math.random() * 0.35));
      }, 75);
    };
    utter.onboundary = (ev) => {
      if (ev.name === 'word') villager.mouthTarget = 0.96;
    };
    utter.onend = finish;
    utter.onerror = finish;

    setTimeout(finish, Math.max(2600, text.length * 95 + 1800));
    window.speechSynthesis.speak(utter);
  });
}

function speakVisualOnly(villager, text, { onStart, onEnd }) {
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
      villager.mouthTarget = 0.88;
      playFlapTap();
      setTimeout(() => { villager.mouthTarget = 0.1; }, 110);
      i++;
      setTimeout(step, 200);
    };
    step();
  });
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

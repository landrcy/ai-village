/* ==========================================================================
   sfx.js — 100% Real Recorded Foley Sound Effects (ZERO JS/WebAudio synth!)
   Uses preloaded HTMLAudioElement pools with subtle natural pitch variance.
   ========================================================================== */

const SOUND_FILES = {
  click: 'audio/click.mp3',
  select: 'audio/select.mp3',
  tap: 'audio/tap.mp3',
  pop1: 'audio/pop1.mp3',
  pop2: 'audio/pop2.mp3',
  pop3: 'audio/pop3.mp3',
  letters: 'audio/letters.mp3',
  step: 'audio/step.mp3',
  arrive: 'audio/arrive.mp3',
  memory: 'audio/memory.mp3',
};

const POOL_SIZE = 4;
const pools = new Map();
let muted = false;
let unlocked = false;

function ensurePools() {
  if (pools.size > 0) return;
  for (const [key, src] of Object.entries(SOUND_FILES)) {
    const arr = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const a = new Audio(src);
      a.preload = 'auto';
      arr.push(a);
    }
    pools.set(key, { arr, idx: 0 });
  }
}

export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  ensurePools();
}

export function setMuted(val) {
  muted = !!val;
}

export function isMuted() {
  return muted;
}

export function playSfx(name, { volume = 0.45, pitchVariance = 0.08 } = {}) {
  if (muted) return;
  ensurePools();
  const pool = pools.get(name);
  if (!pool) return;

  const audio = pool.arr[pool.idx];
  pool.idx = (pool.idx + 1) % pool.arr.length;

  try {
    audio.pause();
    audio.currentTime = 0;
    audio.volume = Math.max(0, Math.min(1, volume));
    if (pitchVariance > 0) {
      audio.playbackRate = 1 + (Math.random() * 2 - 1) * pitchVariance;
    } else {
      audio.playbackRate = 1;
    }
    const p = audio.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (_) {}
}

export function playPop() {
  const picks = ['pop1', 'pop2', 'pop3'];
  const pick = picks[Math.floor(Math.random() * picks.length)];
  playSfx(pick, { volume: 0.28, pitchVariance: 0.12 });
}

export function playLetterDrop() {
  playSfx('letters', { volume: 0.22, pitchVariance: 0.1 });
}

export function playFlapTap() {
  playSfx('tap', { volume: 0.14, pitchVariance: 0.16 });
}

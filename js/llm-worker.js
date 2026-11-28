/* ==========================================================================
   llm-worker.js — Real On-Device AI Brain (SmolLM2-360M-Instruct via Transformers.js)
   Runs 100% locally in the browser with ZERO API keys (cached permanently!).
   Powers genuinely smart, memory-aware, in-character villager conversations.
   ========================================================================== */

import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0';

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = 'HuggingFaceTB/SmolLM2-135M-Instruct';

let generator = null;
let loadingPromise = null;

async function detectDevice() {
  try {
    if (typeof navigator !== 'undefined' && navigator.gpu) {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) return { device: 'webgpu', dtype: 'q4f16' };
    }
  } catch (_) {}
  return { device: 'wasm', dtype: 'int8' };
}

async function ensureLoaded() {
  if (generator) return generator;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const { device, dtype } = await detectDevice();
    self.postMessage({ type: 'llm:status', data: { message: `Waking up AI Brain (${device.toUpperCase()})…`, busy: true } });

    const progressMap = new Map();
    let lastEmit = 0;

    const progress_callback = (p) => {
      if (p.status === 'progress' && p.file) {
        progressMap.set(p.file, p.progress || 0);
        const now = performance.now();
        if (now - lastEmit < 180) return;
        lastEmit = now;
        let sum = 0;
        for (const v of progressMap.values()) sum += v;
        const pct = Math.min(99, Math.round(sum / Math.max(1, progressMap.size)));
        self.postMessage({ type: 'llm:status', data: { message: `Loading AI Brain (${pct}%)…`, busy: true } });
      }
    };

    try {
      generator = await pipeline('text-generation', MODEL_ID, {
        device,
        dtype,
        progress_callback,
      });
    } catch (err) {
      // Fallback to WASM int8 if WebGPU or q4 fails on a given device
      generator = await pipeline('text-generation', MODEL_ID, {
        device: 'wasm',
        dtype: 'int8',
        progress_callback,
      });
    }

    self.postMessage({ type: 'llm:ready', data: { model: MODEL_ID } });
    return generator;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    self.postMessage({ type: 'llm:error', data: { message: err?.message || String(err) } });
    throw err;
  }
}

let queue = Promise.resolve();

self.addEventListener('message', (e) => {
  const { type, data } = e.data || {};
  queue = queue.then(async () => {
    try {
      if (type === 'load') {
        await ensureLoaded();
      } else if (type === 'generate') {
        const gen = await ensureLoaded();
        const messages = data.messages || [];
        const out = await gen(messages, {
          max_new_tokens: data.maxTokens || 46,
          temperature: 0.78,
          top_p: 0.9,
          do_sample: true,
          repetition_penalty: 1.15,
          return_full_text: false,
        });
        let text = '';
        const generated = out?.[0]?.generated_text;
        if (typeof generated === 'string') {
          text = generated;
        } else if (Array.isArray(generated)) {
          const last = generated[generated.length - 1];
          text = last?.content || '';
        }
        // Clean up any accidental quotes, stage directions, or trailing incomplete sentences
        text = cleanReply(text);
        self.postMessage({ type: 'llm:result', data: { requestId: data.requestId, text } });
      }
    } catch (err) {
      self.postMessage({
        type: 'llm:error',
        data: { requestId: data?.requestId, message: err?.message || String(err) },
      });
    }
  });
});

function cleanReply(raw) {
  let s = String(raw || '')
    .replace(/\*[^*]*\*/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/^(?:[A-Z][a-z]+:\s*)/, '')
    .replace(/^["'“]+|["'”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Keep max 2 complete sentences so villagers sound crisp and natural
  const sentences = s.match(/[^.!?]+[.!?]+/g);
  if (sentences && sentences.length > 0) {
    s = sentences.slice(0, 2).join(' ').trim();
  }
  if (s.length > 145) {
    s = s.slice(0, 142).replace(/\s+\S*$/, '') + '.';
  }
  return s;
}

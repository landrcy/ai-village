/* ==========================================================================
   sync.js — Persistent Local + Shared Cloud (Firebase RTDB) Village Sync
   Saves villagers, memories, relationships, and chat history across reloads
   and syncs live across devices whenever a Firebase Realtime DB URL is set.
   ========================================================================== */

const STORAGE_KEY = 'ai-village-state-v1';
const SETTINGS_KEY = 'ai-village-settings-v1';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (_) {}
}

export function loadLocalVillage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function saveLocalVillage(snapshot) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch (_) {}
}

/* ==========================================================================
   Firebase Realtime Database REST + Live SSE Sync (Zero SDK Bloat!)
   ========================================================================== */
let sseSource = null;
let firebaseBase = '';
let pushTimer = null;

function cleanFirebaseUrl(url) {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '');
}

export function isCloudConnected() {
  return !!firebaseBase;
}

export async function connectSharedVillage(url, onRemoteState, onStatus) {
  disconnectSharedVillage();
  const base = cleanFirebaseUrl(url);
  if (!base) {
    if (onStatus) onStatus('Saving locally in this browser.');
    return false;
  }

  firebaseBase = base;
  const endpoint = `${base}/ai_village_v1.json`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const remote = await res.json();
    if (remote && remote.villagers) {
      if (onRemoteState) onRemoteState(remote);
    }
    if (onStatus) onStatus('Connected to Shared Village (live sync active).');

    // Subscribe to live server-sent updates
    try {
      sseSource = new EventSource(endpoint);
      sseSource.addEventListener('put', (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          if (payload && payload.path === '/' && payload.data && payload.data.villagers) {
            if (onRemoteState) onRemoteState(payload.data);
          }
        } catch (_) {}
      });
    } catch (_) {}

    return true;
  } catch (err) {
    firebaseBase = '';
    if (onStatus) onStatus(`Could not connect (${err.message}) — using local storage.`);
    return false;
  }
}

export function disconnectSharedVillage() {
  if (sseSource) {
    try { sseSource.close(); } catch (_) {}
    sseSource = null;
  }
  firebaseBase = '';
}

export function scheduleCloudPush(snapshot) {
  if (!firebaseBase) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    try {
      await fetch(`${firebaseBase}/ai_village_v1.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
    } catch (_) {}
  }, 1200);
}

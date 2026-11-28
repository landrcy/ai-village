/* ==========================================================================
   ai-brain.js — Cozy 5-Villager Founding Cast, Seats, Houses & Natural Dialogue
   ========================================================================== */

export const HOUSES = [
  { id: 'bakery',  name: 'Milo’s Bakery',   x: -310, y: -95,  w: 112, h: 70, roof: '#c96d51', wall: '#f8f3e8', owner: 'Milo',  accent: '#c96d51', rug: '#e8c4b4', prop: 'oven' },
  { id: 'archive', name: 'Nora’s Archive',  x: 315,  y: -100, w: 116, h: 72, roof: '#5d7c94', wall: '#f6f2e8', owner: 'Nora',  accent: '#5d7c94', rug: '#c4d4df', prop: 'books' },
  { id: 'studio',  name: 'Wren’s Studio',   x: -330, y: 120,  w: 102, h: 64, roof: '#8c7399', wall: '#f8f4ea', owner: 'Wren',  accent: '#8c7399', rug: '#d8cde0', prop: 'easel' },
  { id: 'cabin',   name: 'Meadow Cabin',    x: 315,  y: 125,  w: 104, h: 66, roof: '#6f8a6e', wall: '#f7f3e9', owner: 'Pip',   accent: '#6f8a6e', rug: '#c9dac5', prop: 'plants' },
];

export const SEATS = [
  // Seats perched around the big central fountain rim!
  { id: 'fountain_w',  x: -66,  y: 8,   facing: -1, label: 'Fountain Rim' },
  { id: 'fountain_e',  x: 66,   y: 8,   facing: 1,  label: 'Fountain Rim' },
  { id: 'fountain_sw', x: -42,  y: 44,  facing: -1, label: 'Fountain Rim' },
  { id: 'fountain_se', x: 42,   y: 44,  facing: 1,  label: 'Fountain Rim' },
  // Campfire log benches
  { id: 'camp_l',      x: -106, y: 185, facing: 1,  label: 'Campfire Log' },
  { id: 'camp_r',      x: -24,  y: 185, facing: -1, label: 'Campfire Log' },
  // Bakery café chairs
  { id: 'cafe_1',      x: -222, y: -62, facing: 1,  label: 'Bakery Café' },
  { id: 'cafe_2',      x: -188, y: -62, facing: -1, label: 'Bakery Café' },
  // Pond bench (cleanly outside Mirror Pond shore!)
  { id: 'pond_1',      x: 112,  y: 184, facing: 1,  label: 'Pond Bench' },
  { id: 'pond_2',      x: 138,  y: 184, facing: -1, label: 'Pond Bench' },
];

export const LANDMARKS = [
  { id: 'fountain', name: 'Town Fountain',   x: 0,    y: 48 },
  { id: 'bakery',   name: 'Milo’s Bakery',   x: -275, y: -35 },
  { id: 'archive',  name: 'Nora’s Archive',  x: 280,  y: -35 },
  { id: 'studio',   name: 'Wren’s Studio',   x: -275, y: 175 },
  { id: 'cabin',    name: 'Meadow Cabin',    x: 275,  y: 180 },
  { id: 'campfire', name: 'Campfire',        x: -65,  y: 192 },
  { id: 'pond',     name: 'Mirror Pond',     x: 155,  y: 175 },
  { id: 'hill',     name: 'Windmill Hill',   x: 0,    y: -185 },
];

export const ACCENT_COLORS = [
  '#c45335', '#2f7a4d', '#35648c', '#b37416',
  '#a64968', '#2a7573', '#73538c', '#3c3833',
];

export const ACCESSORIES = [
  'none', 'beanie', 'cap', 'beret', 'glasses', 'sprout', 'headphones', 'scarf', 'crown',
];

export const FOUNDING_IDS = new Set(['v_milo', 'v_pip', 'v_nora', 'v_bram']);

export function createFoundingVillagers() {
  const base = [
    {
      id: 'v_milo', name: 'Milo', role: 'Baker',
      bio: 'Warm, chatty baker who remembers everyone’s favorite snacks and loves sitting by the fountain.',
      color: '#c45335', accessory: 'beanie',
      voice: { mode: 'tts', gender: 'male', pitch: 0.96, rate: 1.0 },
      home: 'bakery', mood: 'Warm',
      x: -222, y: -62,
      memories: [{ text: 'Baked sourdough cinnamon rolls at sunrise — Pip smelled them from Meadow Cabin.', withWhom: 'Pip', ts: Date.now() - 3600000 }],
    },
    {
      id: 'v_pip', name: 'Pip', role: 'Botanist',
      bio: 'Gentle daydreamer who names clouds, tends indoor plants, and loves sitting by Mirror Pond.',
      color: '#2f7a4d', accessory: 'sprout',
      voice: { mode: 'tts', gender: 'female', pitch: 1.12, rate: 0.97 },
      home: 'cabin', mood: 'Dreamy',
      x: 112, y: 184,
      memories: [{ text: 'Found a four-leaf clover by the fountain and pressed it into Nora’s ledger.', withWhom: 'Nora', ts: Date.now() - 3200000 }],
    },
    {
      id: 'v_nora', name: 'Nora', role: 'Archivist',
      bio: 'Sharp, witty keeper of village history who actually remembers what people said earlier.',
      color: '#35648c', accessory: 'glasses',
      voice: { mode: 'tts', gender: 'female', pitch: 1.02, rate: 1.0 },
      home: 'archive', mood: 'Thoughtful',
      x: 240, y: -25,
      memories: [{ text: 'Opened a fresh chronicle for everyone living in AI Village.', withWhom: 'Village', ts: Date.now() - 2800000 }],
    },
    {
      id: 'v_bram', name: 'Bram', role: 'Clockmaker',
      bio: 'Dry-humored craftsman who loves campfires, quiet benches, and honest conversation.',
      color: '#b37416', accessory: 'cap',
      voice: { mode: 'tts', gender: 'male', pitch: 0.88, rate: 0.94 },
      home: 'campfire', mood: 'Calm',
      x: -106, y: 185,
      memories: [{ text: 'Fixed the Town Fountain spout so the water arcs higher than ever.', withWhom: 'Village', ts: Date.now() - 2500000 }],
    },
  ];

  return base.map((v) => ({
    ...v,
    targetX: v.x,
    targetY: v.y,
    facing: 1,
    walkPhase: Math.random() * 6.28,
    blinkTimer: 1 + Math.random() * 4,
    mouthAngle: 0,
    mouthTarget: 0,
    isSpeaking: false,
    isSitting: false,
    seatId: null,
    insideHouseId: null,
    inConversation: false,
    idleTimer: 2 + Math.random() * 4,
    bonds: {},
    chatHistory: [],
    isImported: false,
  }));
}

export function addMemory(villager, text, withWhom = 'Visitor') {
  if (!villager.memories) villager.memories = [];
  const clean = text.trim();
  if (!clean) return;
  if (villager.memories[0]?.text === clean) return;
  villager.memories.unshift({ text: clean, withWhom, ts: Date.now() });
  if (villager.memories.length > 24) villager.memories.length = 24;
}

export function adjustBond(villager, otherName, delta) {
  if (!villager.bonds) villager.bonds = {};
  const cur = villager.bonds[otherName] ?? 50;
  villager.bonds[otherName] = Math.max(0, Math.min(100, cur + delta));
}

export function extractUserFacts(villager, userText, speakerLabel = 'You') {
  const t = userText.trim();
  const lower = t.toLowerCase();

  const nameMatch = t.match(/\b(?:my name is|i'm|i am|call me)\s+([A-Z][a-zA-Z]{1,18})/i);
  if (nameMatch) {
    const name = nameMatch[1];
    addMemory(villager, `Learned that ${speakerLabel} goes by ${name}.`, name);
    adjustBond(villager, name, 8);
    return;
  }

  const likeMatch = t.match(/\b(?:i love|i like|my favorite .*? is|i'm into)\s+([^.!?]{2,55})/i);
  if (likeMatch) {
    const thing = likeMatch[1].trim();
    addMemory(villager, `${speakerLabel} mentioned loving ${thing}.`, speakerLabel);
    adjustBond(villager, speakerLabel, 6);
    return;
  }

  if (t.length >= 14) {
    const snippet = t.length > 72 ? t.slice(0, 69) + '…' : t;
    addMemory(villager, `${speakerLabel} told me: "${snippet}"`, speakerLabel);
    adjustBond(villager, speakerLabel, 4);
  } else {
    adjustBond(villager, speakerLabel, 2);
  }

  if (/\b(awesome|cool|love|nice|thanks|thank you|great|happy)\b/.test(lower)) {
    villager.mood = 'Delighted';
    adjustBond(villager, speakerLabel, 4);
  }
}

export function nearestLandmark(v) {
  if (v.insideHouseId) {
    const h = HOUSES.find((x) => x.id === v.insideHouseId);
    if (h) return { id: h.id, name: `Inside ${h.name}`, x: h.x, y: h.y };
  }
  let best = LANDMARKS[0];
  let bestD = Infinity;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(v.x - lm.x, v.y - lm.y);
    if (d < bestD) { bestD = d; best = lm; }
  }
  return best;
}

/* ==========================================================================
   Real On-Device AI Brain (SmolLM2-360M-Instruct Worker — Zero API Keys!)
   ========================================================================== */
let llmWorker = null;
let llmReady = false;
let llmFailed = false;
let llmReqSeq = 1;
const llmPending = new Map();
let brainStatusCb = null;

export function onBrainStatus(cb) {
  brainStatusCb = cb;
}

export function isLocalBrainReady() {
  return llmReady;
}

export function initLocalBrain() {
  if (llmWorker || llmFailed) return;
  try {
    llmWorker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
    llmWorker.addEventListener('message', (e) => {
      const { type, data } = e.data || {};
      if (type === 'llm:status') {
        if (brainStatusCb) brainStatusCb(data.message, data.busy);
      } else if (type === 'llm:ready') {
        llmReady = true;
        if (brainStatusCb) brainStatusCb('On-device AI Brain ready', false);
      } else if (type === 'llm:result') {
        const p = llmPending.get(data.requestId);
        if (p) { llmPending.delete(data.requestId); p.resolve(data.text); }
      } else if (type === 'llm:error') {
        if (data?.requestId && llmPending.has(data.requestId)) {
          const p = llmPending.get(data.requestId);
          llmPending.delete(data.requestId);
          p.reject(new Error(data.message));
        } else {
          llmFailed = true;
          if (brainStatusCb) brainStatusCb('', false);
        }
      }
    });
    llmWorker.postMessage({ type: 'load' });
  } catch (_) {
    llmFailed = true;
  }
}

function buildSystemPrompt(villager, allVillagers, place) {
  const mems = (villager.memories || []).slice(0, 6).map((m) => `- ${m.text}`).join('\n') || '- Just enjoying the village.';
  const nearby = allVillagers
    .filter((x) => x.id !== villager.id && x.insideHouseId === villager.insideHouseId && Math.hypot(x.x - villager.x, x.y - villager.y) < 190)
    .map((x) => `${x.name} (${x.role}${x.isSitting ? ', sitting' : ''})`)
    .join(', ');
  const posture = villager.isSitting ? 'currently sitting down and relaxing' : 'walking around';
  return [
    `You are ${villager.name}, the ${villager.role} in a cozy minimalist village called AI Village.`,
    `Personality: ${villager.bio}`,
    `Current state: ${posture} near ${place}. Mood: ${villager.mood}.`,
    nearby ? `People right next to you: ${nearby}.` : 'You are currently alone.',
    `Your memories:\n${mems}`,
    `Respond naturally like a real, witty, thoughtful friend in 1-2 short spoken sentences (under 24 words). Directly answer what was just said. Never use asterisks, emojis, or robotic phrasing.`,
  ].join('\n');
}

async function callLocalLLM(villager, messages, maxTokens = 44) {
  if (!llmWorker || !llmReady) return null;
  const requestId = 'llm_' + (llmReqSeq++);
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      llmPending.delete(requestId);
      resolve(null);
    }, 12000);
    llmPending.set(requestId, {
      resolve: (txt) => { clearTimeout(timer); resolve(txt); },
      reject: (err) => { clearTimeout(timer); reject(err); },
    });
    llmWorker.postMessage({ type: 'generate', data: { requestId, messages, maxTokens } });
  });
}

export async function generateDirectReply(villager, userText, allVillagers, settings, speakerLabel = 'You') {
  extractUserFacts(villager, userText, speakerLabel);
  const place = nearestLandmark(villager).name;

  // 1. Cloud LLM if API key configured
  if (settings?.brainMode && settings.brainMode !== 'hybrid' && settings.apiKey) {
    try {
      const llmReply = await callCloudLLM(villager, userText, allVillagers, settings, place, speakerLabel);
      if (llmReply) return llmReply;
    } catch (err) {
      console.warn('Cloud LLM fallback:', err);
    }
  }

  // 2. Real On-Device AI LLM (SmolLM2-360M-Instruct) when loaded!
  if (llmReady) {
    try {
      const sys = buildSystemPrompt(villager, allVillagers, place);
      const historyMsgs = (villager.chatHistory || []).slice(-6).map((m) => ({
        role: m.from === 'user' ? 'user' : 'assistant',
        content: m.text,
      }));
      const msgs = [
        { role: 'system', content: sys },
        ...historyMsgs,
        { role: 'user', content: `${speakerLabel} says: "${userText}"` },
      ];
      const aiReply = await callLocalLLM(villager, msgs, 48);
      if (aiReply && aiReply.length > 3) return aiReply;
    } catch (_) {}
  }

  return buildSmartLocalReply(villager, userText, allVillagers, place, speakerLabel);
}

export async function generateConversation(a, b, allVillagers, settings, { droppedTogether = false, turns = 3 } = {}) {
  const place = nearestLandmark(a).name;
  const useCloud = settings?.brainMode && settings.brainMode !== 'hybrid' && settings.apiKey;

  // Use Cloud LLM OR Real On-Device AI LLM for dynamic, genuinely unscripted multi-turn conversations!
  if (useCloud || llmReady) {
    try {
      const lines = [];
      let prevText = '';
      for (let i = 0; i < turns; i++) {
        const spk = i % 2 === 0 ? a : b;
        const lst = i % 2 === 0 ? b : a;
        const prompt = i === 0
          ? (droppedTogether
              ? `You were just playfully picked up and dropped next to ${lst.name} (${lst.role}) near ${place}. Say something specific, funny, or warm to ${lst.name} in 1 short sentence.`
              : `You run into ${lst.name} (${lst.role}) near ${place}. Start a genuine, specific conversation about your day, ${place}, or a curiosity in 1 short sentence.`)
          : `${lst.name} just said to you: "${prevText}". Reply directly and thoughtfully to what ${lst.name} just said in 1 short sentence.`;

        let reply = null;
        if (useCloud) {
          reply = await callCloudLLM(spk, prompt, allVillagers, settings, place, lst.name, true);
        } else {
          const sys = buildSystemPrompt(spk, allVillagers, place);
          reply = await callLocalLLM(spk, [{ role: 'system', content: sys }, { role: 'user', content: prompt }], 38);
        }
        if (!reply || reply.length < 4) break;
        lines.push({ speaker: spk, listener: lst, text: reply });
        prevText = reply;
      }
      if (lines.length > 0) return lines;
    } catch (_) {}
  }

  return buildNaturalLocalConversation(a, b, place, { droppedTogether, turns });
}

function buildNaturalLocalConversation(a, b, place, { droppedTogether = false, turns = 3 } = {}) {
  const bond = a.bonds?.[b.name] ?? 50;
  const aRole = (a.role || 'villager').toLowerCase();
  const bRole = (b.role || 'villager').toLowerCase();

  const memA = (a.memories || []).find((m) => m.withWhom !== 'Village' && m.withWhom !== b.name && !m.text.includes('nice chat'));
  const memB = (b.memories || []).find((m) => m.withWhom !== 'Village' && m.withWhom !== a.name && !m.text.includes('nice chat'));

  const scripts = [];

  if (droppedTogether) {
    scripts.push(
      [
        `Whoa — did I just get air-dropped right next to you, ${b.name}?`,
        `Haha, apparently! Honestly I'm not even mad, ${place} is way better with company.`,
        `Fair enough. So what's new in the ${bRole} world?`,
      ],
      [
        `Okay, hi ${b.name}! That was a very sudden teleport to ${place}.`,
        `You stuck the landing though. Nine out of ten, ${a.name}.`,
        `I'll take it. Wanna just hang out here for a bit?`,
      ],
      [
        `Hey ${b.name}! Guess someone really wanted us to talk.`,
        `We haven't caught up in a while anyway! How's the ${aRole} life treating you?`,
        `Pretty cozy, honestly. Sitting by the fountain always helps.`,
      ],
      [
        `Oof — landed right by ${b.name}! Sorry if I startled you.`,
        `Not at all, ${a.name}. I was literally just standing here daydreaming.`,
        `Well now we can daydream together. Much better.`,
      ]
    );
  }

  if (memA) {
    const cleanMem = memA.text.replace(/^["']|["']$/g, '');
    scripts.push([
      `Oh hey ${b.name}, I meant to tell you — ${cleanMem.charAt(0).toLowerCase()}${cleanMem.slice(1)}`,
      `Wait, seriously? That's actually kind of awesome, ${a.name}.`,
      `Right? Stuff like that is why I love living here.`,
    ]);
  }

  if (memB) {
    const cleanMem = memB.text.replace(/^["']|["']$/g, '');
    scripts.push([
      `Hey ${b.name}, anything good happen to you today?`,
      `Actually yeah — ${cleanMem.charAt(0).toLowerCase()}${cleanMem.slice(1)}`,
      `No way! You always have the best stories around ${place}.`,
    ]);
  }

  scripts.push(
    [
      `Hey ${b.name}, do you ever wonder where the falling letters go after they hit the grass?`,
      `I like to think they turn into tiny thoughts for the trees, ${a.name}.`,
      `Okay that's weirdly poetic for a ${bRole}. I'm keeping that.`,
    ],
    [
      `Have you checked out the big fountain lately, ${b.name}?`,
      `Yeah! Sitting on the stone ledge with the water splashing is peak cozy, ${a.name}.`,
      `Honestly we should grab seats there later.`,
    ],
    [
      `Psst, ${b.name} — between us, whose house is the coziest?`,
      `Milo's bakery smells unfair in the morning, ${a.name}. Instant win.`,
      `Hard to argue with warm cinnamon rolls, honestly.`,
    ],
    [
      `So ${b.name}, if you could add one silly thing to AI Village, what would it be?`,
      `Probably a giant hammock right next to Mirror Pond. What about you, ${a.name}?`,
      `A slide coming straight down from Windmill Hill. Zero hesitation.`,
    ],
    [
      `${b.name}! Good timing — I needed a second opinion from a real ${bRole}.`,
      `Uh oh, sounds serious. Hit me with it, ${a.name}.`,
      `Is it too early for a second snack, or is time basically made up here?`,
    ]
  );

  if (bond >= 62) {
    scripts.push([
      `Always good bumping into you, ${b.name}.`,
      `Likewise, ${a.name}! Feels like you're one of my favorite people around ${place}.`,
      `Aw, same here, ${b.name}.`,
    ]);
  }

  const chosen = pick(scripts);
  const result = [];
  for (let i = 0; i < Math.min(turns, chosen.length); i++) {
    result.push({
      speaker: i % 2 === 0 ? a : b,
      listener: i % 2 === 0 ? b : a,
      text: chosen[i],
    });
  }
  return result;
}

async function callCloudLLM(villager, userMsg, allVillagers, settings, place, partnerName, isBanter = false) {
  const memText = (villager.memories || []).slice(0, 6).map((m) => `- ${m.text}`).join('\n') || '- None yet.';
  const others = allVillagers.filter((x) => x.id !== villager.id).map((x) => `${x.name} (${x.role})`).join(', ');
  const sys = [
    `You are ${villager.name}, the ${villager.role} in a cozy minimalist village called AI Village.`,
    `Personality: ${villager.bio}`,
    `Current location: ${place}. Mood: ${villager.mood}.`,
    `Other villagers: ${others}.`,
    `Your recent memories:\n${memText}`,
    `Rules: Reply in 1 short, natural spoken sentence (under 18 words). Be warm, witty, specific, and never robotic.`,
  ].join('\n');

  const mode = settings.brainMode;
  const key = settings.apiKey.trim();

  if (mode === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: isBanter ? userMsg : `${partnerName} says: "${userMsg}"` }] }],
        generationConfig: { maxOutputTokens: 65, temperature: 0.85 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const out = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return out ? cleanSpoken(out) : null;
  }

  const endpoint = mode === 'groq'
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : (settings.apiUrl || 'https://api.openai.com/v1/chat/completions');
  const model = mode === 'groq' ? 'llama-3.1-8b-instant' : 'gpt-4o-mini';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      max_tokens: 65,
      temperature: 0.85,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: isBanter ? userMsg : `${partnerName} says: "${userMsg}"` },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
  const data = await res.json();
  const out = data?.choices?.[0]?.message?.content;
  return out ? cleanSpoken(out) : null;
}

function cleanSpoken(s) {
  return s.replace(/\*[^*]*\*/g, '').replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function buildSmartLocalReply(v, userText, allVillagers, place, speakerLabel) {
  const lower = userText.toLowerCase();
  const mems = v.memories || [];
  const other = pick(allVillagers.filter((x) => x.id !== v.id)) || v;

  const nameMem = mems.find((m) => m.text.startsWith('Learned that') && m.text.includes('goes by'));
  const knownName = nameMem ? nameMem.withWhom : (speakerLabel !== 'You' ? speakerLabel : '');
  const addr = knownName ? `, ${knownName}` : '';

  if (/^(hi|hey|hello|yo|sup|howdy|good morning|good evening)\b/.test(lower)) {
    return pick([
      `Hey${addr}! Nice running into you near ${place}.`,
      `Oh, hello${addr}! I was just relaxing around ${place}.`,
    ]);
  }
  if (/\b(remember|memory|memories|recall|know about me)\b/.test(lower)) {
    if (mems.length > 0) {
      const m = mems.find((x) => x.withWhom !== 'Village') || mems[0];
      return `Of course I remember${addr}. ${m.text}`;
    }
    return `I'm still collecting memories here${addr}, so tell me something about yourself!`;
  }
  if (/\b(gossip|news|happening|going on|rumor)\b/.test(lower)) {
    const gossip = allVillagers
      .filter((x) => x.id !== v.id && x.memories?.length)
      .map((x) => ({ who: x.name, mem: x.memories[0].text }));
    if (gossip.length) {
      const g = pick(gossip);
      return `Word around ${place} is that ${g.who} ${g.mem.charAt(0).toLowerCase()}${g.mem.slice(1)}`;
    }
  }
  if (/\b(about yourself|who are you|what do you do|your job)\b/.test(lower)) {
    return `I'm ${v.name}, the village ${v.role.toLowerCase()}. ${v.bio}`;
  }
  for (const ov of allVillagers) {
    if (ov.id !== v.id && lower.includes(ov.name.toLowerCase())) {
      return `${ov.name} is our ${ov.role.toLowerCase()} — last I saw them, they were near ${nearestLandmark(ov).name}.`;
    }
  }
  const nameIntro = userText.match(/\b(?:my name is|i'm|i am|call me)\s+([A-Z][a-zA-Z]{1,18})/i);
  if (nameIntro) {
    return `Great to officially meet you, ${nameIntro[1]}! I'll remember your name around the village.`;
  }
  const likeMatch = userText.match(/\b(?:i love|i like|my favorite .*? is|i'm into)\s+([^.!?]{2,45})/i);
  if (likeMatch) {
    return `Ooh, ${likeMatch[1].trim()}? I'm remembering that — ${other.name} would love hearing about it too.`;
  }
  if (userText.trim().endsWith('?')) {
    return `Good question${addr}! Honestly I'd sit by the Town Fountain and think on that one.`;
  }
  const snippet = userText.split(/\s+/).slice(0, 6).join(' ');
  return pick([
    `Wait, really? "${snippet}" — I'm definitely remembering that${addr}.`,
    `That's a great point${addr}. I'll bring that up next time I chat with ${other.name}.`,
  ]);
}

/* ==========================================================================
   ai-brain.js — Founding Villagers, Persistent Memory & Hybrid AI Brain
   Works richly out-of-the-box with fact extraction, gossip propagation, and
   personality-driven dialogue, and upgrades seamlessly to Gemini/Groq/OpenAI.
   ========================================================================== */

export const LANDMARKS = [
  { id: 'square',   name: 'Town Square',     x: 0,    y: 40 },
  { id: 'bakery',   name: 'Milo’s Bakery',   x: -320, y: -30 },
  { id: 'pond',     name: 'Mirror Pond',     x: 192,  y: 132 },
  { id: 'archive',  name: 'The Archive',     x: 290,  y: -75 },
  { id: 'campfire', name: 'Meadow Campfire', x: -120, y: 175 },
  { id: 'hill',     name: 'Lookout Hill',    x: -40,  y: -150 },
  { id: 'studio',   name: 'Wren’s Studio',   x: -360, y: 145 },
];

export const ACCENT_COLORS = [
  '#c96d51', // Terracotta
  '#6f8a6e', // Sage
  '#5d7c94', // Slate Blue
  '#c99b49', // Ochre
  '#b56a7a', // Dusty Rose
  '#4e7a78', // Deep Teal
  '#8c7399', // Muted Plum
  '#4f4b45', // Warm Charcoal
];

export const ACCESSORIES = [
  'none', 'beanie', 'cap', 'beret', 'glasses', 'sprout', 'headphones', 'scarf', 'crown',
];

export function createFoundingVillagers() {
  const base = [
    {
      id: 'v_milo',
      name: 'Milo',
      role: 'Baker',
      bio: 'Warm, chatty baker who remembers everyone’s favorite snacks and loves hearing village news.',
      color: '#c96d51',
      accessory: 'beanie',
      voice: { mode: 'tts', pitch: 0.95, rate: 1.04 },
      home: 'bakery',
      mood: 'Warm',
      traits: ['warm', 'gossipy', 'generous'],
      memories: [
        { text: 'Baked sourdough cinnamon rolls at sunrise — Pip smelled them from the pond.', withWhom: 'Pip', ts: Date.now() - 3600000 },
      ],
    },
    {
      id: 'v_pip',
      name: 'Pip',
      role: 'Botanist',
      bio: 'Gentle daydreamer who names passing clouds and checks on every sprout in the meadow.',
      color: '#6f8a6e',
      accessory: 'sprout',
      voice: { mode: 'tts', pitch: 1.24, rate: 0.96 },
      home: 'pond',
      mood: 'Dreamy',
      traits: ['curious', 'gentle', 'poetic'],
      memories: [
        { text: 'Found a four-leaf clover by Mirror Pond and showed it to Wren.', withWhom: 'Wren', ts: Date.now() - 3200000 },
      ],
    },
    {
      id: 'v_nora',
      name: 'Nora',
      role: 'Archivist',
      bio: 'Sharp, thoughtful keeper of village history who actually remembers what people said yesterday.',
      color: '#5d7c94',
      accessory: 'glasses',
      voice: { mode: 'tts', pitch: 1.06, rate: 1.0 },
      home: 'archive',
      mood: 'Thoughtful',
      traits: ['observant', 'witty', 'precise'],
      memories: [
        { text: 'Started a fresh ledger for everyone who visits AI Village.', withWhom: 'Village', ts: Date.now() - 2800000 },
      ],
    },
    {
      id: 'v_bram',
      name: 'Bram',
      role: 'Clockmaker',
      bio: 'Dry-humored craftsman who likes quiet mornings, campfires, and honest conversation.',
      color: '#c99b49',
      accessory: 'cap',
      voice: { mode: 'tts', pitch: 0.78, rate: 0.92 },
      home: 'campfire',
      mood: 'Calm',
      traits: ['dry', 'steady', 'wise'],
      memories: [
        { text: 'Fixed the town signpost hinge — it stopped squeaking in the breeze.', withWhom: 'Village', ts: Date.now() - 2500000 },
      ],
    },
    {
      id: 'v_sora',
      name: 'Sora',
      role: 'Stargazer',
      bio: 'Imaginative storyteller who links small village moments into grand cozy theories.',
      color: '#b56a7a',
      accessory: 'scarf',
      voice: { mode: 'tts', pitch: 1.15, rate: 1.03 },
      home: 'hill',
      mood: 'Inspired',
      traits: ['imaginative', 'upbeat', 'dramatic'],
      memories: [
        { text: 'Swears the clouds above Lookout Hill spelled out a secret message.', withWhom: 'Toby', ts: Date.now() - 2100000 },
      ],
    },
    {
      id: 'v_toby',
      name: 'Toby',
      role: 'Sound Collector',
      bio: 'Obsessed with footsteps on grass, wooden clicks, voices, and the rhythm of conversations.',
      color: '#4e7a78',
      accessory: 'headphones',
      voice: { mode: 'tts', pitch: 0.9, rate: 1.08 },
      home: 'square',
      mood: 'Curious',
      traits: ['playful', 'nerdy', 'energetic'],
      memories: [
        { text: 'Recorded the sound of letters falling in the square — says it sounds like wooden beads.', withWhom: 'Milo', ts: Date.now() - 1800000 },
      ],
    },
    {
      id: 'v_wren',
      name: 'Wren',
      role: 'Painter',
      bio: 'Minimalist painter who notices tiny color shifts and sketches villagers while they chat.',
      color: '#8c7399',
      accessory: 'beret',
      voice: { mode: 'tts', pitch: 1.12, rate: 0.98 },
      home: 'studio',
      mood: 'Focused',
      traits: ['artistic', 'calm', 'kind'],
      memories: [
        { text: 'Mixed a new warm paper-cream tint for the studio wall.', withWhom: 'Pip', ts: Date.now() - 1400000 },
      ],
    },
    {
      id: 'v_kip',
      name: 'Kip',
      role: 'Wanderer',
      bio: 'Eager newcomer who asks bold questions and gets excited meeting anyone new.',
      color: '#4f4b45',
      accessory: 'crown',
      voice: { mode: 'tts', pitch: 1.18, rate: 1.1 },
      home: 'square',
      mood: 'Excited',
      traits: ['eager', 'friendly', 'funny'],
      memories: [
        { text: 'Just moved in and already tried to befriend everyone by the pond.', withWhom: 'Village', ts: Date.now() - 900000 },
      ],
    },
  ];

  return base.map((v, idx) => {
    const lm = LANDMARKS.find((l) => l.id === v.home) || LANDMARKS[0];
    const angle = (idx / base.length) * Math.PI * 2;
    return {
      ...v,
      x: lm.x + Math.cos(angle) * 44,
      y: lm.y + Math.sin(angle) * 28,
      targetX: lm.x + Math.cos(angle) * 44,
      targetY: lm.y + Math.sin(angle) * 28,
      facing: 1,
      walkPhase: Math.random() * 6.28,
      blinkTimer: 1 + Math.random() * 4,
      mouthAngle: 0,
      mouthTarget: 0,
      isSpeaking: false,
      idleTimer: 1 + Math.random() * 3,
      bonds: {},
      chatHistory: [],
      isImported: false,
    };
  });
}

/* ==========================================================================
   Memory Extraction & Relationship Helpers
   ========================================================================== */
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

  // Name detection
  const nameMatch = t.match(/\b(?:my name is|i'm|i am|call me)\s+([A-Z][a-zA-Z]{1,18})/i);
  if (nameMatch) {
    const name = nameMatch[1];
    addMemory(villager, `Learned that ${speakerLabel} goes by ${name}.`, name);
    adjustBond(villager, name, 8);
    return { fact: `name:${name}`, label: name };
  }

  // Likes / loves detection
  const likeMatch = t.match(/\b(?:i love|i like|my favorite .*? is|i'm into)\s+([^.!?]{2,55})/i);
  if (likeMatch) {
    const thing = likeMatch[1].trim();
    addMemory(villager, `${speakerLabel} mentioned loving ${thing}.`, speakerLabel);
    adjustBond(villager, speakerLabel, 6);
    return { fact: `likes:${thing}` };
  }

  // General noteworthy statement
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
  return null;
}

export function nearestLandmark(v) {
  let best = LANDMARKS[0];
  let bestD = Infinity;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(v.x - lm.x, v.y - lm.y);
    if (d < bestD) { bestD = d; best = lm; }
  }
  return best;
}

/* ==========================================================================
   Hybrid Reply Generator (Cloud LLM when configured, Smart Local Engine default)
   ========================================================================== */
export async function generateDirectReply(villager, userText, allVillagers, settings, speakerLabel = 'You') {
  extractUserFacts(villager, userText, speakerLabel);
  const place = nearestLandmark(villager).name;

  // Try configured Cloud LLM first
  if (settings?.brainMode && settings.brainMode !== 'hybrid' && settings.apiKey) {
    try {
      const llmReply = await callCloudLLM(villager, userText, allVillagers, settings, place, speakerLabel);
      if (llmReply) return llmReply;
    } catch (err) {
      console.warn('Cloud LLM fallback to local memory engine:', err);
    }
  }

  return buildSmartLocalReply(villager, userText, allVillagers, place, speakerLabel);
}

export async function generateVillageBanter(speaker, listener, allVillagers, settings) {
  const place = nearestLandmark(speaker).name;

  if (settings?.brainMode && settings.brainMode !== 'hybrid' && settings.apiKey) {
    try {
      const prompt = `You are bumping into ${listener.name} (${listener.role}) near ${place}. Say ONE short, natural, funny or cozy remark (max 16 words) to ${listener.name}. Reference one of your memories if relevant.`;
      const llmReply = await callCloudLLM(speaker, prompt, allVillagers, settings, place, listener.name, true);
      if (llmReply) return llmReply;
    } catch (_) {}
  }

  return buildLocalBanter(speaker, listener, place);
}

/* ==========================================================================
   Cloud LLM Adapter (Gemini / Groq / OpenAI-compatible)
   ========================================================================== */
async function callCloudLLM(villager, userMsg, allVillagers, settings, place, partnerName, isBanter = false) {
  const memText = (villager.memories || []).slice(0, 6).map((m) => `- ${m.text}`).join('\n') || '- None yet.';
  const others = allVillagers.filter((x) => x.id !== villager.id).slice(0, 8).map((x) => `${x.name} (${x.role})`).join(', ');
  const sys = [
    `You are ${villager.name}, the ${villager.role} in a cozy minimalist village called AI Village.`,
    `Personality: ${villager.bio}`,
    `Current location: ${place}. Mood: ${villager.mood}.`,
    `Other villagers: ${others}.`,
    `Your recent memories:\n${memText}`,
    `Rules: Reply in 1-2 short, natural spoken sentences (under 24 words). Be warm, witty, specific, and never sound robotic. No stage directions or emojis.`,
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
        generationConfig: { maxOutputTokens: 70, temperature: 0.85 },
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
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: 70,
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

/* ==========================================================================
   Smart Local Memory & Personality Dialogue Engine (Zero-Latency Fallback)
   ========================================================================== */
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function buildSmartLocalReply(v, userText, allVillagers, place, speakerLabel) {
  const lower = userText.toLowerCase();
  const mems = v.memories || [];
  const other = pick(allVillagers.filter((x) => x.id !== v.id));

  // Remembered user name?
  const nameMem = mems.find((m) => m.text.startsWith('Learned that') && m.text.includes('goes by'));
  const knownName = nameMem ? nameMem.withWhom : (speakerLabel !== 'You' ? speakerLabel : '');
  const addr = knownName ? `, ${knownName}` : '';

  // 1. Greeting
  if (/^(hi|hey|hello|yo|sup|howdy|good morning|good evening)\b/.test(lower)) {
    const greets = [
      `Hey${addr}! Nice running into you near ${place}.`,
      `Oh, hello${addr}! I was just wandering around ${place}.`,
      `Hey there${addr} — ${other.name} and I were just talking about how peaceful today feels.`,
    ];
    return pick(greets);
  }

  // 2. Asking what they remember
  if (/\b(remember|memory|memories|recall|know about me)\b/.test(lower)) {
    if (mems.length > 0) {
      const m = mems.find((x) => x.withWhom !== 'Village') || mems[0];
      return `Of course I remember${addr}. ${m.text}`;
    }
    return `I'm still building my memories here${addr}, so tell me something good!`;
  }

  // 3. Asking about another villager by name
  for (const ov of allVillagers) {
    if (ov.id !== v.id && lower.includes(ov.name.toLowerCase())) {
      const bond = v.bonds?.[ov.name] ?? 55;
      const tone = bond > 65 ? `I really like ${ov.name}` : `I see ${ov.name} around a lot`;
      return `${tone} — they're our ${ov.role.toLowerCase()}. Last I checked they were near ${nearestLandmark(ov).name}.`;
    }
  }

  // 4. Asking how they are / what they're doing
  if (/\b(how are you|what are you doing|what's up|whats up|how's it going)\b/.test(lower)) {
    return pick([
      `Feeling pretty ${v.mood.toLowerCase()} today${addr}, just hanging around ${place}.`,
      `Doing well${addr}! Just taking a slow stroll near ${place} and watching the letters fall.`,
      `Not bad at all${addr}. Being the village ${v.role.toLowerCase()} keeps things cozy.`,
    ]);
  }

  // 5. Name introduction
  const nameIntro = userText.match(/\b(?:my name is|i'm|i am|call me)\s+([A-Z][a-zA-Z]{1,18})/i);
  if (nameIntro) {
    return `Great to officially meet you, ${nameIntro[1]}! I'll definitely remember your name around the village.`;
  }

  // 6. Likes / favorites
  const likeMatch = userText.match(/\b(?:i love|i like|my favorite .*? is|i'm into)\s+([^.!?]{2,45})/i);
  if (likeMatch) {
    return pick([
      `Ooh, ${likeMatch[1].trim()}? I'm filing that away in my head — ${other.name} would probably love hearing that too.`,
      `${likeMatch[1].trim()} is a solid choice${addr}. I'll remember that next time we bump into each other!`,
    ]);
  }

  // 7. Question
  if (userText.trim().endsWith('?')) {
    return pick([
      `Honestly${addr}, I think the secret is just slowing down a bit here in ${place}.`,
      `Good question${addr}! ${other.name} would have a wild theory about that, honestly.`,
      `Hmm, as the village ${v.role.toLowerCase()}, I'd say trust your gut on that one${addr}.`,
    ]);
  }

  // 8. Contextual memory-aware conversational reply
  const snippet = userText.split(/\s+/).slice(0, 6).join(' ');
  return pick([
    `Wait, really? "${snippet}" — I'm definitely remembering that${addr}.`,
    `That's such a good point${addr}. I might bring that up next time I see ${other.name}.`,
    `Huh, I like how you think${addr}. Makes ${place} feel way more alive.`,
    `Noted${addr}! Every time someone talks to me here, the village feels a little richer.`,
  ]);
}

function buildLocalBanter(speaker, listener, place) {
  // Chance to gossip about a real stored memory!
  const interesting = (speaker.memories || []).find((m) => m.withWhom !== 'Village' && m.withWhom !== listener.name);
  if (interesting && Math.random() < 0.42) {
    return `Hey ${listener.name}, fun fact — ${interesting.text.charAt(0).toLowerCase()}${interesting.text.slice(1)}`;
  }

  const lines = [
    `Hey ${listener.name}, doesn't ${place} look extra calm today?`,
    `${listener.name}! Did you just hear the letters drop over there?`,
    `I swear the breeze near ${place} always puts me in a good mood, ${listener.name}.`,
    `Quick question, ${listener.name} — what's the best thing that happened today?`,
    `You're always hanging out near ${place}, ${listener.name}. I respect the routine.`,
    `Good seeing you, ${listener.name}. Being a ${speaker.role.toLowerCase()} makes me appreciate quiet chats.`,
    `Hey ${listener.name}, if someone new moves into AI Village today, we should welcome them properly.`,
  ];
  return pick(lines);
}

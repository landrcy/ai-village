/* ==========================================================================
   ai-brain.js — Expanded 12-Villager AI Village, 11 Landmarks & Hybrid Brain
   ========================================================================== */

export const LANDMARKS = [
  { id: 'square',     name: 'Town Square',        x: 0,    y: 20 },
  { id: 'bakery',     name: 'Milo’s Bakery',      x: -380, y: -70 },
  { id: 'archive',    name: 'The Grand Archive',  x: 390,  y: -110 },
  { id: 'studio',     name: 'Wren’s Studio',      x: -440, y: 195 },
  { id: 'pond',       name: 'Mirror Pond',        x: 245,  y: 165 },
  { id: 'campfire',   name: 'Meadow Campfire',    x: -145, y: 230 },
  { id: 'windmill',   name: 'Windmill Hill',      x: -70,  y: -285 },
  { id: 'orchard',    name: 'Orchard Grove',      x: -740, y: 40 },
  { id: 'gazebo',     name: 'Music Gazebo',       x: 680,  y: 75 },
  { id: 'greenhouse', name: 'Sunlit Greenhouse',  x: 640,  y: -250 },
  { id: 'meadow',     name: 'South Meadow',       x: 160,  y: 345 },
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
      id: 'v_milo', name: 'Milo', role: 'Baker',
      bio: 'Warm, chatty baker who remembers everyone’s favorite snacks and loves hearing village news.',
      color: '#c96d51', accessory: 'beanie',
      voice: { mode: 'tts', gender: 'male', pitch: 0.96, rate: 1.0 },
      home: 'bakery', mood: 'Warm',
      memories: [{ text: 'Baked sourdough cinnamon rolls at sunrise — Pip smelled them all the way from the greenhouse.', withWhom: 'Pip', ts: Date.now() - 3600000 }],
    },
    {
      id: 'v_pip', name: 'Pip', role: 'Botanist',
      bio: 'Gentle daydreamer who names passing clouds and tends the Sunlit Greenhouse.',
      color: '#6f8a6e', accessory: 'sprout',
      voice: { mode: 'tts', gender: 'female', pitch: 1.12, rate: 0.97 },
      home: 'greenhouse', mood: 'Dreamy',
      memories: [{ text: 'Found a four-leaf clover by Mirror Pond and pressed it into Nora’s ledger.', withWhom: 'Nora', ts: Date.now() - 3200000 }],
    },
    {
      id: 'v_nora', name: 'Nora', role: 'Archivist',
      bio: 'Sharp, thoughtful keeper of village history who actually remembers what people said yesterday.',
      color: '#5d7c94', accessory: 'glasses',
      voice: { mode: 'tts', gender: 'female', pitch: 1.02, rate: 1.0 },
      home: 'archive', mood: 'Thoughtful',
      memories: [{ text: 'Opened a fresh chronicle for everyone who visits AI Village.', withWhom: 'Village', ts: Date.now() - 2800000 }],
    },
    {
      id: 'v_bram', name: 'Bram', role: 'Clockmaker',
      bio: 'Dry-humored craftsman who likes quiet mornings, campfires, and honest conversation.',
      color: '#c99b49', accessory: 'cap',
      voice: { mode: 'tts', gender: 'male', pitch: 0.88, rate: 0.94 },
      home: 'campfire', mood: 'Calm',
      memories: [{ text: 'Oiled the windmill gears on Windmill Hill so they spin without a squeak.', withWhom: 'Otto', ts: Date.now() - 2500000 }],
    },
    {
      id: 'v_sora', name: 'Sora', role: 'Stargazer',
      bio: 'Imaginative storyteller who links small village moments into grand cozy theories.',
      color: '#b56a7a', accessory: 'scarf',
      voice: { mode: 'tts', gender: 'female', pitch: 1.08, rate: 1.02 },
      home: 'windmill', mood: 'Inspired',
      memories: [{ text: 'Swears the clouds above Windmill Hill spelled out a welcome message.', withWhom: 'Toby', ts: Date.now() - 2100000 }],
    },
    {
      id: 'v_toby', name: 'Toby', role: 'Sound Collector',
      bio: 'Obsessed with footsteps on grass, wooden clicks, voices, and acoustics at the Music Gazebo.',
      color: '#4e7a78', accessory: 'headphones',
      voice: { mode: 'tts', gender: 'male', pitch: 0.98, rate: 1.05 },
      home: 'gazebo', mood: 'Curious',
      memories: [{ text: 'Recorded the sound of falling letters in Town Square — says it sounds like wooden beads.', withWhom: 'Milo', ts: Date.now() - 1800000 }],
    },
    {
      id: 'v_wren', name: 'Wren', role: 'Painter',
      bio: 'Minimalist painter who notices tiny color shifts and sketches villagers while they chat.',
      color: '#8c7399', accessory: 'beret',
      voice: { mode: 'tts', gender: 'female', pitch: 1.04, rate: 0.97 },
      home: 'studio', mood: 'Focused',
      memories: [{ text: 'Mixed a warm paper-cream tint for the studio wall.', withWhom: 'Pip', ts: Date.now() - 1400000 }],
    },
    {
      id: 'v_kip', name: 'Kip', role: 'Wanderer',
      bio: 'Eager newcomer who asks bold questions and gets excited meeting anyone new.',
      color: '#4f4b45', accessory: 'crown',
      voice: { mode: 'tts', gender: 'male', pitch: 1.08, rate: 1.06 },
      home: 'square', mood: 'Excited',
      memories: [{ text: 'Walked across the wooden bridge over Mirror Pond three times just for fun.', withWhom: 'Village', ts: Date.now() - 900000 }],
    },
    {
      id: 'v_cleo', name: 'Cleo', role: 'Barista',
      bio: 'Upbeat espresso enthusiast who runs the outdoor café tables next to Milo’s Bakery.',
      color: '#c96d51', accessory: 'scarf',
      voice: { mode: 'tts', gender: 'female', pitch: 1.06, rate: 1.04 },
      home: 'bakery', mood: 'Upbeat',
      memories: [{ text: 'Served oat lattes in Town Square while Toby tested the gazebo echo.', withWhom: 'Toby', ts: Date.now() - 1100000 }],
    },
    {
      id: 'v_otto', name: 'Otto', role: 'Miller',
      bio: 'Gentle giant of a thinker who tends Windmill Hill and gives surprisingly good life advice.',
      color: '#c99b49', accessory: 'beanie',
      voice: { mode: 'tts', gender: 'male', pitch: 0.85, rate: 0.92 },
      home: 'windmill', mood: 'Steady',
      memories: [{ text: 'Watched the whole village from Windmill Hill while the breeze picked up.', withWhom: 'Bram', ts: Date.now() - 1600000 }],
    },
    {
      id: 'v_faye', name: 'Faye', role: 'Orchard Keeper',
      bio: 'Cheerful grower who looks after the Orchard Grove and trades fresh peaches for stories.',
      color: '#6f8a6e', accessory: 'beret',
      voice: { mode: 'tts', gender: 'female', pitch: 1.09, rate: 1.01 },
      home: 'orchard', mood: 'Sunny',
      memories: [{ text: 'Picked a basket of warm orchard apples for Milo’s afternoon pies.', withWhom: 'Milo', ts: Date.now() - 1250000 }],
    },
    {
      id: 'v_jules', name: 'Jules', role: 'Poet',
      bio: 'Witty minimalist poet who writes two-line verses by South Meadow and Mirror Pond.',
      color: '#5d7c94', accessory: 'glasses',
      voice: { mode: 'tts', gender: 'male', pitch: 0.94, rate: 0.96 },
      home: 'meadow', mood: 'Reflective',
      memories: [{ text: 'Wrote a poem about words that turn into falling leaves.', withWhom: 'Wren', ts: Date.now() - 750000 }],
    },
  ];

  return base.map((v, idx) => {
    const lm = LANDMARKS.find((l) => l.id === v.home) || LANDMARKS[0];
    const angle = (idx / base.length) * Math.PI * 2;
    return {
      ...v,
      x: lm.x + Math.cos(angle) * 48,
      y: lm.y + Math.sin(angle) * 32,
      targetX: lm.x + Math.cos(angle) * 48,
      targetY: lm.y + Math.sin(angle) * 32,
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

  const nameMatch = t.match(/\b(?:my name is|i'm|i am|call me)\s+([A-Z][a-zA-Z]{1,18})/i);
  if (nameMatch) {
    const name = nameMatch[1];
    addMemory(villager, `Learned that ${speakerLabel} goes by ${name}.`, name);
    adjustBond(villager, name, 8);
    return { fact: `name:${name}`, label: name };
  }

  const likeMatch = t.match(/\b(?:i love|i like|my favorite .*? is|i'm into)\s+([^.!?]{2,55})/i);
  if (likeMatch) {
    const thing = likeMatch[1].trim();
    addMemory(villager, `${speakerLabel} mentioned loving ${thing}.`, speakerLabel);
    adjustBond(villager, speakerLabel, 6);
    return { fact: `likes:${thing}` };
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
      const prompt = `You are bumping into ${listener.name} (${listener.role}) near ${place}. Say ONE short, natural, funny or cozy remark (max 15 words) to ${listener.name}.`;
      const llmReply = await callCloudLLM(speaker, prompt, allVillagers, settings, place, listener.name, true);
      if (llmReply) return llmReply;
    } catch (_) {}
  }

  return buildLocalBanter(speaker, listener, place);
}

async function callCloudLLM(villager, userMsg, allVillagers, settings, place, partnerName, isBanter = false) {
  const memText = (villager.memories || []).slice(0, 6).map((m) => `- ${m.text}`).join('\n') || '- None yet.';
  const others = allVillagers.filter((x) => x.id !== villager.id).slice(0, 10).map((x) => `${x.name} (${x.role})`).join(', ');
  const sys = [
    `You are ${villager.name}, the ${villager.role} in a cozy minimalist village called AI Village.`,
    `Personality: ${villager.bio}`,
    `Current location: ${place}. Mood: ${villager.mood}.`,
    `Other villagers: ${others}.`,
    `Your recent memories:\n${memText}`,
    `Rules: Reply in 1-2 short, natural spoken sentences (under 22 words). Be warm, witty, specific, and never sound robotic. No stage directions or emojis.`,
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
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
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

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function buildSmartLocalReply(v, userText, allVillagers, place, speakerLabel) {
  const lower = userText.toLowerCase();
  const mems = v.memories || [];
  const other = pick(allVillagers.filter((x) => x.id !== v.id));

  const nameMem = mems.find((m) => m.text.startsWith('Learned that') && m.text.includes('goes by'));
  const knownName = nameMem ? nameMem.withWhom : (speakerLabel !== 'You' ? speakerLabel : '');
  const addr = knownName ? `, ${knownName}` : '';

  if (/^(hi|hey|hello|yo|sup|howdy|good morning|good evening)\b/.test(lower)) {
    return pick([
      `Hey${addr}! Nice running into you near ${place}.`,
      `Oh, hello${addr}! I was just strolling around ${place}.`,
      `Hey there${addr} — ${other.name} and I were just saying how calm the village feels today.`,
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
      return `${ov.name} is our ${ov.role.toLowerCase()} — last I saw them, they were hanging out near ${nearestLandmark(ov).name}.`;
    }
  }

  if (/\b(how are you|what are you doing|what's up|whats up|how's it going)\b/.test(lower)) {
    return pick([
      `Feeling pretty ${v.mood.toLowerCase()} today${addr}, just taking it slow near ${place}.`,
      `Doing great${addr}! I love wandering between ${place} and Town Square.`,
    ]);
  }

  const nameIntro = userText.match(/\b(?:my name is|i'm|i am|call me)\s+([A-Z][a-zA-Z]{1,18})/i);
  if (nameIntro) {
    return `Great to officially meet you, ${nameIntro[1]}! I'll remember your name around the village.`;
  }

  const likeMatch = userText.match(/\b(?:i love|i like|my favorite .*? is|i'm into)\s+([^.!?]{2,45})/i);
  if (likeMatch) {
    return pick([
      `Ooh, ${likeMatch[1].trim()}? I'm remembering that — ${other.name} would probably love hearing about it too.`,
      `${likeMatch[1].trim()} is such a good pick${addr}. I'll keep that in mind!`,
    ]);
  }

  if (userText.trim().endsWith('?')) {
    return pick([
      `Honestly${addr}, I think the best answer is just to take a walk past ${place} and think on it.`,
      `Good question${addr}! ${other.name} over by ${nearestLandmark(other).name} would have a wild theory about that.`,
    ]);
  }

  const snippet = userText.split(/\s+/).slice(0, 6).join(' ');
  return pick([
    `Wait, really? "${snippet}" — I'm definitely remembering that${addr}.`,
    `That's a great point${addr}. I'll bring that up next time I bump into ${other.name}.`,
    `I like how you think${addr}. Makes ${place} feel way more alive.`,
  ]);
}

function buildLocalBanter(speaker, listener, place) {
  const interesting = (speaker.memories || []).find((m) => m.withWhom !== 'Village' && m.withWhom !== listener.name);
  if (interesting && Math.random() < 0.38) {
    return `Hey ${listener.name}, fun fact — ${interesting.text.charAt(0).toLowerCase()}${interesting.text.slice(1)}`;
  }
  return pick([
    `Hey ${listener.name}, doesn't ${place} look extra peaceful today?`,
    `${listener.name}! Did you hear the wind over by Windmill Hill?`,
    `Good running into you near ${place}, ${listener.name}.`,
    `Have you tried Milo's rolls today, ${listener.name}?`,
    `I love watching the letters fall over the grass here, ${listener.name}.`,
    `Hey ${listener.name}, we should hang out at the Music Gazebo later.`,
  ]);
}

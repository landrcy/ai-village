/* ==========================================================================
   falling-text.js — Satisfying Floating Words & Gravity-Tumbling Letters
   Words appear crisp above the villager's flapping head, then individual
   letters detach left-to-right and drift/tumble gently into the meadow.
   ========================================================================== */

import { playLetterDrop } from './sfx.js';

export class FallingTextSystem {
  constructor() {
    this.phrases = [];   // Active floating phrases attached to villagers
    this.letters = [];   // Detached physics letters falling away
  }

  /**
   * Spawn a phrase above a villager. Letters start perched neatly in place
   * and detach one by one after `holdSec` seconds.
   */
  speakPhrase(villager, text, { accent = '#22211e' } = {}) {
    // Release any previous phrase from this villager immediately so letters cascade!
    for (const p of this.phrases) {
      if (p.villagerId === villager.id && !p.releasing) {
        p.releasing = true;
        p.releaseClock = 0;
      }
    }

    const clean = (text || '').trim();
    if (!clean) return null;

    // Wrap into max ~28-char lines for crisp minimalist readability
    const lines = wrapLines(clean, 28);
    const chars = [];
    const lineHeight = 20;

    lines.forEach((line, row) => {
      const approxWidth = line.length * 8.2;
      let cursorX = -approxWidth / 2;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        const w = ch === ' ' ? 5.0 : (/[ilI1.,'!]/.test(ch) ? 4.8 : (/[mwMW]/.test(ch) ? 11.2 : 8.4));
        chars.push({
          ch,
          ox: cursorX + w / 2,
          oy: (row - lines.length) * lineHeight - 10,
          detached: false,
          popScale: 0,
        });
        cursorX += w;
      }
    });

    const phrase = {
      villagerId: villager.id,
      villager,
      accent,
      chars,
      revealedCount: 0,
      revealTimer: 0,
      age: 0,
      holdSec: Math.min(5.2, Math.max(2.2, clean.length * 0.055)),
      releasing: false,
      releaseClock: 0,
      nextDetachIdx: 0,
      playedDropSfx: false,
    };

    this.phrases.push(phrase);
    return phrase;
  }

  /** Force a villager's phrase to start cascading away right after TTS ends */
  releaseFor(villagerId) {
    for (const p of this.phrases) {
      if (p.villagerId === villagerId && !p.releasing) {
        p.releasing = true;
        p.releaseClock = 0;
      }
    }
  }

  update(dt) {
    // 1. Update active perched phrases
    for (let i = this.phrases.length - 1; i >= 0; i--) {
      const p = this.phrases[i];
      p.age += dt;

      // Crisp typewriter reveal
      p.revealTimer += dt;
      while (p.revealTimer >= 0.024 && p.revealedCount < p.chars.length) {
        p.revealTimer -= 0.024;
        p.revealedCount++;
      }

      for (let j = 0; j < p.revealedCount; j++) {
        const c = p.chars[j];
        if (c.popScale < 1) {
          c.popScale = Math.min(1, c.popScale + dt * 9.5);
        }
      }

      if (!p.releasing && p.age >= p.holdSec && p.revealedCount >= p.chars.length) {
        p.releasing = true;
        p.releaseClock = 0;
      }

      if (p.releasing) {
        if (!p.playedDropSfx) {
          p.playedDropSfx = true;
          playLetterDrop();
        }
        p.releaseClock += dt;
        const interval = 0.026;
        while (p.releaseClock >= interval && p.nextDetachIdx < p.chars.length) {
          p.releaseClock -= interval;
          const c = p.chars[p.nextDetachIdx++];
          if (!c.detached && c.ch !== ' ') {
            c.detached = true;
            const anchorX = p.villager.x;
            const anchorY = p.villager.y - 68;
            this.letters.push({
              ch: c.ch,
              x: anchorX + c.ox,
              y: anchorY + c.oy,
              vx: (Math.random() - 0.5) * 24,
              vy: 12 + Math.random() * 22,
              rot: (Math.random() - 0.5) * 0.14,
              vrot: (Math.random() - 0.5) * 3.2,
              alpha: 1,
              life: 0,
              maxLife: 1.45 + Math.random() * 0.55,
              groundY: p.villager.y + 4 + (Math.random() - 0.5) * 10,
              bounced: false,
              accent: p.accent,
            });
          } else {
            c.detached = true;
          }
        }

        if (p.nextDetachIdx >= p.chars.length) {
          this.phrases.splice(i, 1);
        }
      }
    }

    // 2. Update falling physics letters
    const gravity = 260;
    for (let i = this.letters.length - 1; i >= 0; i--) {
      const l = this.letters[i];
      l.life += dt;
      l.vy += gravity * dt;
      // Gentle meadow breeze
      l.vx += Math.sin(l.life * 4.5 + l.x * 0.02) * 14 * dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.rot += l.vrot * dt;

      // Soft tiny bounce on the grass
      if (!l.bounced && l.y >= l.groundY) {
        l.y = l.groundY;
        l.vy = -Math.abs(l.vy) * 0.24;
        l.vx *= 0.65;
        l.vrot *= 0.5;
        l.bounced = true;
      }

      const fadeStart = l.maxLife * 0.52;
      if (l.life > fadeStart) {
        l.alpha = Math.max(0, 1 - (l.life - fadeStart) / (l.maxLife - fadeStart));
      }
      if (l.life >= l.maxLife || l.alpha <= 0.01) {
        this.letters.splice(i, 1);
      }
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.font = '600 13.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Draw perched active words with a whisper-thin soft halo for readability
    for (const p of this.phrases) {
      const anchorX = p.villager.x;
      const anchorY = p.villager.y - 68;
      for (let j = 0; j < p.revealedCount; j++) {
        const c = p.chars[j];
        if (c.detached || c.ch === ' ') continue;
        const s = easeOutBack(c.popScale);
        ctx.save();
        ctx.translate(anchorX + c.ox, anchorY + c.oy);
        ctx.scale(s, s);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(246, 242, 233, 0.88)';
        ctx.strokeText(c.ch, 0, 0);
        ctx.fillStyle = '#22211e';
        ctx.fillText(c.ch, 0, 0);
        ctx.restore();
      }
    }

    // Draw tumbling, falling letters
    for (const l of this.letters) {
      ctx.save();
      ctx.globalAlpha = l.alpha;
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(246, 242, 233, 0.75)';
      ctx.strokeText(l.ch, 0, 0);
      ctx.fillStyle = l.bounced ? l.accent : '#2a2824';
      ctx.fillText(l.ch, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }
}

function wrapLines(text, maxChars) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/* ==========================================================================
   falling-text.js — Crisp Speech Ribbon -> Silky Falling-Letters Cascade!
   1. While a villager speaks, words appear cleanly inside a warm-paper
      minimalist ribbon above their flapping head (100% readable!).
   2. Right after they finish speaking, the ribbon dissolves and every
      letter peels off smoothly left-to-right into the meadow with gentle
      gravity, breeze drift, soft bounce, and wooden-bead Foley sound!
   ========================================================================== */

import { playLetterDrop } from './sfx.js';

export class FallingTextSystem {
  constructor() {
    this.phrases = [];
    this.letters = [];
  }

  speakPhrase(villager, text, { accent = '#22211e', durationSec = 0 } = {}) {
    // Release any previous phrase from this villager immediately
    for (const p of this.phrases) {
      if (p.villagerId === villager.id && !p.releasing) {
        p.releasing = true;
        p.releaseClock = 0;
      }
    }

    const clean = (text || '').trim();
    if (!clean) return null;

    const lines = wrapLines(clean, 30);
    const chars = [];
    const lineHeight = 19;
    let maxLineW = 64;

    lines.forEach((line, row) => {
      const widths = [];
      let totalW = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        const w = ch === ' ' ? 4.8 : (/[ilI1.,'!:;]/.test(ch) ? 4.4 : (/[mwMW]/.test(ch) ? 10.6 : 7.8));
        widths.push(w);
        totalW += w;
      }
      if (totalW > maxLineW) maxLineW = totalW;

      let cursorX = -totalW / 2;
      for (let i = 0; i < line.length; i++) {
        const w = widths[i];
        chars.push({
          ch: line[i],
          ox: cursorX + w / 2,
          oy: (row - lines.length + 0.5) * lineHeight - 14,
          detached: false,
          popScale: 0,
        });
        cursorX += w;
      }
    });

    const charStep = durationSec > 0.3 && chars.length > 0
      ? Math.max(0.014, Math.min(0.055, (durationSec * 0.82) / chars.length))
      : 0.022;

    const phrase = {
      villagerId: villager.id,
      villager,
      accent,
      chars,
      boxW: maxLineW + 24,
      boxH: lines.length * lineHeight + 14,
      boxTopY: -lines.length * lineHeight - 21,
      boxAlpha: 1,
      revealedCount: 0,
      revealTimer: 0,
      charStep,
      age: 0,
      holdSec: durationSec > 0 ? durationSec + 0.8 : Math.min(7.5, Math.max(3.2, clean.length * 0.072)),
      releasing: false,
      releaseClock: 0,
      nextDetachIdx: 0,
      playedDropSfx: false,
    };

    this.phrases.push(phrase);
    return phrase;
  }

  releaseFor(villagerId) {
    for (const p of this.phrases) {
      if (p.villagerId === villagerId && !p.releasing) {
        p.releasing = true;
        p.releaseClock = 0;
      }
    }
  }

  update(dt) {
    for (let i = this.phrases.length - 1; i >= 0; i--) {
      const p = this.phrases[i];
      p.age += dt;

      // Crisp word-paced typewriter reveal
      p.revealTimer += dt;
      const step = p.charStep || 0.022;
      while (p.revealTimer >= step && p.revealedCount < p.chars.length) {
        p.revealTimer -= step;
        p.revealedCount++;
      }

      for (let j = 0; j < p.revealedCount; j++) {
        const c = p.chars[j];
        if (c.popScale < 1) c.popScale = Math.min(1, c.popScale + dt * 11);
      }

      if (!p.releasing && !p.villager.isSpeaking && p.age >= p.holdSec && p.revealedCount >= p.chars.length) {
        p.releasing = true;
        p.releaseClock = 0;
      }

      if (p.releasing) {
        // Gently dissolve the speech ribbon background as letters peel away!
        p.boxAlpha = Math.max(0, p.boxAlpha - dt * 3.8);

        if (!p.playedDropSfx) {
          p.playedDropSfx = true;
          playLetterDrop();
        }
        p.releaseClock += dt;
        const interval = 0.022;
        while (p.releaseClock >= interval && p.nextDetachIdx < p.chars.length) {
          p.releaseClock -= interval;
          const c = p.chars[p.nextDetachIdx++];
          if (!c.detached && c.ch !== ' ') {
            c.detached = true;
            const anchorX = p.villager.x;
            const anchorY = p.villager.y - 64;
            this.letters.push({
              ch: c.ch,
              x: anchorX + c.ox,
              y: anchorY + c.oy,
              vx: (Math.random() - 0.5) * 22,
              vy: 14 + Math.random() * 20,
              rot: (Math.random() - 0.5) * 0.12,
              vrot: (Math.random() - 0.5) * 3.0,
              alpha: 1,
              life: 0,
              maxLife: 1.45 + Math.random() * 0.5,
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

    const gravity = 250;
    for (let i = this.letters.length - 1; i >= 0; i--) {
      const l = this.letters[i];
      l.life += dt;
      l.vy += gravity * dt;
      l.vx += Math.sin(l.life * 4.2 + l.x * 0.02) * 12 * dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.rot += l.vrot * dt;

      if (!l.bounced && l.y >= l.groundY) {
        l.y = l.groundY;
        l.vy = -Math.abs(l.vy) * 0.24;
        l.vx *= 0.64;
        l.vrot *= 0.45;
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
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 1. Clean paper speech ribbon while actively talking (100% readable!)
    for (const p of this.phrases) {
      const anchorX = p.villager.x;
      const anchorY = p.villager.y - 64;

      if (p.boxAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = p.boxAlpha * 0.94;
        ctx.fillStyle = '#faf7f0';
        ctx.strokeStyle = 'rgba(34, 33, 30, 0.16)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(anchorX - p.boxW / 2, anchorY + p.boxTopY, p.boxW, p.boxH, 12);
        ctx.fill();
        ctx.stroke();

        // Tiny subtle speaker pointer
        ctx.beginPath();
        ctx.moveTo(anchorX - 5, anchorY + p.boxTopY + p.boxH);
        ctx.lineTo(anchorX, anchorY + p.boxTopY + p.boxH + 6);
        ctx.lineTo(anchorX + 5, anchorY + p.boxTopY + p.boxH);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (let j = 0; j < p.revealedCount; j++) {
        const c = p.chars[j];
        if (c.detached || c.ch === ' ') continue;
        const s = easeOutBack(c.popScale);
        ctx.save();
        ctx.translate(anchorX + c.ox, anchorY + c.oy);
        ctx.scale(s, s);
        ctx.fillStyle = '#22211e';
        ctx.fillText(c.ch, 0, 0);
        ctx.restore();
      }
    }

    // 2. Tumbling, falling letters!
    for (const l of this.letters) {
      ctx.save();
      ctx.globalAlpha = l.alpha;
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = 'rgba(246, 242, 233, 0.78)';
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
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

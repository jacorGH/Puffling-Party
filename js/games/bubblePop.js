// BUBBLE POP — tap bubbles before they float away. Golden = big points, 💣 = ouch. 40 seconds.
// Each round gets a seeded twist so no two games feel the same.
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { seededRandom } from '../engine/toon.js';
import { endScoreGame, drawHud } from './arcadeCore.js';

const DUR = 40;
const TWISTS = [
  { n: 'Classic', gold: 0.08, bomb: 0.12, spd: 1, size: 1 },
  { n: 'Rainbow Rush', gold: 0.24, bomb: 0.1, spd: 1.2, size: 0.9 },
  { n: 'Bomb Squad', gold: 0.1, bomb: 0.3, spd: 1, size: 1.15 },
  { n: 'Tiny Bubbles', gold: 0.1, bomb: 0.12, spd: 0.9, size: 0.7, pts: 2 },
];
const COLS = ['#ff9fcb', '#9fdcff', '#c9b2ff', '#9ff0d0', '#ffe58a', '#ffc2a1'];

export class BubblePop {
  constructor(game) { this.game = game; this.uses3D = false; this.paused = false; }

  start() {
    const L = this.game.layer;
    L.innerHTML = '<canvas class="bb-canvas"></canvas><button class="round mg-pause">⏸</button>';
    this.cv = L.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    L.querySelector('.mg-pause').onclick = () => this.game.pause();
    this.mp = this.game.mp || null;
    const seed = this.mp ? this.mp.seed : (Math.random() * 1e9) | 0;
    this.rng = seededRandom(seed);
    this.tw = TWISTS[seed % TWISTS.length];
    this.score = 0; this.combo = 0; this.timeLeft = DUR; this.elapsed = 0; this.bubbles = []; this.pops = []; this.bits = [];
    this.spawnT = 0.3; this.stun = 0; this.running = false; this.over = false; this.oppScore = 0; this.sendT = 0;
    this.rivalFinal = (this.game.frost ? 70 : 58) + Math.floor(Math.random() * 14);
    this.goal = 100 + (this.mp ? seed % 14 : Math.floor(Math.random() * 14));
    this.cv.addEventListener('pointerdown', e => { e.preventDefault(); this.tap(e.clientX, e.clientY); });
    this.resize(innerWidth, innerHeight);
    Audio.music('puzzle');
    UI.countdown().then(() => { this.running = true; if (this.tw.n !== 'Classic') UI.toast(`Twist: ${this.tw.n}!`, 2200); });
  }

  rivalScore() { return Math.max(0, Math.round(this.rivalFinal * (this.elapsed / DUR) + Math.sin(this.elapsed * 1.7) * 1.5)); }

  spawn() {
    const r = this.rng(), tw = this.tw;
    const kind = r < tw.bomb ? 'bomb' : r < tw.bomb + tw.gold ? 'gold' : 'pop';
    const rad = (kind === 'gold' ? 30 : 26 + this.rng() * 22) * tw.size;
    const m = rad + 8;
    this.bubbles.push({
      kind, rad, x: m + this.rng() * (this.w - m * 2), y: this.h + rad,
      vy: -(this.h * (0.2 + this.elapsed * 0.004) * (kind === 'gold' ? 1.5 : 1) * tw.spd) * (0.85 + this.rng() * 0.4),
      wob: this.rng() * 6.28, col: COLS[(this.rng() * COLS.length) | 0], pts: kind === 'gold' ? 5 : Math.max(1, Math.round((52 - rad / tw.size) / 12)) * (tw.pts || 1) });
  }

  tap(x, y) {
    if (this.paused || !this.running || this.over) return;
    let best = null, bd = 1e9;
    for (const b of this.bubbles) { const d = Math.hypot(b.x - x, b.y - y); if (d < b.rad + 14 && d < bd) { best = b; bd = d; } }
    if (!best) { this.combo = 0; return; }
    best.dead = true;
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; this.bits.push({ x: best.x, y: best.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, t: 0.4, c: best.kind === 'bomb' ? '#555' : best.col }); }
    if (best.kind === 'bomb') {
      this.score = Math.max(0, this.score - 4); this.combo = 0; this.stun = 0.7; Audio.sfx('bump');
      this.pop(best.x, best.y, '-4', '#d7324f');
    } else {
      this.combo++;
      const mult = 1 + Math.min(2, Math.floor(this.combo / 6));
      const pts = best.pts * mult; this.score += pts;
      Audio.sfx(best.kind === 'gold' ? 'star' : 'coin');
      this.pop(best.x, best.y, `+${pts}${mult > 1 ? ' x' + mult : ''}`, best.kind === 'gold' ? '#ff9a00' : '#ff3f90');
    }
  }

  pop(x, y, text, col) { this.pops.push({ x, y, text, col, t: 0.9 }); }

  update(dt) {
    for (const p of this.pops) { p.t -= dt; p.y -= dt * 60; }
    this.pops = this.pops.filter(p => p.t > 0);
    for (const b of this.bits) { b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 300 * dt; }
    this.bits = this.bits.filter(b => b.t > 0);
    if (this.paused || !this.running || this.over) return;
    this.timeLeft -= dt; this.elapsed = DUR - this.timeLeft;
    this.stun = Math.max(0, this.stun - dt);
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawn(); this.spawnT = Math.max(0.2, 0.62 - this.elapsed * 0.009) * (0.75 + this.rng() * 0.5); }
    for (const b of this.bubbles) {
      b.y += b.vy * dt * (this.stun > 0 ? 0.4 : 1); b.wob += dt * 2.4; b.x += Math.sin(b.wob) * 22 * dt;
      if (b.y < -b.rad - 10) { b.dead = true; }
    }
    this.bubbles = this.bubbles.filter(b => !b.dead);
    if (this.mp) { this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 0.4; this.game.net.send({ t: 'sc', s: this.score }); } }
    if (this.timeLeft <= 0) this.end();
  }

  onNet(m) { if (m.t === 'sc') this.oppScore = m.s; }

  end() {
    this.over = true;
    return endScoreGame(this, { key: 'bubble', win: 'Pop-tastic!', coopWin: 'Bubble Buddies!', rival: 'Bobo', tip: 'Skip the 💣 and keep your combo going!' });
  }

  resize(w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.cv.width = w * dpr; this.cv.height = h * dpr; this.dpr = dpr; this.w = w; this.h = h;
    this.top = UI.safeInsets().top + 10;
  }

  render() {
    const g = this.ctx, w = this.w, h = this.h;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#bfe9ff'); bg.addColorStop(1, '#e9d9ff');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 5; i++) { const x = (i * 211 + this.elapsed * 10 * (1 + i % 3)) % (w + 160) - 80, y = 120 + i * (h / 6); g.beginPath(); g.arc(x, y, 30, 0, 7); g.arc(x + 32, y + 6, 22, 0, 7); g.arc(x - 30, y + 8, 20, 0, 7); g.fill(); }
    for (const b of this.bubbles) {
      g.save(); g.translate(b.x, b.y);
      if (b.kind === 'bomb') {
        g.fillStyle = 'rgba(80,60,90,.85)'; g.beginPath(); g.arc(0, 0, b.rad, 0, 7); g.fill();
        g.font = `${b.rad * 1.1}px "Apple Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💣', 0, 2);
      } else {
        const gr = g.createRadialGradient(-b.rad * 0.3, -b.rad * 0.3, b.rad * 0.1, 0, 0, b.rad);
        gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, b.kind === 'gold' ? '#ffe27a' : b.col); gr.addColorStop(1, b.kind === 'gold' ? '#ffb300' : b.col);
        g.globalAlpha = 0.9; g.fillStyle = gr; g.beginPath(); g.arc(0, 0, b.rad, 0, 7); g.fill(); g.globalAlpha = 1;
        g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, b.rad - 1.5, 0, 7); g.stroke();
        if (b.kind === 'gold') { g.font = `${b.rad}px "Apple Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⭐', 0, 2); }
      }
      g.restore();
    }
    for (const b of this.bits) { g.globalAlpha = Math.max(0, b.t * 2.5); g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, 5, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of this.pops) { g.globalAlpha = Math.min(1, p.t * 2); g.font = '700 26px Fredoka, ui-rounded, sans-serif'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.strokeText(p.text, p.x, p.y); g.fillStyle = p.col; g.fillText(p.text, p.x, p.y); }
    g.globalAlpha = 1;
    if (this.combo >= 3) { g.textAlign = 'left'; g.font = '700 16px Fredoka, sans-serif'; g.fillStyle = '#ff5fa2'; g.fillText(`Combo ${this.combo}`, 14, this.top + 66); }
    drawHud(this, g, { icon: '🫧', dur: DUR, rivalName: 'Bobo' });
  }

  dispose() { this.game.layer.innerHTML = ''; }
}

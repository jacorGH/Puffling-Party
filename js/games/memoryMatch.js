// MEMORY MATCH — flip cards, find the pairs. Streaks and leftover time earn bonus points.
// Seeded so both players get the same board. Twists change the board size or shuffle cards.
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { seededRandom } from '../engine/toon.js';
import { endScoreGame, drawHud } from './arcadeCore.js';

const FACES = ['🧁', '🍓', '🍩', '🐰', '🌟', '🍪', '🦄', '🌈', '🍬', '🐱'];
const TWISTS = [
  { n: 'Classic', pairs: 6, cols: 3, dur: 50 },
  { n: 'Big Board', pairs: 8, cols: 4, dur: 65 },
  { n: 'Shuffle!', pairs: 6, cols: 3, dur: 55, shuffle: true },
];

export class MemoryMatch {
  constructor(game) { this.game = game; this.uses3D = false; this.paused = false; }

  start() {
    const L = this.game.layer;
    L.innerHTML = '<canvas class="bb-canvas"></canvas><button class="round mg-pause">⏸</button>';
    this.cv = L.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    L.querySelector('.mg-pause').onclick = () => this.game.pause();
    this.mp = this.game.mp || null;
    const seed = this.mp ? this.mp.seed : (Math.random() * 1e9) | 0;
    const rng = this.rng = seededRandom(seed);
    this.tw = TWISTS[seed % TWISTS.length]; this.dur = this.tw.dur;
    const faces = FACES.map(v => [rng(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, this.tw.pairs);
    const deck = [...faces, ...faces].map(v => [rng(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    this.cards = deck.map(face => ({ face, up: 0, target: 0, matched: false, sx: 0, sy: 0, bounce: 0 }));
    this.slots = this.cards.map((c, i) => i);       // slot index -> card (for shuffle twist)
    this.open = []; this.lock = 0; this.streak = 0; this.matches = 0;
    this.score = 0; this.timeLeft = this.dur; this.elapsed = 0; this.running = false; this.over = false; this.oppScore = 0; this.sendT = 0; this.pops = [];
    this.rivalFinal = this.tw.pairs * 13 + Math.floor(Math.random() * 10);
    this.goal = this.tw.pairs * 22 + (this.mp ? seed % 12 : Math.floor(Math.random() * 12));
    this.cv.addEventListener('pointerdown', e => { e.preventDefault(); this.tap(e.clientX, e.clientY); });
    this.resize(innerWidth, innerHeight);
    Audio.music('puzzle');
    UI.countdown().then(() => { this.running = true; if (this.tw.n !== 'Classic') UI.toast(`Twist: ${this.tw.n}`, 2200); });
  }

  rivalScore() { return Math.max(0, Math.round(this.rivalFinal * Math.min(1, this.elapsed / (this.dur * 0.85)))); }

  layout() {
    const rows = Math.ceil(this.cards.length / this.tw.cols), cols = this.tw.cols;
    const top = this.top + 80, bottom = 30, gap = 10;
    const cw = Math.min((this.w - 28 - gap * (cols - 1)) / cols, (this.h - top - bottom - gap * (rows - 1)) / rows, 120);
    const gw = cw * cols + gap * (cols - 1), gh = cw * rows + gap * (rows - 1);
    const x0 = (this.w - gw) / 2, y0 = top + (this.h - top - bottom - gh) / 2;
    this.cw = cw; this.gap = gap;
    this.slotPos = this.cards.map((_, i) => ({ x: x0 + (i % cols) * (cw + gap), y: y0 + Math.floor(i / cols) * (cw + gap) }));
  }

  tap(x, y) {
    if (this.paused || !this.running || this.over || this.lock > 0) return;
    for (let s = 0; s < this.slots.length; s++) {
      const c = this.cards[this.slots[s]], p = this.slotPos[s];
      if (x >= p.x && x <= p.x + this.cw && y >= p.y && y <= p.y + this.cw) {
        if (c.matched || c.target === 1) return;
        c.target = 1; this.open.push(c); Audio.sfx('click');
        if (this.open.length === 2) this.lock = 0.75;
        return;
      }
    }
  }

  pop(x, y, text, col) { this.pops.push({ x, y, text, col, t: 1 }); }

  resolve() {
    const [a, b] = this.open; this.open = [];
    const pa = this.slotPos[this.slots.indexOf(this.cards.indexOf(a))], pb = this.slotPos[this.slots.indexOf(this.cards.indexOf(b))];
    if (a.face === b.face) {
      a.matched = b.matched = true; a.bounce = b.bounce = 1; this.matches++; this.streak++;
      const pts = 10 + 3 * (this.streak - 1); this.score += pts; Audio.sfx('coin');
      this.pop(pa.x + this.cw / 2, pa.y, `+${pts}`, '#ff3f90');
      if (this.matches === this.tw.pairs) { const bonus = Math.ceil(this.timeLeft); this.score += bonus; this.pop(this.w / 2, this.h / 2, `Time bonus +${bonus}!`, '#ff9a00'); Audio.sfx('star'); this.over = true; setTimeout(() => this.end(), 900); }
    } else {
      a.target = b.target = 0; this.streak = 0; this.score = Math.max(0, this.score - 2); Audio.sfx('padoff');
      this.pop(pb.x + this.cw / 2, pb.y, '-2', '#d7324f');
      if (this.tw.shuffle) {                       // two unmatched cards swap places
        const free = this.slots.map((c, s) => s).filter(s => !this.cards[this.slots[s]].matched);
        if (free.length >= 2) {
          const i = free[(this.rng() * free.length) | 0]; let j = free[(this.rng() * free.length) | 0]; if (j === i) j = free[(free.indexOf(i) + 1) % free.length];
          [this.slots[i], this.slots[j]] = [this.slots[j], this.slots[i]];
        }
      }
    }
  }

  update(dt) {
    for (const p of this.pops) { p.t -= dt; p.y -= dt * 50; }
    this.pops = this.pops.filter(p => p.t > 0);
    for (const c of this.cards) { c.up += (c.target - c.up) * (1 - Math.exp(-16 * dt)); c.bounce = Math.max(0, c.bounce - dt * 2); }
    if (this.paused || !this.running) return;
    if (!this.over) {
      this.timeLeft -= dt; this.elapsed = this.dur - this.timeLeft;
      if (this.lock > 0) { this.lock -= dt; if (this.lock <= 0 && this.open.length === 2) this.resolve(); }
      if (this.timeLeft <= 0) { this.over = true; this.end(); }
      if (this.mp) { this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 0.4; this.game.net.send({ t: 'sc', s: this.score }); } }
    }
  }

  onNet(m) { if (m.t === 'sc') this.oppScore = m.s; }

  end() {
    return endScoreGame(this, { key: 'memory', win: 'Sharp Memory!', coopWin: 'Great Minds!', rival: 'Mimi', tip: 'Chain matches for streak bonuses and avoid wrong flips!' });
  }

  resize(w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.cv.width = w * dpr; this.cv.height = h * dpr; this.dpr = dpr; this.w = w; this.h = h;
    this.top = UI.safeInsets().top + 10; this.layout();
  }

  render() {
    const g = this.ctx, w = this.w, h = this.h;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#fff0c9'); bg.addColorStop(1, '#ffd9ec');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let s = 0; s < this.slots.length; s++) {
      const c = this.cards[this.slots[s]], p = this.slotPos[s], cw = this.cw;
      const sx = Math.abs(Math.cos(c.up * Math.PI)), face = c.up > 0.5;
      const sc = 1 + Math.sin(c.bounce * Math.PI) * 0.12;
      g.save(); g.translate(p.x + cw / 2, p.y + cw / 2); g.scale(Math.max(0.02, sx) * sc, sc);
      g.globalAlpha = c.matched ? 0.6 : 1;
      g.fillStyle = face ? '#ffffff' : '#c9b2ff';
      g.strokeStyle = face ? '#ffb6d9' : '#9a7bff'; g.lineWidth = 4;
      const r = cw * 0.2; g.beginPath(); g.roundRect(-cw / 2, -cw / 2, cw, cw, r); g.fill(); g.stroke();
      if (face) { g.font = `${cw * 0.55}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`; g.fillStyle = '#000'; g.fillText(c.face, 0, 3); }
      else { g.fillStyle = 'rgba(255,255,255,.7)'; g.font = `700 ${cw * 0.5}px Fredoka, ui-rounded, sans-serif`; g.fillText('?', 0, 3); }
      g.restore();
    }
    g.globalAlpha = 1;
    for (const p of this.pops) { g.globalAlpha = Math.min(1, p.t * 2); g.font = '700 24px Fredoka, ui-rounded, sans-serif'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.strokeText(p.text, p.x, p.y); g.fillStyle = p.col; g.fillText(p.text, p.x, p.y); }
    g.globalAlpha = 1;
    if (this.streak >= 2) { g.textAlign = 'left'; g.font = '700 16px Fredoka, sans-serif'; g.fillStyle = '#ff5fa2'; g.fillText(`Streak ${this.streak}`, 14, this.top + 66); }
    drawHud(this, g, { icon: '🃏', dur: this.dur, rivalName: 'Mimi' });
  }

  dispose() { this.game.layer.innerHTML = ''; }
}

// CUPCAKE CATCH — drag the basket to catch treats for 45 seconds. Beat Sprinkles' score!
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { roundRect, seededRandom } from '../engine/toon.js';

const DUR = 45;
const GOOD = [{ e: '🧁', p: 1, w: 34 }, { e: '🍪', p: 1, w: 22 }, { e: '🍬', p: 1, w: 18 }, { e: '🍩', p: 2, w: 16 }, { e: '🌟', p: 5, w: 5 }];
const BAD = [{ e: '🥦', p: -3 }, { e: '🍋', p: -2 }];
const TWISTS = [{ n: 'Classic' }, { n: 'Golden Hour', star: 4 }, { n: 'Veggie Patch', bad: 0.1 }, { n: 'Sugar Rush', spd: 1.25, spawn: 0.8 }];

export class CupcakeCatch {
  constructor(game) { this.game = game; this.uses3D = false; this.paused = false; }

  start() {
    const L = this.game.layer;
    L.innerHTML = '<canvas class="bb-canvas"></canvas><button class="round mg-pause">⏸</button>';
    this.cv = L.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    L.querySelector('.mg-pause').onclick = () => this.game.pause();
    this.score = 0; this.combo = 0; this.timeLeft = DUR; this.elapsed = 0; this.items = []; this.pops = [];
    this.spawnT = 0.6; this.stun = 0; this.running = false; this.over = false; this.shake = 0;
    this.mp = this.game.mp || null;
    const sd = this.mp ? this.mp.seed : (Math.random() * 1e9) | 0;
    this.rng = seededRandom(sd);
    this.tw = TWISTS[sd % TWISTS.length];
    this.rivalName = this.game.frost ? 'Cocoa' : 'Sprinkles';
    this.rivalFinal = (this.game.frost ? 68 : 52) + Math.floor(Math.random() * 14);
    this.goal = 105 + (this.mp ? this.mp.seed % 15 : Math.floor(Math.random() * 15));   // co-op team target
    this.oppScore = 0; this.sendT = 0;
    this.keys = {};
    const set = e => { this.tx = e.clientX; };
    this.cv.addEventListener('pointerdown', e => { this.cv.setPointerCapture(e.pointerId); set(e); });
    this.cv.addEventListener('pointermove', set);
    this._kd = e => { this.keys[e.key] = true; }; this._ku = e => { this.keys[e.key] = false; };
    addEventListener('keydown', this._kd); addEventListener('keyup', this._ku);
    this.resize(innerWidth, innerHeight);
    this.bx = this.tx = this.w / 2;
    Audio.music('puzzle');
    UI.countdown().then(() => { this.running = true; if (this.tw.n !== 'Classic') UI.toast(`Twist: ${this.tw.n}!`, 2200); });
  }

  rivalScore() { return Math.max(0, Math.round(this.rivalFinal * (this.elapsed / DUR) + Math.sin(this.elapsed * 1.3) * 1.5)); }

  spawn() {
    const base = this.game.frost ? Math.min(0.36, 0.2 + this.elapsed * 0.005) : Math.min(0.28, 0.14 + this.elapsed * 0.004);
    const bad = this.rng() < base + (this.tw.bad || 0);
    let it;
    if (bad) it = BAD[Math.floor(this.rng() * BAD.length)];
    else {
      const wt = g => g.w * (g.p >= 5 ? (this.tw.star || 1) : 1); let r = this.rng() * GOOD.reduce((a, g) => a + wt(g), 0); it = GOOD[0];
      for (const g of GOOD) { r -= wt(g); if (r <= 0) { it = g; break; } }
    }
    const m = this.w < 500 ? 22 : 40;
    this.items.push({ ...it, bad, x: m + this.rng() * (this.w - m * 2), y: -30, rot: (this.rng() - 0.5) * 0.6, spin: (this.rng() - 0.5) * 2, vy: this.h * (this.tw.spd || 1) * (this.game.frost ? 1.12 : 1) * (0.3 + this.elapsed * 0.006) * (0.9 + this.rng() * 0.25) });
  }

  pop(x, y, text, col) { this.pops.push({ x, y, text, col, t: 0.9 }); }

  update(dt) {
    for (const p of this.pops) { p.t -= dt; p.y -= dt * 60; }
    this.pops = this.pops.filter(p => p.t > 0);
    this.shake = Math.max(0, this.shake - dt);
    if (this.paused || !this.running || this.over) return;
    this.timeLeft -= dt; this.elapsed = DUR - this.timeLeft;
    this.stun = Math.max(0, this.stun - dt);
    // controls
    const kx = (this.keys.ArrowRight || this.keys.d ? 1 : 0) - (this.keys.ArrowLeft || this.keys.a ? 1 : 0);
    if (kx) this.tx = Math.max(0, Math.min(this.w, this.tx + kx * this.w * 0.9 * dt));
    this.bx += (this.tx - this.bx) * (1 - Math.exp(-(this.stun > 0 ? 3 : 20) * dt));
    this.bx = Math.max(this.bw / 2, Math.min(this.w - this.bw / 2, this.bx));
    // spawn
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawn(); this.spawnT = Math.max(0.36, 0.78 - this.elapsed * 0.009) * (0.8 + this.rng() * 0.4) * (this.tw.spawn || 1); }
    // items
    for (const it of this.items) {
      it.y += it.vy * dt; it.rot += it.spin * dt;
      if (!it.done && it.y > this.by - 14 && it.y < this.by + 34 && Math.abs(it.x - this.bx) < this.bw / 2 + 8) {
        it.done = true;
        if (it.bad) {
          this.score = Math.max(0, this.score + it.p); this.combo = 0; this.stun = 0.8; this.shake = 0.3;
          Audio.sfx('bump'); this.pop(it.x, this.by - 10, `${it.p}`, '#d7324f');
        } else {
          this.combo++;
          const mult = 1 + Math.min(2, Math.floor(this.combo / 5));
          const pts = it.p * mult; this.score += pts;
          Audio.sfx(it.p >= 5 ? 'star' : 'coin');
          this.pop(it.x, this.by - 10, `+${pts}${mult > 1 ? ' x' + mult : ''}`, it.p >= 5 ? '#ff9a00' : '#ff3f90');
        }
      } else if (it.y > this.h + 40) {
        it.done = true;
        if (!it.bad) this.combo = 0;
      }
    }
    this.items = this.items.filter(it => !it.done);
    if (this.mp) { this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 0.4; this.game.net.send({ t: 'sc', s: this.score }); } }
    if (this.timeLeft <= 0) this.end();
  }

  onNet(m) { if (m.t === 'sc') this.oppScore = m.s; }

  async end() {
    this.over = true;
    const stat = { key: 'catch', value: this.score, label: 'score', text: `${this.score} pts` };
    if (this.mp) {
      const opp = await this.game.mpExchange({ score: this.score }, 10000);
      const os = opp ? opp.score : 0; this.oppScore = os;
      let win, tie = false, title, sub;
      if (this.mp.mode === 'coop') {
        const total = this.score + os; win = !!opp && total >= this.goal;
        title = win ? 'Sweet Teamwork!' : 'So close!';
        sub = win ? `Together you baked ${total} points (goal ${this.goal})!` : `Team total ${total} of ${this.goal}. Dodge 🥦 and 🍋 and chain catches!`;
      } else {
        win = !opp || this.score > os; tie = !!opp && this.score === os;
        title = tie ? 'A tie!' : win ? 'Sweet Win!' : (this.game.oppName || 'Friend') + ' wins!';
        sub = `You ${this.score} · ${this.game.oppName || 'Friend'} ${os}`;
      }
      Audio.sfx(win || tie ? 'win' : 'lose');
      setTimeout(() => this.game.finish({ win: win && !tie, tie, title, sub, stat }), 700);
      return;
    }
    const win = this.score >= this.rivalFinal;
    Audio.sfx(win ? 'win' : 'lose');
    setTimeout(() => this.game.finish({
      win, title: win ? 'Sweet Win!' : 'So close!',
      sub: win ? `You baked up ${this.score} points vs ${this.rivalName}'s ${this.rivalFinal}!` : `You scored ${this.score}, ${this.rivalName} got ${this.rivalFinal}. Avoid 🥦 and 🍋 and chain catches for combos!`,
      stat,
    }), 900);
  }

  resize(w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.cv.width = w * dpr; this.cv.height = h * dpr; this.dpr = dpr; this.w = w; this.h = h;
    const safe = UI.safeInsets();
    this.top = safe.top + 10;
    this.bw = Math.min(w * 0.3, 130);
    this.by = h - safe.bottom - 90;
    if (this.bx !== undefined) { this.bx = Math.min(this.bx, w); this.tx = Math.min(this.tx, w); }
  }

  render() {
    const g = this.ctx, w = this.w, h = this.h;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#ffe3f1'); bg.addColorStop(1, '#fff3c9');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 6; i++) { const x = (i * 173 + this.elapsed * 8 * (1 + i % 3)) % (w + 160) - 80, y = 90 + i * (h / 8); g.beginPath(); g.arc(x, y, 28, 0, 7); g.arc(x + 30, y + 6, 22, 0, 7); g.arc(x - 28, y + 8, 20, 0, 7); g.fill(); }
    // table stripe
    g.fillStyle = '#ffc6dd'; g.fillRect(0, this.by + 52, w, h);
    g.fillStyle = '#fff'; for (let x = 0; x < w; x += 44) g.fillRect(x, this.by + 52, 22, h);

    // items
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '40px "Apple Color Emoji","Segoe UI Emoji",sans-serif';
    for (const it of this.items) { g.save(); g.translate(it.x, it.y); g.rotate(it.rot); g.fillText(it.e, 0, 0); if (it.bad) { g.strokeStyle = 'rgba(215,50,79,.6)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.stroke(); } g.restore(); }

    // basket + puffling
    const sx = this.shake > 0 ? (Math.random() - 0.5) * 8 : 0, bx = this.bx + sx, by = this.by, bw = this.bw;
    g.save(); g.translate(bx, by);
    const stunned = this.stun > 0;
    g.fillStyle = '#fff6ea'; g.beginPath(); g.arc(0, -26, 28, 0, 7); g.fill();
    g.fillStyle = '#ffb8d4'; g.beginPath(); g.arc(-22, -50, 9, 0, 7); g.arc(22, -50, 9, 0, 7); g.fill();
    g.fillStyle = '#3a2540';
    if (stunned) { g.font = '700 16px sans-serif'; g.fillText('×', -10, -28); g.fillText('×', 10, -28); }
    else { g.beginPath(); g.ellipse(-10, -28, 3.2, 5, 0, 0, 7); g.ellipse(10, -28, 3.2, 5, 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,120,170,.55)'; g.beginPath(); g.ellipse(-19, -19, 5, 3, 0, 0, 7); g.ellipse(19, -19, 5, 3, 0, 0, 7); g.fill();
    g.fillStyle = '#e8a35f'; g.beginPath(); g.moveTo(-bw / 2, -6); g.lineTo(bw / 2, -6); g.lineTo(bw / 2 - 14, 34); g.lineTo(-bw / 2 + 14, 34); g.closePath(); g.fill();
    g.strokeStyle = '#c98443'; g.lineWidth = 3;
    for (let i = 1; i < 5; i++) { const x = -bw / 2 + bw * i / 5; g.beginPath(); g.moveTo(x, -6); g.lineTo(x * 0.85, 34); g.stroke(); }
    g.fillStyle = '#ffd08a'; roundRect(g, -bw / 2 - 6, -12, bw + 12, 14, 7); g.fill();
    g.restore();

    for (const p of this.pops) { g.globalAlpha = Math.min(1, p.t * 2); g.font = '700 26px Fredoka, ui-rounded, sans-serif'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.strokeText(p.text, p.x, p.y); g.fillStyle = p.col; g.fillText(p.text, p.x, p.y); }
    g.globalAlpha = 1;

    // HUD
    const T = this.top, bw2 = Math.min(w - 150, 360), x0 = 14;
    g.textAlign = 'left'; g.font = '700 22px Fredoka, ui-rounded, sans-serif'; g.fillStyle = '#7a2a63';
    const mult = 1 + Math.min(2, Math.floor(this.combo / 5));
    g.fillText(`🧁 ${this.score}`, x0, T + 24);
    if (this.combo >= 3) { g.font = '700 16px Fredoka, sans-serif'; g.fillStyle = '#ff5fa2'; g.fillText(`Combo ${this.combo}${mult > 1 ? '  x' + mult : ''}`, x0, T + 66); }
    // time bar + rival bar
    const bx0 = x0 + 90, bwid = Math.min(w - bx0 - 70, 240);
    g.fillStyle = 'rgba(255,255,255,.8)'; roundRect(g, bx0, T + 8, bwid, 14, 7); g.fill();
    g.fillStyle = this.timeLeft < 8 ? '#ff5f7a' : '#7fd4ff'; roundRect(g, bx0, T + 8, Math.max(8, bwid * Math.max(0, this.timeLeft) / DUR), 14, 7); g.fill();
    let label, theirs, scale;
    if (!this.mp) { theirs = this.rivalScore(); label = `🧑‍🍳 ${this.rivalName} ${theirs}`; scale = Math.max(1, this.rivalFinal); }
    else if (this.mp.mode === 'coop') { theirs = this.score + this.oppScore; label = `🤝 Team ${theirs} / ${this.goal}`; scale = this.goal; }
    else { theirs = this.oppScore; label = `🧑 ${this.game.oppName || 'Friend'} ${theirs}`; scale = Math.max(30, theirs, this.score); }
    g.fillStyle = '#7a52c9'; g.font = '600 13px Fredoka, sans-serif';
    g.fillText(label, bx0, T + 44);
    g.fillStyle = 'rgba(255,255,255,.8)'; roundRect(g, bx0, T + 50, bwid, 8, 4); g.fill();
    g.fillStyle = '#c39bff'; roundRect(g, bx0, T + 50, Math.max(6, bwid * Math.min(1, theirs / scale)), 8, 4); g.fill();
    g.fillStyle = '#ff5fa2'; roundRect(g, bx0, T + 50, Math.max(6, bwid * Math.min(1, this.score / scale)), 3, 2); g.fill();
  }

  dispose() { removeEventListener('keydown', this._kd); removeEventListener('keyup', this._ku); this.game.layer.innerHTML = ''; }
}

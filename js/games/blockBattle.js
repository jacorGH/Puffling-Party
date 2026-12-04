// BLOCK BATTLE — falling-block puzzle combat vs Blockbun.
// Clear 2+ lines to drop junk rows on your rival. First to top out loses.
import { Board, W, H, HIDDEN, ROT, TYPES, GARBAGE, choosePlan } from './blockCore.js';
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { roundRect, seededRandom } from '../engine/toon.js';

const COLORS = { 1: '#7fd4ff', 2: '#ffd95e', 3: '#c39bff', 4: '#7fe6b5', 5: '#ff8fb8', 6: '#7fa2ff', 7: '#ffb07f', 8: '#cdbfdc' };
const TCOL = Object.fromEntries(TYPES.map((t, i) => [t, COLORS[i + 1]]));
const ROWS = H - HIDDEN;

// stand-in for the opponent's board in online matches (state arrives as snapshots)
class RemoteBoard {
  constructor() {
    this.grid = Array.from({ length: H }, () => new Array(W).fill(0));
    this.type = 'T'; this.x = 3; this.y = 0; this.rot = 0; this.dead = false; this.pending = 0; this.linesSent = 0;
  }
  cells(type = this.type, x = this.x, y = this.y, r = this.rot) { return ROT[type][r].map(([cx, cy]) => [x + cx, y + cy]); }
  apply(m) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.grid[y][x] = m.g.charCodeAt(y * W + x) - 48;
    this.type = m.p; this.x = m.x; this.y = m.y; this.rot = m.r; this.pending = m.pd; this.dead = !!m.d;
  }
}

export class BlockBattle {
  constructor(game) {
    this.game = game; this.uses3D = false; this.paused = false;
  }

  start() {
    const L = this.game.layer;
    L.innerHTML = `
      <canvas class="bb-canvas"></canvas>
      <div class="mg-top"><div class="mg-pill" data-k="time">0:00</div><div class="mg-pill" data-k="sent">Sent 0</div></div>
      <button class="round mg-pause">⏸</button>
      <div class="bb-pad">
        <button data-b="left">◀</button><button data-b="right">▶</button>
        <button data-b="soft">▼</button><button data-b="hard" class="drop">⤓</button><button data-b="rot" class="rot">⟳</button>
      </div>`;
    this.cv = L.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    this.timeEl = L.querySelector('[data-k=time]'); this.sentEl = L.querySelector('[data-k=sent]');
    L.querySelector('.mg-pause').onclick = () => this.game.pause();

    this.mp = this.game.mp && this.game.mp.mode === 'vs' ? this.game.mp : null;
    const seed = this.mp ? this.mp.seed : (Math.random() * 1e9) | 0;
    this.me = new Board(seededRandom(seed));
    this.cpu = this.mp ? new RemoteBoard() : new Board(seededRandom(seed)); // same piece order = fair
    this.snapT = 0;
    this.cpuRng = seededRandom(seed ^ 0x9e3779b9);
    this.t = 0; this.running = false; this.over = false;
    this.parts = []; this.shots = []; this.shake = { me: 0, cpu: 0 }; this.flash = [];
    this.hold = { left: 0, right: 0, soft: false }; this.das = { dir: 0, t: 0 };
    this.cpuPlan = null; this.cpuLast = -1; this.cpuStep = 0; this.cpuThink = 0;
    this.bombT = 22; this.banner = null;

    this.bindPad(L.querySelector('.bb-pad'));
    this.bindSwipe();
    this.resize(innerWidth, innerHeight);
    Audio.music('puzzle');
    UI.countdown().then(() => { this.running = true; });
  }

  bindPad(pad) {
    pad.querySelectorAll('button').forEach(b => {
      const k = b.dataset.b;
      const down = e => {
        e.preventDefault(); b.classList.add('down');
        if (!this.running || this.paused) return;
        if (k === 'left' || k === 'right') { const d = k === 'left' ? -1 : 1; this.das = { dir: d, t: 0.16 }; this.doMove(d); }
        else if (k === 'soft') this.hold.soft = true;
        else if (k === 'hard') this.doHard();
        else if (k === 'rot') this.doRotate();
      };
      const up = () => {
        b.classList.remove('down');
        if ((k === 'left' && this.das.dir === -1) || (k === 'right' && this.das.dir === 1)) this.das.dir = 0;
        if (k === 'soft') this.hold.soft = false;
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
    this._key = e => {
      if (!this.running || this.paused || e.repeat) return;
      if (e.key === 'ArrowLeft') { this.das = { dir: -1, t: 0.16 }; this.doMove(-1); }
      else if (e.key === 'ArrowRight') { this.das = { dir: 1, t: 0.16 }; this.doMove(1); }
      else if (e.key === 'ArrowDown') this.hold.soft = true;
      else if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'z') this.doRotate();
      else if (e.key === ' ') this.doHard();
    };
    this._keyUp = e => {
      if (e.key === 'ArrowLeft' && this.das.dir === -1) this.das.dir = 0;
      if (e.key === 'ArrowRight' && this.das.dir === 1) this.das.dir = 0;
      if (e.key === 'ArrowDown') this.hold.soft = false;
    };
    addEventListener('keydown', this._key); addEventListener('keyup', this._keyUp);
  }

  bindSwipe() {
    let s = null;
    this.cv.addEventListener('pointerdown', e => {
      if (s) return;
      s = { id: e.pointerId, x: e.clientX, y: e.clientY, ax: e.clientX, t: performance.now(), moved: false, dy: 0 };
      this.cv.setPointerCapture(e.pointerId);
    });
    this.cv.addEventListener('pointermove', e => {
      if (!s || e.pointerId !== s.id || !this.running || this.paused) return;
      const step = this.cell * 0.85;
      while (e.clientX - s.ax > step) { s.ax += step; this.doMove(1); s.moved = true; }
      while (s.ax - e.clientX > step) { s.ax -= step; this.doMove(-1); s.moved = true; }
      s.dy = e.clientY - s.y;
      this.hold.soft = s.dy > this.cell * 1.5 && Math.abs(e.clientX - s.x) < this.cell * 1.5;
      if (this.hold.soft) s.moved = true;
    });
    const end = e => {
      if (!s || e.pointerId !== s.id) return;
      const dt = performance.now() - s.t, dist = Math.hypot(e.clientX - s.x, e.clientY - s.y);
      this.hold.soft = false;
      if (this.running && !this.paused) {
        if (!s.moved && dist < 14 && dt < 300) this.doRotate();
        else if (s.dy > this.cell * 3 && dt < 280) this.doHard();
      }
      s = null;
    };
    this.cv.addEventListener('pointerup', end); this.cv.addEventListener('pointercancel', end);
  }

  doMove(d) { if (this.over) return; if (this.me.move(d)) Audio.sfx('move'); }
  doRotate() { if (this.over) return; if (this.me.rotate(1)) Audio.sfx('rotate'); }
  doHard() { if (this.over) return; const r = this.me.hardDrop(); Audio.sfx('drop'); this.shake.me = Math.max(this.shake.me, 0.15); if (r) this.onLock(this.me, this.cpu, r, true); }

  onLock(b, foe, r, isMe) {
    if (r.cleared) {
      Audio.sfx(r.cleared >= 4 ? 'quad' : 'clear');
      for (const y of r.rows) this.flash.push({ isMe, y, t: 0.25 });
      this.burst(isMe, r.rows);
    }
    if (r.sent > 0) {
      foe.pending += r.sent;
      if (isMe && this.mp) this.game.net.send({ t: 'atk', n: r.sent });
      this.shots.push({ fromMe: isMe, t: 0, n: r.sent });
      Audio.sfx('attack');
      if (r.cleared >= 4) this.showBanner(isMe ? 'SUPER COMBO!' : 'Ouch!');
      else if (r.combo >= 2) this.showBanner(`${r.combo + 1}x Combo!`);
    }
    if (r.garbageIn) { this.shake[isMe ? 'me' : 'cpu'] = 0.35; Audio.sfx('garbage'); }
  }

  showBanner(text) { this.banner = { text, t: 1.2 }; }

  burst(isMe, rows) {
    const L = isMe ? this.L.me : this.L.cpu;
    for (const y of rows) for (let i = 0; i < 12; i++) {
      this.parts.push({
        x: L.x + Math.random() * W * L.c, y: L.y + (y - HIDDEN + 0.5) * L.c,
        vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 300 - 60, life: 0.8,
        col: Object.values(COLORS)[i % 7], s: L.c * (0.15 + Math.random() * 0.2),
      });
    }
  }

  update(dt) {
    if (this.paused || this.over) return this.updateFx(dt);
    if (!this.running) return this.updateFx(dt);
    this.t += dt;
    const interval = this.game.frost ? Math.max(0.1, 0.78 - this.t * 0.0065) : Math.max(0.12, 0.85 - this.t * 0.005);

    // player DAS
    if (this.das.dir) { this.das.t -= dt; while (this.das.t <= 0) { this.das.t += 0.05; this.doMove(this.das.dir); } }
    const r = this.me.tick(dt, interval, this.hold.soft);
    if (r) this.onLock(this.me, this.cpu, r, true);

    // CPU
    const cpu = this.cpu;
    if (!this.mp && !cpu.dead) {
      if (cpu.pieces !== this.cpuLast) { this.cpuLast = cpu.pieces; this.cpuPlan = choosePlan(cpu, this.cpuRng, this.game.frost ? 0.01 : 0.03, this.game.frost ? 0.07 : 0.15); this.cpuThink = 0.3; }
      if (this.cpuThink > 0) this.cpuThink -= dt;
      else {
        this.cpuStep -= dt;
        if (this.cpuStep <= 0 && this.cpuPlan) {
          this.cpuStep = Math.max(0.07, 0.16 - this.t * 0.0006);
          const p = this.cpuPlan; let res = null;
          if (cpu.rot !== p.r) { if (!cpu.rotate(1)) res = cpu.hardDrop(); }
          else if (cpu.x < p.x) { if (!cpu.move(1)) res = cpu.hardDrop(); }
          else if (cpu.x > p.x) { if (!cpu.move(-1)) res = cpu.hardDrop(); }
          else res = cpu.hardDrop();
          if (res) { this.shake.cpu = Math.max(this.shake.cpu, 0.1); this.onLock(cpu, this.me, res, false); }
        }
      }
      const r2 = cpu.tick(dt, interval, false);
      if (r2) this.onLock(cpu, this.me, r2, false);
      // Blockbun's special: Bun Bomb
      this.bombT -= dt;
      if (this.bombT <= 0) {
        this.bombT = 22;
        const n = 1 + Math.floor(this.t / 60);
        this.me.pending += n; this.shots.push({ fromMe: false, t: 0, n });
        this.showBanner('Bun Bomb! 💣'); Audio.sfx('attack');
      }
    }

    if (this.mp) { this.snapT -= dt; if (this.snapT <= 0 || this.me.dead) { this.snapT = 0.1; this.sendSnap(); } }

    // HUD
    const s = Math.floor(this.t);
    this.timeEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.sentEl.textContent = `Sent ${this.me.linesSent}`;

    if (this.me.dead || cpu.dead) {
      this.over = true;
      if (this.mp) this.sendSnap();
      const win = cpu.dead && !this.me.dead;
      Audio.sfx(win ? 'win' : 'lose');
      this.showBanner(win ? 'K.O.!' : 'Topped out!');
      setTimeout(() => this.game.finish({ win, stat: { key: 'puzzle', value: this.me.linesSent, label: 'lines sent', text: `${this.me.linesSent} lines` }, title: win ? 'You Win!' : 'So close!', sub: this.mp ? (win ? `Your friend topped out! You sent ${this.me.linesSent} lines.` : 'You topped out. Clear 2+ lines at once to send junk!') : win ? `Blockbun topped out! You sent ${this.me.linesSent} lines.` : 'Blockbun wins this round. Try clearing 2+ lines at once to attack!' }), 1400);
    }
    this.updateFx(dt);
  }

  sendSnap() {
    const b = this.me; let g = '';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g += b.grid[y][x];
    this.game.net.send({ t: 'bs', g, p: b.type, x: b.x, y: b.y, r: b.rot, pd: b.pending, d: b.dead ? 1 : 0 });
  }

  onNet(m) {
    if (!this.mp || this.over && m.t !== 'bs') return;
    if (m.t === 'bs') this.cpu.apply(m);
    else if (m.t === 'atk') {
      this.me.pending += m.n; this.shots.push({ fromMe: false, t: 0, n: m.n }); Audio.sfx('attack');
      this.showBanner('Incoming! 💣');
    }
  }

  updateFx(dt) {
    for (const p of this.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const s of this.shots) s.t += dt * 1.8;
    this.shots = this.shots.filter(s => s.t < 1);
    for (const f of this.flash) f.t -= dt;
    this.flash = this.flash.filter(f => f.t > 0);
    this.shake.me = Math.max(0, this.shake.me - dt); this.shake.cpu = Math.max(0, this.shake.cpu - dt);
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
  }

  resize(w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.cv.width = w * dpr; this.cv.height = h * dpr; this.dpr = dpr; this.w = w; this.h = h;
    const safe = UI.safeInsets();
    const top = 64 + safe.top;
    const bottom = 92 + safe.bottom;
    const availH = h - top - bottom - 20;
    const c = Math.floor(Math.min(availH / ROWS, (w * (w < h ? 0.62 : 0.4)) / W));
    const boardW = c * W, boardH = c * ROWS;
    const side = Math.max(90, Math.min(w - boardW - 44, c * 7));
    const totalW = boardW + 18 + side;
    const x0 = Math.max(14, (w - totalW) / 2);
    const y0 = top + Math.max(0, (availH - boardH) / 2);
    const mc = Math.max(5, Math.floor(Math.min(side / W, (boardH - c * 6) / ROWS)));
    this.cell = c;
    this.L = {
      me: { x: x0, y: y0, c },
      next: { x: x0 + boardW + 18, y: y0, w: side, h: c * 5.2 },
      cpu: { x: x0 + boardW + 18 + (side - mc * W) / 2, y: y0 + boardH - mc * ROWS, c: mc },
    };
  }

  // ---------------------------------------------------------------- drawing
  drawCell(x, y, s, col, face = true, alpha = 1) {
    const g = this.ctx; g.globalAlpha = alpha;
    g.fillStyle = col; roundRect(g, x + 1, y + 1, s - 2, s - 2, s * 0.28); g.fill();
    g.fillStyle = 'rgba(255,255,255,.45)'; roundRect(g, x + s * 0.18, y + s * 0.12, s * 0.45, s * 0.2, s * 0.1); g.fill();
    if (face && s >= 12) {
      g.fillStyle = '#3a2540';
      g.beginPath(); g.ellipse(x + s * 0.34, y + s * 0.55, s * 0.065, s * 0.1, 0, 0, 7); g.ellipse(x + s * 0.66, y + s * 0.55, s * 0.065, s * 0.1, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,120,170,.5)';
      g.beginPath(); g.arc(x + s * 0.2, y + s * 0.72, s * 0.08, 0, 7); g.arc(x + s * 0.8, y + s * 0.72, s * 0.08, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }

  drawBoard(b, L, shake, isMe) {
    const g = this.ctx, c = L.c;
    const sx = shake > 0 ? (Math.random() - 0.5) * 10 * shake : 0;
    const x0 = L.x + sx, y0 = L.y;
    g.fillStyle = 'rgba(255,255,255,.78)'; roundRect(g, x0 - 6, y0 - 6, W * c + 12, ROWS * c + 12, 14); g.fill();
    g.strokeStyle = isMe ? '#ff9cc8' : '#c9b2ff'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = 'rgba(200,160,200,.18)'; g.lineWidth = 1;
    if (c > 10) {
      g.beginPath();
      for (let x = 1; x < W; x++) { g.moveTo(x0 + x * c, y0); g.lineTo(x0 + x * c, y0 + ROWS * c); }
      for (let y = 1; y < ROWS; y++) { g.moveTo(x0, y0 + y * c); g.lineTo(x0 + W * c, y0 + y * c); }
      g.stroke();
    }
    for (let y = HIDDEN; y < H; y++) for (let x = 0; x < W; x++) {
      const v = b.grid[y][x];
      if (v) this.drawCell(x0 + x * c, y0 + (y - HIDDEN) * c, c, COLORS[v], v !== GARBAGE && isMe);
    }
    if (!b.dead) {
      // ghost
      if (isMe) {
        const gy = b.ghostY();
        for (const [x, y] of b.cells(b.type, b.x, gy, b.rot)) if (y >= HIDDEN) {
          g.strokeStyle = TCOL[b.type]; g.lineWidth = 2; roundRect(g, x0 + x * c + 3, y0 + (y - HIDDEN) * c + 3, c - 6, c - 6, c * 0.25); g.stroke();
        }
      }
      for (const [x, y] of b.cells()) if (y >= HIDDEN) this.drawCell(x0 + x * c, y0 + (y - HIDDEN) * c, c, TCOL[b.type], isMe);
    }
    for (const f of this.flash) if (f.isMe === isMe) {
      g.fillStyle = `rgba(255,255,255,${f.t * 3})`; g.fillRect(x0, y0 + (f.y - HIDDEN) * c, W * c, c);
    }
    // incoming garbage meter
    if (b.pending > 0) {
      const mh = Math.min(ROWS, b.pending) * c;
      g.fillStyle = '#ff5f7a'; roundRect(g, x0 - 14, y0 + ROWS * c - mh, 7, mh, 3); g.fill();
    }
    if (b.dead) {
      g.fillStyle = 'rgba(80,40,90,.45)'; roundRect(g, x0, y0, W * c, ROWS * c, 8); g.fill();
    }
  }

  drawPiecePreview(type, cx, cy, s) {
    const cells = ROT[type][0];
    const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * s, h = (Math.max(...ys) - Math.min(...ys) + 1) * s;
    for (const [x, y] of cells) this.drawCell(cx - w / 2 + (x - Math.min(...xs)) * s, cy - h / 2 + (y - Math.min(...ys)) * s, s, TCOL[type], true);
  }

  render() {
    const g = this.ctx, w = this.w, h = this.h;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#ffd9ec'); bg.addColorStop(1, '#e3d6ff');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // polka dots
    g.fillStyle = 'rgba(255,255,255,.35)';
    for (let y = 0; y < h; y += 46) for (let x = (y / 46 % 2) * 23; x < w; x += 46) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }

    this.drawBoard(this.me, this.L.me, this.shake.me, true);
    this.drawBoard(this.cpu, this.L.cpu, this.shake.cpu, false);

    // next panel
    const N = this.L.next;
    g.fillStyle = 'rgba(255,255,255,.85)'; roundRect(g, N.x, N.y, N.w, N.h, 14); g.fill();
    g.fillStyle = '#b0568e'; g.font = `700 ${Math.max(12, this.cell * 0.55)}px Fredoka, ui-rounded, sans-serif`; g.textAlign = 'center';
    g.fillText('NEXT', N.x + N.w / 2, N.y + this.cell * 0.8);
    const ps = Math.min(this.cell * 0.7, N.w / 5);
    this.drawPiecePreview(this.me.queue[0], N.x + N.w / 2, N.y + this.cell * 2.1, ps);
    this.drawPiecePreview(this.me.queue[1], N.x + N.w / 2, N.y + this.cell * 4.1, ps * 0.7);
    // rival label
    const C = this.L.cpu;
    g.fillStyle = '#7a52c9'; g.font = `700 ${Math.max(12, this.cell * 0.5)}px Fredoka, ui-rounded, sans-serif`;
    g.fillText(this.mp ? '🧑 ' + (this.game.oppName || 'Friend') : '🐰 Blockbun', C.x + W * C.c / 2, C.y - 12);

    // attack shots
    for (const s of this.shots) {
      const a = s.fromMe ? this.L.me : this.L.cpu, b = s.fromMe ? this.L.cpu : this.L.me;
      const ax = a.x + W * a.c / 2, ay = a.y + ROWS * a.c * 0.4, bx = b.x + W * b.c / 2, by = b.y + ROWS * b.c * 0.85;
      const t = s.t, x = ax + (bx - ax) * t, y = ay + (by - ay) * t - Math.sin(t * Math.PI) * 120;
      g.font = `${28 + s.n * 4}px sans-serif`; g.fillText(s.fromMe ? '⭐' : '💣', x, y);
    }
    for (const p of this.parts) { g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (this.banner) {
      const sc = 1 + Math.max(0, this.banner.t - 1) * 2;
      g.save(); g.translate(this.L.me.x + W * this.cell / 2, this.L.me.y + ROWS * this.cell * 0.35); g.scale(sc, sc);
      g.font = `700 ${Math.max(26, this.cell * 1.3)}px Fredoka, ui-rounded, sans-serif`;
      g.lineWidth = 8; g.strokeStyle = '#ff5fa2'; g.strokeText(this.banner.text, 0, 0);
      g.fillStyle = '#fff'; g.fillText(this.banner.text, 0, 0); g.restore();
    }
  }

  dispose() {
    removeEventListener('keydown', this._key); removeEventListener('keyup', this._keyUp);
    this.game.layer.innerHTML = '';
  }
}

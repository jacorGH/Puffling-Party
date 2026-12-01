// Pure, DOM-free falling-block rules + CPU brain.
// Deterministic given an RNG, so it can run identically on two peers for P2P VS later.

export const W = 10, H = 22, HIDDEN = 2;
export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
const SHAPES = {
  I: { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  O: { n: 2, c: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  T: { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  S: { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  Z: { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  J: { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]] },
};
export const ROT = {};
for (const t of TYPES) {
  const { n, c } = SHAPES[t];
  ROT[t] = [c];
  for (let r = 1; r < 4; r++) ROT[t].push(ROT[t][r - 1].map(([x, y]) => [n - 1 - y, x]));
}
export const TYPE_ID = Object.fromEntries(TYPES.map((t, i) => [t, i + 1]));
export const GARBAGE = 8;
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];
const ATTACK = [0, 0, 1, 2, 4];
const LOCK_DELAY = 0.5;

export class Board {
  constructor(rng) {
    this.rng = rng;
    this.grid = Array.from({ length: H }, () => new Array(W).fill(0));
    this.bag = []; this.queue = [];
    this.pending = 0; this.dead = false; this.combo = -1;
    this.linesSent = 0; this.linesCleared = 0; this.pieces = 0;
    for (let i = 0; i < 3; i++) this.queue.push(this.nextType());
    this.spawn();
  }
  nextType() {
    if (!this.bag.length) {
      this.bag = TYPES.slice();
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
    }
    return this.bag.pop();
  }
  spawn() {
    this.type = this.queue.shift(); this.queue.push(this.nextType());
    this.rot = 0; this.x = Math.floor((W - SHAPES[this.type].n) / 2); this.y = 0;
    this.lockT = 0; this.lockResets = 0; this.fallT = 0; this.pieces++;
    if (this.collides(this.type, this.x, this.y, this.rot)) this.dead = true;
  }
  cells(type = this.type, x = this.x, y = this.y, r = this.rot) { return ROT[type][r].map(([cx, cy]) => [x + cx, y + cy]); }
  collides(type, x, y, r, grid = this.grid) {
    for (const [cx, cy] of ROT[type][r]) {
      const X = x + cx, Y = y + cy;
      if (X < 0 || X >= W || Y >= H) return true;
      if (Y >= 0 && grid[Y][X]) return true;
    }
    return false;
  }
  tryMove(dx, dy) {
    if (this.collides(this.type, this.x + dx, this.y + dy, this.rot)) return false;
    this.x += dx; this.y += dy;
    if (dy > 0) this.lockT = 0;
    return true;
  }
  grounded() { return this.collides(this.type, this.x, this.y + 1, this.rot); }
  resetLock() { if (this.grounded() && this.lockResets < 15) { this.lockT = 0; this.lockResets++; } }
  move(dx) { if (this.dead) return false; const ok = this.tryMove(dx, 0); if (ok) this.resetLock(); return ok; }
  rotate(dir = 1) {
    if (this.dead || this.type === 'O') return false;
    const nr = (this.rot + dir + 4) % 4;
    for (const [kx, ky] of KICKS) {
      if (!this.collides(this.type, this.x + kx, this.y + ky, nr)) {
        this.x += kx; this.y += ky; this.rot = nr; this.resetLock(); return true;
      }
    }
    return false;
  }
  ghostY() { let y = this.y; while (!this.collides(this.type, this.x, y + 1, this.rot)) y++; return y; }
  hardDrop() { if (this.dead) return null; this.y = this.ghostY(); return this.lock(); }

  lock() {
    const id = TYPE_ID[this.type];
    for (const [x, y] of this.cells()) if (y >= 0) this.grid[y][x] = id;
    const rows = [];
    for (let y = 0; y < H; y++) if (this.grid[y].every(v => v)) rows.push(y);
    for (const y of rows) { this.grid.splice(y, 1); this.grid.unshift(new Array(W).fill(0)); }
    const n = rows.length;
    let attack = ATTACK[n];
    if (n > 0) {
      this.combo++;
      if (this.combo >= 2) attack += 1;
      if (this.grid.every(r => r.every(v => !v))) attack += 4; // perfect clear
    } else this.combo = -1;
    const cancel = Math.min(attack, this.pending);
    this.pending -= cancel;
    const sent = attack - cancel;
    let garbageIn = 0;
    if (n === 0 && this.pending > 0) { garbageIn = Math.min(this.pending, 8); this.pending -= garbageIn; this.applyGarbage(garbageIn); }
    this.linesSent += sent; this.linesCleared += n;
    // top out if anything sits in the hidden rows
    if (this.grid.slice(0, HIDDEN).some(r => r.some(v => v))) this.dead = true;
    if (!this.dead) this.spawn();
    return { cleared: n, rows, sent, garbageIn, combo: this.combo };
  }

  applyGarbage(n) {
    let hole = Math.floor(this.rng() * W);
    for (let i = 0; i < n; i++) {
      const top = this.grid.shift();
      if (top.some(v => v)) this.dead = true;
      const row = new Array(W).fill(GARBAGE); row[hole] = 0;
      this.grid.push(row);
      if (this.rng() < 0.3) hole = Math.floor(this.rng() * W);
    }
  }

  // advance gravity; returns lock result or null
  tick(dt, interval, soft) {
    if (this.dead) return null;
    if (soft) interval = Math.min(interval, 0.035);
    if (this.grounded()) {
      this.lockT += dt;
      if (this.lockT >= LOCK_DELAY) return this.lock();
      return null;
    }
    this.fallT += dt;
    while (this.fallT >= interval) {
      this.fallT -= interval;
      if (!this.tryMove(0, 1)) { this.fallT = 0; break; }
    }
    return null;
  }

  stackHeight() {
    for (let y = 0; y < H; y++) if (this.grid[y].some(v => v)) return H - y;
    return 0;
  }
}

// ----------------------------------------------------------------- CPU brain
function evaluate(grid, lines) {
  const heights = new Array(W).fill(0);
  let holes = 0;
  for (let x = 0; x < W; x++) {
    let seen = false;
    for (let y = 0; y < H; y++) {
      if (grid[y][x]) { if (!seen) { heights[x] = H - y; seen = true; } }
      else if (seen) holes++;
    }
  }
  let agg = 0, bump = 0, max = 0;
  for (let x = 0; x < W; x++) { agg += heights[x]; max = Math.max(max, heights[x]); if (x) bump += Math.abs(heights[x] - heights[x - 1]); }
  return -0.51 * agg + 0.76 * lines - 0.36 * holes - 0.18 * bump - (max > 14 ? (max - 14) * 2 : 0);
}

export function planMoves(board) {
  const out = [];
  const t = board.type;
  const rots = t === 'O' ? 1 : (t === 'I' || t === 'S' || t === 'Z') ? 2 : 4;
  for (let r = 0; r < rots; r++) {
    for (let x = -3; x < W; x++) {
      if (board.collides(t, x, board.y, r)) continue;
      let y = board.y;
      while (!board.collides(t, x, y + 1, r)) y++;
      const g = board.grid.map(row => row.slice());
      for (const [cx, cy] of ROT[t][r]) if (y + cy >= 0) g[y + cy][x + cx] = 1;
      let lines = 0;
      for (let yy = 0; yy < H; yy++) if (g[yy].every(v => v)) { g.splice(yy, 1); g.unshift(new Array(W).fill(0)); lines++; }
      out.push({ r, x, score: evaluate(g, lines) });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

// blunder: chance to pick a random placement instead of the best
export function choosePlan(board, rng, blunder = 0.15, sloppy = 0.35) {
  const all = planMoves(board);
  if (!all.length) return null;
  if (rng() < blunder) return all[Math.floor(rng() * all.length)];
  if (rng() < sloppy) return all[Math.min(all.length - 1, 1 + Math.floor(rng() * 2))];
  return all[0];
}

// BUMPER BOWL — last puff standing on a crumbling candy floor. Dash to bump rivals off!
import * as THREE from 'three';
import { PAL, toon, GEO, mesh, setupLights, makePuffling, makeCloud, lerpAngle, seededRandom } from '../engine/toon.js';
import { Input } from '../engine/input.js';
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { Save } from '../engine/save.js';
import { lookOpts } from '../engine/shop.js';

const S = 1.5, R = 6.6;
const FIGHTERS = [
  { name: 'You', head: PAL.cream, body: PAL.pink, human: true },
  { name: 'Bumbo', head: PAL.sky, body: PAL.blue, hat: 'helmet', hatColor: PAL.hot },
  { name: 'Mochi', head: PAL.white, body: PAL.mint, ears: 'bunny' },
  { name: 'Taffy', head: PAL.lav, body: PAL.butter, hat: 'cap', hatColor: PAL.grape },
];
const TILE_COLS = [PAL.white, PAL.pink, PAL.sky, PAL.butter, PAL.mint, PAL.lav];

export class BumperBowl {
  constructor(game) { this.game = game; this.uses3D = true; this.paused = false; }

  start() {
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(0xffd6ec);
    sc.fog = new THREE.Fog(0xffd6ec, 40, 90);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
    setupLights(sc);
    this.rnd = seededRandom((Math.random() * 1e9) | 0);
    this.mp = this.game.mp || null; this.host = !this.mp || this.mp.isHost;
    this.rin = { x: 0, z: 0, d: false, age: 0 }; this.snap = null; this.sendT = 0; this.inT = 0; this.dashLatch = false;
    this.t = 0; this.running = false; this.over = false;

    // sea of clouds far below
    const sea = new THREE.Mesh(new THREE.CircleGeometry(120, 32), toon(0xffe6f3)); sea.rotation.x = -Math.PI / 2; sea.position.y = -22; sc.add(sea);
    for (let i = 0; i < 16; i++) {
      const c = makeCloud(2 + this.rnd() * 2.5); const a = this.rnd() * Math.PI * 2, r = 14 + this.rnd() * 30;
      c.position.set(Math.cos(a) * r, -18 + this.rnd() * 6, Math.sin(a) * r); sc.add(c);
    }
    // balloons
    this.balloons = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.3, r = R + 6 + this.rnd() * 3;
      const b = new THREE.Group();
      const ball = mesh(GEO.sph, toon(TILE_COLS[(i + 1) % TILE_COLS.length]), 0.9, 1.1, 0.9); b.add(ball);
      const str = mesh(GEO.cyl, toon(PAL.white), 0.03, 3, 0.03); str.position.y = -2.4; b.add(str);
      b.position.set(Math.cos(a) * r, 2 + this.rnd() * 4, Math.sin(a) * r); sc.add(b); this.balloons.push(b);
    }

    // tiles
    this.tiles = new Map();
    const geo = new THREE.BoxGeometry(S * 0.94, 0.7, S * 0.94);
    const n = Math.ceil(R / S);
    for (let ix = -n; ix <= n; ix++) for (let iz = -n; iz <= n; iz++) {
      const x = ix * S, z = iz * S, d = Math.hypot(x, z);
      if (d > R) continue;
      const ring = Math.floor(d / S);
      const col = (ix + iz) % 2 === 0 ? PAL.white : TILE_COLS[1 + (ring % (TILE_COLS.length - 1))];
      const m = new THREE.Mesh(geo, toon(col)); m.position.set(x, -0.35, z); sc.add(m);
      this.tiles.set(`${ix},${iz}`, { ix, iz, x, z, d, mesh: m, col, state: 'solid', t: 0, vy: 0, spin: 0 });
    }
    this.crumbleT = 4; this.safeT = 0; this.safeC = { x: 0, z: 0, r: R };

    // fighters
    const starts = [[0, 3.2], [3.2, 0], [0, -3.2], [-3.2, 0]];
    const defs = FIGHTERS.map(d => ({ ...d }));
    if (this.mp) {   // online: you and your friend are fighters 0/1 (host = 0), Bumbo steps aside
      const me = this.mp.isHost ? 0 : 1, other = 1 - me;
      defs[me] = { name: 'You', human: true }; defs[other] = { name: this.game.oppName || 'Friend', remote: true, look: this.game.oppLook || { hat: 'none', color: 'sky' } };
    }
    this.fighters = defs.map((def, i) => {
      const m = makePuffling(def.look ? lookOpts(def.look) : def.human ? lookOpts(Save.data.look) : { color: def.head, accent: def.body, hat: def.hat || null, hatColor: def.hatColor || PAL.hot, ears: def.ears || 'round' });
      m.scale.setScalar(1.05);
      const [x, z] = starts[i]; m.position.set(x, 0, z); m.rotation.y = Math.atan2(-x, -z); sc.add(m);
      return { def, mesh: m, human: !!def.human, remote: !!def.remote, x, z, vx: 0, vz: 0, y: 0, vy: 0, alive: true, falling: false, dashT: 0, dashCd: 0.5, kbT: 0, big: 0, place: 0, tgt: null, retarget: 0, wob: this.rnd() * 6, speed: 0 };
    });
    this.player = this.fighters[this.mp && !this.mp.isHost ? 1 : 0];
    this.berry = null; this.berryT = 9;

    const L = this.game.layer;
    L.innerHTML = `<div class="mg-top"><div class="mg-pill" data-k="alive">Puffs left: 4</div><div class="mg-pill" data-k="time">0:00</div></div><button class="round mg-pause">⏸</button>`;
    this.aliveEl = L.querySelector('[data-k=alive]'); this.timeEl = L.querySelector('[data-k=time]');
    L.querySelector('.mg-pause').onclick = () => this.game.pause();

    this.resize(innerWidth, innerHeight);
    Input.setMode('stick', { a: 'Dash', b: null });
    Audio.music('arena');
    UI.countdown().then(() => { this.running = true; });
  }

  tileAt(x, z) { return this.tiles.get(`${Math.round(x / S)},${Math.round(z / S)}`); }
  solidAt(x, z) { const t = this.tileAt(x, z); return !!t && (t.state === 'solid' || t.state === 'shake'); }
  safeAt(x, z) { const t = this.tileAt(x, z); return !!t && t.state === 'solid'; }

  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.paused) return;
    this.t += dt;
    if (this.mp && !this.host) return this.guestUpdate(dt);
    if (this.running && !this.over) {
      this.updateCrumble(dt);
      this.updateBerry(dt);
      const s = Math.floor(this.t);
      this.timeEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    this.updateTiles(dt);
    for (const f of this.fighters) this.updateFighter(f, dt);
    this.collide();
    if (this.mp) this.hostSend(dt);
    for (const b of this.balloons) b.position.y += Math.sin(this.t + b.position.x) * dt * 0.3;
  }

  updateCrumble(dt) {
    this.crumbleT -= dt;
    if (this.crumbleT > 0) return;
    this.crumbleT = this.game.frost ? Math.max(0.25, 1.0 - this.t * 0.02) : Math.max(0.3, 1.3 - this.t * 0.018);
    const solid = [...this.tiles.values()].filter(t => t.state === 'solid');
    if (solid.length <= 1) return;
    let pick;
    if (this.rnd() < 0.2) {
      const alive = this.fighters.filter(f => f.alive && !f.falling);
      const f = alive[Math.floor(this.rnd() * alive.length)];
      pick = f && solid.find(t => Math.hypot(t.x - f.x, t.z - f.z) < S * 1.6 && t !== this.tileAt(f.x, f.z));
    }
    if (!pick) {
      let tot = 0; const w = solid.map(t => { const v = (t.d + 0.6) ** 2.5; tot += v; return v; });
      let r = this.rnd() * tot; pick = solid[solid.length - 1];
      for (let i = 0; i < solid.length; i++) { r -= w[i]; if (r <= 0) { pick = solid[i]; break; } }
    }
    pick.state = 'shake'; pick.t = 1.1;
  }

  updateTiles(dt) {
    for (const t of this.tiles.values()) {
      if (t.state === 'shake') {
        t.t -= dt;
        t.mesh.position.x = t.x + Math.sin(this.t * 60) * 0.05;
        t.mesh.material = toon(Math.floor(this.t * 10) % 2 ? PAL.hot : t.col);
        if (t.t <= 0) { t.state = 'fall'; t.vy = 0; t.spin = (this.rnd() - 0.5) * 4; t.mesh.material = toon(t.col); Audio.sfx('crack'); }
      } else if (t.state === 'fall') {
        t.vy -= 25 * dt; t.mesh.position.y += t.vy * dt;
        t.mesh.rotation.x += t.spin * dt; t.mesh.rotation.z += t.spin * 0.7 * dt;
        if (t.mesh.position.y < -24) { t.state = 'gone'; t.mesh.visible = false; }
      }
    }
    this.safeT -= dt;
    if (this.safeT <= 0) {
      this.safeT = 0.4;
      let sx = 0, sz = 0, n = 0;
      for (const t of this.tiles.values()) if (t.state === 'solid') { sx += t.x; sz += t.z; n++; }
      if (n) {
        sx /= n; sz /= n;
        let best = null, bd = 1e9;
        for (const t of this.tiles.values()) if (t.state === 'solid') { const d = (t.x - sx) ** 2 + (t.z - sz) ** 2; if (d < bd) { bd = d; best = t; } }
        let r = 0; for (const t of this.tiles.values()) if (t.state === 'solid') r = Math.max(r, Math.hypot(t.x - best.x, t.z - best.z));
        this.safeC = { x: best.x, z: best.z, r };
      }
    }
  }

  updateBerry(dt) {
    if (this.berry) {
      const b = this.berry;
      b.mesh.rotation.y += dt * 2; b.mesh.position.y = 0.6 + Math.sin(this.t * 4) * 0.12;
      if (!this.solidAt(b.x, b.z)) { this.scene.remove(b.mesh); this.berry = null; return; }
      for (const f of this.fighters) {
        if (!f.alive || f.falling) continue;
        if ((f.x - b.x) ** 2 + (f.z - b.z) ** 2 < 1.0) {
          f.big = 6; this.scene.remove(b.mesh); this.berry = null;
          Audio.sfx('item'); if (f.human) this.banner('BIG PUFF!');
          return;
        }
      }
      return;
    }
    this.berryT -= dt;
    if (this.berryT > 0) return;
    this.berryT = 8 + this.rnd() * 4;
    const ok = [...this.tiles.values()].filter(t => t.state === 'solid' && t.d < R * 0.75);
    if (!ok.length) return;
    const t = ok[Math.floor(this.rnd() * ok.length)];
    this.makeBerry(t.x, t.z);
  }

  makeBerry(x, z) {
    const g = new THREE.Group();
    const ball = mesh(GEO.sph, toon(PAL.hot), 0.38); g.add(ball);
    for (let i = 0; i < 6; i++) { const s = mesh(GEO.sphLo, toon(PAL.butter), 0.05); const a = i * 1.05; s.position.set(Math.cos(a) * 0.3, Math.sin(i) * 0.15, Math.sin(a) * 0.3); g.add(s); }
    const leaf = mesh(GEO.sph, toon(PAL.leaf), 0.22, 0.06, 0.12); leaf.position.y = 0.38; g.add(leaf);
    g.position.set(x, 0.6, z); this.scene.add(g);
    this.berry = { mesh: g, x, z };
  }

  aiDir(f, dt) {
    const C = this.safeC;
    const ax = f.x + f.vx * 0.45, az = f.z + f.vz * 0.45;
    const here = this.tileAt(f.x, f.z);
    const danger = !this.safeAt(ax, az) || (here && here.state === 'shake') || Math.hypot(f.x - C.x, f.z - C.z) > C.r - 0.6;
    let dx, dz, wantDash = false;
    if (danger) { dx = C.x - f.x; dz = C.z - f.z; }
    else {
      f.retarget -= dt;
      if (f.retarget <= 0 || !f.tgt || !f.tgt.alive || f.tgt.falling) {
        f.retarget = 2 + this.rnd() * 2;
        const others = this.fighters.filter(o => o !== f && o.alive && !o.falling);
        f.tgt = others.find(o => (o.human || o.remote) && this.rnd() < 0.45) || others[Math.floor(this.rnd() * others.length)] || null;
        if (this.berry && this.rnd() < 0.5) f.tgt = { x: this.berry.x, z: this.berry.z, alive: true, berry: true };
      }
      if (f.tgt) {
        dx = f.tgt.x - f.x; dz = f.tgt.z - f.z;
        const d = Math.hypot(dx, dz);
        if (!f.tgt.berry && d < 2.6 && f.dashCd <= 0 && this.rnd() < dt * 3) {
          const ex = f.x + dx / d * 2.6, ez = f.z + dz / d * 2.6;
          if (this.safeAt(ex, ez)) wantDash = true;
        }
        if (f.tgt.berry && d < 0.4) f.retarget = 0;
      } else { dx = C.x - f.x; dz = C.z - f.z; }
      f.wob += dt;
      dx += Math.sin(f.wob * 1.7) * 0.6; dz += Math.cos(f.wob * 1.3) * 0.6;
    }
    const d = Math.hypot(dx, dz) || 1;
    return { x: dx / d * 0.9, z: dz / d * 0.9, dash: wantDash };
  }

  updateFighter(f, dt) {
    if (!f.alive) return;
    let ix = 0, iz = 0, dash = false;
    if (this.running && !this.over && !f.falling) {
      if (f.human) { ix = Input.move.x; iz = -Input.move.y; dash = Input.pressed.a; }
      else if (f.remote) { this.rin.age += dt; if (this.rin.age < 1.2) { ix = this.rin.x; iz = this.rin.z; } dash = this.rin.d; this.rin.d = false; }
      else { const a = this.aiDir(f, dt); ix = a.x; iz = a.z; dash = a.dash; }
    }
    f.dashT -= dt; f.dashCd -= dt; f.kbT -= dt; f.big = Math.max(0, f.big - dt);
    if (!f.falling) {
      const acc = (f.human ? 30 : 25) * (f.big ? 0.9 : 1);
      f.vx += ix * acc * dt; f.vz += iz * acc * dt;
      const damp = Math.exp(-(this.game.frost ? 1.7 : 3.2) * dt); f.vx *= damp; f.vz *= damp;
      const sp = Math.hypot(f.vx, f.vz), cap = this.game.frost ? 8.6 : 7.5;
      if (sp > cap && f.dashT <= 0 && f.kbT <= 0) { const ns = cap + (sp - cap) * Math.exp(-4 * dt); f.vx *= ns / sp; f.vz *= ns / sp; }
      if (dash && f.dashCd <= 0) {
        let dx = ix, dz = iz; const m = Math.hypot(dx, dz);
        if (m < 0.2) { dx = Math.sin(f.mesh.rotation.y); dz = Math.cos(f.mesh.rotation.y); } else { dx /= m; dz /= m; }
        f.vx += dx * 13; f.vz += dz * 13; f.dashT = 0.3; f.dashCd = 1.0;
        if (f.human || Math.hypot(f.x - this.player.x, f.z - this.player.z) < 6) Audio.sfx('dash');
      }
    }
    f.x += f.vx * dt; f.z += f.vz * dt;
    if (!f.falling && !this.solidAt(f.x, f.z)) { f.falling = true; f.vy = 1.5; if (f.human || this.player.alive) Audio.sfx('fall'); }
    if (f.falling) {
      f.vy -= 30 * dt; f.y += f.vy * dt;
      f.vx *= Math.exp(-1 * dt); f.vz *= Math.exp(-1 * dt);
      if (f.y < -16) this.eliminate(f);
    }
    this.visual(f, dt);
  }

  visual(f, dt) {
    const m = f.mesh;
    m.position.set(f.x, f.y, f.z);
    f.speed = Math.hypot(f.vx, f.vz);
    if (f.speed > 0.5 && !f.falling) m.rotation.y = lerpAngle(m.rotation.y, Math.atan2(f.vx, f.vz), 1 - Math.exp(-10 * dt));
    if (f.falling) { m.rotation.x += dt * 4; }
    const tScale = (f.big ? 1.5 : 1.05);
    const s = m.scale.x + (tScale - m.scale.x) * Math.min(1, dt * 6);
    m.scale.setScalar(s);
    m.userData.rig.rotation.x = f.dashT > 0 ? 0.35 : 0;
    m.userData.shadow.visible = !f.falling;
    m.userData.animate(this.t + f.wob, Math.min(1, f.speed / 6), 0, dt);
  }

  collide() {
    const F = this.fighters;
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      const a = F[i], b = F[j];
      if (!a.alive || !b.alive || a.falling || b.falling) continue;
      const ra = 0.55 * (a.big ? 1.45 : 1), rb = 0.55 * (b.big ? 1.45 : 1);
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= ra + rb || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, ov = (ra + rb - d) / 2;
      a.x -= nx * ov; a.z -= nz * ov; b.x += nx * ov; b.z += nz * ov;
      const vrel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (vrel <= 0) continue;
      const ma = a.big ? 2.6 : 1, mb = b.big ? 2.6 : 1;
      const j0 = Math.max(3, (1.9 * vrel) / (1 / ma + 1 / mb));
      const ka = b.dashT > 0 ? 1.7 : 1.15, kb = a.dashT > 0 ? 1.7 : 1.15;
      a.vx -= nx * j0 / ma * ka; a.vz -= nz * j0 / ma * ka;
      b.vx += nx * j0 / mb * kb; b.vz += nz * j0 / mb * kb;
      a.dashT = 0; b.dashT = 0; a.kbT = b.kbT = 0.25; // knockback may exceed the speed cap briefly
      if (a.human || b.human) Audio.sfx('boing'); else Audio.sfx('bump');
    }
  }

  eliminate(f) {
    f.alive = false; f.mesh.visible = false;
    const left = this.fighters.filter(o => o.alive);
    f.place = left.length + 1;
    this.aliveEl.textContent = `Puffs left: ${left.length}`;
    if (this.over) return;
    if (this.mp) { this.mpElim(f); return; }
    if (f.human) {
      this.over = true; Audio.sfx('lose'); this.banner('Bonk! You fell!');
      setTimeout(() => this.game.finish({ win: false, place: f.place, title: `${UI.ordinal(f.place)} Place`, sub: 'Dash (Ⓐ) into rivals near the edge, and keep off the flashing tiles!' }), 1500);
      return;
    }
    this.banner(`${f.def.name} is out!`);
    if (left.length === 1 && left[0].human) {
      this.over = true; Audio.sfx('win');
      setTimeout(() => { this.banner('Last Puff Standing!'); }, 300);
      setTimeout(() => this.game.finish({ win: true, place: 1, stat: { key: 'arena', value: Math.floor(this.t), label: 'survival', text: `${Math.floor(this.t)}s` }, title: 'You Win!', sub: `Last puff standing after ${Math.floor(this.t)}s!` }), 1700);
    }
  }


  // ---------------------------------------------------------------- online (host runs the sim, guest mirrors it)
  nameFor(f, forGuest) {
    const i = this.fighters.indexOf(f);
    if (i < 2) return i === (forGuest ? 1 : 0) ? 'You' : (this.game.oppName || 'Friend');
    return f.def.name;
  }

  mpElim(f) {
    const F = this.fighters, hum = F.filter(o => o.human || o.remote), hAlive = hum.filter(o => o.alive);
    const cpuAlive = F.filter(o => !o.human && !o.remote && o.alive);
    const txt = g => `${this.nameFor(f, g)} ${f.human || f.remote ? 'fell!' : 'is out!'}`;
    this.banner(txt(false)); this.game.net.send({ t: 'bn', text: txt(true) });
    const coop = this.mp.mode === 'coop';
    if (coop) {
      if (!hAlive.length) this.mpEnd({ team: false });
      else if (!cpuAlive.length) this.mpEnd({ team: true });
    } else if (f.human || f.remote) {
      if (hAlive.length === 1) this.mpEnd({ winner: hAlive[0] });
      else if (!hAlive.length) this.mpEnd({ tie: true });
    }
  }

  mpEnd(o) {
    this.over = true;
    const coop = this.mp.mode === 'coop', secs = Math.floor(this.t);
    const mk = guest => {
      if (coop) return { win: o.team, tie: false, title: o.team ? 'Team Bump!' : 'Bonk!', sub: o.team ? `You cleared the arena together in ${secs}s!` : 'Both of you fell. Stick together and dash the rivals off!' };
      if (o.tie) return { win: false, tie: true, title: 'Double bonk!', sub: 'You both fell at the same time.' };
      const iWon = o.winner === this.fighters[guest ? 1 : 0];
      return { win: iWon, tie: false, title: iWon ? 'You Win!' : 'Bonk!', sub: iWon ? `Your friend fell after ${secs}s. Last human standing!` : 'You fell first. Dash (Ⓐ) at the edge and avoid flashing tiles!' };
    };
    const g = mk(true), h = mk(false);
    this.game.net.send({ t: 'end', r: g });
    this.finishWith(h);
  }

  finishWith(r) {
    this.over = true; Audio.sfx(r.win || r.tie ? 'win' : 'lose');
    setTimeout(() => this.game.finish({ ...r, stat: r.win ? { key: 'arena', value: Math.floor(this.t), label: 'survival', text: `${Math.floor(this.t)}s` } : null }), 1400);
  }

  onNet(m) {
    if (!this.mp) return;
    if (this.host) {
      if (m.t === 'in') { this.rin.x = m.x; this.rin.z = m.z; this.rin.d = this.rin.d || !!m.d; this.rin.age = 0; }
    } else if (m.t === 'st') this.snap = m;
    else if (m.t === 'bn') this.banner(m.text);
    else if (m.t === 'end' && !this.over) this.finishWith(m.r);
  }

  hostSend(dt) {
    this.sendT -= dt; if (this.sendT > 0) return; this.sendT = 0.05;
    const r2 = v => Math.round(v * 100) / 100;
    let tl = ''; for (const t of this.tiles.values()) tl += t.state === 'solid' ? 's' : t.state === 'shake' ? 'k' : t.state === 'fall' ? 'f' : 'g';
    this.game.net.send({
      t: 'st', tl, b: this.berry ? [r2(this.berry.x), r2(this.berry.z)] : 0, run: this.running ? 1 : 0, tm: r2(this.t),
      f: this.fighters.map(f => [r2(f.x), r2(f.z), r2(f.y), r2(f.vx), r2(f.vz), f.alive ? 1 : 0, f.falling ? 1 : 0, f.dashT > 0 ? 1 : 0, f.big > 0 ? 1 : 0]),
    });
  }

  guestUpdate(dt) {
    // send my controls
    this.dashLatch = this.dashLatch || Input.pressed.a;
    this.inT -= dt;
    if (this.inT <= 0 && this.running && !this.over) {
      this.inT = 0.033;
      this.game.net.send({ t: 'in', x: +Input.move.x.toFixed(2), z: +(-Input.move.y).toFixed(2), d: this.dashLatch ? 1 : 0 });
      this.dashLatch = false;
    }
    const sn = this.snap;
    if (sn) {
      const k = 1 - Math.exp(-16 * dt);
      sn.f.forEach((a, i) => {
        const f = this.fighters[i];
        const wasFalling = f.falling;
        f.x += (a[0] - f.x) * k; f.z += (a[1] - f.z) * k; f.y = a[2]; f.vx = a[3]; f.vz = a[4];
        f.alive = !!a[5]; f.falling = !!a[6]; f.dashT = a[7] ? 0.2 : 0; f.big = a[8] ? 1 : 0;
        if (!f.alive) f.mesh.visible = false;
        if (f.falling && !wasFalling && i === 1) Audio.sfx('fall');
      });
      this.aliveEl.textContent = `Puffs left: ${sn.f.filter(a => a[5]).length}`;
      const s = Math.floor(sn.tm); this.timeEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      let i = 0;
      for (const t of this.tiles.values()) {
        const c = sn.tl[i++];
        if (c === 'k' && t.state === 'solid') { t.state = 'shake'; t.t = 1.1; }
        else if (c === 'f' && (t.state === 'solid' || t.state === 'shake')) { t.state = 'fall'; t.vy = 0; t.spin = (this.rnd() - 0.5) * 4; t.mesh.material = toon(t.col); Audio.sfx('crack'); }
        else if (c === 'g' && t.state !== 'gone') { t.state = 'gone'; t.mesh.visible = false; }
      }
      if (sn.b && !this.berry) this.makeBerry(sn.b[0], sn.b[1]);
      else if (!sn.b && this.berry) { this.scene.remove(this.berry.mesh); this.berry = null; }
      if (this.berry) { this.berry.mesh.rotation.y += dt * 2; this.berry.mesh.position.y = 0.6 + Math.sin(this.t * 4) * 0.12; }
    }
    this.updateTiles(dt);
    for (const f of this.fighters) if (f.alive || f.falling) this.visual(f, dt);
    for (const b of this.balloons) b.position.y += Math.sin(this.t + b.position.x) * dt * 0.3;
  }

  banner(text) {
    const b = document.createElement('div'); b.className = 'mg-banner'; b.textContent = text; b.style.fontSize = '40px';
    this.game.layer.appendChild(b); setTimeout(() => b.remove(), 1200);
  }

  resize(w, h) {
    const cam = this.camera;
    cam.aspect = w / h;
    const vfov = 45, fit = R + 1.2;
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(vfov / 2)) * cam.aspect);
    const dist = Math.max(fit / Math.tan(hfov / 2), fit / Math.tan(THREE.MathUtils.degToRad(vfov / 2)) * 0.9);
    const el = THREE.MathUtils.degToRad(58);
    cam.fov = vfov;
    cam.position.set(0, Math.sin(el) * dist, Math.cos(el) * dist);
    cam.lookAt(0, -0.5, 0.6);
    cam.updateProjectionMatrix();
  }

  render(renderer) { renderer.render(this.scene, this.camera); }
  dispose() { this.game.layer.innerHTML = ''; }
}

// SPRINKLE SPEEDWAY — 3-lap kart race on a candy track with gift-box power-ups.
import * as THREE from 'three';
import { PAL, toon, GEO, mesh, setupLights, makePuffling, makeLollipop, makeCloud, checkerTex, wrapAngle, lerpAngle, seededRandom } from '../engine/toon.js';
import { Input } from '../engine/input.js';
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { Save } from '../engine/save.js';
import { lookOpts } from '../engine/shop.js';

const CTRL = [[0, 0], [40, -5], [70, -25], [75, -60], [50, -80], [15, -70], [0, -45], [-20, -35], [-50, -50], [-75, -30], [-70, 5], [-45, 25], [-15, 20]];
const N = 600, HW = 7, CURB = 1.3, LAPS = 3;
const ITEMS = { boost: '🍬', jelly: '🍮', star: '⭐' };
const BOX_IDX = [90, 230, 370, 500], BOX_LAT = [-4.5, -1.5, 1.5, 4.5];
const PAD_IDX = [40, 300, 450];
const RACERS = [
  { name: 'You', kart: PAL.pink, head: PAL.cream, body: PAL.pink, human: true },
  { name: 'Zoomi', kart: PAL.red, head: PAL.peach, body: PAL.red, hat: 'goggles', skill: 1.0 },
  { name: 'Mochi', kart: PAL.mint, head: PAL.white, body: PAL.mint, ears: 'bunny', skill: 0.965 },
  { name: 'Taffy', kart: PAL.butter, head: PAL.lav, body: PAL.butter, hat: 'cap', hatColor: PAL.grape, skill: 0.935 },
];
const GRID_ORDER = [1, 2, 0, 3]; // player starts 3rd

export class Speedway {
  constructor(game) { this.game = game; this.uses3D = true; this.paused = false; }

  start() {
    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(0xbfe9ff);
    S.fog = new THREE.Fog(0xbfe9ff, 90, 220);
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500);
    setupLights(S);
    this.rnd = seededRandom(42);
    this.mp = this.game.mp || null; this.netT = 0;
    this.t = 0; this.raceT = 0; this.running = false; this.done = false;
    this.buildTrack();
    this.buildRacers();
    this.hazards = []; this.projs = [];
    this.buildHUD();
    this.resize(innerWidth, innerHeight);
    this.updateCamera(1);
    Input.setMode('stick', { a: 'Item', b: null });
    Audio.music('race');
    UI.countdown().then(() => { this.running = true; });
  }

  // ---------------------------------------------------------------- track
  buildTrack() {
    const S = this.scene, rnd = this.rnd;
    const curve = new THREE.CatmullRomCurve3(CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    const pts = curve.getSpacedPoints(N);
    this.P = pts.slice(0, N);
    this.T = []; this.Sd = [];
    for (let i = 0; i < N; i++) {
      const a = this.P[(i + N - 1) % N], b = this.P[(i + 1) % N];
      const t = new THREE.Vector3().subVectors(b, a).normalize();
      this.T.push(t); this.Sd.push(new THREE.Vector3(-t.z, 0, t.x)); // "right" side
    }
    this.segLen = curve.getLength() / N;

    const ground = new THREE.Mesh(new THREE.CircleGeometry(260, 48), toon(0xa8eec0));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.05, -30); S.add(ground);

    const road = this.ribbon(-HW, HW, i => (Math.floor(i / 8) % 2 ? 0xf6ecff : 0xeee0ff), 0.02);
    S.add(road);
    S.add(this.ribbon(-HW - CURB, -HW, i => (Math.floor(i / 3) % 2 ? PAL.hot : PAL.white), 0.04));
    S.add(this.ribbon(HW, HW + CURB, i => (Math.floor(i / 3) % 2 ? PAL.hot : PAL.white), 0.04));

    // sprinkles on the road
    const spr = new THREE.InstancedMesh(GEO.box, toon(0xffffff), 420);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    const scols = [PAL.hot, PAL.sky, PAL.butter, PAL.mint, PAL.lav, PAL.peach];
    for (let k = 0; k < 420; k++) {
      const i = Math.floor(rnd() * N), lat = (rnd() * 2 - 1) * (HW - 0.5);
      const p = this.P[i].clone().addScaledVector(this.Sd[i], lat);
      q.setFromEuler(e.set(0, rnd() * Math.PI, 0));
      m.compose(new THREE.Vector3(p.x, 0.05, p.z), q, new THREE.Vector3(0.55, 0.06, 0.16));
      spr.setMatrixAt(k, m); spr.setColorAt(k, c.setHex(scols[k % scols.length]));
    }
    S.add(spr);

    // gumdrop rail
    const rails = []; for (let i = 0; i < N; i += 5) for (const s of [-1, 1]) rails.push([i, s]);
    const rail = new THREE.InstancedMesh(GEO.sphLo, toon(0xffffff), rails.length);
    rails.forEach(([i, s], k) => {
      const p = this.P[i].clone().addScaledVector(this.Sd[i], s * (HW + CURB + 0.45));
      m.compose(new THREE.Vector3(p.x, 0.3, p.z), q.identity(), new THREE.Vector3(0.45, 0.5, 0.45));
      rail.setMatrixAt(k, m); rail.setColorAt(k, c.setHex(scols[(i / 5 + (s > 0 ? 3 : 0)) % scols.length]));
    });
    S.add(rail);

    // start line + arch
    const T0 = this.T[0], yaw0 = Math.atan2(T0.x, T0.z);
    const lineGeo = new THREE.PlaneGeometry(HW * 2, 2.2); lineGeo.rotateX(-Math.PI / 2);
    const tex = checkerTex('#ffffff', '#3a2540', 8); tex.repeat.set(3, 1);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ map: tex }));
    line.position.copy(this.P[0]).setY(0.06); line.rotation.y = yaw0; S.add(line);
    const arch = new THREE.Group(); arch.position.copy(this.P[0]); arch.rotation.y = yaw0; S.add(arch);
    for (const s of [-1, 1]) { const p = mesh(GEO.cyl, toon(PAL.lav), 0.4, 6, 0.4); p.position.set(s * (HW + 1.6), 3, 0); arch.add(p); }
    const btex = checkerTex('#ffffff', '#ff5fa2', 8); btex.repeat.set(6, 1);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 3.6, 1.3, 0.4), new THREE.MeshBasicMaterial({ map: btex }));
    banner.position.y = 6; arch.add(banner);

    // boost pads
    const chev = (() => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d');
      g.fillStyle = '#ffcf3f'; g.fillRect(0, 0, 64, 128);
      g.fillStyle = '#ff8a3d';
      for (let k = 0; k < 3; k++) { const y = 10 + k * 40; g.beginPath(); g.moveTo(8, y + 28); g.lineTo(32, y + 4); g.lineTo(56, y + 28); g.lineTo(56, y + 40); g.lineTo(32, y + 16); g.lineTo(8, y + 40); g.fill(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    for (const i of PAD_IDX) {
      const g = new THREE.PlaneGeometry(5, 7); g.rotateX(-Math.PI / 2);
      const pad = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: chev }));
      pad.position.copy(this.P[i]).setY(0.07); pad.rotation.y = Math.atan2(this.T[i].x, this.T[i].z) + Math.PI; S.add(pad);
    }

    // item boxes
    const boxTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, '#ffb3dd'); gr.addColorStop(1, '#b9a2ff');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(27, 0, 10, 64); g.fillRect(0, 27, 64, 10);
      g.font = '700 34px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = '#ff5fa2'; g.lineWidth = 5;
      g.strokeText('?', 32, 34); g.fillText('?', 32, 34);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const boxMat = new THREE.MeshToonMaterial({ map: boxTex, gradientMap: toon(0).gradientMap, transparent: true });
    this.boxes = [];
    for (const i of BOX_IDX) for (const lat of BOX_LAT) {
      const b = new THREE.Mesh(GEO.box, boxMat); b.scale.setScalar(1.25);
      const p = this.P[i].clone().addScaledVector(this.Sd[i], lat); b.position.set(p.x, 1, p.z); S.add(b);
      this.boxes.push({ mesh: b, x: p.x, z: p.z, active: true, t: 0 });
    }

    // scenery
    const cols = [PAL.pink, PAL.lav, PAL.butter, PAL.sky, PAL.peach, PAL.mint];
    for (let i = 0; i < N; i += 9) for (const s of [-1, 1]) {
      const off = s * (HW + CURB + 4 + rnd() * 9);
      const p = this.P[i].clone().addScaledVector(this.Sd[i], off);
      let ok = true;
      for (let j = 0; j < N; j += 3) if (p.distanceToSquared(this.P[j]) < (HW + CURB + 2.5) ** 2) { ok = false; break; }
      if (!ok || rnd() < 0.35) continue;
      const tr = makeLollipop(cols[Math.floor(rnd() * cols.length)], 2 + rnd() * 2); tr.position.copy(p); tr.scale.setScalar(1.4); tr.rotation.y = rnd() * 6; S.add(tr);
    }
    for (let i = 0; i < 12; i++) {
      const cl = makeCloud(2 + rnd() * 3); const a = rnd() * Math.PI * 2;
      cl.position.set(Math.cos(a) * (140 + rnd() * 40), 18 + rnd() * 20, -30 + Math.sin(a) * (140 + rnd() * 40)); S.add(cl);
    }
    // grandstand
    const gs = new THREE.Group(); const gp = this.P[0].clone().addScaledVector(this.Sd[0], -(HW + 9)); gs.position.copy(gp); gs.rotation.y = yaw0; S.add(gs);
    for (let k = 0; k < 3; k++) { const st = mesh(GEO.box, toon([PAL.hot, PAL.lav, PAL.sky][k]), 3, 1, 14); st.position.set(-k * 2.2, 0.5 + k, 0); gs.add(st); }
  }

  ribbon(o0, o1, colorFn, y) {
    const pos = [], col = [], c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const a0 = this.P[i].clone().addScaledVector(this.Sd[i], o0), a1 = this.P[i].clone().addScaledVector(this.Sd[i], o1);
      const b0 = this.P[j].clone().addScaledVector(this.Sd[j], o0), b1 = this.P[j].clone().addScaledVector(this.Sd[j], o1);
      for (const v of [a0, a1, b0, a1, b1, b0]) pos.push(v.x, y, v.z);
      c.setHex(colorFn(i)); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0).gradientMap, side: THREE.DoubleSide }));
  }

  makeKart(def) {
    const g = new THREE.Group();
    const o = def.look ? lookOpts(def.look) : def.human ? lookOpts(Save.data.look) : { color: def.head, accent: def.body, hat: def.hat || null, hatColor: def.hatColor || PAL.hot, ears: def.ears || 'round' };
    const kc = def.look || def.human ? o.accent : def.kart;
    const body = mesh(GEO.box, toon(kc), 1.4, 0.45, 2.0); body.position.y = 0.45; g.add(body);
    const nose = mesh(GEO.sph, toon(kc), 0.7, 0.32, 0.55); nose.position.set(0, 0.5, 1.0); g.add(nose);
    const bumper = mesh(GEO.sphLo, toon(PAL.white), 0.75, 0.18, 0.3); bumper.position.set(0, 0.32, 1.25); g.add(bumper);
    const seat = mesh(GEO.box, toon(PAL.white), 0.95, 0.55, 0.25); seat.position.set(0, 0.9, -0.75); g.add(seat);
    const wheels = [];
    for (const [x, z] of [[-0.75, 0.7], [0.75, 0.7], [-0.75, -0.7], [0.75, -0.7]]) {
      const w = mesh(GEO.cyl, toon(PAL.ink), 0.33, 0.28, 0.33); w.rotation.z = Math.PI / 2; w.position.set(x, 0.33, z); g.add(w); wheels.push(w);
    }
    const driver = makePuffling(o);
    driver.scale.setScalar(0.72); driver.position.set(0, 0.42, -0.25); driver.userData.shadow.visible = false; g.add(driver);
    const shadow = mesh(GEO.circle, new THREE.MeshBasicMaterial({ color: 0x5a2a5e, transparent: true, opacity: 0.2, depthWrite: false }), 1.2, 1.5, 1);
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; g.add(shadow);
    g.userData = { wheels, driver };
    return g;
  }

  buildRacers() {
    const order = this.mp ? GRID_ORDER.filter(ri => ri !== 3) : GRID_ORDER;   // online: your friend takes Taffy's spot as a ghost
    this.racers = order.map((ri, slot) => {
      const def = RACERS[ri];
      const row = Math.floor(slot / 2), col = slot % 2;
      const idx = N - 8 - row * 7;
      const lat = col ? 2.8 : -2.8;
      const p = this.P[idx].clone().addScaledVector(this.Sd[idx], lat);
      const m = this.makeKart(def); this.scene.add(m);
      const T = this.T[idx];
      return {
        def, mesh: m, human: !!def.human, skill: (def.skill || 1) * (this.game.frost && !def.human ? 1.04 : 1), rubber: 1, sx: 0,
        pos: p, heading: Math.atan2(T.x, T.z), speed: 0, idx, lap: 0, half: true,
        item: null, rolling: 0, itemT: 0, boostT: 0, spinT: 0, spinVis: 0,
        finished: false, finishT: 0, place: slot + 1, laneT: this.rnd() * 10, lanePhase: this.rnd() * 6, lat,
      };
    });
    this.player = this.racers.find(r => r.human);
    if (this.mp) {
      const idx = N - 15, p = this.P[idx].clone().addScaledVector(this.Sd[idx], 2.8), T = this.T[idx];
      this.ghost = this.makeKart({ look: this.game.oppLook || { hat: 'none', color: 'sky' } });
      this.ghost.position.copy(p); this.ghost.rotation.y = Math.atan2(T.x, T.z); this.scene.add(this.ghost);
      this.gk = { x: p.x, z: p.z, h: Math.atan2(T.x, T.z) };
    }
  }

  onNet(m) {
    if (m.t === 'k' && this.gk) { this.gk.x = m.x; this.gk.z = m.z; this.gk.h = m.h; }
  }

  buildHUD() {
    const L = this.game.layer;
    L.innerHTML = `
      <div class="mg-top"><div class="mg-place">3rd</div><div class="mg-pill" data-k="lap">Lap 1/${LAPS}</div></div>
      <div class="item-slot"></div>
      <canvas class="minimap" width="220" height="220"></canvas>
      <button class="round mg-pause">⏸</button>`;
    this.placeEl = L.querySelector('.mg-place'); this.lapEl = L.querySelector('[data-k=lap]');
    this.slotEl = L.querySelector('.item-slot');
    this.mm = L.querySelector('.minimap').getContext('2d');
    L.querySelector('.mg-pause').onclick = () => this.game.pause();
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const p of this.P) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
    const sc = 190 / Math.max(maxX - minX, maxZ - minZ);
    this.mmMap = p => [15 + (p.x - minX) * sc + (190 - (maxX - minX) * sc) / 2, 15 + (p.z - minZ) * sc + (190 - (maxZ - minZ) * sc) / 2];
  }

  // ---------------------------------------------------------------- update
  progress(r) { return r.lap * N + r.idx; }

  update(dt) {
    if (this.paused) return;
    this.t += dt;
    if (this.running) this.raceT += dt;

    // placements
    const order = this.racers.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishT - b.finishT;
      if (a.finished) return -1; if (b.finished) return 1;
      return this.progress(b) - this.progress(a);
    });
    order.forEach((r, i) => r.place = i + 1);
    const pp = this.progress(this.player);
    for (const r of this.racers) if (!r.human) {
      const gap = pp - this.progress(r);
      r.rubber = gap > 35 ? 1.07 : gap < -60 ? 0.93 : 1;
    }

    for (const r of this.racers) this.updateRacer(r, dt, order);
    this.collideKarts();
    this.updateItems(dt, order);
    if (this.mp) {
      const P0 = this.player;
      this.netT -= dt;
      if (this.netT <= 0) { this.netT = 0.066; this.game.net.send({ t: 'k', x: +P0.pos.x.toFixed(2), z: +P0.pos.z.toFixed(2), h: +P0.heading.toFixed(3) }); }
      const g = this.ghost, k = 1 - Math.exp(-14 * dt);
      g.position.x += (this.gk.x - g.position.x) * k; g.position.z += (this.gk.z - g.position.z) * k;
      const dh = Math.atan2(Math.sin(this.gk.h - g.rotation.y), Math.cos(this.gk.h - g.rotation.y)); g.rotation.y += dh * k;
      g.userData.driver.userData.animate(this.t, 0, 0, dt);
    }

    // HUD
    const P = this.player;
    this.placeEl.textContent = UI.ordinal(P.place);
    this.lapEl.textContent = `Lap ${Math.min(LAPS, Math.max(1, P.lap))}/${LAPS}`;
    let icon = '';
    if (P.rolling > 0) { icon = Object.values(ITEMS)[Math.floor(this.t * 14) % 3]; this.slotEl.classList.add('roll'); }
    else { icon = P.item ? ITEMS[P.item] : ''; this.slotEl.classList.remove('roll'); }
    if (this.slotEl.textContent !== icon) this.slotEl.textContent = icon;
    Input.setLabels(P.item && P.rolling <= 0 ? ITEMS[P.item] : 'Item');
    this.drawMinimap();
    this.updateCamera(dt);
  }

  humanCtrl() { return { x: Input.move.x, use: Input.pressed.a }; }

  cpuCtrl(r, dt) {
    const look = Math.floor(9 + r.speed * 0.35);
    const i = (r.idx + look) % N;
    r.laneT += dt;
    let lane = Math.sin(r.laneT * 0.35 + r.lanePhase) * HW * 0.45;
    const tp = this.P[i].clone().addScaledVector(this.Sd[i], lane);
    for (const h of this.hazards) if (h.mesh.position.distanceToSquared(tp) < 9) { lane += lane > 0 ? -3.5 : 3.5; tp.copy(this.P[i]).addScaledVector(this.Sd[i], lane); }
    const desired = Math.atan2(tp.x - r.pos.x, tp.z - r.pos.z);
    const diff = wrapAngle(desired - r.heading);
    return { x: Math.max(-1, Math.min(1, -diff * 3)), use: false };
  }

  updateRacer(r, dt, order) {
    const auto = !r.human || r.finished;
    const ctrl = !this.running ? { x: 0, use: false } : auto ? this.cpuCtrl(r, dt) : this.humanCtrl();
    if (this.running) {
      let target = r.human ? 27.5 : 26.5 * r.skill * r.rubber;
      if (r.finished) target = 18;
      if (r.boostT > 0) { r.boostT -= dt; target = 40; }
      if (Math.abs(r.lat) > HW) target *= 0.82;
      if (r.spinT > 0) {
        r.spinT -= dt; r.speed *= Math.exp(-3 * dt); r.spinVis += dt * 15;
        if (r.spinT <= 0) r.spinVis = 0;
      } else {
        r.speed += (target - r.speed) * (r.boostT > 0 ? 3 : 1.15) * dt;
        let sx = ctrl.x;
        if (this.game.frost && r.human) { r.sx += (ctrl.x - r.sx) * (1 - Math.exp(-4.2 * dt)); sx = r.sx; }   // icy: steering lags and slides
        r.heading -= sx * 2.6 * dt * Math.min(1, r.speed / 12);
      }
      r.pos.x += Math.sin(r.heading) * r.speed * dt;
      r.pos.z += Math.cos(r.heading) * r.speed * dt;
    }

    // track tracking
    let best = r.idx, bd = Infinity;
    for (let k = -8; k <= 24; k++) {
      const i = (r.idx + k + N) % N;
      const d = r.pos.distanceToSquared(this.P[i]);
      if (d < bd) { bd = d; best = i; }
    }
    const prev = r.idx; r.idx = best;
    if (best > N * 0.4 && best < N * 0.6) r.half = true;
    if (prev > N * 0.8 && best < N * 0.2 && r.half) {
      r.half = false; r.lap++;
      if (r.lap > LAPS && !r.finished) this.finishRacer(r);
      else if (r.human && r.lap > 1) { Audio.sfx('lap'); this.banner(r.lap === LAPS ? 'Final Lap!' : `Lap ${r.lap}`); }
    }
    const Pi = this.P[best], Si = this.Sd[best];
    r.lat = (r.pos.x - Pi.x) * Si.x + (r.pos.z - Pi.z) * Si.z;
    const lim = HW + CURB;
    if (Math.abs(r.lat) > lim) {
      const s = Math.sign(r.lat);
      r.pos.x -= Si.x * (r.lat - s * lim); r.pos.z -= Si.z * (r.lat - s * lim); r.lat = s * lim;
      r.speed *= Math.exp(-3 * dt);
      const ty = Math.atan2(this.T[best].x, this.T[best].z);
      r.heading = lerpAngle(r.heading, ty, 1 - Math.exp(-6 * dt));
    }

    // boost pads
    for (const pi of PAD_IDX) {
      const d = (best - pi + N) % N;
      if ((d < 4 || d > N - 4) && Math.abs(r.lat) < 2.7 && r.boostT < 0.9) {
        r.boostT = 1.0; if (r.human) Audio.sfx('boost');
      }
    }

    // items
    if (r.rolling > 0) r.rolling -= dt;
    if (r.item && r.rolling <= 0 && this.running && !r.finished) {
      if (r.human) { if (ctrl.use) this.useItem(r, order); }
      else {
        r.itemT -= dt;
        if (r.itemT <= 0) {
          const someoneBehind = this.racers.some(o => o !== r && ((r.idx - o.idx + N) % N) < 25 && ((r.idx - o.idx + N) % N) > 2);
          if (r.item !== 'jelly' || someoneBehind || r.itemT < -3) this.useItem(r, order);
        }
      }
    }

    // visuals
    const m = r.mesh;
    m.position.set(r.pos.x, r.boostT > 0 ? Math.abs(Math.sin(this.t * 30)) * 0.05 : 0, r.pos.z);
    m.rotation.y = r.heading + r.spinVis;
    m.rotation.z = -ctrl.x * 0.06 * Math.min(1, r.speed / 20);
    for (const w of m.userData.wheels) w.rotation.x += r.speed * dt * 3;
    m.userData.driver.userData.animate(this.t, 0, 0, dt);
  }

  finishRacer(r) {
    r.finished = true; r.finishT = this.raceT;
    if (!r.human) return;
    const place = this.racers.filter(o => o.finished).length;
    r.place = place;
    const win = place === 1;
    Audio.sfx(win ? 'win' : 'lap');
    this.banner(`FINISH! ${UI.ordinal(place)}`);
    if (this.done) return; this.done = true;
    const time = this.raceT.toFixed(1);
    if (this.mp) { const ft = +this.raceT.toFixed(2); setTimeout(() => this.mpEnd(place, ft), 1500); return; }
    setTimeout(() => this.game.finish({
      win, place, stat: win ? { key: 'racer', value: +this.raceT.toFixed(1), lower: true, label: 'time', text: `${time}s` } : null,
      title: win ? 'You Win!' : `${UI.ordinal(place)} Place`,
      sub: win ? `First across the line in ${time}s!` : 'Finish 1st to earn the star. Grab gift boxes and hit the boost pads!',
    }), 2200);
  }

  async mpEnd(place, time) {
    UI.toast('Waiting for your friend to finish…', 4000);
    const opp = await this.game.mpExchange({ place, time }, 150000);
    let win, tie = false, title, sub;
    if (this.mp.mode === 'coop') {
      win = !!opp && place + opp.place <= 4;
      title = win ? 'Team Victory!' : 'Not quite!';
      sub = opp ? `You placed ${UI.ordinal(place)}, your friend ${UI.ordinal(opp.place)}. Together you need 4 or less.` : 'Your friend disconnected.';
    } else if (!opp) { win = true; title = 'You win!'; sub = 'Your friend disconnected.'; }
    else { win = time < opp.time; tie = time === opp.time; title = tie ? 'Photo finish!' : win ? 'You win the race!' : (this.game.oppName || 'Friend') + ' wins!'; sub = `You ${time}s · Friend ${opp.time}s`; }
    Audio.sfx(win || tie ? 'win' : 'lose');
    this.game.finish({ win: win && !tie, tie, title, sub, stat: { key: 'racer', value: time, lower: true, label: 'time', text: `${time}s` } });
  }

  banner(text) {
    const b = document.createElement('div'); b.className = 'mg-banner'; b.textContent = text;
    this.game.layer.appendChild(b); setTimeout(() => b.remove(), 1300);
  }

  collideKarts() {
    const R = this.racers;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i], b = R[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 1.9) {
        const push = (1.9 - d) / 2, nx = dx / d, nz = dz / d;
        a.pos.x -= nx * push; a.pos.z -= nz * push; b.pos.x += nx * push; b.pos.z += nz * push;
        if ((a.human || b.human) && push > 0.15) Audio.sfx('bump');
      }
    }
  }

  rollItem(place) {
    const r = Math.random();
    if (place === 1) return r < 0.45 ? 'jelly' : r < 0.85 ? 'boost' : 'star';
    if (place === 4) return r < 0.5 ? 'boost' : r < 0.85 ? 'star' : 'jelly';
    return r < 0.4 ? 'boost' : r < 0.7 ? 'star' : 'jelly';
  }

  useItem(r, order) {
    const it = r.item; r.item = null;
    const f = new THREE.Vector3(Math.sin(r.heading), 0, Math.cos(r.heading));
    if (it === 'boost') { r.boostT = 1.6; if (r.human) Audio.sfx('boost'); }
    else if (it === 'jelly') {
      const m = new THREE.Group();
      const blob = mesh(GEO.sph, toon(PAL.hot, { transparent: true, opacity: 0.85 }), 0.9, 0.55, 0.9); blob.position.y = 0.3; m.add(blob);
      const top = mesh(GEO.sphLo, toon(PAL.red), 0.25); top.position.y = 0.85; m.add(top);
      m.position.copy(r.pos).addScaledVector(f, -2.6); this.scene.add(m);
      this.hazards.push({ mesh: m, life: 20, owner: r, safe: 0.4 });
      if (r.human) Audio.sfx('throw');
    } else if (it === 'star') {
      const target = order[r.place - 2] || null; // racer just ahead
      const m = new THREE.Group();
      const s = mesh(GEO.sph, toon(PAL.gold, { emissive: 0x806000 }), 0.6); m.add(s);
      m.position.copy(r.pos).setY(1); this.scene.add(m);
      this.projs.push({ mesh: m, idx: r.idx, lat: r.lat, owner: r, target, life: 6 });
      if (r.human) Audio.sfx('throw');
    }
  }

  hit(r, dur) {
    if (r.spinT > 0) return;
    r.spinT = dur; r.boostT = 0;
    if (r.human) Audio.sfx('spin');
  }

  updateItems(dt, order) {
    // boxes
    for (const b of this.boxes) {
      if (!b.active) { b.t -= dt; if (b.t <= 0) { b.active = true; b.mesh.visible = true; } continue; }
      b.mesh.rotation.y += dt * 1.5; b.mesh.rotation.x += dt * 0.7;
      b.mesh.position.y = 1 + Math.sin(this.t * 3 + b.x) * 0.2;
      for (const r of this.racers) {
        if ((r.pos.x - b.x) ** 2 + (r.pos.z - b.z) ** 2 < 2.6) {
          b.active = false; b.t = 3; b.mesh.visible = false;
          if (!r.item && r.rolling <= 0) {
            r.item = this.rollItem(r.place); r.rolling = r.human ? 0.9 : 0;
            r.itemT = 0.8 + Math.random() * 2.5;
            if (r.human) Audio.sfx('item');
          }
          break;
        }
      }
    }
    // jelly hazards
    for (const h of this.hazards) {
      h.life -= dt; h.safe -= dt;
      h.mesh.scale.y = 1 + Math.sin(this.t * 8) * 0.08;
      for (const r of this.racers) {
        if (h.safe > 0 && r === h.owner) continue;
        if (r.pos.distanceToSquared(h.mesh.position) < 2.4) { this.hit(r, 1.0); h.life = 0; break; }
      }
      if (h.life <= 0) this.scene.remove(h.mesh);
    }
    this.hazards = this.hazards.filter(h => h.life > 0);
    // star puffs (homing along the track)
    for (const p of this.projs) {
      p.life -= dt;
      p.idx = (p.idx + Math.max(1, Math.round(62 * dt / this.segLen))) % N;
      const tgt = p.target;
      if (tgt && !tgt.finished) {
        p.lat += (tgt.lat - p.lat) * Math.min(1, dt * 4);
        const ahead = (tgt.idx - p.idx + N) % N;
        if (ahead < 3 || ahead > N - 3) { this.hit(tgt, 1.2); p.life = 0; }
      } else {
        for (const r of this.racers) if (r !== p.owner && r.pos.distanceToSquared(p.mesh.position) < 3) { this.hit(r, 1.2); p.life = 0; break; }
      }
      const pos = this.P[p.idx].clone().addScaledVector(this.Sd[p.idx], p.lat);
      p.mesh.position.set(pos.x, 1 + Math.sin(this.t * 12) * 0.2, pos.z);
      p.mesh.rotation.y += dt * 10;
      if (p.life <= 0) this.scene.remove(p.mesh);
    }
    this.projs = this.projs.filter(p => p.life > 0);
  }

  drawMinimap() {
    const g = this.mm;
    g.clearRect(0, 0, 220, 220);
    g.strokeStyle = '#b07ad6'; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i <= N; i += 6) { const [x, y] = this.mmMap(this.P[i % N]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.stroke();
    for (const r of this.racers) {
      if (r.human) continue;
      const [x, y] = this.mmMap(r.pos); g.fillStyle = '#' + r.def.kart.toString(16).padStart(6, '0');
      g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill();
    }
    const [x, y] = this.mmMap(this.player.pos);
    g.fillStyle = '#ff5fa2'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.stroke();
  }

  updateCamera(dt) {
    const r = this.player;
    const f = new THREE.Vector3(Math.sin(r.heading), 0, Math.cos(r.heading));
    const portrait = this.camera.aspect < 1;
    const back = portrait ? 8.5 : 7.5, up = portrait ? 4.2 : 3.4;
    const desired = r.pos.clone().addScaledVector(f, -back).setY(up);
    const k = 1 - Math.exp(-6 * dt);
    this.camera.position.lerp(desired, Math.min(1, k));
    const look = r.pos.clone().addScaledVector(f, 5).setY(1);
    this.camera.lookAt(look);
    const base = portrait ? 72 : 62;
    const fov = base + (r.boostT > 0 ? 8 : 0);
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4);
    this.camera.updateProjectionMatrix();
  }

  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  render(renderer) { renderer.render(this.scene, this.camera); }
  dispose() {
    this.scene.traverse(o => { if (o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); });
    this.game.layer.innerHTML = '';
  }
}

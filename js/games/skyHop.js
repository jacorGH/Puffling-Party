// SKY HOP — run down a candy sky road. Swipe left/right for lanes, swipe up or tap to jump.
import * as THREE from 'three';
import { PAL, toon, GEO, mesh, setupLights, makePuffling, makeCloud, makeLollipop, checkerTex, stripeTex, seededRandom } from '../engine/toon.js';
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { Save } from '../engine/save.js';
import { lookOpts } from '../engine/shop.js';

const LEN = 760, LANES = [-2.6, 0, 2.6], GRAV = 46, JV = 15;

export class SkyHop {
  constructor(game) { this.game = game; this.uses3D = true; this.paused = false; }

  start() {
    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(0xbfe9ff); S.fog = new THREE.Fog(0xbfe9ff, 60, 150);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 300);
    setupLights(S);
    this.mp = this.game.mp || null;
    this.coop = !!this.mp && this.mp.mode === 'coop';
    this.maxHearts = this.coop ? 5 : (this.game.frost ? 2 : 3);
    this.rnd = seededRandom(this.mp ? this.mp.seed : (Math.random() * 1e9) | 0);
    this.runT = 0; this.netT = 0;
    this.t = 0; this.z = 0; this.x = 0; this.y = 0; this.vy = 0; this.lane = 1; this.hearts = this.maxHearts; this.coins = 0;
    this.inv = 0; this.speedMul = 1; this.running = false; this.over = false; this.endT = 0;
    this.build();
    this.player = makePuffling(lookOpts(Save.data.look)); this.player.scale.setScalar(1.15); S.add(this.player);
    if (this.mp) {
      this.ghost = makePuffling(lookOpts(this.game.oppLook || { hat: 'none', color: 'sky' })); this.ghost.scale.setScalar(1.15);
      this.ghost.position.set(0, 0, 0); S.add(this.ghost); this.gt = { x: 0, y: 0, z: 0 };
    }

    const L = this.game.layer;
    L.innerHTML = `<div class="hop-touch"></div>
      <div class="mg-top"><div class="mg-pill" data-k="hearts">${'❤️'.repeat(this.maxHearts)}</div><div class="mg-pill" data-k="coins">🪙 0</div></div>
      <div class="hop-bar"><i></i></div><button class="round mg-pause">⏸</button>`;
    this.heartsEl = L.querySelector('[data-k=hearts]'); this.coinsEl = L.querySelector('[data-k=coins]'); this.barEl = L.querySelector('.hop-bar>i');
    L.querySelector('.mg-pause').onclick = () => this.game.pause();
    this.bindTouch(L.querySelector('.hop-touch'));
    this._key = e => {
      if (!this.running || this.paused || e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') this.moveLane(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd') this.moveLane(1);
      else if (e.key === 'ArrowUp' || e.key === ' ' || e.key === 'w') this.jump();
    };
    addEventListener('keydown', this._key);
    this.resize(innerWidth, innerHeight);
    this.updateCamera(1);
    Audio.music('race');
    UI.countdown().then(() => { this.running = true; });
  }

  bindTouch(el) {
    let s = null;
    el.addEventListener('pointerdown', e => { if (s) return; el.setPointerCapture(e.pointerId); s = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; });
    el.addEventListener('pointermove', e => {
      if (!s || e.pointerId !== s.id || !this.running || this.paused) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) { this.moveLane(dx > 0 ? 1 : -1); s.x = e.clientX; s.y = e.clientY; s.moved = true; }
      else if (dy < -34 && Math.abs(dy) > Math.abs(dx)) { this.jump(); s.y = e.clientY; s.x = e.clientX; s.moved = true; }
    });
    const end = e => {
      if (!s || e.pointerId !== s.id) return;
      if (!s.moved && performance.now() - s.t < 300 && this.running && !this.paused) this.jump();
      s = null;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  moveLane(d) { if (this.over) return; const n = Math.max(0, Math.min(2, this.lane + d)); if (n !== this.lane) { this.lane = n; Audio.sfx('move'); } }
  jump() { if (this.over || this.y > 0.05) return; this.vy = JV; Audio.sfx('jump'); }

  // ---------------------------------------------------------------- level
  build() {
    const S = this.scene, rnd = this.rnd;
    const tex = checkerTex('#fff4fa', '#ffd6ea', 2); tex.repeat.set(3, (LEN + 100) / 3);
    const road = new THREE.Mesh(GEO.box, new THREE.MeshToonMaterial({ map: tex, gradientMap: toon(0).gradientMap }));
    road.scale.set(9, 0.5, LEN + 100); road.position.set(0, -0.25, LEN / 2 + 30); S.add(road);
    for (const x of [-1.3, 1.3]) { const l = mesh(GEO.box, toon(PAL.white), 0.1, 0.02, LEN + 100); l.position.set(x, 0.01, LEN / 2 + 30); S.add(l); }
    const rails = []; for (let z = -10; z < LEN + 60; z += 5) for (const sd of [-1, 1]) rails.push([z, sd]);
    const rail = new THREE.InstancedMesh(GEO.sphLo, toon(0xffffff), rails.length);
    const m = new THREE.Matrix4(), c = new THREE.Color(), cols = [PAL.hot, PAL.butter, PAL.mint, PAL.lav, PAL.sky];
    rails.forEach(([z, sd], k) => { m.makeScale(0.45, 0.55, 0.45).setPosition(sd * 4.8, 0.3, z); rail.setMatrixAt(k, m); rail.setColorAt(k, c.setHex(cols[(k >> 1) % cols.length])); });
    S.add(rail);
    // scenery
    const tc = [PAL.pink, PAL.lav, PAL.butter, PAL.sky, PAL.peach, PAL.mint];
    for (let z = 0; z < LEN + 60; z += 14) for (const sd of [-1, 1]) {
      if (rnd() < 0.3) continue;
      const t = makeLollipop(tc[Math.floor(rnd() * tc.length)], 2 + rnd() * 3); t.position.set(sd * (9 + rnd() * 9), -0.3, z + rnd() * 6); t.scale.setScalar(1.3); t.rotation.y = rnd() * 6; S.add(t);
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, LEN + 300), toon(0xa8eec0)); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.6, LEN / 2); S.add(ground);
    for (let i = 0; i < 16; i++) { const cl = makeCloud(2 + rnd() * 3); cl.position.set((rnd() - 0.5) * 140, 14 + rnd() * 16, rnd() * LEN); S.add(cl); }
    // finish
    const arch = new THREE.Group(); arch.position.set(0, 0, LEN); S.add(arch);
    for (const sd of [-1, 1]) { const p = mesh(GEO.cyl, toon(PAL.lav), 0.4, 7, 0.4); p.position.set(sd * 5.2, 3.5, 0); arch.add(p); }
    const bt = checkerTex('#ffffff', '#ff5fa2', 8); bt.repeat.set(8, 1);
    const ban = new THREE.Mesh(new THREE.BoxGeometry(11, 1.4, 0.4), new THREE.MeshBasicMaterial({ map: bt })); ban.position.y = 7; arch.add(ban);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({ map: (() => { const t = checkerTex('#ffffff', '#3a2540', 8); t.repeat.set(6, 1.5); return t; })() })); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.04, 0); arch.add(fl);

    // obstacles + pickups
    this.obs = []; this.pick = [];
    const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16); coinGeo.rotateX(Math.PI / 2);
    const coinMat = toon(PAL.gold, { emissive: 0x5a3c00 });
    const addCoin = (lane, z, y = 0.9) => { const mm = new THREE.Mesh(coinGeo, coinMat); mm.position.set(LANES[lane], y, z); S.add(mm); this.pick.push({ mesh: mm, lane, z, y, kind: 'coin', taken: false }); };
    const addHeart = (lane, z) => {
      const g = new THREE.Group(); [-1, 1].forEach(sd => { const b = mesh(GEO.sph, toon(PAL.hot), 0.3); b.position.set(sd * 0.22, 0.12, 0); g.add(b); }); const tip = mesh(GEO.cone, toon(PAL.hot), 0.46, 0.55, 0.3); tip.rotation.z = Math.PI; tip.position.y = -0.2; g.add(tip);
      g.position.set(LANES[lane], 1.1, z); S.add(g); this.pick.push({ mesh: g, lane, z, y: 1.1, kind: 'heart', taken: false });
    };
    const stripe = stripeTex('#ffffff', '#ff6b8a', 3, true);
    const stripeMat = new THREE.MeshToonMaterial({ map: stripe, gradientMap: toon(0).gradientMap });
    const blockCols = [PAL.peach, PAL.lav, PAL.mint, PAL.butter];
    const addBlock = (lane, z, k) => {
      const g = new THREE.Group(); g.position.set(LANES[lane], 0, z);
      const b = mesh(GEO.box, toon(blockCols[k % 4]), 1.9, 1.4, 1.5); b.position.y = 0.7; g.add(b);
      const fr = mesh(GEO.sphLo, toon(PAL.white), 1.0, 0.3, 0.8); fr.position.y = 1.45; g.add(fr);
      for (const sd of [-1, 1]) { const e = mesh(GEO.sphLo, toon(PAL.ink), 0.09, 0.15, 0.05); e.position.set(sd * 0.4, 0.8, -0.77); g.add(e); }
      S.add(g); this.obs.push({ z, lanes: [lane], h: 1.4 });
    };
    const addHurdle = z => {
      const g = new THREE.Group(); g.position.set(0, 0, z);
      const bar = mesh(GEO.box, stripeMat, 8.6, 0.45, 0.4); bar.position.y = 0.72; g.add(bar);
      for (const sd of [-1, 1]) { const p = mesh(GEO.cyl, toon(PAL.white), 0.16, 1.1, 0.16); p.position.set(sd * 4.2, 0.55, 0); g.add(p); const bl = mesh(GEO.sph, toon(PAL.hot), 0.26); bl.position.set(sd * 4.2, 1.15, 0); g.add(bl); }
      S.add(g); this.obs.push({ z, lanes: [0, 1, 2], h: 0.95 });
    };
    const addWall = (lanes, z) => {
      for (const ln of lanes) {
        const g = new THREE.Group(); g.position.set(LANES[ln], 0, z);
        const b = mesh(GEO.box, stripeMat, 2.2, 3.6, 1.0); b.position.y = 1.8; g.add(b);
        const top = mesh(GEO.sph, toon(PAL.hot), 1.2, 0.5, 0.7); top.position.y = 3.7; g.add(top);
        S.add(g);
      }
      this.obs.push({ z, lanes, h: 4 });
    };
    let z = 48, row = 0, heartIdx = 0; const heartAt = [LEN * 0.3, LEN * 0.62];
    while (z < LEN - 50) {
      const prog = z / LEN, r = rnd(), free = Math.floor(rnd() * 3);
      let trail = free, arc = false;
      if (r < 0.36) {
        const two = prog > 0.3 && rnd() < 0.5;
        const lanes = two ? [0, 1, 2].filter(l => l !== free) : [Math.floor(rnd() * 3)];
        lanes.forEach(l => addBlock(l, z, row));
        trail = lanes.length === 1 ? (lanes[0] + 1 + Math.floor(rnd() * 2)) % 3 : free;
      } else if (r < 0.64) { addHurdle(z); trail = 1; arc = true; }
      else if (r < 0.86) { addWall([0, 1, 2].filter(l => l !== free), z); trail = free; }
      // coin trail after the obstacle (or arcing over the hurdle)
      for (let i = 0; i < 5; i++) {
        const cz = arc ? z - 4 + i * 2 : z + 4 + i * 1.8;
        if (arc) addCoin(trail, cz, 0.9 + Math.sin(i / 4 * Math.PI) * 1.7);
        else if (heartIdx < heartAt.length && z > heartAt[heartIdx] && i === 2) { addHeart(trail, cz); heartIdx++; }
        else addCoin(trail, cz);
      }
      z += 15 - prog * 3 + rnd() * 3; row++;
    }
    this.obs.sort((a, b) => a.z - b.z);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.paused) return;
    this.t += dt;
    const P = this.player, prog = Math.min(1, this.z / LEN);
    if (this.running && !this.over) {
      this.inv = Math.max(0, this.inv - dt);
      this.runT += dt;
      const base = (15 + prog * 9) * (this.game.frost ? 1.1 : 1);
      this.speedMul += (1 - this.speedMul) * Math.min(1, dt * 1.5);
      this.z += base * this.speedMul * dt;
    } else if (this.over) {
      this.endT += dt;
      this.z += Math.max(0, 14 - this.endT * 10) * dt * (this.win ? 1 : 0);
    }
    this.x += (LANES[this.lane] - this.x) * (1 - Math.exp(-14 * dt));
    if (this.y > 0 || this.vy > 0) {
      this.vy -= GRAV * dt; this.y += this.vy * dt;
      if (this.y <= 0) { this.y = 0; this.vy = 0; P.userData.land(); Audio.sfx('land'); }
    }
    if (this.running && !this.over) {
      // obstacle hits
      if (this.inv <= 0) for (const o of this.obs) {
        if (o.z < this.z - 2) continue; if (o.z > this.z + 2) break;
        if (Math.abs(o.z - this.z) < 0.9 && this.y < o.h - 0.1 && o.lanes.some(l => Math.abs(LANES[l] - this.x) < 1.35)) { this.hit(); break; }
      }
      // pickups
      for (const k of this.pick) {
        if (k.taken || Math.abs(k.z - this.z) > 1.1) continue;
        if (Math.abs(LANES[k.lane] - this.x) < 1.3 && Math.abs(k.y - (this.y + 0.9)) < 1.5) {
          k.taken = true; k.mesh.visible = false;
          if (k.kind === 'coin') { this.coins++; Audio.sfx('coin'); this.coinsEl.textContent = `🪙 ${this.coins}`; }
          else { this.hearts = Math.min(this.maxHearts, this.hearts + 1); Audio.sfx('item'); this.showHearts(); if (this.coop) this.game.net.send({ t: 'heal' }); }
        }
      }
      if (this.z >= LEN) this.finishRun(true);
    }
    for (const k of this.pick) if (!k.taken) { k.mesh.rotation.y = this.t * 3 + k.z; if (k.kind === 'heart') k.mesh.position.y = 1.1 + Math.sin(this.t * 4) * 0.12; }

    P.position.set(this.x, 0, this.z);
    P.userData.rig.rotation.x = this.inv > 0 && this.hearts > 0 ? 0 : 0.18;
    P.visible = !(this.inv > 0 && Math.floor(this.t * 14) % 2 === 0);
    P.userData.animate(this.t, this.running ? 1.4 : 0, this.y, dt);
    if (this.mp) {
      this.netT -= dt;
      if (this.netT <= 0) { this.netT = 0.066; this.game.net.send({ t: 'p', x: +this.x.toFixed(2), y: +this.y.toFixed(2), z: +this.z.toFixed(1) }); }
      const k = 1 - Math.exp(-14 * dt), G = this.ghost, T = this.gt;
      G.position.x += (T.x - G.position.x) * k; G.position.z += (T.z - G.position.z) * k; G.position.y = 0;
      G.userData.animate(this.t, 1.4, T.y, dt);
    }
    this.barEl.style.width = (prog * 100).toFixed(1) + '%';
    this.updateCamera(dt);
  }

  hit() {
    if (this.coop) this.game.net.send({ t: 'hit' });
    this.hearts--; this.inv = 1.6; this.speedMul = 0.55; this.vy = Math.max(this.vy, 7);
    Audio.sfx('bump'); this.showHearts();
    if (this.hearts <= 0) { if (this.coop) this.game.net.send({ t: 'fail' }); this.finishRun(false); }
  }
  showHearts() { this.heartsEl.textContent = '❤️'.repeat(Math.max(0, this.hearts)) + '🤍'.repeat(Math.max(0, this.maxHearts - this.hearts)); }

  onNet(m) {
    if (!this.mp) return;
    if (m.t === 'p') { this.gt.x = m.x; this.gt.y = m.y; this.gt.z = m.z; if (this.ghost.position.z === 0) this.ghost.position.set(m.x, 0, m.z); }
    else if (m.t === 'hit' && this.coop) { this.hearts--; this.showHearts(); Audio.sfx('bump'); if (this.hearts <= 0) this.finishRun(false); }
    else if (m.t === 'heal' && this.coop) { this.hearts = Math.min(this.maxHearts, this.hearts + 1); this.showHearts(); Audio.sfx('item'); }
    else if (m.t === 'fail' && this.coop) this.finishRun(false);
    else if (m.t === 'final' && !this.coop && m.d && m.d.fin && !this.over) this.finishRun(false);   // friend crossed the line first
  }

  async mpEnd(win, dist) {
    const mine = { fin: win, dist, time: +this.runT.toFixed(2) };
    if (!(this.coop && !win)) UI.toast('Waiting for your friend…', 4000);
    const opp = await this.game.mpExchange(mine, 150000);
    let w, tie = false, title, sub;
    if (this.coop) {
      w = !!opp && mine.fin && opp.fin;
      title = w ? 'Team Hop!' : 'Oh no!';
      sub = w ? `You both made it with ${this.hearts} shared heart${this.hearts === 1 ? '' : 's'} left!` : 'The team ran out of hearts, or someone fell short. Share the hearts wisely!';
    } else if (!opp) { w = true; title = 'You win!'; sub = 'Your friend disconnected.'; }
    else if (mine.fin !== opp.fin) { w = mine.fin; title = w ? 'You made it first!' : (this.game.oppName || 'Friend') + ' wins!'; sub = w ? `You reached the finish in ${mine.time}s!` : 'Your friend reached the finish first.'; }
    else if (mine.fin) { w = mine.time < opp.time; tie = mine.time === opp.time; title = tie ? 'Photo finish!' : w ? 'You win!' : (this.game.oppName || 'Friend') + ' wins!'; sub = `You ${mine.time}s · Friend ${opp.time}s`; }
    else { w = mine.dist > opp.dist; tie = mine.dist === opp.dist; title = tie ? 'A draw!' : w ? 'You went farther!' : (this.game.oppName || 'Friend') + ' went farther!'; sub = `You ${mine.dist}m · Friend ${opp.dist}m`; }
    Audio.sfx(w || tie ? 'win' : 'lose');
    this.game.finish({ win: w && !tie, tie, title, sub, bonusCoins: Math.floor(this.coins / 3), stat: { key: 'hop', value: dist, label: 'distance', text: `${dist}m` } });
  }

  finishRun(win) {
    if (this.over) return;
    this.over = true; this.win = win; this.endT = 0;
    Audio.sfx(win ? 'win' : 'lose');
    const dist = Math.min(LEN, Math.round(this.z));
    if (this.mp) { setTimeout(() => this.mpEnd(win, dist), win ? 900 : 600); return; }
    setTimeout(() => this.game.finish({
      win, title: win ? 'You Made It!' : 'Oh no!', bonusCoins: Math.floor(this.coins / 3),
      sub: win ? `Reached the finish with ${this.hearts} heart${this.hearts === 1 ? '' : 's'} and ${this.coins} coins!` : `You ran ${dist}m of ${LEN}m. Jump over low bars, switch lanes for tall walls!`,
      stat: { key: 'hop', value: dist, label: 'distance', text: `${dist}m` },
    }), win ? 1800 : 1300);
  }

  updateCamera(dt) {
    const portrait = this.camera.aspect < 1;
    const back = portrait ? 8.6 : 7.4, up = portrait ? 5.4 : 4.4;
    const target = new THREE.Vector3(this.x * 0.55, up + this.y * 0.25, this.z - back);
    if (dt >= 1) this.camera.position.copy(target); else this.camera.position.lerp(target, Math.min(1, 1 - Math.exp(-9 * dt)));
    this.camera.lookAt(this.x * 0.4, 1.2, this.z + 9);
  }

  resize(w, h) { this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 70 : 60; this.camera.updateProjectionMatrix(); }
  render(renderer) { renderer.render(this.scene, this.camera); }
  dispose() { removeEventListener('keydown', this._key); this.game.layer.innerHTML = ''; }
}

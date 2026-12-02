// Free-roam overworld: floating cake islands joined by cookie bridges.
// Star gates on the bridges open as you collect stars from minigames and puzzles.
import * as THREE from 'three';
import {
  PAL, toon, GEO, mesh, setupLights, makePuffling, makeLabel, stripeTex, makeStar,
  makeLollipop, makeMushroom, makeCloud, lerpAngle, seededRandom,
} from '../engine/toon.js';
import { Input } from '../engine/input.js';
import { Audio } from '../engine/audio.js';
import { Save } from '../engine/save.js';
import { UI } from '../engine/ui.js';
import { lookOpts, openShop } from '../engine/shop.js';

export const ISLANDS = {
  hub:    { x: 0,   z: 0,   r: 16, top: PAL.mint,   name: 'Sugarplum Meadow' },
  puzzle: { x: 30,  z: -20, r: 10, top: PAL.lav,    name: 'Puzzle Garden' },
  racer:  { x: -31, z: -16, r: 11, top: PAL.peach,  name: 'Sprinkle Speedway' },
  arena:  { x: 27,  z: 24,  r: 10, top: PAL.sky,    name: 'Bumper Bowl' },
  castle: { x: 0,   z: -44, r: 11, top: PAL.butter, name: 'Star Castle' },
  catch:  { x: -24, z: 32,  r: 10, top: PAL.pink,   name: 'Cupcake Cove' },
  hop:    { x: 0,   z: 42,  r: 10, top: PAL.lime,   name: 'Sky Hop Hills' },
};
const BRIDGES = [
  { id: 'b-puzzle', from: 'hub', to: 'puzzle', need: 0 },
  { id: 'b-racer',  from: 'hub', to: 'racer',  need: 1 },
  { id: 'b-arena',  from: 'hub', to: 'arena',  need: 2 },
  { id: 'b-catch',  from: 'hub', to: 'catch',  need: 3 },
  { id: 'b-hop',    from: 'hub', to: 'hop',    need: 4 },
  { id: 'b-castle', from: 'hub', to: 'castle', need: 6 },
];
export const TOTAL_STARS = 6;
const BW = 2.2;        // bridge half width
const PR = 0.45;       // player radius
const SPEED = 6, RUN = 9.5, GRAV = 24, JUMP = 8.5;
const PADS_CENTER = { x: -5, z: -9 };

export class Overworld {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xbfe9ff);
    this.scene.fog = new THREE.Fog(0xbfe9ff, 70, 170);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
    this.t = 0; this.buddy = null; this.bt = { x: 0, z: 0, r: 0, a: 0, m: 0 }; this.netT = 0; this.emotes = []; this.bdust = 0;
    this.obstacles = [];     // {x,z,r,active}
    this.interactables = []; // {x,z,r,label,y,fn,npc}
    this.coins = [];
    this.gates = [];
    this.vel = new THREE.Vector2();
    this.vy = 0; this.airY = 0; this.grounded = true;
    this.camTarget = new THREE.Vector3();
    this.near = null;
    this._v = new THREE.Vector3();
    this.dust = 0; this.orbit = 0.4; this.shop = 0; this.shopOpen = false; this.mapT = 0;
    this._look = new THREE.Vector3();
    this.build();
  }

  // ---------------------------------------------------------------- build
  build() {
    const S = this.scene;
    setupLights(S);
    const rnd = seededRandom(7);

    // water + sparkles
    const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), toon(0x8fdcff));
    water.rotation.x = -Math.PI / 2; water.position.y = -1.4; S.add(water);
    this.foam = [];
    for (const k in ISLANDS) {
      const I = ISLANDS[k];
      const ring = new THREE.Mesh(new THREE.RingGeometry(I.r * 0.93, I.r * 0.93 + 0.8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(I.x, -1.37, I.z); S.add(ring); this.foam.push(ring);
    }

    // clouds
    this.clouds = new THREE.Group(); S.add(this.clouds);
    for (let i = 0; i < 10; i++) {
      const c = makeCloud(1.5 + rnd() * 2); const a = rnd() * Math.PI * 2, r = 70 + rnd() * 40;
      c.position.set(Math.cos(a) * r, 10 + rnd() * 14, Math.sin(a) * r); this.clouds.add(c);
    }

    // islands (cake layers with frosting drips)
    for (const k in ISLANDS) {
      const I = ISLANDS[k];
      const base = new THREE.Mesh(new THREE.CylinderGeometry(I.r, I.r * 0.7, 4, 48), toon(0xffe0c2));
      base.position.set(I.x, -2.35, I.z); S.add(base);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(I.r * 0.93, I.r * 0.9, 0.35, 48), toon(PAL.pink));
      band.position.set(I.x, -2.2, I.z); S.add(band);
      const frost = new THREE.Mesh(new THREE.CylinderGeometry(I.r + 0.2, I.r + 0.2, 0.5, 48), toon(I.top));
      frost.position.set(I.x, -0.25, I.z); S.add(frost);
      const n = Math.floor(I.r * 1.4);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + rnd() * 0.2;
        const d = mesh(GEO.sphLo, toon(I.top), 0.45 + rnd() * 0.3, 0.6 + rnd() * 0.5, 0.45);
        d.position.set(I.x + Math.cos(a) * (I.r + 0.05), -0.55, I.z + Math.sin(a) * (I.r + 0.05)); S.add(d);
      }
      // little flowers
      const fl = new THREE.InstancedMesh(GEO.sphLo, toon(0xffffff), 30);
      const m4 = new THREE.Matrix4(), col = new THREE.Color();
      const flowerCols = [PAL.pink, PAL.butter, PAL.white, PAL.lav, PAL.sky];
      for (let i = 0; i < 30; i++) {
        const a = rnd() * Math.PI * 2, r = 3 + rnd() * (I.r - 4);
        m4.makeScale(0.16, 0.1, 0.16).setPosition(I.x + Math.cos(a) * r, 0.05, I.z + Math.sin(a) * r);
        fl.setMatrixAt(i, m4); fl.setColorAt(i, col.setHex(flowerCols[i % flowerCols.length]));
      }
      S.add(fl);
      // island name sign hovering near the bridge entry
      if (k !== 'hub') {
        const lbl = makeLabel(I.name, { scale: 1.1 });
        const d = Math.hypot(I.x, I.z);
        lbl.position.set(I.x - I.x / d * (I.r - 3), 3.8, I.z - I.z / d * (I.r - 3)); S.add(lbl);
      }
    }

    // bridges + gates
    const deckTex = stripeTex('#f6cf9d', '#eab47a', 4, false);
    const deckMat = new THREE.MeshToonMaterial({ map: deckTex, gradientMap: toon(0).gradientMap });
    const gum = [PAL.hot, PAL.butter, PAL.mint, PAL.lav, PAL.sky];
    for (const b of BRIDGES) {
      const A0 = ISLANDS[b.from], B0 = ISLANDS[b.to];
      const dx = B0.x - A0.x, dz = B0.z - A0.z, D = Math.hypot(dx, dz);
      const ux = dx / D, uz = dz / D;
      const ax = A0.x + ux * (A0.r - 1), az = A0.z + uz * (A0.r - 1);
      const bx = B0.x - ux * (B0.r - 1), bz = B0.z - uz * (B0.r - 1);
      const L = Math.hypot(bx - ax, bz - az);
      b.seg = { ax, az, bx, bz };
      const g = new THREE.Group(); g.position.set((ax + bx) / 2, 0, (az + bz) / 2); g.rotation.y = Math.atan2(ux, uz); S.add(g);
      const mat = deckMat.clone(); mat.map = deckTex.clone(); mat.map.needsUpdate = true; mat.map.repeat.set(1, L / 1.6);
      const deck = new THREE.Mesh(GEO.box, mat); deck.scale.set(BW * 2, 0.5, L); deck.position.y = -0.33; g.add(deck); // top sits just under the island frosting so ends don't z-fight
      for (let z = -L / 2 + 0.6, i = 0; z < L / 2; z += 1.8, i++) {
        for (const s of [-1, 1]) {
          const gd = mesh(GEO.sphLo, toon(gum[(i + (s > 0 ? 2 : 0)) % gum.length]), 0.28, 0.34, 0.28);
          gd.position.set(s * (BW - 0.05), 0.2, z); g.add(gd);
        }
      }
      if (b.need > 0) this.buildGate(b, g, ux, uz);
    }

    // ---- Hub: fountain
    const H = ISLANDS.hub;
    const basin = mesh(GEO.cyl, toon(PAL.pink), 2.3, 0.7, 2.3); basin.position.set(0, 0.35, 0); S.add(basin);
    const pool = mesh(GEO.cyl, toon(PAL.sky), 1.95, 0.1, 1.95); pool.position.set(0, 0.68, 0); S.add(pool);
    const pillar = mesh(GEO.cyl, toon(PAL.white), 0.3, 1.8, 0.3); pillar.position.set(0, 1.5, 0); S.add(pillar);
    this.fountainStar = makeStar(0.6); this.fountainStar.position.set(0, 3.0, 0); S.add(this.fountainStar);
    this.obstacles.push({ x: 0, z: 0, r: 2.4 });

    const m1 = makeMushroom(PAL.red, 1.6); m1.position.set(6, 0, -12); S.add(m1); this.obstacles.push({ x: 6, z: -12, r: 1.2 });
    const m2 = makeMushroom(PAL.lav, 1.3); m2.position.set(11, 0, 3); S.add(m2); this.obstacles.push({ x: 11, z: 3, r: 1.0 });

    // trees along rims (avoid bridge mouths)
    for (const k in ISLANDS) {
      const I = ISLANDS[k];
      const mouths = BRIDGES.filter(b => b.from === k || b.to === k).map(b => {
        const o = ISLANDS[b.from === k ? b.to : b.from]; return Math.atan2(o.z - I.z, o.x - I.x);
      });
      const n = Math.floor(I.r * 1.1);
      const cols = [PAL.pink, PAL.lav, PAL.butter, PAL.sky, PAL.peach, PAL.mint];
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + rnd() * 0.25;
        if (mouths.some(m => Math.abs(Math.atan2(Math.sin(a - m), Math.cos(a - m))) < 0.5)) continue;
        if (k === 'castle' && Math.sin(a) < 0) continue; // castle sits there
        const r = I.r - 1.6 - rnd() * 1.2;
        const x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r;
        let t;
        if (rnd() < 0.75) { t = makeLollipop(cols[(i + k.length) % cols.length], 1.4 + rnd() * 1.2); this.obstacles.push({ x, z, r: 0.55 }); }
        else { t = makeMushroom([PAL.red, PAL.hot, PAL.grape][i % 3], 0.6 + rnd() * 0.3); this.obstacles.push({ x, z, r: 0.6 }); }
        t.position.set(x, 0, z); t.rotation.y = rnd() * 6; S.add(t);
      }
    }

    // ---- Player
    this.player = makePuffling(lookOpts());
    this.player.position.set(0, 0, 9);
    S.add(this.player);

    // ---- NPCs
    this.npcs = [];
    this.addNPC('mayor', { x: 3.5, z: 4, opts: { color: PAL.butter, accent: PAL.grape, hat: 'crown', ears: 'round' }, name: 'Mayor Puffington', fn: () => this.talkMayor() });
    this.addNPC('blockbun', { x: 30, z: -19, opts: { color: PAL.white, accent: PAL.lav, ears: 'bunny', hat: 'bow', hatColor: PAL.grape }, name: 'Blockbun', fn: () => this.talkGame('puzzle') });
    this.addNPC('zoomi', { x: -31, z: -15, opts: { color: PAL.peach, accent: PAL.red, hat: 'goggles', hatColor: PAL.red }, name: 'Zoomi', fn: () => this.talkGame('racer') });
    this.addNPC('bumbo', { x: 27, z: 24, opts: { color: PAL.sky, accent: PAL.blue, hat: 'helmet', hatColor: PAL.hot }, name: 'Bumbo', fn: () => this.talkGame('arena') });
    this.addNPC('sprinkles', { x: -24, z: 33, opts: { color: PAL.pink, accent: PAL.white, hat: 'cap', hatColor: PAL.hot }, name: 'Sprinkles', fn: () => this.talkGame('catch') });
    this.addNPC('hoppy', { x: 0, z: 43, opts: { color: PAL.lime, accent: PAL.mint, ears: 'bunny', sprout: false }, name: 'Hoppy', fn: () => this.talkGame('hop') });
    this.addNPC('bea', { x: 8, z: 9, opts: { color: PAL.lav, accent: PAL.peach, hat: 'bow', hatColor: PAL.hot }, name: "Boutique Bea", fn: () => this.talkBea() });

    // game labels above NPCs
    [['Block Battle', 30, -19], ['Speedway', -31, -15], ['Bumper Bowl', 27, 24], ['Cupcake Catch', -24, 33], ['Sky Hop', 0, 43], ['Boutique', 8, 9]].forEach(([t, x, z]) => {
      const l = makeLabel(t, { scale: 0.8, bg: '#fff6c4', border: '#ffcf3f' }); l.position.set(x, 2.9, z); S.add(l);
    });

    // ---- Zone decor
    // Puzzle garden: tetromino sculpture
    const blocks = [[0, 0, PAL.hot], [1, 0, PAL.hot], [1, 1, PAL.hot], [2, 1, PAL.hot], [0, 1, PAL.sky], [0, 2, PAL.sky], [1, 2, PAL.butter], [2, 2, PAL.butter], [2, 0, PAL.mint]];
    const sculpt = new THREE.Group(); sculpt.position.set(30, 0, -25.5); S.add(sculpt);
    blocks.forEach(([x, y, c]) => { const b = mesh(GEO.box, toon(c), 0.95); b.position.set(x - 1, y + 0.5, 0); sculpt.add(b); });
    this.obstacles.push({ x: 30, z: -25.5, r: 1.8 });
    // Speedway: parked kart + flag
    const kart = this.makeMiniKart(PAL.red); kart.position.set(-31, 0, -21.5); kart.rotation.y = 0.8; S.add(kart); this.obstacles.push({ x: -31, z: -21.5, r: 1.3 });
    const pole = mesh(GEO.cyl, toon(PAL.white), 0.08, 3.4, 0.08); pole.position.set(-36.5, 1.7, -13); S.add(pole);
    const flagTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#3a2540' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1, 6, 1), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
    this.flag.position.set(-35.8, 2.9, -13); S.add(this.flag); this.obstacles.push({ x: -36.5, z: -13, r: 0.3 });
    // Bumper bowl: bumpers
    for (let i = 0; i < 4; i++) {
      const a = 0.2 + i * 0.5; const x = 27 + Math.cos(a) * 5.5, z = 24 + Math.sin(a) * 5.5;
      const bp = mesh(GEO.cyl, toon(i % 2 ? PAL.hot : PAL.butter), 0.7, 1.1, 0.7); bp.position.set(x, 0.55, z); S.add(bp);
      const cap = mesh(GEO.sph, toon(PAL.white), 0.72, 0.3, 0.72); cap.position.set(x, 1.1, z); S.add(cap);
      this.obstacles.push({ x, z, r: 0.8 });
    }

    // Cupcake Cove: giant cupcake
    const cup = new THREE.Group(); cup.position.set(-28.5, 0, 28); S.add(cup);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.2, 1.6, 18), toon(PAL.peach)); wrap.position.y = 0.8; cup.add(wrap);
    const fro = mesh(GEO.sph, toon(PAL.pink), 1.9, 1.3, 1.9); fro.position.y = 2.0; cup.add(fro);
    const fro2 = mesh(GEO.sph, toon(PAL.white), 1.2, 0.9, 1.2); fro2.position.y = 3.0; cup.add(fro2);
    const cher = mesh(GEO.sph, toon(PAL.red), 0.38); cher.position.y = 3.9; cup.add(cher);
    this.obstacles.push({ x: -28.5, z: 28, r: 2.0 });
    // Sky Hop Hills: rainbow arch
    const rb = new THREE.Group(); rb.position.set(5.5, 0, 38.5); S.add(rb);
    [PAL.red, PAL.peach, PAL.butter, PAL.mint, PAL.sky, PAL.lav].forEach((c, i) => {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(3.2 - i * 0.28, 0.14, 6, 24, Math.PI), toon(c)); arc.position.y = 0.2; rb.add(arc);
    });
    this.obstacles.push({ x: 2.3, z: 38.5, r: 0.5 }, { x: 8.7, z: 38.5, r: 0.5 });

    // ---- Castle
    this.buildCastle();

    // ---- Flower-pad puzzle
    this.buildPads();

    // ---- Coins
    const coinGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.1, 20); coinGeo.rotateX(Math.PI / 2);
    const coinMat = toon(PAL.gold, { emissive: 0x5a3c00 });
    const spots = [[6, 2], [5, -4], [1, -6], [-6, -3], [-3, 7], [2, 9], [7, 6], [-11, -1]];
    for (const k of ['puzzle', 'racer', 'arena']) {
      const I = ISLANDS[k];
      const offs = k === 'arena' ? [[3.5, 0], [0, 3.5], [-3.5, 0], [0, -3.5]] : [[3.5, 3.5], [-3.5, 3.5], [-3.5, -3.5], [3.5, -3.5]];
      for (const [ox, oz] of offs) spots.push([I.x + ox, I.z + oz]);
    }
    spots.push([-3, -38], [3, -38], [-5, -40.5], [5, -40.5]);
    for (const [cx, cz] of [[-24, 32], [0, 42]]) for (const [ox, oz] of [[3.5, 3], [-3.5, 3], [3.5, -3], [-3.5, -3]]) spots.push([cx + ox, cz + oz]);
    spots.forEach(([x, z], i) => {
      const c = new THREE.Mesh(coinGeo, coinMat); c.position.set(x, 0.9, z); S.add(c);
      this.coins.push({ mesh: c, i, taken: Save.data.coinsTaken.includes(i) });
      c.visible = !this.coins[i].taken;
    });

    // signs
    this.addSign(-9, -8.5, 'Flower Lock', [
      'Flower Lock: step on a flower to flip it AND both flowers next to it.',
      'Light up all four flowers to reveal a star!',
    ]);
    this.buildFx();
    this.addSign(4.5, 12.5, 'Welcome!', [
      'Welcome to Sugarplum Meadow!',
      'Win minigames and solve puzzles to earn ⭐ stars. Stars open the candy gates to new islands.',
    ]);
  }

  makeMiniKart(color) {
    const g = new THREE.Group();
    const body = mesh(GEO.box, toon(color), 1.3, 0.45, 1.9); body.position.y = 0.45; g.add(body);
    const nose = mesh(GEO.sph, toon(color), 0.65, 0.3, 0.5); nose.position.set(0, 0.5, 0.95); g.add(nose);
    const seat = mesh(GEO.box, toon(PAL.white), 0.9, 0.5, 0.25); seat.position.set(0, 0.85, -0.6); g.add(seat);
    for (const [x, z] of [[-0.7, 0.65], [0.7, 0.65], [-0.7, -0.65], [0.7, -0.65]]) {
      const w = mesh(GEO.cyl, toon(PAL.ink), 0.3, 0.25, 0.3); w.rotation.z = Math.PI / 2; w.position.set(x, 0.3, z); g.add(w);
    }
    return g;
  }

  buildGate(b, g, ux, uz) {
    const posts = [];
    const stripe = stripeTex('#ffffff', '#ff6b8a', 3, true);
    const postMat = new THREE.MeshToonMaterial({ map: stripe, gradientMap: toon(0).gradientMap });
    for (const s of [-1, 1]) {
      const p = mesh(GEO.cyl, postMat, 0.32, 2.6, 0.32); p.position.set(s * (BW + 0.3), 1.3, 0); g.add(p); posts.push(p);
      const ball = mesh(GEO.sph, toon(PAL.butter), 0.42); ball.position.set(s * (BW + 0.3), 2.75, 0); g.add(ball);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(BW + 0.3, 0.22, 8, 28, Math.PI), postMat);
    arch.position.y = 2.6; g.add(arch);
    const wall = new THREE.Mesh(GEO.box, new THREE.MeshToonMaterial({ color: PAL.hot, gradientMap: toon(0).gradientMap, transparent: true, opacity: 0.55 }));
    wall.scale.set(BW * 2 + 0.3, 2.6, 0.35); wall.position.y = 1.3; g.add(wall);
    const lock = makeStar(0.45); lock.position.set(0, 1.5, 0.3); g.add(lock);
    const label = makeLabel(`⭐ ${b.need}`, { scale: 1.0, bg: '#fff6c4', border: '#ffcf3f' }); label.position.y = 5.5; g.add(label);
    const mx = (b.seg.ax + b.seg.bx) / 2, mz = (b.seg.az + b.seg.bz) / 2;
    const ob = { x: mx, z: mz, r: BW + 0.35, active: true };
    this.obstacles.push(ob);
    const gate = { b, wall, lock, label, ob, open: false, anim: -1 };
    this.gates.push(gate);
    this.interactables.push({ x: mx - ux * 3, z: mz - uz * 3, r: 2.2, y: 3, label: 'Read', gate,
      fn: () => UI.dialog({ name: 'Candy Gate', pages: [`This gate opens with ${b.need} ⭐ star${b.need > 1 ? 's' : ''}. You have ${Save.starCount()}.`] }) });
  }

  buildCastle() {
    const S = this.scene, cx = 0, cz = -48.5;
    const g = new THREE.Group(); g.position.set(cx, 0, cz); S.add(g);
    const main = mesh(GEO.box, toon(PAL.cream), 6, 4, 3.6); main.position.y = 2; g.add(main);
    const roofBand = mesh(GEO.box, toon(PAL.pink), 6.3, 0.5, 3.9); roofBand.position.y = 4.1; g.add(roofBand);
    for (const [x, z, h] of [[-3.2, 1.6, 5], [3.2, 1.6, 5], [-3.2, -1.6, 5.6], [3.2, -1.6, 5.6], [0, -0.5, 7]]) {
      const t = mesh(GEO.cyl, toon(PAL.cream), 0.95, h, 0.95); t.position.set(x, h / 2, z); g.add(t);
      const roof = mesh(GEO.cone, toon(x === 0 ? PAL.hot : PAL.lav), 1.3, 2.2, 1.3); roof.position.set(x, h + 1.1, z); g.add(roof);
      const ball = mesh(GEO.sphLo, toon(PAL.gold), 0.22); ball.position.set(x, h + 2.3, z); g.add(ball);
    }
    const door = mesh(GEO.sph, toon(PAL.choco), 1.0, 1.4, 0.2); door.position.set(0, 0.9, 1.82); g.add(door);
    this.castleStar = makeStar(0.9); this.castleStar.position.set(0, 10.6, -0.5); g.add(this.castleStar);
    this.obstacles.push({ x: 0, z: cz, r: 3.4 }, { x: -3.2, z: cz + 1.6, r: 1.1 }, { x: 3.2, z: cz + 1.6, r: 1.1 });
    this.interactables.push({ x: 0, z: cz + 3.6, r: 2.0, y: 3.2, label: 'Enter', fn: () => this.talkCastle() });
  }

  buildPads() {
    const S = this.scene, C = PADS_CENTER;
    const offs = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]];
    const solved = Save.hasStar('pads');
    const state = solved ? [true, true, true, true] : (Save.data.pads || [true, true, false, false]);
    this.pads = offs.map(([ox, oz], i) => {
      const g = new THREE.Group(); g.position.set(C.x + ox, 0, C.z + oz); S.add(g);
      const disc = mesh(GEO.cyl, toon(0xe8cfe0), 0.85, 0.18, 0.85); disc.position.y = 0.09; g.add(disc);
      const petals = [];
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        const pt = mesh(GEO.sphLo, toon(0xd9bcd0), 0.34, 0.1, 0.34); pt.position.set(Math.cos(a) * 0.55, 0.2, Math.sin(a) * 0.55); g.add(pt); petals.push(pt);
      }
      const core = mesh(GEO.sphLo, toon(0xcab0c4), 0.3, 0.15, 0.3); core.position.y = 0.22; g.add(core);
      return { g, disc, petals, core, x: C.x + ox, z: C.z + oz, on: state[i], inside: false, pulse: 0 };
    });
    this.pads.forEach(p => this.paintPad(p));
    this.padStar = makeStar(0.7); this.padStar.position.set(C.x, -3, C.z); this.padStar.visible = false; S.add(this.padStar);
    this.padStarState = solved ? 'taken' : (state.every(Boolean) ? 'show' : 'hidden');
    if (this.padStarState === 'show') { this.padStar.visible = true; this.padStar.position.y = 1.3; }
  }

  paintPad(p) {
    p.disc.material = toon(p.on ? PAL.butter : 0xe8cfe0, p.on ? { emissive: 0x4a3000 } : undefined);
    p.petals.forEach(pt => pt.material = toon(p.on ? PAL.hot : 0xd9bcd0));
    p.core.material = toon(p.on ? PAL.gold : 0xcab0c4);
  }

  pressPad(i) {
    if (this.padStarState === 'taken') return;
    const n = this.pads.length;
    [i, (i + 1) % n, (i + n - 1) % n].forEach(j => { this.pads[j].on = !this.pads[j].on; this.pads[j].pulse = 1; this.paintPad(this.pads[j]); });
    Audio.sfx(this.pads[i].on ? 'pad' : 'padoff');
    this.puff(this.pads[i].x, 0.3, this.pads[i].z, 0xff7fb8, 8, 2, 3);
    Save.data.pads = this.pads.map(p => p.on); Save.write();
    if (this.pads.every(p => p.on) && this.padStarState === 'hidden') {
      this.padStarState = 'rising'; this.padStar.visible = true; this.padStar.position.y = -1;
      Audio.sfx('unlock'); UI.toast('A star appeared! ✨');
    }
  }

  addNPC(id, { x, z, opts, name, fn }) {
    const n = makePuffling(opts); n.position.set(x, 0, z); this.scene.add(n);
    const npc = { id, mesh: n, x, z, name, yaw: 0 };
    this.npcs.push(npc);
    this.obstacles.push({ x, z, r: 0.7 });
    this.interactables.push({ x, z, r: 2.4, y: 2.4, label: 'Talk', fn, npc });
    return npc;
  }

  addSign(x, z, title, pages) {
    const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
    const post = mesh(GEO.cyl, toon(PAL.choco), 0.1, 1.2, 0.1); post.position.y = 0.6; g.add(post);
    const board = mesh(GEO.box, toon(PAL.cookie), 1.4, 0.8, 0.15); board.position.y = 1.4; g.add(board);
    const dot = mesh(GEO.sphLo, toon(PAL.hot), 0.12); dot.position.set(0, 1.4, 0.1); g.add(dot);
    this.obstacles.push({ x, z, r: 0.4 });
    this.interactables.push({ x, z, r: 1.9, y: 2.3, label: 'Read', fn: () => UI.dialog({ name: title, pages }) });
  }

  // ---------------------------------------------------------------- talk
  talkGame(id) {
    const info = this.game.minigames[id];
    const won = Save.hasStar(id);
    UI.dialog({
      name: info.host,
      pages: won ? [info.rematch] : info.intro,
      choices: [
        { label: won ? 'Rematch!' : "Let's play!", primary: true, cb: () => (this.game.mp && this.game.mp.roam) ? this.game.roamPlay(id) : this.game.startMinigame(id) },
        { label: 'Later', cb: () => {} },
      ],
    });
  }

  talkMayor() {
    const n = Save.starCount();
    const H = [
      ['puzzle', 'The Puzzle Garden bridge to the north-east is open. Go challenge Blockbun!'],
      ['pads', 'Psst… a Flower Lock north-west of the fountain hides a star. Each flower flips its neighbors!'],
      ['racer', 'Zoomi waits on Sprinkle Speedway to the west. The gate needs ⭐ 1.'],
      ['arena', 'The Bumper Bowl lies south-east. Its gate needs ⭐ 2. Bump everyone off the floor!'],
      ['catch', 'Sprinkles bakes at Cupcake Cove, south-west. The gate needs ⭐ 3.'],
      ['hop', 'Hoppy runs the Sky Hop Hills to the south. The gate needs ⭐ 4.'],
    ].find(([id]) => !Save.hasStar(id));
    const line = H ? H[1] : 'You found every star! The Star Castle to the north awaits!';
    UI.dialog({ name: 'Mayor Puffington', pages: [`Hello, little Puffling! You have ${n} of ${TOTAL_STARS} stars.`, line, 'Spend your coins at Bea\'s Boutique near the fountain, or try Party Mode from the title screen!'] });
  }

  talkBea() {
    UI.dialog({
      name: 'Boutique Bea', pages: ['Welcome, welcome! Hats, bows and fur dye, all fresh today. Want to try something on?'],
      choices: [{ label: 'Browse 🎀', primary: true, cb: () => this.openBoutique() }, { label: 'Bye', cb: () => {} }],
    });
  }
  openBoutique() {
    UI.modal = true; this.shopOpen = true; this.vel.set(0, 0);
    openShop({
      onEquip: () => { this.applyLook(); this.puff(this.player.position.x, 1, this.player.position.z, 0xff9bd0, 10, 2.5, 3); },
      onClose: () => { this.shopOpen = false; setTimeout(() => { UI.modal = false; }, 80); },
    });
  }
  applyLook() {
    const old = this.player; const n = makePuffling(lookOpts());
    n.position.copy(old.position); n.rotation.y = old.rotation.y;
    this.scene.remove(old); this.scene.add(n); this.player = n;
  }

  talkCastle() {
    if (Save.starCount() >= TOTAL_STARS) {
      UI.dialog({ name: 'Star Castle', pages: [
        'The castle doors swing open and the Great Star twinkles hello!',
        'You restored the Sweet Isles! 🎉 New worlds — plus Co-op and Versus play with friends — are on the way.',
      ] });
      Audio.sfx('win');
    } else UI.dialog({ name: 'Star Castle', pages: ['The doors are sealed by starlight…', `Bring all ${TOTAL_STARS} stars to open them.`] });
  }

  // ---------------------------------------------------------------- online buddy (co-op roam)
  buddyOn(look, name = '') {
    if (this.buddy) { this.scene.remove(this.buddy); this.buddy = null; }
    for (const E of this.emotes) E.sp.material.dispose();
    this.emotes = [];
    if (!look) { document.getElementById('emotes').classList.add('hidden'); return; }
    this.buddy = makePuffling(lookOpts(look));
    this.buddy.position.set(0, 0, 10); this.bt = { x: 0, z: 10, r: 0, a: 0, m: 0 };
    const tag = makeLabel(name || 'Friend', { scale: 0.7, bg: '#d9f1ff', border: '#7cc8ff', fg: '#2a5a8a' }); tag.position.y = 2.5; this.buddy.add(tag);
    this.scene.add(this.buddy);
    document.getElementById('emotes').classList.remove('hidden');
  }
  onNet(m) {
    if (m.t === 'w') this.bt = { x: m.x, z: m.z, r: m.r, a: m.a, m: m.m };
    else if (m.t === 'em' && this.buddy) this.emote(m.e, this.buddy, true);
  }
  // floating emoji bubble above the player or the buddy
  emote(e, who, remote) {
    const sp = makeLabel(e, { scale: 0.9 }); sp.position.set(0, 3.1, 0); who.add(sp);
    this.emotes.push({ sp, who, t: 0 });
    Audio.sfx(remote ? 'unlock' : 'click');
    const P = who.position; this.puff(P.x, 1.8, P.z, e === '❤️' ? 0xff7fb0 : 0xffe066, 8, 2.2, 3);
  }
  sendEmote(e) {
    if (!this.buddy || !this.game.net.connected) return;
    this.game.net.send({ t: 'em', e }); this.emote(e, this.player, false);
  }
  updateBuddy(dt, hs) {
    const g = this.game;
    const live = this.buddy && g.mp && g.mp.roam && g.state === 'world';
    for (let i = this.emotes.length - 1; i >= 0; i--) {
      const E = this.emotes[i]; E.t += dt;
      E.sp.position.y = 3.1 + E.t * 0.7; E.sp.material.opacity = Math.max(0, Math.min(1, (1.8 - E.t) * 2));
      if (E.t > 1.8) { E.who.remove(E.sp); E.sp.material.dispose(); this.emotes.splice(i, 1); }
    }
    if (!live) return;
    const B = this.buddy, T = this.bt, k = 1 - Math.exp(-12 * dt);
    B.position.x += (T.x - B.position.x) * k; B.position.z += (T.z - B.position.z) * k;
    B.rotation.y = lerpAngle(B.rotation.y, T.r, k);
    B.userData.animate(this.t, T.m, T.a, dt);
    this.bdust -= dt;
    if (T.m > 0.6 && T.a < 0.05 && this.bdust <= 0) { this.bdust = 0.12; this.puff(B.position.x, 0.08, B.position.z, 0xffffff, 1, 0.8, 0.6); }
    this.netT -= dt;
    if (this.netT <= 0 && g.net.connected) {
      this.netT = 0.1; const P = this.player.position;
      g.net.send({ t: 'w', x: +P.x.toFixed(2), z: +P.z.toFixed(2), r: +this.player.rotation.y.toFixed(2), a: +this.airY.toFixed(2), m: +(hs / SPEED).toFixed(2) });
    }
  }

  // ---------------------------------------------------------------- lifecycle
  enter(spawn) {
    if (spawn) {
      this.player.position.set(spawn.x, 0, spawn.z);
      this.player.rotation.y = spawn.yaw ?? 0;
    }
    this.vel.set(0, 0); this.vy = 0; this.airY = 0;
    Input.setMode('world', { a: 'Jump', b: 'Run' });
    UI.showHud(true);
    UI.setHud({ stars: Save.starCount(), coins: Save.data.coins });
    Audio.music('world');
    this.refreshGates(true);
    this.snapCamera();
    if (this.buddy && this.game.mp && this.game.mp.roam) document.getElementById('emotes').classList.remove('hidden');
  }

  exit() {
    document.getElementById('emotes').classList.add('hidden');
    document.getElementById('prompt').classList.add('hidden');
    UI.showHud(false);
  }

  refreshGates(animate) {
    const stars = Save.starCount();
    let opened = 0;
    for (const g of this.gates) {
      if (g.open || stars < g.b.need) continue;
      g.open = true; g.ob.active = false;
      const seen = Save.data.gatesSeen.includes(g.b.id);
      if (animate && !seen) { g.anim = 0; opened++; Save.data.gatesSeen.push(g.b.id); Save.write(); }
      else { g.wall.visible = false; g.lock.visible = false; g.label.visible = false; if (!seen) { Save.data.gatesSeen.push(g.b.id); Save.write(); } }
    }
    if (opened) { setTimeout(() => { Audio.sfx('unlock'); UI.toast(opened > 1 ? 'Candy gates opened!' : 'A candy gate opened!'); }, 500); }
  }

  // ---------------------------------------------------------------- collision
  walkable(x, z) {
    for (const k in ISLANDS) { const I = ISLANDS[k]; if ((x - I.x) ** 2 + (z - I.z) ** 2 < (I.r - 0.6) ** 2) return true; }
    for (const b of BRIDGES) {
      const { ax, az, bx, bz } = b.seg;
      const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
      if ((x - ax - vx * t) ** 2 + (z - az - vz * t) ** 2 < (BW - 0.45) ** 2) return true;
    }
    return false;
  }
  blocked(x, z) {
    for (const o of this.obstacles) {
      if (o.active === false) continue;
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + PR) ** 2) return true;
    }
    return false;
  }
  canStand(x, z) { return this.walkable(x, z) && !this.blocked(x, z); }

  // ---------------------------------------------------------------- update
  update(dt) {
    this.t += dt;
    const P = this.player.position;
    const frozen = UI.modal || this.game.busy;

    // movement
    let mx = 0, mz = 0, mag = 0;
    if (!frozen) {
      mx = Input.move.x; mz = -Input.move.y;
      const d = Math.hypot(mx, mz); mag = Math.min(1, d);
      if (d > 0.01) { mx /= d; mz /= d; }
    }
    const spd = (Input.down.b ? RUN : SPEED) * mag;
    const k = 1 - Math.exp(-12 * dt);
    this.vel.x += (mx * spd - this.vel.x) * k;
    this.vel.y += (mz * spd - this.vel.y) * k;
    const nx = P.x + this.vel.x * dt, nz = P.z + this.vel.y * dt;
    if (this.canStand(nx, nz)) { P.x = nx; P.z = nz; }
    else if (this.canStand(nx, P.z)) { P.x = nx; this.vel.y *= 0.5; }
    else if (this.canStand(P.x, nz)) { P.z = nz; this.vel.x *= 0.5; }
    else this.vel.set(0, 0);
    const hs = this.vel.length();
    if (hs > 0.3) this.player.rotation.y = lerpAngle(this.player.rotation.y, Math.atan2(this.vel.x, this.vel.y), 1 - Math.exp(-14 * dt));

    // nearest interactable
    let near = null, best = 1e9;
    for (const it of this.interactables) {
      if (it.gate && it.gate.open) continue;
      const d = (P.x - it.x) ** 2 + (P.z - it.z) ** 2;
      if (d < it.r * it.r && d < best) { best = d; near = it; }
    }
    this.near = frozen ? null : near;
    Input.setLabels(this.near ? this.near.label : 'Jump', 'Run');

    // A: talk or jump
    if (!frozen && Input.pressed.a) {
      if (this.near && this.grounded) {
        if (this.near.npc) this.faceNPC(this.near.npc, true);
        this.vel.set(0, 0);
        this.near.fn();
      } else if (this.grounded) { this.vy = JUMP; this.grounded = false; Audio.sfx('jump'); this.puff(P.x, 0.1, P.z, 0xffffff, 5, 2); }
    }
    // gravity
    if (!this.grounded) {
      this.vy -= GRAV * dt; this.airY += this.vy * dt;
      if (this.airY <= 0) { this.airY = 0; this.vy = 0; this.grounded = true; this.player.userData.land(); Audio.sfx('land'); this.puff(P.x, 0.1, P.z, 0xffffff, 6, 2.6); }
    }
    this.player.userData.animate(this.t, hs / SPEED, this.airY, dt);
    this.updateBuddy(dt, hs);
    this.dust -= dt;
    if (hs > 7.5 && this.grounded && this.dust <= 0) { this.dust = 0.09; this.puff(P.x, 0.08, P.z, 0xffffff, 1, 0.8, 0.6); }

    // NPCs idle + face player when near
    for (const n of this.npcs) {
      const d = Math.hypot(P.x - n.x, P.z - n.z);
      if (d < 5) this.faceNPC(n, false, dt);
      n.mesh.userData.animate(this.t + n.x, 0, 0, dt);
    }

    // coins
    for (const c of this.coins) {
      if (c.taken) continue;
      c.mesh.rotation.y = this.t * 3 + c.i;
      c.mesh.position.y = 0.9 + Math.sin(this.t * 3 + c.i) * 0.12;
      if ((P.x - c.mesh.position.x) ** 2 + (P.z - c.mesh.position.z) ** 2 < 1.1 && this.airY < 2) {
        c.taken = true; c.mesh.visible = false;
        Save.data.coinsTaken.push(c.i); Save.addCoins(1);
        Audio.sfx('coin'); UI.setHud({ coins: Save.data.coins }); this.puff(c.mesh.position.x, 1, c.mesh.position.z, 0xffd84a, 8, 2.2, 3);
      }
    }

    // pads
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      const d2 = (P.x - p.x) ** 2 + (P.z - p.z) ** 2;
      if (!p.inside && d2 < 0.8 * 0.8 && this.grounded) { p.inside = true; this.pressPad(i); }
      else if (p.inside && d2 > 1.1 * 1.1) p.inside = false;
      p.pulse = Math.max(0, p.pulse - dt * 3);
      p.g.scale.set(1 + p.pulse * 0.2, 1 - p.pulse * 0.3, 1 + p.pulse * 0.2);
    }
    if (this.padStarState === 'rising') {
      this.padStar.position.y = Math.min(1.3, this.padStar.position.y + dt * 2.5);
      if (this.padStar.position.y >= 1.3) this.padStarState = 'show';
    }
    if (this.padStarState === 'show' || this.padStarState === 'rising') {
      this.padStar.rotation.y = this.t * 2;
      const d2 = (P.x - PADS_CENTER.x) ** 2 + (P.z - PADS_CENTER.z) ** 2;
      if (this.padStarState === 'show' && d2 < 1.0) {
        this.padStarState = 'taken'; this.padStar.visible = false;
        this.collectStar('pads');
      }
    }

    // gates opening anim
    for (const g of this.gates) {
      if (g.anim < 0) continue;
      g.anim += dt;
      const a = Math.min(1, g.anim / 0.9);
      g.wall.scale.y = 2.6 * (1 - a); g.wall.position.y = 1.3 * (1 - a);
      g.lock.position.y = 1.5 + a * 4; g.lock.rotation.y = a * 10; g.lock.scale.setScalar(0.45 * (1 - a * 0.9));
      if (a >= 1) { g.wall.visible = false; g.lock.visible = false; g.label.visible = false; g.anim = -1; }
    }

    // ambient
    this.fountainStar.rotation.y = this.t * 1.5;
    this.fountainStar.position.y = 3.0 + Math.sin(this.t * 2) * 0.15;
    this.castleStar.rotation.y = this.t;
    this.clouds.rotation.y = this.t * 0.01;
    this.foam.forEach((f, i) => { const s = 1 + Math.sin(this.t * 1.5 + i) * 0.02; f.scale.set(s, s, 1); });
    const pos = this.flag.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, Math.sin(this.t * 6 + x * 3) * 0.12 * (x + 0.7)); }
    pos.needsUpdate = true;

    this.updateCamera(dt);
    this.updatePrompt();
    this.updateFx(dt);
    this.drawMap(dt);
  }

  faceNPC(n, instant, dt = 0.016) {
    const P = this.player.position;
    const yaw = Math.atan2(P.x - n.x, P.z - n.z);
    n.mesh.rotation.y = instant ? yaw : lerpAngle(n.mesh.rotation.y, yaw, 1 - Math.exp(-6 * dt));
  }

  collectStar(id) {
    const fresh = Save.giveStar(id);
    Audio.sfx('star'); UI.confetti(28);
    this.puff(this.player.position.x, 1.2, this.player.position.z, 0xffcf3f, 14, 3.5, 4);
    UI.setHud({ stars: Save.starCount() });
    if (fresh) {
      UI.toast(`⭐ Star get! (${Save.starCount()}/${TOTAL_STARS})`, 2600);
      setTimeout(() => this.refreshGates(true), 900);
    }
  }

  camOffset() {
    const a = this.camera.aspect;
    const v = a < 1 ? new THREE.Vector3(0, 14, 15) : new THREE.Vector3(0, 10, 12.5);
    return v.multiplyScalar(1 - 0.45 * this.shop);
  }
  snapCamera() {
    const P = this.player.position;
    this.camTarget.set(P.x, 0.8, P.z - 1.5);
    this.camera.position.copy(this.camTarget).add(this.camOffset());
    this.camera.lookAt(this.camTarget);
  }
  updateCamera(dt) {
    const P = this.player.position;
    const k = 1 - Math.exp(-5 * dt);
    this.shop += ((this.shopOpen ? 1 : 0) - this.shop) * Math.min(1, dt * 6);
    this.camTarget.x += (P.x + this.vel.x * 0.3 - this.camTarget.x) * k;
    this.camTarget.z += (P.z - 1.5 + this.vel.y * 0.3 - this.camTarget.z) * k;
    this.camTarget.y = 0.8 + this.airY * 0.3;
    this.camera.position.copy(this.camTarget).add(this.camOffset());
    this._look.copy(this.camTarget); this._look.z += this.shop * 2.6; this._look.y += this.shop * 0.4;
    this.camera.lookAt(this._look);
  }
  titleCam(dt) {
    this.orbit += dt * 0.12;
    const r = this.camera.aspect < 1 ? 46 : 36;
    this.camera.position.set(Math.sin(this.orbit) * r, 17, Math.cos(this.orbit) * r - 6);
    this.camera.lookAt(0, 0, -6);
    this.player.userData.animate(this.t, 0, 0, dt);
    this.updateFx(dt);
  }

  // ---------------------------------------------------------------- fx / ambience
  buildFx() {
    this.fxPool = [];
    const g = new THREE.SphereGeometry(1, 6, 5);
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true })); m.visible = false; this.scene.add(m);
      this.fxPool.push({ m, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s: 0.1 });
    }
    this.flies = [];
    const wg = new THREE.PlaneGeometry(0.34, 0.3);
    const homes = ['hub', 'hub', 'hub', 'puzzle', 'racer', 'arena', 'catch', 'hop'];
    homes.forEach((k, i) => {
      const I = ISLANDS[k];
      const grp = new THREE.Group(); const mat = new THREE.MeshBasicMaterial({ color: [PAL.pink, PAL.butter, PAL.sky, PAL.lav][i % 4], side: THREE.DoubleSide });
      const pv = [-1, 1].map(sd => {
        const pivot = new THREE.Group(); const w = new THREE.Mesh(wg, mat); w.rotation.x = -Math.PI / 2; w.position.x = sd * 0.17; pivot.add(w); grp.add(pivot); return pivot;
      });
      this.scene.add(grp);
      this.flies.push({ grp, pv, cx: I.x + (i * 1.7 % 5) - 2, cz: I.z + (i * 2.3 % 5) - 2, r: 4 + (i % 4) * 2.2, sp: 0.35 + (i % 3) * 0.12, ph: i * 1.3 });
    });
  }
  puff(x, y, z, col = 0xffffff, n = 6, sp = 2.5, up = 2) {
    for (let i = 0; i < n; i++) {
      const p = this.fxPool.find(q => q.life <= 0); if (!p) return;
      const a = Math.random() * 6.283, v = sp * (0.4 + Math.random());
      p.vx = Math.cos(a) * v; p.vz = Math.sin(a) * v; p.vy = up * (0.4 + Math.random());
      p.life = p.max = 0.45 + Math.random() * 0.3; p.s = 0.09 + Math.random() * 0.08;
      p.m.position.set(x, y, z); p.m.material.color.setHex(col); p.m.visible = true;
    }
  }
  updateFx(dt) {
    for (const p of this.fxPool) {
      if (p.life <= 0) continue;
      p.life -= dt; p.vy -= 6 * dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      const k = Math.max(0, p.life / p.max);
      p.m.scale.setScalar(p.s * k + 0.001); p.m.material.opacity = k;
      if (p.life <= 0) p.m.visible = false;
    }
    for (const f of this.flies) {
      const a = this.t * f.sp + f.ph;
      const x = f.cx + Math.cos(a) * f.r, z = f.cz + Math.sin(a * 1.3) * f.r * 0.8;
      f.grp.position.set(x, 1.5 + Math.sin(this.t * 2 + f.ph) * 0.45, z);
      f.grp.rotation.y = Math.atan2(-Math.sin(a) * f.r, Math.cos(a * 1.3) * f.r * 0.8 * 1.3);
      const fl = Math.sin(this.t * 20 + f.ph) * 0.85;
      f.pv[0].rotation.z = fl; f.pv[1].rotation.z = -fl;
    }
  }

  drawMap(dt) {
    this.mapT -= dt; if (this.mapT > 0) return; this.mapT = 0.12;
    const cv = document.getElementById('wmap'); if (!cv) return;
    const g = cv.getContext('2d'), sc = 1.08, ox = 46, oz = 56;
    const X = x => (x + ox) * sc, Z = z => (z + oz) * sc;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.roundRect(0, 0, cv.width, cv.height, 14); g.fill();
    for (const b of BRIDGES) {
      const gate = this.gates.find(q => q.b === b);
      const locked = gate && !gate.open;
      const A = ISLANDS[b.from], B = ISLANDS[b.to];
      g.strokeStyle = locked ? '#d8b3c9' : '#f0b27a'; g.lineWidth = 3; g.setLineDash(locked ? [3, 3] : []);
      g.beginPath(); g.moveTo(X(A.x), Z(A.z)); g.lineTo(X(B.x), Z(B.z)); g.stroke();
    }
    g.setLineDash([]);
    for (const k in ISLANDS) {
      const I = ISLANDS[k]; g.fillStyle = '#' + I.top.toString(16).padStart(6, '0');
      g.beginPath(); g.arc(X(I.x), Z(I.z), I.r * sc * 0.8, 0, 7); g.fill();
      const gm = ['puzzle', 'racer', 'arena', 'catch', 'hop'].includes(k);
      if (gm && Save.hasStar(k)) { g.font = '11px sans-serif'; g.textAlign = 'center'; g.fillText('⭐', X(I.x), Z(I.z) + 4); }
    }
    if (this.buddy && this.game.mp && this.game.mp.roam) {
      g.fillStyle = '#4aa8ff'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(X(this.bt.x), Z(this.bt.z), 4.5, 0, 7); g.fill(); g.stroke();
    }
    const P = this.player.position;
    g.fillStyle = '#ff5fa2'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(X(P.x), Z(P.z), 4.5, 0, 7); g.fill(); g.stroke();
  }

  updatePrompt() {
    const el = document.getElementById('prompt');
    if (!this.near) { el.classList.add('hidden'); return; }
    const it = this.near;
    this._v.set(it.npc ? it.npc.x : it.x, it.y, it.npc ? it.npc.z : it.z).project(this.camera);
    const w = innerWidth, h = innerHeight;
    el.style.left = ((this._v.x + 1) / 2 * w) + 'px';
    el.style.top = ((1 - this._v.y) / 2 * h) + 'px';
    const txt = `Ⓐ ${it.label}`;
    if (el.textContent !== txt) el.textContent = txt;
    el.classList.remove('hidden');
  }

  resize(w, h) { this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 55 : 50; this.camera.updateProjectionMatrix(); }
  render(renderer) { renderer.render(this.scene, this.camera); }

  // where to drop the player after returning from a minigame
  spawnFor(id) {
    const n = { puzzle: 'blockbun', racer: 'zoomi', arena: 'bumbo', catch: 'sprinkles', hop: 'hoppy' }[id];
    const npc = this.npcs.find(x => x.id === n);
    return npc ? { x: npc.x, z: npc.z + 2.2, yaw: Math.PI } : null;
  }
}

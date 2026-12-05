// Cute toon art kit: palette, cel-shaded materials, the Puffling character builder,
// label sprites, candy textures. Everything is procedural (no model files).
import * as THREE from 'three';
import { iconSvg } from './icons.js';

export const PAL = {
  pink: 0xffa8cc, hot: 0xff5fa2, mint: 0x9ff0d0, sky: 0x9fdcff, butter: 0xffe58a,
  lav: 0xc9b2ff, peach: 0xffc2a1, cream: 0xfff6ea, white: 0xffffff, ink: 0x3a2540,
  leaf: 0x6fd68a, choco: 0xb07a5e, red: 0xff6b7d, blue: 0x7aa8ff, gold: 0xffcf3f,
  grape: 0x9a7bff, lime: 0xc6f28a, cookie: 0xf2c48d,
};

let _grad;
export function gradientMap() {
  if (_grad) return _grad;
  const data = new Uint8Array([110, 190, 255]);
  _grad = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  _grad.minFilter = _grad.magFilter = THREE.NearestFilter;
  _grad.needsUpdate = true;
  return _grad;
}

const _mats = new Map();
export function toon(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  let m = _mats.get(key);
  if (!m) { m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...(extra || {}) }); _mats.set(key, m); }
  return m;
}

// shared geometries
export const GEO = {
  sph: new THREE.SphereGeometry(1, 20, 14),
  sphLo: new THREE.SphereGeometry(1, 12, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(1, 1, 14),
  circle: new THREE.CircleGeometry(1, 24),
};

export function mesh(geo, mat, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); return m;
}

export function setupLights(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffd6ea, 1.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-6, 14, 8);
  scene.add(sun);
  return { hemi, sun };
}

export function makeShadow(r = 0.5) {
  const m = new THREE.Mesh(GEO.circle, new THREE.MeshBasicMaterial({ color: 0x5a2a5e, transparent: true, opacity: 0.18, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); m.renderOrder = 1;
  return m;
}

/**
 * Build a Puffling: chibi critter with a big round head, tall shiny eyes, blush and a leaf sprout.
 * opts: color (head), accent (body), ears: 'round'|'bunny'|'none', hat: null|'cap'|'goggles'|'crown'|'helmet'|'bow', hatColor
 */
export function makePuffling(opts = {}) {
  const { color = PAL.cream, accent = PAL.pink, ears = 'round', hat = null, hatColor = PAL.hot, sprout = true, feet = PAL.cream } = opts;
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const headM = toon(color), bodyM = toon(accent), inkM = toon(PAL.ink), whiteM = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const torso = mesh(GEO.sph, bodyM, 0.3, 0.32, 0.28); torso.position.y = 0.45; rig.add(torso);
  const headG = new THREE.Group(); headG.position.y = 1.0; rig.add(headG);
  const head = mesh(GEO.sph, headM, 0.48, 0.42, 0.44); headG.add(head);

  for (const s of [-1, 1]) {
    const eye = mesh(GEO.sph, inkM, 0.055, 0.09, 0.03); eye.position.set(s * 0.15, 0.0, 0.41); headG.add(eye);
    const hl = mesh(GEO.sphLo, whiteM, 0.022); hl.position.set(s * 0.15 + 0.018, 0.035, 0.437); headG.add(hl);
    const cheek = mesh(GEO.sphLo, toon(0xff9bbf), 0.075, 0.04, 0.02); cheek.position.set(s * 0.27, -0.08, 0.355); headG.add(cheek);
    const arm = mesh(GEO.sph, headM, 0.1); arm.position.set(s * 0.31, 0.5, 0.05); rig.add(arm);
    const foot = mesh(GEO.sph, toon(feet), 0.12, 0.08, 0.16); foot.position.set(s * 0.14, 0.07, 0.03); rig.add(foot);
    if (ears === 'round') {
      const ear = mesh(GEO.sph, headM, 0.14); ear.position.set(s * 0.3, 0.34, -0.02); headG.add(ear);
      const inner = mesh(GEO.sphLo, toon(0xffb8d4), 0.08, 0.08, 0.04); inner.position.set(s * 0.3, 0.34, 0.1); headG.add(inner);
    } else if (ears === 'bunny') {
      const ear = mesh(GEO.sph, headM, 0.09, 0.3, 0.07); ear.position.set(s * 0.17, 0.6, -0.02); ear.rotation.z = -s * 0.18; headG.add(ear);
      const inner = mesh(GEO.sphLo, toon(0xffb8d4), 0.05, 0.22, 0.03); inner.position.set(s * 0.17, 0.6, 0.04); inner.rotation.z = -s * 0.18; headG.add(inner);
    }
  }
  const mouth = mesh(GEO.sphLo, inkM, 0.035, 0.018, 0.012); mouth.position.set(0, -0.1, 0.43); headG.add(mouth);

  if (sprout && !hat) {
    const stem = mesh(GEO.cyl, toon(PAL.leaf), 0.02, 0.16, 0.02); stem.position.y = 0.48; headG.add(stem);
    for (const s of [-1, 1]) {
      const leaf = mesh(GEO.sph, toon(PAL.leaf), 0.09, 0.03, 0.05); leaf.position.set(s * 0.08, 0.56, 0); leaf.rotation.z = s * 0.4; headG.add(leaf);
    }
  }
  if (hat === 'cap') {
    const dome = mesh(GEO.sph, toon(hatColor), 0.46, 0.3, 0.45); dome.position.set(0, 0.2, -0.02); headG.add(dome);
    const brim = mesh(GEO.cyl, toon(hatColor), 0.3, 0.03, 0.25); brim.position.set(0, 0.14, 0.38); headG.add(brim);
    const dot = mesh(GEO.sphLo, toon(PAL.white), 0.1, 0.1, 0.04); dot.position.set(0, 0.3, 0.38); headG.add(dot);
  } else if (hat === 'goggles') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 6, 24), toon(PAL.ink)); band.rotation.x = Math.PI / 2; band.position.y = 0.18; band.scale.set(1.02, 0.98, 1); headG.add(band);
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 16), toon(hatColor)); lens.position.set(s * 0.14, 0.22, 0.38); headG.add(lens);
      const glass = mesh(GEO.sphLo, toon(PAL.sky), 0.09, 0.09, 0.03); glass.position.set(s * 0.14, 0.22, 0.38); headG.add(glass);
    }
  } else if (hat === 'crown') {
    const band = mesh(GEO.cyl, toon(PAL.gold), 0.22, 0.12, 0.22); band.position.y = 0.45; headG.add(band);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      const sp = mesh(GEO.cone, toon(PAL.gold), 0.05, 0.14, 0.05); sp.position.set(Math.sin(a) * 0.19, 0.57, Math.cos(a) * 0.19); headG.add(sp);
    }
    const gem = mesh(GEO.sphLo, toon(PAL.hot), 0.05); gem.position.set(0, 0.46, 0.22); headG.add(gem);
  } else if (hat === 'helmet') {
    const dome = mesh(GEO.sph, toon(hatColor), 0.5, 0.36, 0.48); dome.position.set(0, 0.12, -0.03); headG.add(dome);
    const stripe = mesh(GEO.box, toon(PAL.white), 0.08, 0.05, 0.98); stripe.position.set(0, 0.47, -0.03); headG.add(stripe);
  } else if (hat === 'halo') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 24), toon(PAL.gold, { emissive: 0x6a5000 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.62; headG.add(ring);
    root.userData.halo = ring;
  } else if (hat === 'tophat') {
    const brim = mesh(GEO.cyl, toon(PAL.ink), 0.36, 0.03, 0.36); brim.position.y = 0.4; headG.add(brim);
    const tube = mesh(GEO.cyl, toon(PAL.ink), 0.22, 0.34, 0.22); tube.position.y = 0.58; headG.add(tube);
    const band = mesh(GEO.cyl, toon(hatColor), 0.225, 0.07, 0.225); band.position.y = 0.46; headG.add(band);
  } else if (hat === 'flower') {
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const pt = mesh(GEO.sph, toon(PAL.white), 0.09, 0.06, 0.05); pt.position.set(0.24 + Math.cos(a) * 0.1, 0.4 + Math.sin(a) * 0.1, 0.12); headG.add(pt); }
    const c = mesh(GEO.sphLo, toon(PAL.butter), 0.06); c.position.set(0.24, 0.4, 0.14); headG.add(c);
  } else if (hat === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 24, Math.PI), toon(PAL.ink)); band.position.y = 0.05; band.rotation.z = 0; headG.add(band);
    for (const sd of [-1, 1]) { const cup = mesh(GEO.cyl, toon(hatColor), 0.12, 0.1, 0.12); cup.rotation.z = Math.PI / 2; cup.position.set(sd * 0.47, 0.05, 0); headG.add(cup); }
  } else if (hat === 'wizard') {
    const brim = mesh(GEO.cyl, toon(PAL.grape), 0.44, 0.03, 0.44); brim.position.y = 0.36; headG.add(brim);
    const cone = mesh(GEO.cone, toon(PAL.grape), 0.3, 0.6, 0.3); cone.position.y = 0.68; cone.rotation.z = 0.12; headG.add(cone);
    const star = mesh(GEO.sphLo, toon(PAL.gold, { emissive: 0x6a5000 }), 0.06); star.position.set(0.0, 0.5, 0.29); headG.add(star);
  } else if (hat === 'beanie') {
    const dome = mesh(GEO.sph, toon(0x9fd8ff), 0.47, 0.3, 0.46); dome.position.set(0, 0.2, -0.02); headG.add(dome);
    const cuff = mesh(GEO.cyl, toon(PAL.white), 0.48, 0.09, 0.46); cuff.position.set(0, 0.12, -0.02); headG.add(cuff);
    const pom = mesh(GEO.sph, toon(PAL.white), 0.12); pom.position.y = 0.52; headG.add(pom);
  } else if (hat === 'antenna') {
    const stem = mesh(GEO.cyl, toon(PAL.ink), 0.015, 0.3, 0.015); stem.position.y = 0.58; headG.add(stem);
    const bulb = mesh(GEO.sph, toon(PAL.lime, { emissive: 0x2a6a10 }), 0.07); bulb.position.y = 0.76; headG.add(bulb);
    root.userData.antenna = bulb;
  } else if (hat === 'bow') {
    for (const s of [-1, 1]) {
      const loop = mesh(GEO.sph, toon(hatColor), 0.13, 0.09, 0.07); loop.position.set(s * 0.12, 0.42, 0.05); loop.rotation.z = s * 0.4; headG.add(loop);
    }
    const knot = mesh(GEO.sphLo, toon(hatColor), 0.06); knot.position.set(0, 0.42, 0.07); headG.add(knot);
  }

  const shadow = makeShadow(0.45); root.add(shadow);
  const feetArr = rig.children.filter(c => c.position.y < 0.1);
  const arms = rig.children.filter(c => Math.abs(c.position.x) > 0.3 && c.position.y > 0.4 && c.position.y < 0.6);

  let landSquash = 0;
  root.userData = {
    rig, headG, shadow,
    land() { landSquash = 1; },
    // t: time, speed: 0..1 horizontal speed fraction, airY: height above ground
    animate(t, speed = 0, airY = 0, dt = 0.016) {
      const walk = Math.min(1, speed);
      const ph = t * 14;
      rig.position.y = airY + Math.abs(Math.sin(ph)) * 0.08 * walk + Math.sin(t * 2.2) * 0.012;
      feetArr.forEach((f, i) => { f.position.z = 0.03 + Math.sin(ph + i * Math.PI) * 0.12 * walk; f.position.y = 0.07 + Math.max(0, Math.sin(ph + i * Math.PI)) * 0.06 * walk; });
      arms.forEach((a, i) => { a.position.z = 0.05 - Math.sin(ph + i * Math.PI) * 0.08 * walk; a.position.y = 0.5 + (airY > 0.05 ? 0.12 : 0); });
      headG.rotation.z = Math.sin(ph * 0.5) * 0.06 * walk;
      const ud = root.userData;
      if (ud.halo) { ud.halo.position.y = 0.62 + Math.sin(t * 3) * 0.025; ud.halo.rotation.z = Math.sin(t * 2) * 0.12; }
      if (ud.antenna) { ud.antenna.position.x = Math.sin(t * 4) * 0.04; ud.antenna.scale.setScalar(1 + Math.sin(t * 6) * 0.15); }
      landSquash = Math.max(0, landSquash - dt * 5);
      const sq = Math.sin(landSquash * Math.PI) * 0.18;
      rig.scale.set(1 + sq, 1 - sq, 1 + sq);
      shadow.position.y = 0.02 - root.position.y + (root.userData.groundY || 0);
      const ss = Math.max(0.3, 1 - airY * 0.25);
      shadow.scale.setScalar(0.45 * ss);
    },
  };
  return root;
}

// Text label sprite (signs, gates)
export function makeLabel(text, { bg = '#ffffff', fg = '#6a2a63', scale = 1, border = '#ffb6d9' } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = '700 64px Fredoka, ui-rounded, system-ui, sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 70;
  c.width = Math.max(128, w); c.height = 112;
  ctx.font = font;
  ctx.fillStyle = border; roundRect(ctx, 0, 0, c.width, c.height, 46); ctx.fill();
  ctx.fillStyle = bg; roundRect(ctx, 7, 7, c.width - 14, c.height - 14, 40); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const svg = iconSvg(text);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  if (svg) {
    const img = new Image(); img.onload = () => { ctx.drawImage(img, c.width / 2 - 36, c.height / 2 - 36, 72, 72); tex.needsUpdate = true; };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="72" height="72" '));
  } else ctx.fillText(text, c.width / 2, c.height / 2 + 4);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  const h = 0.9 * scale; s.scale.set(h * c.width / c.height, h, 1);
  return s;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function stripeTex(c1 = '#ffffff', c2 = '#ff6b8a', n = 4, diagonal = true) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = c1; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = c2;
  const w = 64 / n;
  for (let i = -n; i < n * 2; i += 2) {
    ctx.beginPath();
    if (diagonal) { ctx.moveTo(i * w, 0); ctx.lineTo(i * w + w, 0); ctx.lineTo(i * w + w + 64, 64); ctx.lineTo(i * w + 64, 64); }
    else { ctx.rect(0, i * w, 64, w); }
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function checkerTex(c1 = '#ffffff', c2 = '#3a2540', n = 8) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d'); const s = 64 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { ctx.fillStyle = (x + y) % 2 ? c2 : c1; ctx.fillRect(x * s, y * s, s, s); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Puffy 5-point star mesh
let _starGeo;
export function starGeometry() {
  if (_starGeo) return _starGeo;
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.45 : 1, a = i / 10 * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  _starGeo = new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 3 });
  _starGeo.center();
  return _starGeo;
}

export function makeStar(scale = 1) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(starGeometry(), toon(PAL.gold, { emissive: 0x6a4a00 }));
  g.add(m);
  for (const s of [-1, 1]) {
    const eye = mesh(GEO.sphLo, toon(PAL.ink), 0.07, 0.13, 0.05); eye.position.set(s * 0.2, 0.08, 0.27); g.add(eye);
  }
  g.scale.setScalar(scale);
  return g;
}

// Lollipop tree
export function makeLollipop(color, h = 2) {
  const g = new THREE.Group();
  const stick = mesh(GEO.cyl, toon(PAL.white), 0.09, h, 0.09); stick.position.y = h / 2; g.add(stick);
  const top = mesh(GEO.sph, toon(color), 0.85, 0.85, 0.5); top.position.y = h + 0.5; g.add(top);
  const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.1, 6, 20), toon(PAL.white)); swirl.position.set(0, h + 0.5, 0.42); g.add(swirl);
  const swirl2 = swirl.clone(); swirl2.position.z = -0.42; g.add(swirl2);
  return g;
}

export function makeMushroom(capColor = PAL.red, s = 1) {
  const g = new THREE.Group();
  const stem = mesh(GEO.cyl, toon(PAL.cream), 0.45 * s, 1.1 * s, 0.45 * s); stem.position.y = 0.55 * s; g.add(stem);
  const cap = mesh(GEO.sph, toon(capColor), 1.0 * s, 0.6 * s, 1.0 * s); cap.position.y = 1.15 * s; g.add(cap);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const d = mesh(GEO.sphLo, toon(PAL.white), 0.18 * s, 0.1 * s, 0.18 * s);
    d.position.set(Math.cos(a) * 0.62 * s, 1.47 * s, Math.sin(a) * 0.62 * s); g.add(d);
  }
  const top = mesh(GEO.sphLo, toon(PAL.white), 0.22 * s, 0.08 * s, 0.22 * s); top.position.y = 1.75 * s; g.add(top);
  return g;
}

export function makeCloud(s = 1) {
  const g = new THREE.Group();
  const m = toon(PAL.white);
  [[0, 0, 0, 1.4], [1.3, -0.2, 0.1, 1.0], [-1.3, -0.2, -0.1, 1.1], [0.5, 0.6, 0, 0.9], [-0.6, 0.5, 0.2, 0.8]].forEach(([x, y, z, r]) => {
    const p = mesh(GEO.sphLo, m, r); p.position.set(x, y, z); g.add(p);
  });
  g.scale.setScalar(s);
  return g;
}

export const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * t;
};
export const wrapAngle = a => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export function seededRandom(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

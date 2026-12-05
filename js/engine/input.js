// Unified input: floating touch joystick + A/B buttons + keyboard.
// Every game reads Input.move / Input.down / Input.pressed, so a remote (P2P)
// controller can later produce the exact same shape of data.

const RADIUS = 52;

export const Input = {
  move: { x: 0, y: 0 },          // x: right +, y: up/forward +
  down: { a: false, b: false },   // held
  pressed: { a: false, b: false },// went down this frame
  _touch: { x: 0, y: 0 },
  _keys: new Set(),
  _joyId: null,
  _origin: null,

  init() {
    const zone = document.getElementById('joyZone');
    const base = document.getElementById('joyBase');
    const knob = document.getElementById('joyKnob');
    this._base = base; this._knob = knob;

    zone.addEventListener('pointerdown', e => {
      if (this._joyId !== null) this.releaseStick();   // a stale/lost touch must never block a new one
      this._joyId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const r = zone.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      this._origin = { x: e.clientX, y: e.clientY };
      base.style.left = x + 'px'; base.style.right = 'auto'; base.style.top = y + 'px'; base.style.bottom = 'auto';
      base.classList.add('active');
      this._setKnob(0, 0);
    });
    const moveJoy = e => {
      if (e.pointerId !== this._joyId) return;
      let dx = e.clientX - this._origin.x, dy = e.clientY - this._origin.y;
      const d = Math.hypot(dx, dy);
      if (d > RADIUS) { dx *= RADIUS / d; dy *= RADIUS / d; }
      this._setKnob(dx, dy);
      this._touch.x = dx / RADIUS; this._touch.y = -dy / RADIUS;
    };
    const endJoy = e => { if (e.pointerId === this._joyId) this.releaseStick(); };
    zone.addEventListener('pointermove', moveJoy);
    zone.addEventListener('pointerup', endJoy);
    zone.addEventListener('pointercancel', endJoy);
    zone.addEventListener('lostpointercapture', endJoy);
    // iOS can drop a touch without telling the element (calls, app switches, rotation, edge swipes).
    // Listen globally and release everything whenever the page changes state or no fingers remain.
    addEventListener('pointerup', endJoy, true);
    addEventListener('pointercancel', endJoy, true);
    const releaseTouches = e => { if (!e.touches || e.touches.length === 0) this.releaseAll(); };
    document.addEventListener('touchend', releaseTouches, true);
    document.addEventListener('touchcancel', () => this.releaseAll(), true);
    document.addEventListener('visibilitychange', () => this.releaseAll());
    for (const ev of ['pagehide', 'pageshow', 'orientationchange', 'resize', 'focus']) addEventListener(ev, () => this.releaseAll());

    this.bindButton(document.getElementById('btnA'), 'a');
    this.bindButton(document.getElementById('btnB'), 'b');

    const keyMap = { ' ': 'a', 'Enter': 'a', 'z': 'a', 'j': 'a', 'Shift': 'b', 'x': 'b', 'k': 'b' };
    addEventListener('keydown', e => {
      if (e.repeat) return;
      this._keys.add(e.key);
      const btn = keyMap[e.key] || keyMap[e.key.toLowerCase?.()];
      if (btn) { this.down[btn] = true; this.pressed[btn] = true; }
    });
    addEventListener('keyup', e => {
      this._keys.delete(e.key);
      const btn = keyMap[e.key] || keyMap[e.key.toLowerCase?.()];
      if (btn) this.down[btn] = false;
    });
    addEventListener('blur', () => this.releaseAll());

    // Stop iOS rubber-banding / double-tap zoom
    document.addEventListener('touchmove', e => { if (e.target.closest && e.target.closest('.scroll')) return; e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', e => e.preventDefault());
    document.addEventListener('gesturestart', e => e.preventDefault());
  },

  bindButton(el, name) {
    const on = e => { e.preventDefault(); el.classList.add('down'); this.down[name] = true; this.pressed[name] = true; };
    const off = () => { el.classList.remove('down'); this.down[name] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  },

  releaseStick() {
    this._joyId = null; this._touch.x = 0; this._touch.y = 0;
    if (!this._base) return;
    this._base.classList.remove('active');
    this._base.style.left = ''; this._base.style.right = ''; this._base.style.top = ''; this._base.style.bottom = '';
    this._setKnob(0, 0);
  },
  releaseAll() {
    this.releaseStick(); this._keys.clear();
    this.down.a = this.down.b = false; this.pressed.a = this.pressed.b = false;
    for (const id of ['btnA', 'btnB']) { const el = document.getElementById(id); el && el.classList.remove('down'); }
  },

  _setKnob(dx, dy) { this._knob.style.transform = `translate(${dx}px,${dy}px)`; },

  // call once per frame before game logic
  update() {
    let kx = 0, ky = 0;
    const k = this._keys;
    if (k.has('ArrowLeft') || k.has('a') || k.has('A')) kx -= 1;
    if (k.has('ArrowRight') || k.has('d') || k.has('D')) kx += 1;
    if (k.has('ArrowUp') || k.has('w') || k.has('W')) ky += 1;
    if (k.has('ArrowDown') || k.has('s') || k.has('S')) ky -= 1;
    if (kx || ky) {
      const d = Math.hypot(kx, ky); this.move.x = kx / d; this.move.y = ky / d;
    } else { this.move.x = this._touch.x; this.move.y = this._touch.y; }
  },

  // call once per frame after game logic
  endFrame() { this.pressed.a = false; this.pressed.b = false; },

  reset() { this.releaseAll(); },

  // mode: 'world' | 'stick' (joystick + buttons) | 'none'
  setMode(mode, labels = {}) {
    const c = document.getElementById('controls');
    c.classList.toggle('hidden', mode === 'none');
    this.setLabels(labels.a ?? 'Jump', labels.b === undefined ? 'Run' : labels.b);
    this.reset();
  },

  setLabels(a, b) {
    const A = document.getElementById('btnA'), B = document.getElementById('btnB');
    if (a !== undefined && A.textContent !== a) A.textContent = a;
    if (b === null) B.classList.add('hidden');
    else if (b !== undefined) { B.classList.remove('hidden'); if (B.textContent !== b) B.textContent = b; }
  },

  // snapshot used by controllers (local now, remote later)
  snapshot() {
    return { x: this.move.x, y: this.move.y, a: this.down.a, b: this.down.b, ap: this.pressed.a, bp: this.pressed.b };
  },
};

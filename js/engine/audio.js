// Tiny WebAudio synth: chirpy SFX + chord-based chiptune loops. No audio files needed.

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

const TRACKS = {
  // prog = chord roots (MIDI), q = chord quality per bar, lead = 16-step arp pattern (index into chord tones, -1 rest)
  world:  { bpm: 112, prog: [60, 65, 57, 67], q: ['M', 'M', 'm', 'M'], lead: [0, -1, 2, 1, 3, -1, 2, -1, 4, 3, 2, -1, 1, -1, 2, -1], wave: 'triangle', bassWave: 'sine' },
  puzzle: { bpm: 138, prog: [57, 53, 60, 55], q: ['m', 'M', 'M', 'M'], lead: [0, 2, 4, 2, 3, 2, 1, -1, 0, 2, 4, 5, 4, 2, 1, -1], wave: 'square', bassWave: 'triangle' },
  race:   { bpm: 156, prog: [62, 60, 58, 60], q: ['M', 'M', 'M', 'M'], lead: [0, 0, 2, -1, 3, 2, 4, -1, 0, 0, 2, -1, 5, 4, 3, 2], wave: 'square', bassWave: 'triangle' },
  arena:  { bpm: 128, prog: [64, 60, 62, 59], q: ['m', 'M', 'M', 'm'], lead: [0, -1, 4, -1, 2, 3, 4, -1, 5, -1, 4, 2, 3, -1, 1, -1], wave: 'sawtooth', bassWave: 'triangle' },
  title:  { bpm: 100, prog: [65, 60, 62, 58], q: ['M', 'M', 'm', 'M'], lead: [2, -1, 1, -1, 0, -1, 1, 2, 4, -1, 3, -1, 2, -1, -1, -1], wave: 'triangle', bassWave: 'sine' },
};

function chordTones(root, q) {
  const third = q === 'm' ? 3 : 4;
  return [root, root + third, root + 7, root + 12, root + 12 + third, root + 19];
}

export const Audio = {
  ctx: null, master: null, sfxGain: null, musicGain: null,
  muted: localStorage.getItem('pp-muted') === '1',
  _timer: null, _track: null, vm: 1, vs: 1,

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.5 * this.vs; this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.22 * this.vm; this.musicGain.connect(this.master);
      // iOS: play a silent buffer to fully unlock
      const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.ctx.destination); s.start(0);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  setMuted(m) {
    this.muted = m; localStorage.setItem('pp-muted', m ? '1' : '0');
    if (this.master) this.master.gain.value = m ? 0 : 1;
  },
  setVolumes(music, sfx) {
    this.vm = music; this.vs = sfx;
    if (this.musicGain) this.musicGain.gain.value = 0.22 * music;
    if (this.sfxGain) this.sfxGain.gain.value = 0.5 * sfx;
  },
  toggleMute() { this.setMuted(!this.muted); return this.muted; },

  tone(freq, dur, { type = 'square', vol = 0.25, slide = 0, delay = 0, out = null, attack = 0.005 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },

  noise(dur, { vol = 0.2, delay = 0, freq = 1200 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.sfxGain); s.start(t);
  },

  sfx(name) {
    if (!this.ctx) return;
    const T = (f, d, o) => this.tone(f, d, o);
    switch (name) {
      case 'jump': T(420, 0.16, { type: 'square', vol: 0.12, slide: 500 }); break;
      case 'land': T(140, 0.07, { type: 'sine', vol: 0.15, slide: -60 }); break;
      case 'coin': T(988, 0.07, { vol: 0.12 }); T(1319, 0.18, { vol: 0.12, delay: 0.07 }); break;
      case 'talk': T(600 + Math.random() * 250, 0.04, { type: 'triangle', vol: 0.1 }); break;
      case 'click': T(760, 0.06, { type: 'triangle', vol: 0.18 }); break;
      case 'star': [72, 76, 79, 84, 88].forEach((n, i) => T(midi(n), 0.22, { type: 'triangle', vol: 0.2, delay: i * 0.08 })); break;
      case 'unlock': [67, 71, 74, 79].forEach((n, i) => T(midi(n), 0.3, { type: 'square', vol: 0.1, delay: i * 0.1 })); break;
      case 'pad': T(midi(76), 0.15, { type: 'triangle', vol: 0.18 }); T(midi(83), 0.2, { type: 'triangle', vol: 0.12, delay: 0.05 }); break;
      case 'padoff': T(midi(64), 0.15, { type: 'triangle', vol: 0.15 }); break;
      case 'tick': T(880, 0.12, { type: 'square', vol: 0.12 }); break;
      case 'go': T(1320, 0.45, { type: 'square', vol: 0.14 }); break;
      case 'boing': T(260, 0.22, { type: 'sine', vol: 0.3, slide: 380 }); break;
      case 'bump': T(180, 0.14, { type: 'square', vol: 0.15, slide: -90 }); this.noise(0.08, { vol: 0.12 }); break;
      case 'dash': this.noise(0.18, { vol: 0.15, freq: 2400 }); T(300, 0.15, { type: 'sawtooth', vol: 0.06, slide: 300 }); break;
      case 'fall': T(700, 0.7, { type: 'triangle', vol: 0.18, slide: -600 }); break;
      case 'crack': this.noise(0.12, { vol: 0.12, freq: 900 }); break;
      case 'move': T(520, 0.03, { type: 'square', vol: 0.05 }); break;
      case 'rotate': T(660, 0.04, { type: 'triangle', vol: 0.1 }); break;
      case 'drop': T(160, 0.1, { type: 'square', vol: 0.15, slide: -60 }); break;
      case 'clear': [72, 76, 79].forEach((n, i) => T(midi(n), 0.2, { type: 'square', vol: 0.1, delay: i * 0.05 })); break;
      case 'quad': [72, 76, 79, 84, 88, 91].forEach((n, i) => T(midi(n), 0.25, { type: 'square', vol: 0.1, delay: i * 0.05 })); break;
      case 'garbage': T(110, 0.25, { type: 'sawtooth', vol: 0.12, slide: -40 }); break;
      case 'attack': T(500, 0.25, { type: 'sawtooth', vol: 0.08, slide: 900 }); break;
      case 'item': for (let i = 0; i < 6; i++) T(800 + i * 140, 0.05, { type: 'square', vol: 0.06, delay: i * 0.04 }); break;
      case 'boost': T(300, 0.5, { type: 'sawtooth', vol: 0.1, slide: 900 }); break;
      case 'spin': for (let i = 0; i < 4; i++) T(600 - i * 90, 0.08, { type: 'square', vol: 0.1, delay: i * 0.07 }); break;
      case 'throw': T(900, 0.2, { type: 'triangle', vol: 0.15, slide: 600 }); break;
      case 'win': [60, 64, 67, 72, 67, 72, 76, 79].forEach((n, i) => T(midi(n + 12), 0.24, { type: 'square', vol: 0.11, delay: i * 0.11 })); break;
      case 'lose': [67, 64, 60, 55].forEach((n, i) => T(midi(n), 0.35, { type: 'triangle', vol: 0.18, delay: i * 0.18 })); break;
      case 'lap': T(midi(84), 0.12, { vol: 0.12 }); T(midi(88), 0.25, { vol: 0.12, delay: 0.12 }); break;
    }
  },

  music(name) {
    if (!this.ctx) return;
    if (this._track === name) return;
    this.stopMusic();
    const tr = TRACKS[name]; if (!tr) return;
    this._track = name;
    const stepDur = 60 / tr.bpm / 4;
    let step = 0, next = this.ctx.currentTime + 0.1;
    const schedule = () => {
      if (next < this.ctx.currentTime - 0.1) next = this.ctx.currentTime + 0.05; // tab was asleep
      while (next < this.ctx.currentTime + 0.15) {
        const bar = Math.floor(step / 16) % tr.prog.length;
        const s = step % 16;
        const tones = chordTones(tr.prog[bar], tr.q[bar]);
        const li = tr.lead[s];
        const delay = next - this.ctx.currentTime;
        if (li >= 0) this.tone(midi(tones[li] + 12), stepDur * 1.6, { type: tr.wave, vol: 0.09, delay, out: this.musicGain });
        if (s % 4 === 0) this.tone(midi(tones[0] - 24 + (s === 8 ? 7 : 0)), stepDur * 3, { type: tr.bassWave, vol: 0.22, delay, out: this.musicGain });
        if (s % 8 === 4) this.tone(midi(tones[1]), stepDur * 1.2, { type: 'triangle', vol: 0.05, delay, out: this.musicGain });
        step++; next += stepDur;
      }
    };
    schedule();
    this._timer = setInterval(schedule, 40);
  },

  stopMusic() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null; this._track = null;
  },
};

// Settings sheet: music / sound-effect volume and a left-handed control layout.
import { Save } from './save.js';
import { Audio } from './audio.js';

const $ = id => document.getElementById(id);

export const Settings = {
  get() { const s = Save.data.settings || (Save.data.settings = {}); if (s.music == null) s.music = 1; if (s.sfx == null) s.sfx = 1; if (s.lefty == null) s.lefty = false; return s; },
  apply() {
    const s = this.get();
    Audio.setVolumes(s.music, s.sfx);
    document.body.classList.toggle('lefty', !!s.lefty);
  },
  init() {
    this.apply();
    const s = this.get();
    $('setMusic').oninput = e => { s.music = +e.target.value / 100; this.apply(); };
    $('setSfx').oninput = e => { s.sfx = +e.target.value / 100; this.apply(); };
    $('setSfx').onchange = () => { Audio.unlock(); Audio.sfx('coin'); Save.write(); };
    $('setMusic').onchange = () => Save.write();
    $('setLefty').onclick = () => { s.lefty = !s.lefty; this.apply(); this.refresh(); Save.write(); Audio.sfx('click'); };
    $('setClose').onclick = () => { $('settings').classList.add('hidden'); Save.write(); Audio.sfx('click'); };
  },
  refresh() {
    const s = this.get();
    $('setMusic').value = Math.round(s.music * 100); $('setSfx').value = Math.round(s.sfx * 100);
    $('setLefty').textContent = `Left-handed layout: ${s.lefty ? 'On' : 'Off'}`;
  },
  open() { this.refresh(); $('settings').classList.remove('hidden'); },
};

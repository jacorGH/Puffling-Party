import { Audio } from './audio.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));

export const UI = {
  modal: false, // true while a dialog/results/pause is open (freezes player control)

  setHud({ stars, coins }) {
    if (stars !== undefined) $('hudStars').textContent = stars;
    if (coins !== undefined) $('hudCoins').textContent = coins;
  },
  showHud(on) { $('hud').classList.toggle('hidden', !on); },

  _toastT: null,
  toast(text, ms = 2200) {
    const t = $('toast'); t.textContent = text; t.classList.add('show');
    clearTimeout(this._toastT); this._toastT = setTimeout(() => t.classList.remove('show'), ms);
  },

  // Speech bubble with typewriter text. pages: string | string[]; choices on last page.
  dialog({ name = '', pages, choices = null, onClose = null }) {
    pages = Array.isArray(pages) ? pages : [pages];
    const d = $('dialog'), nameEl = d.querySelector('.dlg-name'), textEl = d.querySelector('.dlg-text'), ch = d.querySelector('.dlg-choices');
    this.modal = true;
    d.classList.remove('hidden');
    nameEl.textContent = name; nameEl.style.display = name ? '' : 'none';
    let page = 0, typing = null, full = '';
    const close = () => {
      d.classList.add('hidden'); d.onpointerup = null; clearInterval(typing);
      setTimeout(() => { this.modal = false; }, 60);
    };
    const showPage = () => {
      full = pages[page]; let i = 0; textEl.textContent = ''; ch.innerHTML = '';
      clearInterval(typing);
      typing = setInterval(() => {
        i += 2; textEl.textContent = full.slice(0, i);
        if (i % 4 === 0) Audio.sfx('talk');
        if (i >= full.length) { clearInterval(typing); typing = null; finishPage(); }
      }, 28);
    };
    const finishPage = () => {
      textEl.textContent = full;
      ch.innerHTML = '';
      if (page < pages.length - 1) { ch.innerHTML = '<span class="dlg-more">▼ tap</span>'; return; }
      const list = choices || [{ label: 'OK', primary: true }];
      for (const c of list) {
        const b = document.createElement('button');
        b.className = 'btn' + (c.primary ? ' primary' : ''); b.textContent = c.label;
        b.onpointerup = e => { e.stopPropagation(); Audio.sfx('click'); close(); c.cb && c.cb(); onClose && onClose(); };
        ch.appendChild(b);
      }
    };
    d.onpointerup = e => {
      if (e.target.closest('button')) return;
      if (typing) { clearInterval(typing); typing = null; finishPage(); return; }
      if (page < pages.length - 1) { page++; showPage(); }
    };
    // keyboard: Space/Enter advances, then picks the first (primary) choice
    const onKey = e => {
      if (d.classList.contains('hidden')) { removeEventListener('keydown', onKey); return; }
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault();
      if (e.key === 'Escape') { const btns = ch.querySelectorAll('.btn'); btns[btns.length - 1]?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); return; }
      if (typing || page < pages.length - 1) d.onpointerup({ target: d });
      else ch.querySelector('.btn')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    };
    setTimeout(() => addEventListener('keydown', onKey), 0);
    showPage();
    return close;
  },

  async wipe(mid) {
    const w = $('wipe');
    w.classList.add('on'); await wait(480);
    await mid?.();
    await wait(120);
    w.classList.remove('on'); await wait(400);
  },

  async countdown() {
    const c = $('countdown');
    for (const n of ['3', '2', '1']) {
      c.innerHTML = `<span class="n">${n}</span>`; Audio.sfx('tick'); await wait(700);
    }
    c.innerHTML = '<span class="n">GO!</span>'; Audio.sfx('go');
    setTimeout(() => { c.innerHTML = ''; }, 800);
  },

  // buttons: [{label, primary, cb}]
  results({ title, sub = '', reward = '', buttons }) {
    const r = $('results');
    this.modal = true;
    r.querySelector('.res-title').textContent = title;
    r.querySelector('.res-sub').textContent = sub;
    r.querySelector('.res-reward').innerHTML = reward;
    const box = r.querySelector('.res-btns'); box.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn' + (b.primary ? ' primary' : ''); el.textContent = b.label;
      el.onclick = () => { Audio.sfx('click'); if (!b.keep) { r.classList.add('hidden'); this.modal = false; } b.cb(); };
      box.appendChild(el);
    }
    r.classList.remove('hidden');
    r.querySelector('.card').classList.remove('pop'); void r.offsetWidth; r.querySelector('.card').classList.add('pop');
  },

  // Yes/No box drawn above everything (leaves whatever is underneath untouched).
  confirm({ title, sub, yes = 'Yes', no = 'Stay', onYes }) {
    let el = $('confirmLeave'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'confirmLeave';
    el.innerHTML = '<div class="card"><h3></h3><p></p><button class="btn danger" data-y></button><button class="btn primary" data-n></button></div>';
    el.querySelector('h3').textContent = title; el.querySelector('p').textContent = sub;
    el.querySelector('[data-y]').textContent = yes; el.querySelector('[data-n]').textContent = no;
    el.querySelector('[data-y]').onclick = () => { Audio.sfx('click'); el.remove(); onYes(); };
    el.querySelector('[data-n]').onclick = () => { Audio.sfx('click'); el.remove(); };
    document.body.appendChild(el);
  },

  closeDialog() { const d = $('dialog'); d.classList.add('hidden'); d.onpointerup = null; },

  hideResults() { $('results').classList.add('hidden'); this.modal = false; },

  // real pixel values of the iPhone notch / home-bar insets
  safeInsets() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.appendChild(d);
    const cs = getComputedStyle(d);
    const r = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
    d.remove(); return r;
  },

  confetti(n = 46) {
    const cols = ['#ff5fa2', '#ffcf3f', '#7fd4ff', '#8ff0cf', '#c39bff', '#ffa3cf'];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i'); c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % cols.length];
      c.style.animationDuration = 1.6 + Math.random() * 1.6 + 's'; c.style.animationDelay = Math.random() * 0.4 + 's';
      c.style.width = c.style.height = 6 + Math.random() * 8 + 'px'; c.style.borderRadius = Math.random() < 0.5 ? '50%' : '2px';
      document.body.appendChild(c); setTimeout(() => c.remove(), 3800);
    }
  },

  ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th'); },
};

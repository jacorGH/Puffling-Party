// Co-op social layer: quick chat, free-text chat, gifting and an any-game picker.
// All incoming data is treated as untrusted: strings are cleaned and capped, ids are checked
// against the real item lists, and chat/gifts are rate-limited.
import { Save } from '../engine/save.js';
import { Audio } from '../engine/audio.js';
import { UI } from '../engine/ui.js';
import { ITEM_LISTS } from '../engine/shop.js';

export const QUICK = ['Hi! 👋', 'Nice one!', 'Good game!', 'Follow me!', 'Wait for me!', 'Play a game?', 'Rematch!', 'Oops!', 'Thank you!', 'Brb', 'Wow!', 'Let\'s go!'];
export const MAX_CHAT = 28;
const COIN_GIFTS = [5, 10, 25];
const $ = id => document.getElementById(id);

export function cleanText(s, max = MAX_CHAT) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f<>&"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export const Social = {
  game: null, tab: 'chat', _lastIn: 0, _lastOut: 0, _lastGift: 0,

  init(game) {
    this.game = game;
    const el = $('social');
    $('socialClose').onclick = () => this.close();
    el.querySelector('.soc-tabs').onclick = e => { const b = e.target.closest('button[data-tab]'); if (b) { Audio.sfx('click'); this.show(b.dataset.tab); } };
    el.querySelector('.soc-body').onclick = e => this.onBody(e);
    el.querySelector('.soc-body').addEventListener('keydown', e => { if (e.key === 'Enter') { if (e.target.id === 'chatIn') this.sendTyped(); else if (e.target.id === 'nameIn') this.saveName(); } });
  },

  get live() { return this.game.mp && this.game.net.connected; },
  open(tab = 'chat', force = false) {
    if (!this.live || (UI.modal && !force)) return;
    this._prevModal = UI.modal; UI.modal = true; $('social').classList.remove('hidden'); this.show(tab);
  },
  close() {
    if ($('social').classList.contains('hidden')) return;
    $('social').classList.add('hidden'); Audio.sfx('click');
    const keep = this._prevModal; this._prevModal = false;
    setTimeout(() => { UI.modal = keep; }, 80);
  },
  hide() { $('social').classList.add('hidden'); },

  show(tab) {
    this.tab = tab;
    const el = $('social'), body = el.querySelector('.soc-body'), g = this.game;
    el.querySelectorAll('.soc-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const who = g.oppName || 'your friend';
    if (tab === 'chat') {
      body.innerHTML = `<div class="soc-grid">${QUICK.map(q => `<button class="soc-q" data-q="${q}">${q}</button>`).join('')}</div>
        <div class="soc-row"><input id="chatIn" maxlength="${MAX_CHAT}" placeholder="Type a message…" autocomplete="off" enterkeyhint="send"><button class="soc-send" data-act="send">Send</button></div>
        <div class="shop-title">Your name</div>
        <div class="soc-row"><input id="nameIn" maxlength="12" placeholder="Your name" value="${cleanText(Save.data.name, 12)}" autocomplete="off" enterkeyhint="done"><button class="soc-send" data-act="name">Save</button></div>`;
    } else if (tab === 'gift') {
      const items = [];
      for (const kind in ITEM_LISTS) for (const it of ITEM_LISTS[kind]) {
        if (it.cost === 0 || !Save.owns(`${kind}:${it.id}`)) continue;
        const face = kind === 'color' ? `<span class="shop-sw" style="background:${it.hex}"></span>` : `<span class="shop-ico">${it.icon}</span>`;
        items.push(`<button class="shop-item" data-gk="${kind}" data-gid="${it.id}">${face}<span class="shop-name">${it.name}</span><span class="shop-price">Gift</span></button>`);
      }
      body.innerHTML = `<div class="shop-title">Gift to ${who}</div>
        <div class="shop-grid">${items.join('') || '<div class="soc-empty">Buy something at Bea\'s Boutique first, then you can share it!</div>'}</div>
        <div class="shop-title">Coins 🪙 <small>(you have ${Save.data.coins})</small></div>
        <div class="soc-grid">${COIN_GIFTS.map(n => `<button class="soc-q" data-coins="${n}"${Save.data.coins < n ? ' disabled' : ''}>🪙 ${n}</button>`).join('')}</div>`;
    } else {
      const ids = g.unlockedGameIds();
      body.innerHTML = `<div class="shop-title">Start a game together</div><div class="soc-grid">${ids.map(id => `<button class="soc-q big" data-game="${id}">${g.gameInfo(id).icon} ${g.gameInfo(id).title}</button>`).join('')}</div>`;
    }
  },

  onBody(e) {
    const g = this.game, b = e.target.closest('button'); if (!b || !this.live) return;
    if (b.dataset.q) this.sendChat(b.dataset.q);
    else if (b.dataset.act === 'send') this.sendTyped();
    else if (b.dataset.act === 'name') this.saveName();
    else if (b.dataset.gk) this.sendGift({ t: 'gift', k: b.dataset.gk, id: b.dataset.gid });
    else if (b.dataset.coins) this.sendGift({ t: 'gift', k: 'coins', n: +b.dataset.coins });
    else if (b.dataset.game) { this.close(); g.roamPlay(b.dataset.game); }
  },

  saveName() {
    const i = $('nameIn'); if (!i || !this.live) return;
    const n = cleanText(i.value, 12); if (!n) { UI.toast('Type a name first'); return; }
    Save.data.name = n; Save.write(); this.game.net.send({ t: 'name', name: n });
    UI.toast(`You're now ${n}! ✨`); Audio.sfx('unlock'); this.close();
  },
  onName(msg) {
    const n = cleanText(msg && msg.name, 12); if (!n) return;
    const old = this.game.oppName; this.game.oppName = n;
    this.game.world.setBuddyName(n);
    if (old && old !== n) UI.toast(`${old} is now ${n}`, 2500);
  },
  sendTyped() { const i = $('chatIn'); if (!i) return; const v = i.value; i.value = ''; this.sendChat(v); },
  sendChat(raw) {
    const m = cleanText(raw); if (!m || !this.live) return;
    const now = performance.now(); if (now - this._lastOut < 500) return; this._lastOut = now;
    this.game.net.send({ t: 'chat', m });
    if (this.game.state === 'world') this.game.world.say(m, this.game.world.player, false); else UI.toast(`You: ${m}`, 1800);
    this.close();
  },
  onChat(msg) {
    const m = cleanText(msg && msg.m); if (!m) return;
    const now = performance.now(); if (now - this._lastIn < 400) return; this._lastIn = now;
    const g = this.game, name = g.oppName || 'Friend';
    if (g.state === 'world' && g.world.buddy) g.world.say(m, g.world.buddy, true);
    else UI.toast(`${name}: ${m}`, 2800);
    Audio.sfx('unlock');
  },

  sendGift(msg) {
    const g = this.game;
    if (msg.k === 'coins') {
      if (!COIN_GIFTS.includes(msg.n) || Save.data.coins < msg.n) return;
      Save.data.coins -= msg.n; Save.write(); UI.setHud({ coins: Save.data.coins });
      UI.toast(`Sent 🪙 ${msg.n} to ${g.oppName || 'your friend'}!`);
    } else {
      if (!Save.owns(`${msg.k}:${msg.id}`)) return;
      UI.toast(`Sent a gift to ${g.oppName || 'your friend'}! 🎁`);
    }
    g.net.send(msg); Audio.sfx('win');
    g.world.giftFx(g.world.player);
    this.show(this.tab);
  },
  onGift(msg) {
    const now = performance.now(); if (now - this._lastGift < 700) return; this._lastGift = now;
    const g = this.game, from = g.oppName || 'Your friend';
    if (msg.k === 'coins') {
      const n = msg.n | 0; if (![5, 10, 25].includes(n)) return;
      Save.addCoins(n); UI.setHud({ coins: Save.data.coins });
      UI.toast(`${from} gifted you 🪙 ${n}!`, 3200);
    } else {
      const list = Object.hasOwn(ITEM_LISTS, msg.k) ? ITEM_LISTS[msg.k] : null; const it = list && list.find(x => x.id === msg.id); if (!it) return;
      const key = `${msg.k}:${it.id}`;
      if (Save.owns(key)) { UI.toast(`${from} sent ${it.name} — you already have it!`, 3000); return; }
      Save.data.owned.push(key); Save.write();
      UI.toast(`${from} gifted you ${it.name}! 🎁`, 3400);
    }
    Audio.sfx('unlock');
    if (g.state === 'world') g.world.giftFx(g.world.player);
    if (!$('social').classList.contains('hidden')) this.show(this.tab);
  },
};

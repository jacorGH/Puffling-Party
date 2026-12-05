// Boutique: cosmetic hats and fur colors, bought with coins. Also builds the look options
// that every game feeds into makePuffling() so your outfit follows you everywhere.
import { PAL } from './toon.js';
import { Save } from './save.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';

export const HATS = [
  { id: 'none', name: 'Sprout', cost: 0, icon: '🌱' },
  { id: 'bow', name: 'Bow', cost: 15, icon: '🎀' },
  { id: 'cap', name: 'Polka Cap', cost: 20, icon: '🧢' },
  { id: 'bunny', name: 'Bunny Ears', cost: 20, icon: '🐰' },
  { id: 'goggles', name: 'Goggles', cost: 25, icon: '🥽' },
  { id: 'helmet', name: 'Helmet', cost: 30, icon: '⛑️' },
  { id: 'crown', name: 'Crown', cost: 60, icon: '👑' },
  { id: 'flower', name: 'Daisy', cost: 25, icon: '🌸' },
  { id: 'headphones', name: 'Headphones', cost: 30, icon: '🎧' },
  { id: 'antenna', name: 'Antenna', cost: 30, icon: '📡' },
  { id: 'beanie', name: 'Frost Beanie', cost: 25, icon: '🧶' },
  { id: 'halo', name: 'Halo', cost: 35, icon: '😇' },
  { id: 'tophat', name: 'Top Hat', cost: 40, icon: '🎩' },
  { id: 'wizard', name: 'Wizard Hat', cost: 45, icon: '🧙' },
];
export const TRAILS = [
  { id: 'none', name: 'No trail', cost: 0, icon: '🚫' },
  { id: 'sparkle', name: 'Sparkles', cost: 25, icon: '✨' },
  { id: 'hearts', name: 'Hearts', cost: 30, icon: '💖' },
  { id: 'snow', name: 'Snowflakes', cost: 30, icon: '❄️' },
  { id: 'stars', name: 'Stars', cost: 40, icon: '🌟' },
  { id: 'bubbles', name: 'Bubbles', cost: 35, icon: '🫧' },
];
export const COLORS = [
  { id: 'pink', name: 'Strawberry', cost: 0, accent: PAL.pink, hex: '#ffa8cc' },
  { id: 'mint', name: 'Mint', cost: 10, accent: PAL.mint, hex: '#9ff0d0' },
  { id: 'sky', name: 'Blueberry', cost: 10, accent: PAL.sky, hex: '#9fdcff' },
  { id: 'butter', name: 'Butter', cost: 10, accent: PAL.butter, hex: '#ffe58a' },
  { id: 'lav', name: 'Grape', cost: 15, accent: PAL.lav, hex: '#c9b2ff' },
  { id: 'peach', name: 'Peach', cost: 15, accent: PAL.peach, hex: '#ffc2a1' },
  { id: 'snow', name: 'Snowball', cost: 15, accent: 0xdff3ff, hex: '#dff3ff' },
  { id: 'coral', name: 'Coral', cost: 15, accent: 0xff8f8f, hex: '#ff8f8f' },
  { id: 'lime', name: 'Lime', cost: 15, accent: 0xcdf08a, hex: '#cdf08a' },
  { id: 'cocoa', name: 'Cocoa', cost: 20, accent: 0xc99a7a, hex: '#c99a7a' },
  { id: 'midnight', name: 'Midnight', cost: 25, accent: 0x8a93d9, hex: '#8a93d9' },
];
export const ITEM_LISTS = { hat: HATS, color: COLORS, trail: TRAILS };

export function lookOpts(look = Save.data.look) {
  const hat = look?.hat || 'none';
  const col = COLORS.find(c => c.id === look?.color) || COLORS[0];
  const real = ['bow', 'cap', 'goggles', 'helmet', 'crown', 'flower', 'headphones', 'antenna', 'beanie', 'halo', 'tophat', 'wizard'].includes(hat) ? hat : null;
  return { color: PAL.cream, accent: col.accent, ears: hat === 'bunny' ? 'bunny' : 'round', hat: real, hatColor: PAL.hot, sprout: hat === 'none' };
}

const $ = id => document.getElementById(id);

export function openShop({ onEquip, onClose }) {
  const el = $('shop'), body = el.querySelector('.shop-body'), coinsEl = el.querySelector('[data-k=coins]');
  const render = () => {
    coinsEl.textContent = Save.data.coins;
    const sec = (title, list, kind) => {
      const cur = Save.data.look[kind] || 'none';
      return `<div class="shop-title">${title}</div><div class="shop-grid">` + list.map(it => {
        const key = `${kind}:${it.id}`;
        const owned = Save.owns(key) || it.cost === 0, on = cur === it.id;
        const face = kind !== 'color' ? `<span class="shop-ico">${it.icon}</span>` : `<span class="shop-sw" style="background:${it.hex}"></span>`;
        return `<button class="shop-item${on ? ' on' : ''}${owned ? '' : ' locked'}" data-kind="${kind}" data-id="${it.id}">${face}<span class="shop-name">${it.name}</span><span class="shop-price">${on ? 'Wearing' : owned ? 'Wear' : '🪙 ' + it.cost}</span></button>`;
      }).join('') + '</div>';
    };
    body.innerHTML = sec('Hats', HATS, 'hat') + sec('Fur colors', COLORS, 'color') + sec('Trails', TRAILS, 'trail');
  };
  body.onclick = e => {
    const b = e.target.closest('.shop-item'); if (!b) return;
    const kind = b.dataset.kind, id = b.dataset.id;
    const it = ITEM_LISTS[kind].find(x => x.id === id);
    const key = `${kind}:${id}`;
    if (!Save.owns(key) && it.cost > 0) {
      if (!Save.buy(key, it.cost)) { Audio.sfx('padoff'); UI.toast(`Need ${it.cost - Save.data.coins} more coins 🪙`); return; }
      Audio.sfx('unlock'); UI.setHud({ coins: Save.data.coins });
    } else Audio.sfx('click');
    Save.data.look[kind] = id; Save.write();
    render(); onEquip && onEquip();
  };
  $('shopClose').onclick = () => { Audio.sfx('click'); el.classList.add('hidden'); onClose && onClose(); };
  render();
  el.classList.remove('hidden');
}

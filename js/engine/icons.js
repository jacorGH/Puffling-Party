// Cutesy SVG icons that replace system emoji in the DOM UI (so the look matches on every phone).
// A MutationObserver swaps any known emoji found in text nodes for an inline icon.
const O = '#6a2a63'; // outline ink
const S = (body) => `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="${O}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const SK = '#ffd9a8', PK = '#ff8cc0', YE = '#ffd23f';
const ICONS = {
  star: S(`<polygon points="16,3 20,12 29.5,13 22.5,19.5 24.5,29 16,24 7.5,29 9.5,19.5 2.5,13 12,12" fill="${YE}"/>`),
  coin: S(`<circle cx="16" cy="16" r="12" fill="${YE}"/><circle cx="16" cy="16" r="7" stroke="#e0a800"/>`),
  heart: S(`<path d="M16 28C4 19 3 10 9 7c3-1.500 6 0 7 3 1-3 4-4.500 7-3 6 3 5 12-7 21z" fill="#ff7fb0"/>`),
  soundOn: S(`<polygon points="4,12 10,12 17,6 17,26 10,20 4,20" fill="#9ad7ff"/><path d="M21 11c3 3 3 7 0 10M24 8c5 5 5 11 0 16"/>`),
  soundOff: S(`<polygon points="4,12 10,12 17,6 17,26 10,20 4,20" fill="#c9c9d6"/><path d="M22 12l7 8M29 12l-7 8"/>`),
  wave: S(`<rect x="7" y="7" width="4.500" height="11" rx="2.200" fill="${SK}"/><rect x="12" y="4" width="4.500" height="14" rx="2.200" fill="${SK}"/><rect x="17" y="5" width="4.500" height="13" rx="2.200" fill="${SK}"/><rect x="22" y="9" width="4.500" height="10" rx="2.200" fill="${SK}"/><path d="M7 16c0 9 4 13 9 13s10-4 10-10v-2H7z" fill="${SK}"/>`),
  party: S(`<polygon points="4,28 10,10 22,22" fill="${PK}"/><circle cx="20" cy="8" r="2" fill="#7cc8ff"/><circle cx="26" cy="14" r="2" fill="${YE}"/><circle cx="14" cy="5" r="1.800" fill="#9be8b0"/><path d="M22 5l2 3M27 20l3 1"/>`),
  pin: S(`<path d="M16 29C8 19 6 15 6 11a10 10 0 0 1 20 0c0 4-2 8-10 18z" fill="#ff5f6d"/><circle cx="16" cy="11" r="4" fill="#fff"/>`),
  team: S(`<rect x="2" y="12" width="16" height="9" rx="4.500" transform="rotate(-18 10 16)" fill="${SK}"/><rect x="14" y="12" width="16" height="9" rx="4.500" transform="rotate(18 22 16)" fill="#ffc4d9"/><path d="M12 18c2 2 6 2 8 0"/>`),
  swords: S(`<path d="M6 6l16 16M26 6L10 22" stroke-width="3.500" stroke="#b9c3d6"/><path d="M6 6l16 16M26 6L10 22" stroke-width="1.200"/><path d="M20 24l4 4M12 24l-4 4M21 19l5 5M11 19l-5 5"/>`),
  house: S(`<polygon points="3,16 16,4 29,16" fill="#ff8c8c"/><rect x="7" y="16" width="18" height="12" fill="#fff0c9"/><rect x="13" y="20" width="6" height="8" fill="#9ad7ff"/>`),
  key: S(`<circle cx="10" cy="12" r="6" fill="${YE}"/><circle cx="10" cy="12" r="2" fill="#fff"/><path d="M15 16l12 12M22 23l3-3M25 26l3-3"/>`),
  chat: S(`<path d="M5 6h22a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H15l-7 6v-6H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" fill="#bfeaff"/><circle cx="10" cy="14.500" r="1.200" fill="${O}"/><circle cx="16" cy="14.500" r="1.200" fill="${O}"/><circle cx="22" cy="14.500" r="1.200" fill="${O}"/>`),
  dice: S(`<rect x="4" y="4" width="24" height="24" rx="6" fill="#fff"/><circle cx="11" cy="11" r="2" fill="${O}"/><circle cx="21" cy="11" r="2" fill="${O}"/><circle cx="16" cy="16" r="2" fill="${O}"/><circle cx="11" cy="21" r="2" fill="${O}"/><circle cx="21" cy="21" r="2" fill="${O}"/>`),
  pad: S(`<rect x="2" y="9" width="28" height="15" rx="7.500" fill="#c9b6ff"/><path d="M9 13v7M5.500 16.500h7"/><circle cx="21" cy="15" r="1.800" fill="${PK}"/><circle cx="25" cy="18.500" r="1.800" fill="${YE}"/>`),
  globe: S(`<circle cx="16" cy="16" r="12" fill="#8fd3ff"/><path d="M8 11c3-3 6-1 7 2s-3 4-2 7M20 8c3 1 5 4 4 7s-3 2-3 5" fill="#9be8b0"/>`),
  bow: S(`<path d="M16 16L4 8v16z M16 16l12-8v16z" fill="${PK}"/><circle cx="16" cy="16" r="3.500" fill="#ff5fa2"/>`),
  balloon: S(`<ellipse cx="16" cy="12" rx="9" ry="10" fill="#ff8c8c"/><path d="M14 22l2 3 2-3zM16 25c-2 2 2 3 0 5"/>`),
  crown: S(`<polygon points="4,24 4,10 11,16 16,6 21,16 28,10 28,24" fill="${YE}"/><circle cx="16" cy="19" r="2" fill="#ff7fb0"/>`),
  medal: S(`<path d="M10 3l6 10 6-10" fill="#9ad7ff"/><circle cx="16" cy="20" r="8" fill="${YE}"/><polygon points="16,15 17.500,19 21.500,19.300 18.500,22 19.500,26 16,23.800 12.500,26 13.500,22 10.500,19.300 14.500,19" fill="#fff"/>`),
  brick: S(`<rect x="3" y="8" width="26" height="16" rx="3" fill="#ff9d6e"/><path d="M3 16h26M12 8v8M22 16v8"/>`),
  car: S(`<path d="M3 20v-4l4-6h12l6 6h4v4z" fill="#ff7f8c"/><circle cx="9" cy="22" r="4" fill="#9a8fb0"/><circle cx="23" cy="22" r="4" fill="#9a8fb0"/><path d="M10 11l-2 5h8v-5z" fill="#d9f1ff"/>`),
  boom: S(`<polygon points="16,2 19,11 28,6 22,14 30,17 21,19 26,28 16,22 6,28 11,19 2,17 10,14 4,6 13,11" fill="${YE}"/><polygon points="16,9 18,14 23,14 19,17 21,22 16,19 11,22 13,17 9,14 14,14" fill="#ff9d6e" stroke-width="1"/>`),
  cupcake: S(`<path d="M7 17h18l-3 12H10z" fill="#ffd9a8"/><path d="M6 17c-2-6 4-8 5-10 2-4 8-4 10 0 2 2 6 4 5 10z" fill="#ffb3d1"/><circle cx="16" cy="5" r="2.500" fill="#ff5f6d"/>`),
  bunny: S(`<ellipse cx="11" cy="9" rx="3" ry="7" fill="#fff"/><ellipse cx="21" cy="9" rx="3" ry="7" fill="#fff"/><circle cx="16" cy="20" r="9" fill="#fff"/><circle cx="12.500" cy="19" r="1.300" fill="${O}"/><circle cx="19.500" cy="19" r="1.300" fill="${O}"/><path d="M14.500 23c1 1 2 1 3 0" /><circle cx="9" cy="22" r="1.800" fill="#ffc4d9" stroke="none"/><circle cx="23" cy="22" r="1.800" fill="#ffc4d9" stroke="none"/>`),
  sprout: S(`<path d="M16 29V14"/><path d="M16 15C8 15 6 9 6 6c6 0 10 3 10 9z" fill="#9be8b0"/><path d="M16 17c6 0 10-3 10-8-6 0-10 3-10 8z" fill="#7bd88f"/>`),
  cap: S(`<path d="M5 20a11 11 0 0 1 22 0z" fill="#ff7fb0"/><path d="M5 20h22c3 0 4 3 2 4H5z" fill="#ff5fa2"/><circle cx="16" cy="7.500" r="2" fill="#fff"/>`),
  goggles: S(`<path d="M2 14h4M26 14h4" stroke-width="3"/><circle cx="10" cy="16" r="6" fill="#bfeaff"/><circle cx="22" cy="16" r="6" fill="#bfeaff"/><path d="M16 15v2"/>`),
  helmet: S(`<path d="M4 22a12 12 0 0 1 24 0z" fill="${YE}"/><rect x="3" y="21" width="26" height="5" rx="2.500" fill="#ffb347"/><path d="M16 10v9"/>`),
  pause: S(`<rect x="8" y="6" width="5" height="20" rx="2" fill="${PK}"/><rect x="19" y="6" width="5" height="20" rx="2" fill="${PK}"/>`),
};
const MAP = { '⭐': 'star', '🪙': 'coin', '❤': 'heart', '🔊': 'soundOn', '🔇': 'soundOff', '👋': 'wave', '🎉': 'party', '📍': 'pin', '🤝': 'team', '⚔': 'swords',
  '🏠': 'house', '🔑': 'key', '💬': 'chat', '🎲': 'dice', '🎮': 'pad', '🌍': 'globe', '🎀': 'bow', '🎈': 'balloon', '👑': 'crown', '🏅': 'medal', '🧱': 'brick',
  '🏎': 'car', '💥': 'boom', '🧁': 'cupcake', '🐰': 'bunny', '🌱': 'sprout', '🧢': 'cap', '🥽': 'goggles', '⛑': 'helmet', '⏸': 'pause' };
const norm = s => s.replace(/️/g, '');
const RE = new RegExp('(' + Object.keys(MAP).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\uFE0F?', 'g');

export function iconSvg(emoji) { const n = MAP[norm(emoji)]; return n ? ICONS[n] : null; }

function convert(node) {
  const t = node.nodeValue; if (!t || !RE.test(t)) { RE.lastIndex = 0; return; } RE.lastIndex = 0;
  const frag = document.createDocumentFragment(); let last = 0, m;
  while ((m = RE.exec(t))) {
    if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
    const sp = document.createElement('span'); sp.className = 'ico-svg'; sp.setAttribute('role', 'img'); sp.innerHTML = ICONS[MAP[m[1]]]; frag.appendChild(sp);
    last = m.index + m[0].length;
  }
  if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
  node.parentNode && node.parentNode.replaceChild(frag, node);
}
function scan(root) {
  if (root.nodeType === 3) { convert(root); return; }
  if (root.nodeType !== 1 || /^(SCRIPT|STYLE|CANVAS|INPUT|TEXTAREA|SVG)$/i.test(root.tagName)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (w.nextNode()) list.push(w.currentNode);
  list.forEach(convert);
}
export function initIcons() {
  scan(document.body);
  new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === 'characterData') convert(m.target);
      else m.addedNodes.forEach(n => { if (!(n.classList && n.classList.contains('ico-svg'))) scan(n); });
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}

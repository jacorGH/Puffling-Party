const KEY = 'puffling-party-save-v1';
const fresh = () => ({ stars: {}, coins: 0, coinsTaken: [], pads: null, gatesSeen: [], best: {}, introDone: false });

export const Save = {
  data: fresh(),
  load() {
    try { this.data = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch { this.data = fresh(); }
    return this.data;
  },
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {} },
  reset() { this.data = fresh(); this.write(); },
  starCount() { return Object.values(this.data.stars).filter(Boolean).length; },
  hasStar(id) { return !!this.data.stars[id]; },
  giveStar(id) {
    if (this.data.stars[id]) return false;
    this.data.stars[id] = true; this.write(); return true;
  },
  addCoins(n) { this.data.coins += n; this.write(); },
};

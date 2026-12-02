const KEY = 'puffling-party-save-v1';
const fresh = () => ({
  stars: {}, coins: 0, coinsTaken: [], pads: null, gatesSeen: [], best: {}, introDone: false,
  owned: ['hat:none', 'color:pink'], look: { hat: 'none', color: 'pink' }, partyBest: 0, settings: { music: 1, sfx: 1, lefty: false }, tips: {}, name: '',
});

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
  owns(id) { return this.data.owned.includes(id); },
  buy(id, cost) {
    if (this.owns(id)) return true;
    if (this.data.coins < cost) return false;
    this.data.coins -= cost; this.data.owned.push(id); this.write(); return true;
  },
  // returns true when value beats the stored best
  setBest(key, value, lower = false) {
    const cur = this.data.best[key];
    if (cur === undefined || (lower ? value < cur : value > cur)) { this.data.best[key] = value; this.write(); return true; }
    return false;
  },
};

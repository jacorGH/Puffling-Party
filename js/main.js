// Puffling Party — boot, game-state machine and main loop.
import * as THREE from 'three';
import { Input } from './engine/input.js';
import { Audio } from './engine/audio.js';
import { Save } from './engine/save.js';
import { UI } from './engine/ui.js';
import { Overworld, TOTAL_STARS, ALL_STARS } from './world/overworld.js';
import { BlockBattle } from './games/blockBattle.js';
import { Speedway } from './games/speedway.js';
import { BumperBowl } from './games/bumperBowl.js';
import { CupcakeCatch } from './games/cupcakeCatch.js';
import { BubblePop } from './games/bubblePop.js';
import { MemoryMatch } from './games/memoryMatch.js';
import { SkyHop } from './games/skyHop.js';
import { Net } from './net/net.js';
import { Lobby } from './net/lobby.js';
import { Social } from './net/social.js';
import { initIcons } from './engine/icons.js';
import { Settings } from './engine/settings.js';
import { initWake } from './engine/wake.js';

const $ = id => document.getElementById(id);

const MINIGAMES = {
  puzzle: {
    cls: BlockBattle, host: 'Blockbun', title: 'Block Battle', icon: '🧱', tip: 'Clear 2+ lines at once to send junk rows!',
    intro: ["Hop hop! I'm Blockbun, champion of the Puzzle Garden!", 'Block Battle rules: clear 2 or more lines at once to drop junk rows on my side. Whoever tops out first loses!', 'Tip: tap the board to spin, swipe to slide, flick down to drop. Ready?'],
    rematch: 'Back for another Block Battle? My ears are ready!',
  },
  racer: {
    cls: Speedway, host: 'Zoomi', title: 'Sprinkle Speedway', icon: '🏎️', tip: 'Finish 1st. Grab ? boxes and use them with Ⓐ.',
    intro: ["Vroom vroom! I'm Zoomi!", 'Sprinkle Speedway is 3 laps. Steer with the stick — your kart goes on its own. Drive through ? boxes for items and use them with Ⓐ.', '🍬 boost · 🍮 jelly trap · ⭐ homing puff. Finish 1st to win a star!'],
    rematch: 'Rematch on the Speedway? Engines are warm!',
  },
  arena: {
    cls: BumperBowl, host: 'Bumbo', title: 'Bumper Bowl', icon: '💥', tip: 'Ⓐ dashes. Last puff standing wins!',
    intro: ['BOING! Welcome to the Bumper Bowl!', 'The floor crumbles bit by bit. Flashing tiles are about to fall! Press Ⓐ to dash and bump rivals off the edge.', 'Grab a Big Berry to become a heavy puff. Last puff standing wins!'],
    rematch: 'Another round of bumping? BOING!',
  },
  catch: {
    cls: CupcakeCatch, host: 'Sprinkles', title: 'Cupcake Catch', icon: '🧁', tip: 'Drag to move the basket. Dodge 🥦 and 🍋!',
    intro: ["Sweet to meet you! I'm Sprinkles, head baker of Cupcake Cove!", 'Drag your basket left and right to catch falling treats. 🥦 and 🍋 are yucky: they cost points and stun you. Catch 5 in a row for a combo bonus!', 'I bake as fast as I can for 45 seconds. Beat my score to win a star!'],
    rematch: 'Fancy another bake-off? I just made more frosting!',
  },
  hop: {
    cls: SkyHop, host: 'Hoppy', title: 'Sky Hop', icon: '🐰', tip: 'Swipe to change lanes, swipe up to jump.',
    intro: ["Hop hop hooray! I'm Hoppy of the Sky Hop Hills!", 'Run along the sky road. Swipe left or right to change lanes and swipe up (or tap) to jump. Gather coins and avoid blocks, bars and tall walls.', 'You have 3 hearts. Reach the finish line to win a star!'],
    rematch: 'Race down the sky road again? Hop to it!',
  },
};
// Arcade games: no island or star, but playable in free play, parties and every co-op / VS session
const ARCADE_DEFS = {
  bubble: { cls: BubblePop, host: 'Bobo', title: 'Bubble Pop', icon: '🫧', arcade: true, tip: 'Tap bubbles, skip the 💣, chain combos!',
    intro: ["Blub blub! I'm Bobo the bubble-blower!", 'Tap bubbles before they float away. Small ones are worth more, golden stars are worth 5, and 💣 bubbles cost you points!', 'Pop without missing to build a combo. Each round has a random twist!'], rematch: 'More bubbles? I have a whole bath full!' },
  memory: { cls: MemoryMatch, host: 'Mimi', title: 'Memory Match', icon: '🃏', arcade: true, tip: 'Match pairs, chain streaks, beat the clock!',
    intro: ["Hi hi! I'm Mimi the memory mouse!", 'Flip two cards to find a pair. Chain matches for streak bonuses, and leftover time is bonus points. Wrong flips cost 2.', 'Watch out: some rounds have a bigger board or shuffle the cards!'], rematch: 'Another round of pairs? I never forget!' },
};
for (const id in ARCADE_DEFS) MINIGAMES[id] = ARCADE_DEFS[id];
const ARCADE_IDS = Object.keys(ARCADE_DEFS);
// World 2: the same five games with frostier rules (see each game's `game.frost` checks)
const FROST = {
  racer2:  { base: 'racer',  cls: Speedway,     host: 'Skater Skye', title: 'Frosty Speedway', icon: '🏎️', tip: 'Ice makes steering slidey. Steer early!',
    intro: ["Brrr-vroom! I'm Skater Skye!", 'This is Sprinkle Speedway on ice: your steering slides, and my friends drive faster than Zoomi. Item boxes still work.', 'Finish 1st to win a star!'], rematch: 'Another lap on the ice? Let it slide!' },
  arena2:  { base: 'arena',  cls: BumperBowl,    host: 'Flurry', title: 'Snowball Smash', icon: '💥', tip: 'The floor is ice: you slide, and tiles fall faster!',
    intro: ['Flurry here! Welcome to Snowball Smash!', 'The whole bowl is slippery ice. You glide further, and the floor crumbles faster than at Bumper Bowl!', 'Last puff standing wins a star!'], rematch: 'Ready for another slide-and-bump?' },
  catch2:  { base: 'catch',  cls: CupcakeCatch,  host: 'Cocoa', title: 'Cocoa Catch', icon: '🧁', tip: 'Faster treats and more yucky ones. Chain combos!',
    intro: ["Warm greetings! I'm Cocoa!", 'Same catching rules, but treats fall faster and more of them are yucky. I bake a LOT more points than Sprinkles!', 'Beat my score to win a star!'], rematch: 'More cocoa? Always!' },
  hop2:    { base: 'hop',    cls: SkyHop,        host: 'Icicle Ike', title: 'Icicle Hop', icon: '🐰', tip: 'Faster road and only 2 hearts!',
    intro: ["Hop-hop-hooray, I'm Icicle Ike!", 'The sky road is icy and fast, and you only get 2 hearts. Same swipes: left, right and up.', 'Reach the finish line to win a star!'], rematch: 'Race the icy road again?' },
  puzzle2: { base: 'puzzle', cls: BlockBattle,   host: 'Crystal Kit', title: 'Crystal Blocks', icon: '🧱', tip: 'A sharper rival and faster blocks!',
    intro: ["Crystal Kit at your service!", 'This is Block Battle against a very sharp opponent, and the pieces drop faster as the game goes on.', 'Outlast me to win the last star!'], rematch: 'Another crystal clash?' },
};
for (const id in FROST) MINIGAMES[id] = { ...FROST[id], frost: true };
const BASE_IDS = ['puzzle', 'racer', 'arena', 'catch', 'hop'];
const PARTY_ROUNDS = 3;
const MP_VS = ['puzzle', 'catch', 'hop', 'arena', 'racer', ...ARCADE_IDS], MP_COOP = ['catch', 'hop', 'arena', 'racer', ...ARCADE_IDS];
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

class Game {
  constructor() {
    this.canvas = $('gl');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.layer = $('mgLayer');
    this.minigames = MINIGAMES;
    this.state = 'title'; this.mg = null; this.mgId = null; this.busy = false; this.paused = false; this.party = null;
    this.mp = null; this.oppLook = null; this.oppName = ''; this.net = Net;
    this.last = performance.now();
  }

  async boot() {
    Save.load();
    Input.init();
    try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch {}
    this.world = new Overworld(this);
    addEventListener('resize', () => this.resize());
    this.resize();
    this.wireUI();
    Settings.init(); initWake(); this.initA2hs();
    initIcons();
    this.checkInvite();
    this.setLoadingText();
    requestAnimationFrame(t => this.loop(t));
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  setLoadingText() {
    $('loading').textContent = Save.starCount() ? `⭐ ${Save.starCount()}/${ALL_STARS} · 🪙 ${Save.data.coins}` : 'Tap Adventure to begin!';
  }

  wireUI() {
    $('btnStart').onclick = () => {
      Audio.unlock(); Audio.sfx('click');
      UI.wipe(() => {
        $('title').classList.add('hidden');
        this.state = 'world';
        this.free = false; this.world.enter({ x: 0, z: 9, yaw: 0 });
      }).then(() => {
        setTimeout(() => this.tip('move', 'Drag on the left side to walk. Run and Jump are on the right!'), 7000);
        if (!Save.data.introDone) {
          Save.data.introDone = true; Save.write();
          UI.dialog({ name: 'Mayor Puffington', pages: [
            'Welcome to the Sweet Isles, little Puffling!',
            'Our islands are locked behind candy gates. Win minigames and solve puzzles to collect ⭐ stars and open them.',
            'Start with Blockbun in the Puzzle Garden (north-east bridge). Move with the stick, Ⓐ to jump or talk, Ⓑ to run!',
          ] });
        }
      });
    };
    $('btnParty').onclick = () => this.startParty();
    $('btnSettings').onclick = () => { Audio.unlock(); Audio.sfx('click'); Settings.open(); };
    $('btnFree').onclick = () => { Audio.unlock(); Audio.sfx('click'); this.freePick(); };
    $('btnCoop').onclick = () => this.openLobby('coop');
    $('btnVs').onclick = () => this.openLobby('vs');
    Net.onopen = () => Net.send({ t: 'hello', look: Save.data.look, name: Save.data.name || '' });
    Net.onmsg = m => this.onNet(m);
    Net.onclose = () => {
      if (this.mp) this.connLost();
      else if (Lobby.active) { UI.toast('Your friend disconnected', 3000); this.leaveMP(); }
    };
    $('btnFriend').onclick = () => { if (!this.mp && !this.busy && !UI.modal) this.openLobby('coop', true); };
    $('btnPause').onclick = () => this.pause();
    $('emotes').onclick = e => {
      const b = e.target.closest('button'); if (!b || UI.modal) return;
      if (b.dataset.act) Social.open(b.dataset.act === 'games' ? 'games' : b.dataset.act); else this.world.sendEmote(b.dataset.e);
    };
    Social.init(this);
    $('btnMute').onclick = () => { const m = Audio.toggleMute(); $('btnMute').textContent = m ? '🔇' : '🔊'; };
    $('btnMute').textContent = Audio.muted ? '🔇' : '🔊';
    $('pause').addEventListener('click', e => {
      const act = e.target.closest('button')?.dataset.act;
      if (!act) return;
      Audio.sfx('click');
      if (act === 'resume') this.resume();
      else if (act === 'quit') { if (this.mp) this.confirmLeave(() => this.resume()); else { this.resume(); (this.party || this.free) ? this.toTitle() : this.backToWorld(); } }
      else if (act === 'settings') Settings.open();
      else if (act === 'mute') { const m = Audio.toggleMute(); e.target.textContent = `Sound: ${m ? 'Off' : 'On'}`; $('btnMute').textContent = m ? '🔇' : '🔊'; }
      else if (act === 'reset') {
        if (confirm('Start over? This erases your stars, coins and outfits.')) { Save.reset(); location.reload(); }
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'minigame' && !UI.modal && !this.mp) this.pause();
    });
  }

  // In online minigames a pause freezes both players; either one can resume.
  pause(remote = false) {
    if (this.paused || (this.busy && !remote)) return;
    this.paused = true;
    const sync = this.mp && this.state === 'minigame' && this.mg;
    if (this.mg && (!this.mp || sync)) this.mg.paused = true;
    if (sync && !remote) Net.send({ t: 'pause' });
    const p = $('pause');
    p.querySelector('.res-title').textContent = remote ? `${this.oppName || 'Friend'} paused` : 'Paused';
    p.querySelector('[data-act=quit]').classList.toggle('hidden', this.state !== 'minigame' && !this.mp);
    p.querySelector('[data-act=quit]').textContent = this.mp ? (this.state === 'world' ? 'Leave Session' : 'Leave Match') : this.party ? 'Quit Party' : this.free ? 'Back to Title' : 'Leave Minigame';
    p.querySelector('[data-act=reset]').classList.toggle('hidden', !!this.mp);
    p.querySelector('[data-act=mute]').textContent = `Sound: ${Audio.muted ? 'Off' : 'On'}`;
    p.classList.remove('hidden');
    UI.modal = true;
  }
  resume(remote = false) {
    if (!this.paused) return;
    const sync = this.mp && this.state === 'minigame' && this.mg;
    this.paused = false; if (this.mg) this.mg.paused = false;
    $('pause').classList.add('hidden'); UI.modal = false;
    if (sync && !remote) Net.send({ t: 'resume' });
    Input.reset();
  }

  async startMinigame(id) {
    if (this.busy) return;
    this.busy = true;
    await UI.wipe(() => {
      UI.hideResults();
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      this.world.exit();
      this.mgId = id;
      this.frost = !!MINIGAMES[id].frost;
      this.mg = new MINIGAMES[id].cls(this);
      this.state = 'minigame';
      Input.setMode('none');
      this.mg.start();
      this.resize();
    });
    this.busy = false;
  }

  finish(result) {
    const id = this.mgId;
    let bestNote = '';
    if (result.stat && Save.setBest(result.stat.key, result.stat.value, result.stat.lower)) bestNote = `<div style="font-size:15px;margin-top:6px">🏅 New best ${result.stat.label}: ${result.stat.text}</div>`;
    if (result.win) UI.confetti();
    if (this.mp) { this.mpFinish(result, bestNote); return; }
    if (this.party) {
      const pts = this.partyPoints(result);
      this.party.pts += pts; this.party.round++;
      const last = this.party.round >= PARTY_ROUNDS;
      if (result.win) setTimeout(() => Audio.sfx('star'), 300);
      UI.results({
        title: result.title, sub: result.sub,
        reward: `${pts ? '⭐'.repeat(pts) : '—'}<br>+${pts} point${pts === 1 ? '' : 's'} · total ${this.party.pts}${bestNote}`,
        buttons: [{ label: last ? 'Final results' : 'Next round', primary: true, cb: () => this.partyAfter(last) }],
      });
      return;
    }
    let reward = '';
    let newStar = false;
    const bonus = result.bonusCoins || 0;
    if (result.win) {
      newStar = !MINIGAMES[id].arcade && Save.giveStar(id);
      Save.addCoins(10 + bonus);
      reward = newStar ? `<span class="bigstar">⭐</span>Star get! (${Save.starCount()}/${ALL_STARS}) · +${10 + bonus} coins` : `+${10 + bonus} coins`;
    } else { Save.addCoins(2 + bonus); reward = `+${2 + bonus} coins${bonus ? '' : ' for trying!'}`; }
    this.lastNewStar = newStar;
    if (result.win) setTimeout(() => Audio.sfx('star'), 300);
    UI.results({
      title: result.title, sub: result.sub, reward: reward + bestNote,
      buttons: this.free ? [
        { label: 'Play again', primary: true, cb: () => this.startMinigame(id) },
        { label: 'More games', cb: () => this.toTitle().then(() => this.freePick()) },
        { label: 'Title', cb: () => { this.free = false; this.toTitle(); } },
      ] : [
        { label: 'Play again', cb: () => this.startMinigame(id) },
        { label: 'Back to world', primary: true, cb: () => this.backToWorld() },
      ],
    });
  }

  async backToWorld() {
    if (this.busy) return;
    this.busy = true;
    const id = this.mgId;
    await UI.wipe(() => {
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      this.state = 'world';
      this.world.enter(this.world.spawnFor(id));
      this.resize();
    });
    this.busy = false;
    if (this.lastNewStar) { this.lastNewStar = false; UI.toast(`⭐ ${Save.starCount()}/${ALL_STARS} stars!`); }
  }

  // ---------------------------------------------------------------- free play (pick any game from the title)
  freePick() {
    if (this.busy) return;
    this.free = true;
    UI.results({
      title: 'Play a game', sub: 'Pick any minigame', reward: '',
      buttons: [
        ...[...BASE_IDS, ...ARCADE_IDS, ...(Save.starCount() >= TOTAL_STARS ? Object.keys(FROST) : [])].map(id => ({ label: `${MINIGAMES[id].icon} ${MINIGAMES[id].title}`, cb: () => this.startMinigame(id) })),
        { label: 'Back', cb: () => { this.free = false; } },
      ],
    });
  }

  // ---------------------------------------------------------------- party mode
  partyPoints(r) {
    if (r.win) return 3;
    if (r.place === 2) return 2;
    if (r.place === 3) return 1;
    return 0;
  }

  startParty() {
    if (this.busy) return;
    this.free = false;
    Audio.unlock(); Audio.sfx('click');
    const ids = [...BASE_IDS, ...ARCADE_IDS].sort(() => Math.random() - 0.5).slice(0, PARTY_ROUNDS);
    this.party = { ids, round: 0, pts: 0 };
    this.busy = true;
    UI.wipe(() => {
      $('title').classList.add('hidden');
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      this.state = 'title'; this.world.exit(); Input.setMode('none'); Audio.music('world');
    }).then(() => { this.busy = false; this.partyIntro(); });
  }

  partyIntro() {
    const p = this.party, id = p.ids[p.round], info = MINIGAMES[id];
    UI.results({
      title: `Round ${p.round + 1} of ${PARTY_ROUNDS}`, sub: info.title,
      reward: `<span class="bigstar" style="animation:none">${info.icon}</span>${info.tip}`,
      buttons: [{ label: "Let's go!", primary: true, cb: () => this.startMinigame(id) }],
    });
  }

  async partyAfter(last) {
    if (this.busy) return;
    this.busy = true;
    await UI.wipe(() => { if (this.mg) { this.mg.dispose(); this.mg = null; } this.state = 'title'; Input.setMode('none'); Audio.music('world'); });
    this.busy = false;
    if (!last) { this.partyIntro(); return; }
    const pts = this.party.pts, coins = pts * 3;
    Save.addCoins(coins);
    const nb = pts > (Save.data.partyBest || 0); if (nb) { Save.data.partyBest = pts; Save.write(); }
    UI.confetti(60); Audio.sfx('win');
    UI.results({
      title: pts >= 7 ? 'Party Champion! 👑' : pts >= 4 ? 'Great Party!' : 'Party Over!',
      sub: `${pts} of ${PARTY_ROUNDS * 3} points`,
      reward: `+${coins} coins${nb && pts ? '<div style="font-size:15px;margin-top:6px">🏅 New party best!</div>' : ''}`,
      buttons: [{ label: 'Play again', cb: () => this.startParty() }, { label: 'Main menu', primary: true, cb: () => this.toTitle() }],
    });
  }

  async toTitle() {
    if (this.busy) return;
    this.busy = true;
    await UI.wipe(() => {
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      this.party = null; this.state = 'title';
      this.world.exit(); Input.setMode('none'); Audio.stopMusic();
      this.setLoadingText();
      $('title').classList.remove('hidden');
    });
    this.busy = false;
  }


  // ---------------------------------------------------------------- online (P2P) matches
  // Opened from a texted invite link (?join=CODE&mode=vs|coop): connect straight away.
  checkInvite() {
    const q = new URLSearchParams(location.search), code = (q.get('join') || '').toUpperCase();
    if (code.length !== 4) return;
    const mode = q.get('mode') === 'coop' ? 'coop' : 'vs';
    history.replaceState(null, '', location.pathname);
    Audio.unlock(); Lobby.onStart = m => this.hostStart(m); Lobby.onExit = () => {};
    Lobby.autoJoin(mode, code);
  }

  // adv = opened from the adventure world: the pair roams together and returns to the world afterwards
  openLobby(mode, adv = false) {
    if (this.busy) return;
    Audio.unlock(); Audio.sfx('click');
    if (adv) UI.modal = true;
    const games = (adv || mode === 'coop') ? null : MP_VS.map(id => ({ id, label: `${MINIGAMES[id].icon} ${MINIGAMES[id].title}` }));
    Lobby.open({
      mode, games, onStart: m => (adv || m === 'coop') ? this.hostRoam() : this.hostStart(m), onExit: () => { if (adv) UI.modal = false; },
      onPick: id => { if (!Net.connected) return; const msg = { t: 'start', mode, ids: [id], roam: false }; Net.send(msg); this.beginMP(msg, true); },
    });
  }

  hostRoam() {
    if (!Net.connected) return;
    const msg = { t: 'start', mode: 'coop', ids: [], roam: true, adv: true };
    Net.send(msg); this.beginRoam(msg, true);
  }

  beginRoam(msg, isHost) {
    this.mp = { mode: 'coop', ids: [], round: 0, pts: 0, oppPts: 0, isHost, seed: 0, oppFinal: null, resolver: null, code: Net.code, roam: true, adv: this.state === 'world', last: null };
    Lobby.hide(); UI.modal = false;
    this.enterRoam();
  }

  hostStart(mode) {
    if (!Net.connected) return;
    const ids = shuffle(mode === 'coop' ? MP_COOP : MP_VS).slice(0, PARTY_ROUNDS);
    const msg = { t: 'start', mode, ids };
    Net.send(msg); this.beginMP(msg, true);
  }

  async beginMP(msg, isHost) {
    this.free = false;
    this.mp = { mode: msg.mode, ids: msg.ids, round: 0, pts: 0, oppPts: 0, isHost, seed: 0, oppFinal: null, resolver: null, code: Net.code, roam: !!msg.roam, adv: !!(msg.adv || (this.mp && this.mp.adv)), last: null };
    Lobby.hide(); this.busy = true;
    await UI.wipe(() => {
      $('title').classList.add('hidden'); UI.hideResults();
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      UI.closeDialog(); this.world.buddyOn(null);
      this.state = 'title'; this.world.exit(); Input.setMode('none'); Audio.music('world');
    });
    this.busy = false;
    this.mpShowIntro();
    if (isHost) setTimeout(() => this.hostGo(), 3200);
  }

  mpShowIntro() {
    const m = this.mp; if (!m) return;
    const info = MINIGAMES[m.ids[m.round]];
    UI.results({
      title: m.ids.length > 1 ? `Round ${m.round + 1} of ${m.ids.length}` : "Let's play!", sub: info.title,
      reward: `<span class="bigstar" style="animation:none">${info.icon}</span>${m.mode === 'coop' ? '🤝 Work together to win!' : '⚔️ Beat your friend!'}`,
      buttons: [],
    });
  }

  hostGo() {
    const m = this.mp; if (!m || !m.isHost || !Net.connected) return;
    const seed = (Math.random() * 1e9) | 0;
    Net.send({ t: 'go', i: m.round, seed });
    this.mpGo(m.round, seed);
  }

  mpGo(i, seed) {
    const m = this.mp; if (!m) return;
    m.round = i; m.seed = seed; m.oppFinal = null; m.resolver = null;
    this.startMinigame(m.ids[i]);
  }

  // exchange end-of-round data with the other player (resolves with their data, or null on timeout)
  mpExchange(data, timeout = 90000) {
    const m = this.mp;
    return new Promise(res => {
      if (!m) return res(null);
      Net.send({ t: 'final', d: data });
      if (m.oppFinal) return res(m.oppFinal);
      const to = setTimeout(() => { m.resolver = null; res(null); }, timeout);
      m.resolver = d => { clearTimeout(to); res(d); };
    });
  }

  onNet(msg) {
    const m = this.mp;
    switch (msg && msg.t) {
      case 'hello': this.oppLook = msg.look; this.oppName = String(msg.name || '').replace(/[<>&"]/g, '').slice(0, 12); break;
      case 'start':
        if (msg.adv) { if (Lobby.active) this.beginRoam(msg, false); }
        else if (Lobby.active || this.mp) this.beginMP(msg, this.mp ? this.mp.isHost : false);
        break;
      case 'roam': if (m) this.enterRoam(); break;
      case 'back': if (m) this.mpBackToWorld(); break;
      case 'pause': if (m && this.state === 'minigame') this.pause(true); break;
      case 'resume': if (m) this.resume(true); break;
      case 'vote': if (m && m.voteOpen) { m.oppVote = msg.v; this.renderVote(); this.maybeResolve(); } break;
      case 'resync': if (m && m.lost) this.doResync(!!msg.roam); break;
      case 'prog': this.mergeStars(msg.stars); break;
      case 'w': case 'em': this.world.onNet(msg); break;
      case 'chat': Social.onChat(msg); break;
      case 'name': Social.onName(msg); break;
      case 'gift': Social.onGift(msg); break;
      case 'look': if (msg.look && typeof msg.look === 'object') { this.oppLook = msg.look; if (this.state === 'world') this.world.setBuddyLook(msg.look); } break;
      case 'go': if (m) this.mpGo(msg.i, msg.seed); break;
      case 'intro': if (m) this.mpToIntro(msg.i); break;
      case 'over': if (m) this.mpOver(); break;
      case 'bye': UI.toast('Your friend left the match', 3000); this.leaveMP(); break;
      case 'final':
        if (m) { m.oppFinal = msg.d; const r = m.resolver; m.resolver = null; r && r(msg.d); }
        this.mg && this.mg.onNet && this.mg.onNet(msg);
        break;
      default: this.mg && this.mg.onNet && this.mg.onNet(msg);
    }
  }

  mpFinish(result) {
    const m = this.mp; if (!m) return;
    if (this.mg) this.mg.paused = true;
    if (m.lost) return;
    m.last = result;
    const vs = m.mode === 'vs';
    const pts = result.win ? 3 : (vs && result.tie ? 1 : 0);
    const opp = vs ? (result.win ? 0 : result.tie ? 1 : 3) : pts;
    m.pts += pts; m.oppPts += opp; m.round++;
    if (result.win) setTimeout(() => Audio.sfx('star'), 300);
    UI.results({
      title: result.title, sub: result.sub,
      reward: `${pts ? '⭐'.repeat(pts) : '—'}<br>${vs ? `You ${m.pts} · ${this.oppName || 'Friend'} ${m.oppPts}` : `Team points: ${m.pts}`}<div style="font-size:14px;margin-top:6px;opacity:.7">${m.roam ? 'Heading back to the world…' : m.round >= m.ids.length ? 'Wrapping up…' : 'Next round starting…'}</div>`,
      buttons: [],
    });
    if (m.isHost) setTimeout(() => {
      if (this.mp !== m || !Net.connected) return;
      if (m.roam) { Net.send({ t: 'back' }); this.mpBackToWorld(); }
      else if (m.round >= m.ids.length) { Net.send({ t: 'over' }); this.mpOver(); }
      else { Net.send({ t: 'intro', i: m.round }); this.mpToIntro(m.round); setTimeout(() => this.hostGo(), 3200); }
    }, 5200);
  }

  async mpToIntro(i) {
    const m = this.mp; if (!m) return;
    m.round = i;
    await UI.wipe(() => { if (this.mg) { this.mg.dispose(); this.mg = null; } this.state = 'title'; Input.setMode('none'); Audio.music('world'); });
    this.mpShowIntro();
  }

  async mpOver() {
    const m = this.mp; if (!m) return;
    await UI.wipe(() => { if (this.mg) { this.mg.dispose(); this.mg = null; } this.state = 'title'; Input.setMode('none'); Audio.music('world'); });
    const vs = m.mode === 'vs', coins = m.pts * 3; Save.addCoins(coins);
    if (m.ids.length === 1) { this.mpVote(); return; }   // single game: its own result screen already showed
    const title = vs ? (m.pts > m.oppPts ? 'You win the match! 👑' : m.pts < m.oppPts ? 'Your friend wins!' : "It's a draw!") : (m.pts >= 6 ? 'Dream Team! 👑' : m.pts >= 3 ? 'Nice teamwork!' : 'Good try, team!');
    if (!vs || m.pts >= m.oppPts) { UI.confetti(60); Audio.sfx('win'); } else Audio.sfx('lose');
    UI.results({
      title, sub: vs ? `${m.pts} to ${m.oppPts}` : `${m.pts} of ${m.ids.length * 3} team points`,
      reward: `+${coins} coins<div style="font-size:14px;margin-top:6px;opacity:.7">Vote for what's next…</div>`,
      buttons: [],
    });
    setTimeout(() => { if (this.mp === m) this.mpVote(); }, 4500);
  }

  // The session just keeps going: both players vote for what to play next (ties are random, 15s auto-pick).
  mpVote() {
    const m = this.mp; if (!m) return;
    const pool = m.mode === 'coop' ? MP_COOP : MP_VS;
    m.myVote = null; m.oppVote = null; m.voteOpen = true;
    const lastId = m.ids[m.ids.length - 1];
    m.voteOpts = [
      ...(lastId && MINIGAMES[lastId] ? [{ id: 'again', label: `${MINIGAMES[lastId].icon} Rematch: ${MINIGAMES[lastId].title}` }] : []),
      { id: 'set', label: '🎲 Random 3-game set' },
      ...pool.map(id => ({ id, label: `${MINIGAMES[id].icon} ${MINIGAMES[id].title}` })),
      ...(m.mode === 'coop' ? [{ id: 'roam', label: '🌍 Roam the world together' }] : []),
    ];
    this.renderVote();
    if (m.isHost) setTimeout(() => this.hostResolve(m), 15000);
  }

  renderVote() {
    const m = this.mp; if (!m || !m.voteOpen) return;
    const name = id => (m.voteOpts.find(o => o.id === id) || {}).label || '';
    UI.results({
      title: 'What should we play?',
      sub: m.myVote ? `You: ${name(m.myVote).replace(/^\S+\s/, '')} · ${this.oppName || 'Friend'}: ${m.oppVote ? 'voted ✔' : 'thinking…'}` : 'Tap to vote. Ties pick randomly, and it auto-picks in 15 seconds.',
      reward: '',
      buttons: [
        ...m.voteOpts.map(o => ({ label: (m.myVote === o.id ? '✔ ' : '') + o.label, primary: m.myVote === o.id, keep: true, cb: () => this.castVote(o.id) })),
        { label: '💬 Chat & name', keep: true, cb: () => Social.open('chat', true) },
        { label: 'Leave', keep: true, cb: () => this.confirmLeave() },
      ],
    });
  }

  castVote(id) {
    const m = this.mp; if (!m || !m.voteOpen) return;
    m.myVote = id; Net.send({ t: 'vote', v: id });
    this.renderVote(); this.maybeResolve();
  }

  maybeResolve() { const m = this.mp; if (m && m.isHost && m.myVote && m.oppVote) this.hostResolve(m); }

  hostResolve(m) {
    if (this.mp !== m || !m.voteOpen || !Net.connected) return;
    m.voteOpen = false;
    const votes = [m.myVote, m.oppVote].filter(Boolean);
    const pick = votes.length ? votes[Math.floor(Math.random() * votes.length)] : 'set';
    if (pick === 'set') this.hostStart(m.mode);
    else if (pick === 'again') this.hostStartOne(m.ids[m.ids.length - 1]);
    else if (pick === 'roam') { Net.send({ t: 'roam' }); this.enterRoam(); }
    else this.hostStartOne(pick);
  }

  hostStartOne(id, roam = false) {
    if (!Net.connected || !this.mp) return;
    const msg = { t: 'start', mode: this.mp.mode, ids: [id], roam };
    Net.send(msg); this.beginMP(msg, this.mp.isHost);
  }

  // Co-op roam: both players walk the overworld together; talking to a game host starts it for both.
  async enterRoam() {
    const m = this.mp; if (!m || this.busy) return;
    m.roam = true; this.busy = true;
    await UI.wipe(() => {
      UI.hideResults(); UI.closeDialog();
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      $('title').classList.add('hidden');
      this.state = 'world'; this.world.enter({ x: m.isHost ? -1.5 : 1.5, z: 9, yaw: 0 }); this.world.buddyOn(this.oppLook || Save.data.look, this.oppName);
      this.resize();
    });
    this.busy = false;
    Net.send({ t: 'prog', stars: Object.keys(Save.data.stars).filter(k => Save.data.stars[k]) });   // shared adventure: pool our stars
    UI.toast('Roaming together! Talk to a game host to play 🤝', 3500);
    setTimeout(() => this.tip('emotes', 'Tap the little buttons at the bottom to wave at your friend!'), 4200);
  }

  // Co-op shares star progress: every star either player has opens the gates for both.
  mergeStars(ids) {
    let got = 0;
    for (const id of ids || []) if (id in MINIGAMES && Save.giveStar(id)) got++;
    if (!got) return;
    this.world.refreshGates(true); UI.setHud({ stars: Save.starCount() });
    UI.toast(`${this.oppName || 'Your friend'} shared ${got} ⭐ with you!`, 3000);
  }

  // ids of every minigame the player has unlocked (frost games open with the castle stars)
  unlockedGameIds() { return [...BASE_IDS, ...ARCADE_IDS, ...(Save.starCount() >= TOTAL_STARS ? Object.keys(FROST) : [])]; }
  gameInfo(id) { return MINIGAMES[id]; }

  roamPlay(id) {
    if (!(id in MINIGAMES) || !this.unlockedGameIds().includes(id)) return;
    const m = this.mp; if (!m || !Net.connected) return;
    const msg = { t: 'start', mode: m.mode, ids: [id], roam: true };
    Net.send(msg); this.beginMP(msg, m.isHost);
  }

  async mpBackToWorld() {
    const m = this.mp; if (!m) return;
    const id = m.ids[0], r = m.last, coins = m.pts * 3;
    this.busy = true;
    await UI.wipe(() => {
      UI.hideResults(); UI.closeDialog();
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      this.state = 'world'; this.world.enter(this.world.spawnFor(id)); this.world.buddyOn(this.oppLook || Save.data.look, this.oppName);
      this.resize();
    });
    this.busy = false;
    Save.addCoins(coins);
    if (r && r.win && !MINIGAMES[id].arcade && Save.giveStar(id)) { this.world.refreshGates(true); UI.toast(`⭐ ${Save.starCount()}/${ALL_STARS} stars!`); }
    else UI.toast(`+${coins} coins`);
    UI.setHud({ stars: Save.starCount(), coins: Save.data.coins });
  }

  // ---------------------------------------------------------------- reconnect
  connLost() {
    const m = this.mp; if (!m || m.lost) return;
    m.lost = true; m.voteOpen = false;
    if (this.paused) { this.paused = false; $('pause').classList.add('hidden'); UI.modal = false; }
    if (this.mg) this.mg.paused = true;
    if (m.isHost) {
      // the host's room stays open: the friend just has to rejoin the same code
      const prev = Net.onjoin;
      Net.onjoin = () => { Net.onjoin = prev; setTimeout(() => { if (this.mp !== m) return; Net.send({ t: 'resync', roam: !!m.roam }); this.doResync(!!m.roam); }, 500); };
      this.lostScreen(`Waiting for ${this.oppName || 'your friend'} to reconnect…`, false);
    } else this.tryRejoin();
  }

  lostScreen(sub, retry) {
    UI.results({
      title: 'Connection lost', sub, reward: '',
      buttons: [...(retry ? [{ label: 'Try again', primary: true, keep: true, cb: () => this.tryRejoin() }] : []), { label: 'Leave', keep: true, cb: () => this.confirmLeave() }],
    });
  }

  async tryRejoin() {
    const m = this.mp; if (!m || !m.lost || m.rejoining || !m.code) return;
    m.rejoining = true;
    for (let i = 0; i < 8 && this.mp === m && m.lost; i++) {
      this.lostScreen(`Reconnecting… (${i + 1}/8)`, false);
      try { await Net.join(m.code); m.rejoining = false; return; }   // the host then sends 'resync'
      catch { await new Promise(r => setTimeout(r, 2500)); }
    }
    m.rejoining = false;
    if (this.mp === m && m.lost) this.lostScreen('Could not reconnect. Check your signal.', true);
  }

  doResync(roam) {
    const m = this.mp; if (!m) return;
    m.lost = false; UI.hideResults(); UI.modal = false;
    if (this.mg) { this.mg.dispose(); this.mg = null; }
    UI.toast('Reconnected! 🎉', 2500);
    if (roam) { m.roam = true; this.busy = false; this.enterRoam(); return; }
    this.state = 'title'; Input.setMode('none'); this.mpVote();
  }

  // one-time hints
  tip(key, text, ms = 4500) {
    const t = Save.data.tips || (Save.data.tips = {});
    if (t[key]) return;
    t[key] = true; Save.write(); UI.toast(text, ms);
  }

  initA2hs() {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = navigator.standalone || (matchMedia && matchMedia('(display-mode: standalone)').matches);
    let seen = false; try { seen = localStorage.getItem('pp-a2hs') === '1'; } catch {}
    if (ios && !standalone && !seen) $('a2hs').classList.remove('hidden');
    $('a2hsOk').onclick = () => { $('a2hs').classList.add('hidden'); try { localStorage.setItem('pp-a2hs', '1'); } catch {} };
  }

  confirmLeave(after) {
    UI.confirm({
      title: 'Leave the session?', sub: 'This closes the session for both you and your friend.',
      yes: 'Leave & close session', no: 'Stay', onYes: () => { after && after(); this.leaveMP(true); },
    });
  }

  leaveMP(notify) {
    if (notify && Net.connected) Net.send({ t: 'bye' });
    const adv = !!(this.mp && this.mp.adv);
    Social.hide(); UI.modal = false;
    Net.close(); Lobby.hide(); this.mp = null; this.oppLook = null; this.oppName = ''; this.world.buddyOn(null); UI.closeDialog();
    UI.hideResults(); $('pause').classList.add('hidden'); this.paused = false;
    const go = async () => {
      if (this.busy) return setTimeout(go, 200);
      if (!adv) return this.toTitle();
      this.busy = true;   // came from the adventure: go back to the world, not the title
      await UI.wipe(() => { if (this.mg) { this.mg.dispose(); this.mg = null; } this.state = 'world'; this.world.enter(); this.resize(); });
      this.busy = false; UI.toast('Session closed', 2500);
    };
    go();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.world?.resize(w, h);
    this.mg?.resize(w, h);
  }

  loop(now) {
    requestAnimationFrame(t => this.loop(t));
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    Input.update();
    if (this.state === 'minigame' && this.mg) {
      this.mg.update(dt);
      if (this.mg.uses3D) this.mg.render(this.renderer); else this.mg.render();
    } else if (this.state === 'world') {
      if (!this.paused) this.world.update(dt);
      this.world.render(this.renderer);
    } else {
      this.world.t += dt;
      this.world.titleCam(dt);
      this.world.render(this.renderer);
    }
    Input.endFrame();
  }
}

const game = new Game();
window.__game = game; // handy for debugging in Safari Web Inspector
game.boot().catch(err => {
  console.error(err);
  $('loading').textContent = 'Oops — failed to load: ' + err.message;
});

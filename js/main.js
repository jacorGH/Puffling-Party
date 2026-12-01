// Puffling Party — boot, game-state machine and main loop.
import * as THREE from 'three';
import { Input } from './engine/input.js';
import { Audio } from './engine/audio.js';
import { Save } from './engine/save.js';
import { UI } from './engine/ui.js';
import { Overworld, TOTAL_STARS } from './world/overworld.js';
import { BlockBattle } from './games/blockBattle.js';
import { Speedway } from './games/speedway.js';
import { BumperBowl } from './games/bumperBowl.js';
import { CupcakeCatch } from './games/cupcakeCatch.js';
import { SkyHop } from './games/skyHop.js';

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
const PARTY_ROUNDS = 3;

class Game {
  constructor() {
    this.canvas = $('gl');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.layer = $('mgLayer');
    this.minigames = MINIGAMES;
    this.state = 'title'; this.mg = null; this.mgId = null; this.busy = false; this.paused = false; this.party = null;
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
    this.setLoadingText();
    requestAnimationFrame(t => this.loop(t));
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  setLoadingText() {
    $('loading').textContent = Save.starCount() ? `⭐ ${Save.starCount()}/${TOTAL_STARS} · 🪙 ${Save.data.coins}` : 'Tap Adventure to begin!';
  }

  wireUI() {
    $('btnStart').onclick = () => {
      Audio.unlock(); Audio.sfx('click');
      UI.wipe(() => {
        $('title').classList.add('hidden');
        this.state = 'world';
        this.world.enter({ x: 0, z: 9, yaw: 0 });
      }).then(() => {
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
    $('btnPause').onclick = () => this.pause();
    $('btnMute').onclick = () => { const m = Audio.toggleMute(); $('btnMute').textContent = m ? '🔇' : '🔊'; };
    $('btnMute').textContent = Audio.muted ? '🔇' : '🔊';
    $('pause').addEventListener('click', e => {
      const act = e.target.closest('button')?.dataset.act;
      if (!act) return;
      Audio.sfx('click');
      if (act === 'resume') this.resume();
      else if (act === 'quit') { this.resume(); this.party ? this.toTitle() : this.backToWorld(); }
      else if (act === 'mute') { const m = Audio.toggleMute(); e.target.textContent = `Sound: ${m ? 'Off' : 'On'}`; $('btnMute').textContent = m ? '🔇' : '🔊'; }
      else if (act === 'reset') {
        if (confirm('Start over? This erases your stars, coins and outfits.')) { Save.reset(); location.reload(); }
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'minigame' && !UI.modal) this.pause();
    });
  }

  pause() {
    if (this.paused || this.busy) return;
    this.paused = true;
    if (this.mg) this.mg.paused = true;
    const p = $('pause');
    p.querySelector('[data-act=quit]').classList.toggle('hidden', this.state !== 'minigame');
    p.querySelector('[data-act=quit]').textContent = this.party ? 'Quit Party' : 'Leave Minigame';
    p.querySelector('[data-act=mute]').textContent = `Sound: ${Audio.muted ? 'Off' : 'On'}`;
    p.classList.remove('hidden');
    UI.modal = true;
  }
  resume() {
    this.paused = false; if (this.mg) this.mg.paused = false;
    $('pause').classList.add('hidden'); UI.modal = false;
    Input.reset();
  }

  async startMinigame(id) {
    if (this.busy) return;
    this.busy = true;
    await UI.wipe(() => {
      if (this.mg) { this.mg.dispose(); this.mg = null; }
      this.world.exit();
      this.mgId = id;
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
      newStar = Save.giveStar(id);
      Save.addCoins(10 + bonus);
      reward = newStar ? `<span class="bigstar">⭐</span>Star get! (${Save.starCount()}/${TOTAL_STARS}) · +${10 + bonus} coins` : `+${10 + bonus} coins`;
    } else { Save.addCoins(2 + bonus); reward = `+${2 + bonus} coins${bonus ? '' : ' for trying!'}`; }
    this.lastNewStar = newStar;
    if (result.win) setTimeout(() => Audio.sfx('star'), 300);
    UI.results({
      title: result.title, sub: result.sub, reward: reward + bestNote,
      buttons: [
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
    if (this.lastNewStar) { this.lastNewStar = false; UI.toast(`⭐ ${Save.starCount()}/${TOTAL_STARS} stars!`); }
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
    Audio.unlock(); Audio.sfx('click');
    const ids = Object.keys(MINIGAMES).sort(() => Math.random() - 0.5).slice(0, PARTY_ROUNDS);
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

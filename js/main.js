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

const $ = id => document.getElementById(id);

const MINIGAMES = {
  puzzle: {
    cls: BlockBattle, host: 'Blockbun', title: 'Block Battle',
    intro: ["Hop hop! I'm Blockbun, champion of the Puzzle Garden!", 'Block Battle rules: clear 2 or more lines at once to drop junk rows on my side. Whoever tops out first loses!', 'Tip: tap the board to spin, swipe to slide, flick down to drop. Ready?'],
    rematch: 'Back for another Block Battle? My ears are ready!',
  },
  racer: {
    cls: Speedway, host: 'Zoomi', title: 'Sprinkle Speedway',
    intro: ["Vroom vroom! I'm Zoomi!", 'Sprinkle Speedway is 3 laps. Steer with the stick — your kart goes on its own. Drive through ? boxes for items and use them with Ⓐ.', '🍬 boost · 🍮 jelly trap · ⭐ homing puff. Finish 1st to win a star!'],
    rematch: 'Rematch on the Speedway? Engines are warm!',
  },
  arena: {
    cls: BumperBowl, host: 'Bumbo', title: 'Bumper Bowl',
    intro: ['BOING! Welcome to the Bumper Bowl!', 'The floor crumbles bit by bit. Flashing tiles are about to fall! Press Ⓐ to dash and bump rivals off the edge.', 'Grab a Big Berry to become a heavy puff. Last puff standing wins!'],
    rematch: 'Another round of bumping? BOING!',
  },
};

class Game {
  constructor() {
    this.canvas = $('gl');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.layer = $('mgLayer');
    this.minigames = MINIGAMES;
    this.state = 'title'; this.mg = null; this.mgId = null; this.busy = false; this.paused = false;
    this.last = performance.now();
  }

  async boot() {
    Save.load();
    Input.init();
    // wait (briefly) for the rounded font so canvas labels use it
    try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch {}
    this.world = new Overworld(this);
    addEventListener('resize', () => this.resize());
    this.resize();
    this.wireUI();
    $('loading').textContent = Save.starCount() ? `⭐ ${Save.starCount()}/${TOTAL_STARS} — tap Adventure to continue` : 'Tap Adventure to begin!';
    // render the world behind the title
    requestAnimationFrame(t => this.loop(t));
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
    $('btnPause').onclick = () => this.pause();
    $('btnMute').onclick = () => { const m = Audio.toggleMute(); $('btnMute').textContent = m ? '🔇' : '🔊'; };
    $('btnMute').textContent = Audio.muted ? '🔇' : '🔊';
    $('pause').addEventListener('click', e => {
      const act = e.target.closest('button')?.dataset.act;
      if (!act) return;
      Audio.sfx('click');
      if (act === 'resume') this.resume();
      else if (act === 'quit') { this.resume(); this.backToWorld(); }
      else if (act === 'mute') { const m = Audio.toggleMute(); e.target.textContent = `Sound: ${m ? 'Off' : 'On'}`; $('btnMute').textContent = m ? '🔇' : '🔊'; }
      else if (act === 'reset') {
        if (confirm('Start over? This erases your stars and coins.')) { Save.reset(); location.reload(); }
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
    let reward = '';
    let newStar = false;
    if (result.win) {
      newStar = Save.giveStar(id);
      Save.addCoins(10);
      reward = newStar ? `<span class="bigstar">⭐</span>Star get! (${Save.starCount()}/${TOTAL_STARS}) · +10 coins` : '+10 coins';
    } else { Save.addCoins(2); reward = '+2 coins for trying!'; }
    this.lastNewStar = newStar;
    if (result.win) setTimeout(() => Audio.sfx('star'), 300);
    UI.results({
      title: result.title, sub: result.sub, reward,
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
    if (this.state === 'title') {
      this.world.t += dt;
      this.world.player.userData.animate(this.world.t, 0, 0, dt);
      this.world.updateCamera(dt);
      this.world.render(this.renderer);
    } else if (this.state === 'world') {
      if (!this.paused) this.world.update(dt);
      this.world.render(this.renderer);
    } else if (this.state === 'minigame' && this.mg) {
      this.mg.update(dt);
      if (this.mg.uses3D) this.mg.render(this.renderer); else this.mg.render();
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

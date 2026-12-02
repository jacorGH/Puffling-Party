// Lobby overlay: create a room (shows a code) or join one by typing the code.
import { Net } from './net.js';
import { Audio } from '../engine/audio.js';
import { Save } from '../engine/save.js';

const $ = id => document.getElementById(id);
const MODE_LABEL = { vs: '⚔️ Versus', coop: '🤝 Co-op' };

export const Lobby = {
  active: false, mode: 'vs', onStart: null, onExit: null,

  open({ mode, onStart, onExit, games = null, onPick = null }) {
    this.mode = mode; this.onStart = onStart; this.onExit = onExit; this.games = games; this.onPick = onPick; this.active = true;
    $('lobby').classList.remove('hidden');
    this.menu();
  },
  hide() { this.active = false; $('lobby').classList.add('hidden'); },

  _ui({ title, sub = '', code = '', input = false, buttons = [] }) {
    const L = $('lobby');
    L.querySelector('[data-k=title]').textContent = title;
    L.querySelector('[data-k=sub]').textContent = sub;
    const c = L.querySelector('[data-k=code]'); c.textContent = code; c.style.display = code ? '' : 'none';
    const inp = $('lobbyInput'); inp.style.display = input ? '' : 'none';
    const box = L.querySelector('[data-k=btns]'); box.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn' + (b.primary ? ' primary' : ''); el.textContent = b.label; el.disabled = !!b.disabled;
      el.onclick = () => { Audio.sfx('click'); b.cb(); };
      box.appendChild(el);
    }
  },

  exit() { Net.onjoin = null; Net.close(); this.hide(); this.onExit && this.onExit(); },

  nameLabel() { return `Name: ${Save.data.name || 'tap to set'}`; },

  _resetInput() {
    const inp = $('lobbyInput'); inp.maxLength = 4; inp.placeholder = 'ABCD'; inp.value = '';
    inp.setAttribute('autocapitalize', 'characters'); inp.style.textTransform = ''; inp.style.letterSpacing = ''; inp.style.fontSize = '';
  },

  // Let the player type the name their friend will see.
  nameEdit(back) {
    this._ui({
      title: 'Your name', sub: 'Your friend will see this in the game.', input: true,
      buttons: [
        { label: 'Save', primary: true, cb: () => this.saveName(back) },
        { label: 'Back', cb: () => { this._resetInput(); back(); } },
      ],
    });
    const inp = $('lobbyInput');
    inp.maxLength = 12; inp.placeholder = 'Puffling'; inp.value = Save.data.name || '';
    inp.setAttribute('autocapitalize', 'words'); inp.style.textTransform = 'none'; inp.style.letterSpacing = '1px'; inp.style.fontSize = '30px';
    inp.oninput = null; inp.onkeydown = e => { if (e.key === 'Enter') this.saveName(back); };
    setTimeout(() => inp.focus(), 50);
  },
  saveName(back) {
    const n = $('lobbyInput').value.replace(/[<>&"]/g, '').trim().slice(0, 12);
    Save.data.name = n; Save.write();
    if (Net.connected) Net.send({ t: 'hello', look: Save.data.look, name: n });
    this._resetInput(); back();
  },

  menu() {
    Net.onjoin = null;
    this._ui({
      title: MODE_LABEL[this.mode], sub: 'Play with a friend on another phone. One of you creates a room, the other enters its code.',
      buttons: [
        { label: '🏠 Create room', primary: true, cb: () => this.hostRoom() },
        { label: '🔑 Join room', cb: () => this.joinRoom() },
        { label: this.nameLabel(), cb: () => this.nameEdit(() => this.menu()) },
        { label: 'Back', cb: () => this.exit() },
      ],
    });
  },

  async hostRoom() {
    this._ui({ title: 'Creating room…', buttons: [{ label: 'Cancel', cb: () => this.exit() }] });
    try {
      const code = await Net.host();
      const show = connected => this._ui({
        title: connected ? 'Friend connected! 🎉' : 'Your room code',
        sub: connected ? 'Ready when you are.' : 'Tell your friend to tap Join room and type this code. Waiting…',
        code,
        buttons: [
          ...(connected ? [{ label: `Start ${MODE_LABEL[this.mode]} match`, primary: true, cb: () => this.onStart && this.onStart(this.mode) }] : []),
          ...(connected && this.games ? [{ label: '🎮 Pick a game', cb: () => this.pickGame(code) }] : []),
          ...(!connected ? [{ label: '💬 Text invite', primary: true, cb: () => this.invite(code) }] : []),
          { label: this.nameLabel(), cb: () => this.nameEdit(() => show(connected)) },
          { label: 'Cancel', cb: () => this.exit() },
        ],
      });
      show(false);
      Net.onjoin = () => { Audio.sfx('unlock'); show(true); };
    } catch (e) { this.error(e); }
  },

  // host chooses one specific game instead of the random 3-game set
  pickGame(code) {
    this._ui({
      title: 'Pick a game', sub: 'Your friend is connected.', code,
      buttons: [
        ...this.games.map(g => ({ label: g.label, cb: () => this.onPick && this.onPick(g.id) })),
        { label: 'Back', cb: () => this._ui({ title: 'Friend connected! 🎉', sub: 'Ready when you are.', code, buttons: [
          { label: `Start ${MODE_LABEL[this.mode]} match`, primary: true, cb: () => this.onStart && this.onStart(this.mode) },
          { label: '🎮 Pick a game', cb: () => this.pickGame(code) },
          { label: 'Cancel', cb: () => this.exit() }] }) },
      ],
    });
  },

  inviteLink(code) {
    const base = location.href.split('#')[0].split('?')[0];
    return `${base}?join=${code}&mode=${this.mode}`;
  },

  // Opens the share sheet (or the Messages app) with the room code and the game link.
  async invite(code) {
    const text = `Join my Puffling Party room! Code: ${code}\n${this.inviteLink(code)}`;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    location.href = 'sms:?&body=' + encodeURIComponent(text);
  },

  // Called when the page was opened from an invite link.
  autoJoin(mode, code) {
    this.mode = mode; this.active = true; $('lobby').classList.remove('hidden');
    $('lobbyInput').value = code; this.doJoin();
  },

  joinRoom() {
    this._resetInput();
    this._ui({
      title: 'Enter room code', sub: 'Ask your friend for the 4 letter code.', input: true,
      buttons: [{ label: 'Connect', primary: true, cb: () => this.doJoin() }, { label: 'Back', cb: () => this.menu() }],
    });
    const inp = $('lobbyInput'); inp.value = '';
    inp.oninput = () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); };
    inp.onkeydown = e => { if (e.key === 'Enter') this.doJoin(); };
    setTimeout(() => inp.focus(), 50);
  },

  async doJoin() {
    const code = $('lobbyInput').value.trim().toUpperCase();
    if (code.length !== 4) { this.joinRoom(); this._ui({ title: 'Enter room code', sub: 'The code is 4 letters.', input: true, buttons: [{ label: 'Connect', primary: true, cb: () => this.doJoin() }, { label: 'Back', cb: () => this.menu() }] }); return; }
    $('lobbyInput').blur();
    this._ui({ title: 'Connecting…', sub: `Room ${code}`, buttons: [{ label: 'Cancel', cb: () => this.exit() }] });
    try {
      await Net.join(code);
      const joined = () => this._ui({ title: 'Connected! 🎉', sub: 'Waiting for the host to start the match…', code, buttons: [{ label: this.nameLabel(), cb: () => this.nameEdit(joined) }, { label: 'Leave', cb: () => this.exit() }] });
      joined();
    } catch (e) { this.error(e); }
  },

  error(e) {
    Net.close();
    this._ui({ title: 'Oops', sub: (e && e.message) || 'Something went wrong.', buttons: [{ label: 'Try again', primary: true, cb: () => this.menu() }, { label: 'Back', cb: () => this.exit() }] });
  },
};

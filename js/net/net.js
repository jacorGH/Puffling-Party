// Thin PeerJS wrapper: one host, one guest, JSON messages.
// Room code = 4 letters; the host registers the PeerJS id "ppty-CODE".
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const rndCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

export const Net = {
  peer: null, conn: null, isHost: false, code: '',
  onmsg: null, onclose: null, onopen: null, onjoin: null,

  get connected() { return !!(this.conn && this.conn.open); },

  _open(id) {
    return new Promise((resolve, reject) => {
      if (typeof Peer === 'undefined') return reject(new Error('Multiplayer library failed to load. Check your connection.'));
      const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
      let ready = false;
      const t = setTimeout(() => { if (!ready) { try { p.destroy(); } catch {} reject(new Error('Could not reach the matchmaking server.')); } }, 10000);
      p.on('open', () => { ready = true; clearTimeout(t); this.peer = p; resolve(p); });
      p.on('error', e => {
        if (!ready) { clearTimeout(t); try { p.destroy(); } catch {} reject(e); }
        else if (e.type !== 'peer-unavailable') this._lost();
      });
      p.on('disconnected', () => { if (ready && !this.connected) { try { p.reconnect(); } catch {} } });
    });
  },

  async host() {
    this.close(true);
    for (let i = 0; i < 8; i++) {
      const code = rndCode();
      try { await this._open('ppty-' + code); }
      catch (e) { if (e && e.type === 'unavailable-id') continue; throw e; }
      this.code = code; this.isHost = true;
      this.peer.on('connection', c => {
        if (this.conn) { try { c.close(); } catch {} return; }
        this._attach(c);
        this.onjoin && this.onjoin();
      });
      return code;
    }
    throw new Error('Could not create a room, try again.');
  },

  async join(code) {
    this.close(true);
    await this._open();
    this.isHost = false; this.code = code;
    await new Promise((resolve, reject) => {
      const c = this.peer.connect('ppty-' + code, { reliable: true, serialization: 'json' });
      const t = setTimeout(() => { try { c.close(); } catch {} reject(new Error('No answer from that room.')); }, 12000);
      const onErr = e => { clearTimeout(t); reject(e && e.type === 'peer-unavailable' ? new Error('No room with that code.') : e); };
      this.peer.once('error', onErr);
      c.on('open', () => { clearTimeout(t); this.peer.off('error', onErr); this._attach(c); resolve(); });
    });
  },

  _attach(c) {
    this.conn = c;
    c.on('data', d => { try { this.onmsg && this.onmsg(d); } catch (e) { console.error(e); } });
    c.on('close', () => { if (this.conn === c) this._lost(); });   // ignore late events from an old, replaced connection
    c.on('error', () => { if (this.conn === c) this._lost(); });
    const fire = () => this.onopen && this.onopen();
    if (c.open) fire(); else c.on('open', fire);
  },

  _lost() {
    if (!this.conn) return;
    this.conn = null;
    this.onclose && this.onclose();
  },

  send(obj) { if (this.conn && this.conn.open) { try { this.conn.send(obj); } catch {} } },

  close(quiet) {
    const c = this.conn, p = this.peer;
    this.conn = null; this.peer = null; this.code = '';
    try { c && c.close(); } catch {}
    try { p && p.destroy(); } catch {}
    if (!quiet) this.isHost = false;
  },
};

// Three ways to be in a room, one interface: a Hush server over WebSocket, a friend's browser over WebRTC, or alone on this device.
import { Room } from '../shared/room.js';
import { PROTOCOL, makeCode } from '../shared/rules.js';
import { MAP_IDS } from '../shared/maps/index.js';

const PREFIX = 'hush1-', SLOTS = 6;
const KEY = (() => { let k = sessionStorage.getItem('hush.key'); if (!k) { k = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''); sessionStorage.setItem('hush.key', k); } return k; })();

let serverUp;
export const hasServer = () => (serverUp ??= (async () => {
  if (new URLSearchParams(location.search).has('p2p')) return false;
  try { const c = new AbortController(); setTimeout(() => c.abort(), 3500); const r = await fetch(new URL('./api/health', location.href), { signal: c.signal }); return !!(r.ok && (await r.json()).hush); } catch { return false; }
})());

class Link {
  constructor() { this.on = () => {}; this.lost = () => {}; this.closed = false; this.queue = []; }
  emit(m) { if (this.ready) this.on(m); else this.queue.push(m); }
  listen(on, lost) { this.on = on; this.lost = lost; this.ready = true; const q = this.queue; this.queue = []; q.forEach((m) => on(m)); }
}

/** want: { kind: 'quick' | 'create' | 'join' | 'solo', code, name, av, map }. Resolves to a Link once in a room; rejects with a reason. */
export async function connect(want) {
  if (want.kind === 'solo') return new Host(want).solo();
  if (await hasServer()) return new Ws(want).open();
  return p2p(want);
}

class Ws extends Link {
  constructor(want) { super(); this.want = want; this.tries = 0; }
  open() {
    return new Promise((ok, no) => {
      const u = new URL('./play', location.href); u.protocol = u.protocol.replace('http', 'ws'); u.hash = ''; u.search = '';
      const ws = (this.ws = new WebSocket(u)), { want } = this; let inRoom = false; const late = setTimeout(() => { no('offline'); ws.close(); }, 9000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: want.name, av: want.av, key: KEY, code: this.code ?? want.code, quick: !this.code && want.kind === 'quick', create: !this.code && want.kind === 'create' }));
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'joined') { inRoom = true; clearTimeout(late); this.code = m.code; this.tries = 0; ok(this); } if (m.t === 'sorry') { clearTimeout(late); if (inRoom) { this.closed = true; this.lost(m.why); } else no(m.why); this.closed = true; ws.close(); return; } this.emit(m); };
      ws.onclose = () => { clearTimeout(late); if (this.closed) return; if (!inRoom) return no('offline'); this.retry(); };
      ws.onerror = () => {};
    });
  }
  retry() { if (this.tries++ > 5) { this.closed = true; return this.lost('dropped'); } this.emit({ t: 'link', up: false }); setTimeout(() => { if (!this.closed) this.open().then(() => this.emit({ t: 'link', up: true })).catch((w) => (w === 'nocode' ? this.lost('dropped') : this.retry())); }, 600 * this.tries); }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { this.closed = true; this.ws.close(); }
}

/** Runs the room in this browser: alone, or for friends who connect to us. */
class Host extends Link {
  constructor(want, code = makeCode(), open = false) {
    super(); this.code = code; this.want = want; this.conns = new Map(); this.isHost = true;
    this.room = new Room({ code, open, cfg: { map: want.map ?? 'house', ...(open ? { map: MAP_IDS[(Math.random() * MAP_IDS.length) | 0], fill: 7 } : {}) }, send: (id, m) => { if (id === this.me) return queueMicrotask(() => !this.closed && this.emit(m)); const c = this.conns.get(id); if (c?.open && (m.t !== 's' || (c.dataChannel?.bufferedAmount ?? 0) < 60000)) c.send(m); } });
    this.me = this.room.nextId; this.emit({ t: 'joined', code, id: this.me, open }); this.room.join({ name: want.name, av: want.av, key: KEY });
    // Timers slow to a crawl in background tabs; a worker's do not.
    const w = (this.clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' })))); let last = performance.now();
    w.onmessage = () => { const n = performance.now(), dt = Math.min(0.25, (n - last) / 1000); last = n; this.room.tick(dt); };
  }
  solo() { this.alone = true; return this; }
  serve(peer) {
    this.peer = peer; peer.on('disconnected', () => { if (!this.closed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1500); }); peer.on('error', () => {});
    peer.on('connection', (c) => {
      let me = null, tokens = 90, at = performance.now();
      c.on('data', (m) => {
        const now = performance.now(); tokens = Math.min(90, tokens + ((now - at) / 1000) * 45); at = now; if (--tokens < 0 || !m || typeof m !== 'object') return;
        if (me) return this.room.msg(me.id, m); if (m.t !== 'join') return;
        const no = (why) => { c.send({ t: 'sorry', why }); setTimeout(() => c.close(), 400); }; if (m.v !== PROTOCOL) return no('version');
        const key = typeof m.key === 'string' && m.key.length >= 8 && m.key.length < 64 ? m.key : undefined, old = key && this.room.list.find((p) => p.key === key), id = old ? old.id : this.room.nextId; if (old?.id === this.me) return no('self');
        this.conns.set(id, c); c.send({ t: 'joined', code: this.code, id, open: this.room.open }); const p = this.room.join({ name: m.name, av: m.av, key }); if (typeof p === 'string') { this.conns.delete(id); return no(p); } me = p;
      });
      const bye = () => { if (me && this.conns.get(me.id) === c) { this.conns.delete(me.id); this.room.drop(me.id); me = null; } }; c.on('close', bye); c.on('error', bye);
      c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') bye(); });
    });
    return this;
  }
  send(m) { this.room.msg(this.me, m); }
  close() { this.closed = true; this.clock.terminate(); this.peer?.destroy(); }
}

class Guest extends Link {
  constructor(peer, conn) { super(); this.peer = peer; this.conn = conn; this.gone = false; }
  send(m) { if (this.conn.open) this.conn.send(m); }
  close() { this.closed = true; this.peer.destroy(); }
}

const newPeer = async (id) => {
  const { default: Peer } = await import('peerjs');
  return new Promise((ok, no) => { const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }); const late = setTimeout(() => { p.destroy(); no('offline'); }, 12000); p.once('open', () => { clearTimeout(late); ok(p); }); p.once('error', (e) => { clearTimeout(late); p.destroy(); no(e.type === 'unavailable-id' ? 'taken' : 'offline'); }); });
};
function dial(peer, code, want) {
  return new Promise((ok, no) => {
    const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }), g = new Guest(peer, c); let done = false;
    const fail = (w) => { if (done) return; done = true; clearTimeout(late); peer.off('error', err); c.close(); no(w); }, err = (e) => fail(e.type === 'peer-unavailable' ? 'nocode' : 'blocked'), late = setTimeout(() => fail('blocked'), 12000);
    peer.on('error', err); c.on('open', () => c.send({ t: 'join', v: PROTOCOL, name: want.name, av: want.av, key: KEY }));
    c.on('data', (m) => { if (m.t === 'sorry') { if (done) { g.closed = true; g.lost(m.why); } else fail(m.why); return; } if (m.t === 'joined' && !done) { done = true; clearTimeout(late); peer.off('error', err); g.code = m.code; ok(g); } g.seen = performance.now(); g.emit(m); });
    const lost = () => { if (done && !g.closed) { g.closed = true; g.lost('hostleft'); } else fail('blocked'); }; c.on('close', lost); c.on('iceStateChanged', (s) => { if (s === 'failed') lost(); });
    g.watch = setInterval(() => { if (g.closed) clearInterval(g.watch); else if (done && g.playing && performance.now() - g.seen > 9000) lost(); }, 2000);
  });
}
async function p2p(want) {
  if (want.kind === 'create') { for (let i = 0; i < 4; i++) { const code = makeCode(); try { return new Host(want, code).serve(await newPeer(PREFIX + code)); } catch (e) { if (e !== 'taken') throw e; } } throw 'busy'; }
  if (want.kind === 'join') { const p = await newPeer(); try { return await dial(p, want.code, want); } catch (e) { p.destroy(); throw e; } }
  const p = await newPeer(); // strangers meet in numbered public rooms; whoever finds one empty hosts it
  let clash = 0;
  for (let n = 1; n <= SLOTS; n++) {
    try { return await dial(p, `PUB${n}`, want); } catch (e) {
      if (e !== 'nocode') continue; try { const q = await newPeer(`${PREFIX}PUB${n}`); p.destroy(); return new Host(want, `PUB${n}`, true).serve(q); } catch (e2) { if (e2 !== 'taken') { p.destroy(); throw e2; } if (clash++ < 2) n--; await new Promise((r) => setTimeout(r, 900)); }
    }
  }
  p.destroy(); throw 'busy';
}

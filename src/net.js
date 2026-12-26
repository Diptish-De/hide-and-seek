// Three ways to be in a room, one interface: a Hush server over WebSocket, a friend's browser over WebRTC, or alone on this device.
import { Room } from '../shared/room.js';
import { PROTOCOL, makeCode } from '../shared/rules.js';
import { MAP_IDS } from '../shared/maps/index.js';

const PREFIX = 'hush1-', SLOTS = 6, SILENCE = 20000; // a guest who comes back later than that gets their place back by dialling again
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
  /** Hand everything over to another link, for when the room has moved to someone else's device. */
  become(next, how) { if (this.closed) return next.close(); this.next = next; next.listen((m) => this.on(m), (w) => { this.closed = true; this.lost(w); }); this.emit({ t: 'link', up: true, how }); }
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
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'joined') { inRoom = true; clearTimeout(late); this.code = m.code; this.tries = 0; ok(this); } if (m.t === 'bye') return done && g.recover(true); if (m.t === 'sorry') { clearTimeout(late); if (inRoom) { this.closed = true; this.lost(m.why); } else no(m.why); this.closed = true; ws.close(); return; } this.emit(m); };
      ws.onclose = () => { clearTimeout(late); if (this.closed) return; if (!inRoom) return no('offline'); this.retry(); };
      ws.onerror = () => {};
    });
  }
  retry() { if (this.tries++ > 5) { this.closed = true; return this.lost('dropped'); } this.emit({ t: 'link', up: false }); setTimeout(() => { if (!this.closed) this.open().then(() => this.emit({ t: 'link', up: true })).catch((w) => (w === 'nocode' ? this.lost('dropped') : this.retry())); }, 600 * this.tries); }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { this.closed = true; this.ws.close(); }
}

/** Runs the room in this browser: alone, or for friends who connect to us. `past` is set when we take over a room whose runner has gone. */
class Host extends Link {
  constructor(want, code = makeCode(), open = false, past = null) {
    super(); this.code = code; this.want = want; this.conns = new Map(); this.peers = []; this.gen = past?.gen ?? 0; this.scores = new Map(past?.players.filter((p) => !p.bot).map((p) => [p.id, p.score]));
    this.room = new Room({ code, open, cfg: past?.cfg ?? { map: want.map ?? 'house', ...(open ? { map: MAP_IDS[(Math.random() * MAP_IDS.length) | 0], fill: 7 } : {}) }, send: (id, m) => { if (id === this.me) { if (m.t === 'room') this.state = m; return queueMicrotask(() => !this.closed && !this.next && this.emit(m)); } const c = this.conns.get(id); if (c?.open && (m.t !== 's' || (c.dataChannel?.bufferedAmount ?? 0) < 60000)) c.send(m); } });
    if (past) for (const [tag, s] of [...(past.past ?? []), ...past.players.filter((p) => p.tag && p.score).map((p) => [p.tag, p.score])]) this.room.past.set(tag, s);
    this.me = this.room.nextId; this.emit(this.hello(this.me)); this.inherit(this.room.join({ name: want.name, av: want.av, key: KEY }), past?.me);
    // Timers slow to a crawl in background tabs; a worker's do not.
    const w = (this.clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' })))); let last = performance.now();
    w.onmessage = () => { const n = performance.now(), dt = Math.min(0.25, (n - last) / 1000); if (n - last > 3000) for (const c of this.conns.values()) c.seen = n; last = n; this.room.tick(dt); if (n > (this.beat ?? 0)) { this.beat = n + 2000; for (const c of [...this.conns.values()]) { if (c.open) c.send({ t: 'hi' }); if (c.beats && n - c.seen > SILENCE) { c.bye(); c.close(); } } } }; // both sides notice if the other vanishes
  }
  solo() { this.alone = true; return this; }
  hello(id) { return { t: 'joined', code: this.code, id, open: this.room?.open ?? false, by: this.me, gen: this.gen }; }
  inherit(p, was) { const s = this.scores.get(was); if (s && typeof p === 'object') { this.scores.delete(was); p.score = s; this.room.announce(); } }
  serve(peer) {
    this.peers.push(peer); peer.on('disconnected', () => { if (!this.closed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1500); }); peer.on('error', () => {});
    peer.on('connection', (c) => {
      let me = null, tokens = 90, at = performance.now();
      c.on('data', (m) => {
        const now = performance.now(); c.seen = now; if (m?.t === 'hi') { c.beats = true; return; } tokens = Math.min(90, tokens + ((now - at) / 1000) * 45); at = now; if (--tokens < 0 || !m || typeof m !== 'object') return;
        if (me) return this.room.msg(me.id, m); if (m.t !== 'join') return;
        const no = (why) => { c.send({ t: 'sorry', why }); setTimeout(() => c.close(), 400); }; if (m.v !== PROTOCOL) return no('version');
        const key = typeof m.key === 'string' && m.key.length >= 8 && m.key.length < 64 ? m.key : undefined, old = key && this.room.list.find((p) => p.key === key), id = old ? old.id : this.room.nextId; if (old?.id === this.me) return no('self');
        this.conns.set(id, c); this.met = true; c.send(this.hello(id)); const p = this.room.join({ name: m.name, av: m.av, key }); if (typeof p === 'string') { this.conns.delete(id); return no(p); } me = p; if (m.gen === this.gen) this.inherit(p, m.was);
      });
      const bye = () => { if (me && this.conns.get(me.id) === c) { this.conns.delete(me.id); this.room.drop(me.id); me = null; } }; c.bye = bye; c.on('close', bye); c.on('error', bye);
      c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') bye(); });
    });
    if (!this.awake) { this.awake = () => { if (document.hidden) this.hidAt = performance.now(); else if (this.met && performance.now() - (this.hidAt ?? Infinity) > 5000) setTimeout(() => this.follow(), 1500); }; document.addEventListener('visibilitychange', this.awake); }
    return this;
  }
  /** After taking over, also answer to the room's own code as soon as the old runner's claim on it lapses, so friends can still join by code. */
  async claim() { for (let i = 0; !this.closed && !this.next && i < 60; i++) { try { const p = await newPeer(PREFIX + this.code); if (this.closed || this.next) p.destroy(); else this.serve(p); return; } catch { await rest(i < 15 ? 3000 : 20000); } } }
  /** We slept (a locked phone, say) and everyone has gone: if the room moved on without us, go after it. */
  async follow() {
    if (this.closed || this.next || this.conns.size) return; const p = await newPeer().catch(() => null); if (!p) return;
    try { const g = await dial(p, address(this.code, this.gen + 1), this.want, 5000, { was: this.me, gen: this.gen + 1 }); if (this.closed || this.conns.size) return g.close(); this.stop(); this.become(g, 'followed'); } catch { p.destroy(); }
  }
  set playing(v) { if (this.next) this.next.playing = v; }
  send(m) { if (this.next) this.next.send(m); else this.room.msg(this.me, m); }
  stop() { this.clock.terminate(); document.removeEventListener('visibilitychange', this.awake); for (const p of this.peers) p.destroy(); }
  close() { if (this.closed) return; this.closed = true; if (this.next) return this.next.close(); for (const c of this.conns.values()) if (c.open) c.send({ t: 'bye' }); this.clock.terminate(); setTimeout(() => this.stop(), 250); }
}

const rest = (ms) => new Promise((r) => setTimeout(r, ms)), address = (code, gen) => (gen ? `${code}-${gen}` : code);
class Guest extends Link {
  constructor(peer, conn, want) { super(); this.peer = peer; this.conn = conn; this.want = want; }
  set playing(v) { this.live = v; if (this.next) this.next.playing = v; }
  heard(m) { if (m.t === 'joined') { this.code = m.code; this.me = m.id; this.by = m.by ?? 1; this.gen = m.gen ?? 0; } if (m.t === 'room') this.state = m; }
  send(m) { if (this.next) this.next.send(m); else if (this.conn.open) this.conn.send(m); }
  close() { this.closed = true; this.peer.destroy(); this.next?.close(); }
  /** The device that ran the room has gone. Get back to it if it was only a hiccup; otherwise the longest-standing player takes over. */
  async recover(left) {
    if (this.moving || this.closed) return; this.moving = true; this.emit({ t: 'link', up: false, how: 'moving' }); this.peer.destroy();
    try { const [next, how] = await succeed(this, left); this.become(next, how); } catch { if (!this.closed) { this.closed = true; this.lost('hostleft'); } }
  }
}
async function succeed(g, left) {
  if (!g.state) throw 'hostleft'; let peer = null; const redial = async (addr, extra) => { if (!peer || peer.destroyed || peer.disconnected) { peer?.destroy(); peer = await newPeer(); } return dial(peer, addr, g.want, 5000, extra); };
  if (!left) try { return [await redial(address(g.code, g.gen)), 'back']; } catch { /* really gone */ }
  const gen = g.gen + 1, addr = address(g.code, gen), turn = g.state.players.filter((p) => !p.bot && !p.gone && p.id !== g.by).sort((a, b) => a.id - b.id).findIndex((p) => p.id === g.me), t0 = performance.now(); let tried = false;
  while (!g.closed && performance.now() - t0 < 45000) {
    if (!tried && performance.now() - t0 >= Math.max(0, turn) * 6000) {
      tried = true; const p = await newPeer(PREFIX + addr).catch((e) => { if (e !== 'taken') tried = false; return null; });
      if (p) { peer?.destroy(); if (g.closed) { p.destroy(); break; } const h = new Host(g.want, g.code, g.state.open, { ...g.state, me: g.me, gen }).serve(p); h.claim(); return [h, 'hosting']; }
    } else try { return [await redial(addr, { was: g.me, gen }), 'moved']; } catch { /* not up yet */ }
    await rest(700);
  }
  peer?.destroy(); throw 'hostleft';
}

const newPeer = async (id) => {
  const { default: Peer } = await import('peerjs');
  return new Promise((ok, no) => { const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }); const late = setTimeout(() => { p.destroy(); no('offline'); }, 20000); p.once('open', () => { clearTimeout(late); ok(p); }); p.once('error', (e) => { clearTimeout(late); p.destroy(); no(e.type === 'unavailable-id' ? 'taken' : 'offline'); }); });
};
function dial(peer, code, want, patience = 12000, extra = {}) {
  return new Promise((ok, no) => {
    const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }), g = new Guest(peer, c, want); let done = false;
    const fail = (w) => { if (done) return; done = true; clearTimeout(late); peer.off('error', err); c.close(); no(w); }, err = (e) => fail(e.type === 'peer-unavailable' ? 'nocode' : 'blocked'), late = setTimeout(() => fail('blocked'), patience);
    peer.on('error', err); c.on('open', () => c.send({ t: 'join', v: PROTOCOL, name: want.name, av: want.av, key: KEY, ...extra }));
    c.on('data', (m) => { if (m.t === 'sorry') { if (done) { g.closed = true; g.lost(m.why); } else fail(m.why); return; } if (m.t === 'joined' && !done) { done = true; clearTimeout(late); peer.off('error', err); ok(g); } g.heard(m); g.seen = performance.now(); g.missed = 0; if (m.t !== 'hi') g.emit(m); });
    const lost = () => { if (done) g.recover(false); else fail('blocked'); }; c.on('close', lost); c.on('iceStateChanged', (s) => { if (s === 'failed') lost(); });
    g.watch = setInterval(() => { if (g.closed || g.moving) return clearInterval(g.watch); if (done && c.open) c.send({ t: 'hi' }); if (done && performance.now() - g.seen > 7000 && ++g.missed > 1) lost(); }, 1500);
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

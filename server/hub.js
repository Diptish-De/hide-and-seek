// Finds or makes a room for each connection and keeps every room's clock running.
import { Room } from '../shared/room.js';
import { PROTOCOL, PHASE, MAX_PLAYERS, makeCode } from '../shared/rules.js';

const MAX_ROOMS = 300, RATE = 45, BURST = 90;

export class Hub {
  constructor() {
    this.rooms = new Map(); this.last = performance.now();
    this.timer = setInterval(() => this.tick(), 50); this.beat = setInterval(() => this.ping(), 12000); this.socks = new Set();
  }
  stats() { let players = 0; for (const r of this.rooms.values()) players += r.humans.length; return { rooms: this.rooms.size, players }; }
  stop() { clearInterval(this.timer); clearInterval(this.beat); }

  tick() {
    const now = performance.now(), dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
    for (const [code, r] of this.rooms) {
      try { r.tick(dt); } catch (e) { console.error(`room ${code}:`, e); r.all({ t: 'sorry', why: 'crash' }); this.rooms.delete(code); continue; }
      if (r.empty > 30) this.rooms.delete(code);
    }
  }
  ping() { for (const s of this.socks) { if (s.dead) { s.terminate(); continue; } s.dead = true; s.ping(); } }

  open(open, cfg) {
    if (this.rooms.size >= MAX_ROOMS) return null;
    let code; do code = makeCode(); while (this.rooms.has(code));
    const socks = new Map(), room = new Room({ code, open, cfg, send: (id, m) => { const s = socks.get(id); if (s?.readyState === 1 && (m.t !== 's' || s.bufferedAmount < 65536)) s.send(JSON.stringify(m)); } });
    room.socks = socks; this.rooms.set(code, room); return room;
  }
  find(m) {
    if (m.quick) { // the fullest public room that still has space, preferring one where you can play straight away
      let best = null, bs = -1; for (const r of this.rooms.values()) { const n = r.humans.length; if (!r.open || n >= MAX_PLAYERS || !n) continue; const s = n + (r.phase === PHASE.LOBBY ? 6 : r.phase === PHASE.END ? 4 : r.phase === PHASE.SEEK ? 0 : 3); if (s > bs) { bs = s; best = r; } }
      return best ?? this.open(true, { map: ['house', 'school', 'park', 'depot', 'museum'][(Math.random() * 5) | 0], fill: 7 });
    }
    if (m.create) return this.open(false, {});
    return this.rooms.get(String(m.code ?? '').toUpperCase().slice(0, 4)) ?? 'nocode';
  }

  connect(ws) {
    let room = null, me = null, tokens = BURST, at = performance.now();
    this.socks.add(ws); ws.on('pong', () => { ws.dead = false; }); ws.on('error', () => {});
    const hello = setTimeout(() => { if (!me) ws.close(); }, 10000);
    const guard = (f) => (...a) => { try { f(...a); } catch (e) { console.error('connection', e); ws.terminate(); } }; // one bad client must never take the server down
    ws.on('message', guard((raw) => {
      const now = performance.now(); tokens = Math.min(BURST, tokens + ((now - at) / 1000) * RATE); at = now; if (--tokens < 0) { if (tokens < -200) ws.terminate(); return; }
      ws.dead = false; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
      if (me) { try { room.msg(me.id, m); } catch (e) { console.error('message', e); } return; }
      if (m.t !== 'join') return; const no = (why) => { ws.send(JSON.stringify({ t: 'sorry', why })); };
      if (m.v !== PROTOCOL) return no('version');
      if (m.code != null && typeof m.code !== 'string') return no('nocode');
      const r = this.find(m); if (!r) return no('busy'); if (r === 'nocode') return no('nocode');
      const key = typeof m.key === 'string' && m.key.length >= 8 && m.key.length < 64 ? m.key : undefined;
      const old = key && r.list.find((p) => p.key === key); if (old) { const s = r.socks.get(old.id); r.socks.delete(old.id); s?.close(); }
      // The socket has to be known before join() starts sending to it.
      const id0 = old ? old.id : r.nextId; r.socks.set(id0, ws); ws.send(JSON.stringify({ t: 'joined', code: r.code, id: id0, open: r.open }));
      const p = r.join({ name: m.name, av: m.av, key }); if (typeof p === 'string') { r.socks.delete(id0); return no(p); }
      if (p.id !== id0) { r.socks.delete(id0); r.socks.set(p.id, ws); }
      room = r; me = p; clearTimeout(hello);
    }));
    ws.on('close', guard(() => { clearTimeout(hello); this.socks.delete(ws); if (me && room.socks.get(me.id) === ws) { room.socks.delete(me.id); room.drop(me.id); } }));
  }
}

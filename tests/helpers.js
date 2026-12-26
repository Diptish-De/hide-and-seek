import { rng } from '../shared/kit.js';
import { Room } from '../shared/room.js';
export function makeRoom(opts = {}, seed = 1) {
  const out = new Map(), room = new Room({ code: 'TEST', rand: rng(seed), send: (id, m) => { if (!out.has(id)) out.set(id, []); out.get(id).push(JSON.parse(JSON.stringify(m))); }, ...opts });
  return { room, out, got: (id, f) => (out.get(id) ?? []).filter(f), run: (s, dt = 1 / 20) => { for (let t = 0; t < s; t += dt) room.tick(dt); } };
}

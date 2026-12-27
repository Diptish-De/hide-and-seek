// What people did in a round, and who deserves a mention for it. One award each at most, and only for something worth telling.
import { F } from './rules.js';

export const tally = () => ({ walk: 0, noise: 0, kicks: 0, jumps: 0, near: 99, box: 0, still: 0, now: 0, first: null, x: null, z: 0, air: false });

/** Called for everyone on every tick of a round. `seek` is true once the looking has started. */
export function watch(p, dt, seek) {
  const s = p.did; if (!s) return;
  if (p.role !== 'hide' && p.role !== 'seek') { s.x = null; return; }
  const d = s.x == null ? 0 : Math.hypot(p.x - s.x, p.z - s.z); s.x = p.x; s.z = p.z; if (d < 1.2) s.walk += d; // more than that is not walking, it is being put somewhere
  const air = !!(p.flags & F.air); if (air && !s.air) s.jumps++; s.air = air;
  if (!seek || p.role !== 'hide') return;
  if (d > 0.004) s.now = 0; else { s.now += dt; if (s.now > s.still) s.still = s.now; }
  if (p.flags & F.box) s.box += dt; if (p.near < s.near) s.near = p.near;
}

// kind, whose it can be, how much, least worth a mention, how special (higher goes first)
const KINDS = [
  ['finds', (p) => p.wasSeek && p.finds, 3, 8], ['quick', (p) => p.did.first != null && 40 - p.did.first, 5, 6, (p) => p.did.first], ['ducks', (p) => p.ducks, 2, 9], ['ghost', (p) => p.boos, 1, 9],
  ['near', (p) => p.survived && !p.wasSeek && 4 - p.did.near, 2.4, 10, (p) => p.did.near], ['last', (p) => !p.survived && p.foundAt != null && p.lasted, 45, 5, (p) => p.lasted], ['box', (p) => p.did.box, 25, 7], ['still', (p) => !p.wasSeek && p.did.still, 50, 3],
  ['ball', (p) => p.did.kicks, 3, 7], ['jump', (p) => p.did.jumps, 6, 6], ['loud', (p) => !p.wasSeek && p.did.noise, 9, 4], ['walk', (p) => !p.wasSeek && p.did.walk, 90, 4],
];
export function awards(list, most = 6) {
  const got = new Set(), out = [];
  for (const [k, of, least, , show] of [...KINDS].sort((a, b) => b[3] - a[3])) {
    const best = list.filter((p) => p.did && !got.has(p.id)).map((p) => [p, of(p) || 0]).sort((a, b) => b[1] - a[1])[0]; if (!best || best[1] < least) continue;
    if (k === 'last' && list.some((p) => p.survived && !p.wasSeek)) continue; // somebody else was never found at all
    const v = (show ?? of)(best[0]); got.add(best[0].id); out.push({ id: best[0].id, k, v: Math.round(v * 10) / 10 }); if (out.length >= most) break;
  }
  return out;
}

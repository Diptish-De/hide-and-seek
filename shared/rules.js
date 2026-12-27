// Every number that shapes a round lives here; client, server and bots all read it.
export const PROTOCOL = 6;
export const MAX_PLAYERS = 10;
export const PHASE = { LOBBY: 'lobby', LOAD: 'load', HIDE: 'hide', SEEK: 'seek', END: 'end' };
/** A short public mark for a player's private key, so a room can recognise someone who comes back without telling others the key. */
export function tagOf(key) { if (!key) return ''; let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < key.length; i++) { const c = key.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
export const REVEAL = { most: 2, each: 2.9, after: 1.3 }; // when time is up the camera visits this many survivors, for this long each
export const TIME = { quick: 14, load: 30, hide: 28, seek: [120, 180, 240, 300], end: 16, baseOpens: 0.45, nervous: 40 };
export const SPEED = { hide: { walk: 2.7, run: 5.0, crouch: 1.45 }, seek: { walk: 3.0, run: 5.35, crouch: 1.6 } };
export const STAMINA = { hide: 4.5, seek: 6, back: 0.34, lock: 1.2 }; // seconds of running, share regained per second, pause after running dry
export const BREATH = { hold: 7.5, back: 4.5, heard: 4.2, lock: 1.6 }; // seconds of holding, seconds to refill, metres a breath carries
export const NOISE = { walk: 5, run: 13, seekwalk: 11, seekrun: 17, breath: 4.2, gasp: 11, whistle: 30, pebble: 16, door: 7, search: 14, swing: 8, quack: 14, land: 9 };
export const TAG = { range: 2.35, slack: 0.45, cone: 0.35, cool: 0.7 };
export const SEARCH = { time: 0.95, range: 2.2, checked: 20 };
export const LISTEN = { range: 17, wait: 1.7, cool: 18, jitter: 1.1 };
export const PEBBLES = 3, WHISTLE_COOL = 7;
export const SAFE_RANGE = 1.5;
export const POINTS = { find: 100, first: 50, survive: 150, safe: 200, second: 1, whistle: 15, closecall: 25, fooled: 40, boo: 10, duck: 30, flock: 50 };
export const MODES = {
  classic: { name: 'Classic', line: 'Found means out. Make it home and you are safe.' },
  infection: { name: 'Spreading', line: 'Everyone found joins the seekers. Last one hidden wins.' },
};
export const SAY = ['Over here', 'They are close', 'Hold your breath', 'Run!', 'Good hiding', 'Nice find', 'One more round?', 'Ha!', 'Sorry!', 'Ready'];
export const EMOTES = ['wave', 'clap', 'cheer', 'scratch', 'sad'];
const WHERE = { bed: 'under', table: 'under', desk: 'under', car: 'under', curtain: 'behind' };
/** "under the bed", "in the wardrobe" */
export const inSpot = (kind) => kind === 'disguise' ? 'in disguise' : `${WHERE[kind] ?? 'in'} the ${SPOT_NAME[kind] ?? kind}`;
export const SPOT_NAME = { wardrobe: 'wardrobe', locker: 'locker', cupboard: 'cupboard', curtain: 'curtain', bed: 'bed', table: 'table', desk: 'desk', bush: 'bush', chest: 'chest', shower: 'shower', car: 'car cover', tube: 'tunnel', crate: 'crate', barrel: 'barrel', container: 'container' };
export const CAST = ['willie', 'popeye', 'betty', 'felix', 'olive', 'pooh', 'minnie', 'pinocchio', 'cheshire', 'alice', 'oswald', 'tinman'];
export const F = { crouch: 1, run: 2, torch: 4, hold: 8, seek: 16, spot: 32, count: 64, air: 128, box: 256, ghost: 512 };
/** Found, or home safe: float about, rattle furniture, frighten seekers. A seeker who has just had a fright is left alone for `again` seconds. */
export const GHOST = { speed: 5.5, cool: 9, reach: 3, stun: 1.4, again: 12, noise: 13 };
/** A counting seeker may cheat, but everybody hears about it. */
export const PEEK = { times: 2, for: 1.4, gap: 4, cost: 20 };
/** Rubber ducks, loose around the place once the seeking starts. Worth points, but they quack, and they ride on your head. The last one opens home early. */
export const DUCKS = { few: 4, many: 5, reach: 0.95, apart: 8, clear: 7, late: 3 }; // how many, how close to grab, metres between them and from home, seconds until a seeker who was not looking learns one is gone
/** What hiders can sneak about under on each map: model, size, name. Copies stand around as decoys. */
export const DISGUISE = { house: ['cardboard_box_01', 2.2, 'box'], school: ['bin_rust', 1.15, 'bin'], park: ['shrub_a', 0.7, 'bush'], depot: ['barrel_03', 1.12, 'barrel'], museum: ['antique_ceramic_vase_01', 2.6, 'vase'] };
export const DECOYS = 9, FOOLED = { near: 2.4, gone: 4.5 }; // a seeker who came this close to a disguise and walked off was fooled
export const autoSeekers = (n) => (n > 6 ? 2 : 1);

const BAD = /f+u+c+k|sh[i1]t|n[i1]gg|f[a4]gg|c+u+n+t|b[i1]tch|r[a4]pe|h[i1]tler|p[o0]rn|wh[o0]re|sl[u]t|k[i1]ke|ch[o0]d/i;
export function cleanName(s) {
  s = (typeof s === 'string' ? s.slice(0, 200) : '').normalize('NFKC').replace(/[\p{C}<>&"'`]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim();
  return !s || BAD.test(s.replace(/[^a-z0-9]/gi, '')) ? '' : s;
}
export const makeCode = (r = Math.random) => Array.from({ length: 4 }, () => 'BCDFGHJKLMNPQRSTVWXZ'[(r() * 20) | 0]).join(''); // no vowels, so no words

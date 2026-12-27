import './style.css';
import './skin.css';
import { CAST, PHASE, REVEAL, SEARCH, LISTEN, WHISTLE_COOL, SPOT_NAME, DISGUISE, GHOST, PEEK, inSpot, SAY, TIME, cleanName } from '../shared/rules.js';
import { SORRY, UI } from './ui.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { sound } from './audio.js';
import { connect, hasServer } from './net.js';
import { Stage } from './stage.js';

const $ = (s) => document.querySelector(s), q = new URLSearchParams(location.search), store = localStorage;
const me = { name: store.getItem('hush.name') || '', av: CAST.includes(store.getItem('hush.av')) ? store.getItem('hush.av') : CAST[(Math.random() * CAST.length) | 0] };
let link = null, room = null, id = 0, phase = null, role = null, ends = 0, searchAt = 0, searching = null, whistleAt = -99, listenAt = -99, hidersLeft = 0, booAt = -99, hushTill = -99, peeks = 0, flock = [0, 0], solo = false, wake = null, checked = new Map(), baseOpen = false;

const canvas = $('#view'), input = new Input(canvas, $('#pad')), game = new Game(canvas, input), ui = new UI(command), stage = new Stage(game);
document.body.classList.toggle('touch', input.touch); ui.touch = input.touch; if (input.touch) $('#pad').hidden = false;
game.send = (m) => link?.send(m);
$('#name').value = me.name; $('#still').style.backgroundImage = `url(./ui/menu${innerHeight > innerWidth ? '_p' : ''}.webp)`;
const now = () => performance.now() / 1000, left = () => Math.max(0, ends - now());
const player = (pid) => room?.players.find((p) => p.id === pid), nameOf = (pid) => (pid === id ? 'You' : player(pid)?.name ?? 'Someone');

// A new player gets each of these once, at the moment it is useful.
const tips = new Set(JSON.parse(store.getItem('hush.tips') ?? '[]')), T = (touch, keys) => (input.touch ? touch : keys);
const TIP = {
  hide: () => T('Walk up to a wardrobe, bed or bush. The door button lights up when you can hide.', 'Walk up to a wardrobe, bed or bush and press E to hide.'),
  inside: () => T('Drag to look out. When footsteps come close, press and hold the breath button.', 'Look out with the mouse. When footsteps come close, hold Space to hold your breath.'),
  box: () => 'Stand still and you look like scenery. Move and your feet show. Running throws it off.',
  seek: () => T('Gold marks show where a noise came from. Listen picks up breathing nearby.', 'Gold marks show where a noise came from. Press Q to listen for breathing nearby.'),
  ghost: () => T('You can float through walls. Get next to a wardrobe or a seeker and press Boo.', 'You can float through walls. Get next to a wardrobe or a seeker and click to go boo.'),
  peek: () => T('Press the eye to peek through your fingers. It costs points and they will know.', 'Click to peek through your fingers. It costs points and they will know.'),
  duck: () => 'Find all the rubber ducks and home opens early. They do quack, though.',
  home: () => 'Get out and run to the chalk circle where the counting happened. Reach it and you are safe.',
};
function tip(k, after = 0) { if (tips.has(k)) return; const r = room; setTimeout(() => { if (room?.round !== r?.round || tips.has(k) || !(can() || game.floating) || ui.screen !== 'play' || game.time < (game.stun ?? 0)) return; tips.add(k); store.setItem('hush.tips', JSON.stringify([...tips])); ui.toast(TIP[k]()); }, after); }

// ---- commands from buttons ----
function command(what, a, b) {
  sound.unlock(); if (!['vol', 'sens', 'closed'].includes(what)) sound.tap();
  switch (what) {
    case 'cast': me.av = CAST[(CAST.indexOf(me.av) + a + CAST.length) % CAST.length]; store.setItem('hush.av', me.av); return stage.show(me.av, a);
    case 'name': me.name = cleanName(a); $('#name').value = me.name; if (a.trim() && !me.name) ui.toast('Pick another name, please.'); return store.setItem('hush.name', me.name);
    case 'go': return enter(a, b);
    case 'leave': return leave();
    case 'share': return share();
    case 'start': return link?.send({ t: 'start' });
    case 'tolobby': return link?.send({ t: 'lobby' });
    case 'cfg': return link?.send({ t: 'cfg', ...a });
    case 'kick': return link?.send({ t: 'kick', id: a });
    case 'say': link?.send({ t: 'say', k: a }); return input.lock();
    case 'next': return game.nextTarget();
    case 'pause': input.release(); return ui.open('pause');
    case 'vol': return sound.setVolume(a);
    case 'sens': return input.setSens(a);
    case 'quality': if (a === game.qname) return; game.setQuality(a); if (ui.screen === 'menu') stage.refresh(); return ui.settings({ vol: sound.volume, sens: input.sens, quality: a });
    case 'closed': if (ui.screen === 'play' && !ui.dialog) input.lock();
  }
}
ui.settings({ vol: sound.volume, sens: input.sens, quality: game.qname });
addEventListener('pointerdown', () => sound.unlock(), { passive: true }); addEventListener('keydown', () => sound.unlock()); for (const e of ['touchend', 'click']) addEventListener(e, () => sound.unlock(), { passive: true }); // iPhones only allow sound once a finger lifts

async function enter(kind, code) {
  if (link || enter.busy) return; me.name = cleanName($('#name').value) || me.name; enter.busy = true; ui.busy(true); const slow = setTimeout(() => ui.toast('Still connecting…'), 2500);
  try { link = await connect({ kind, code, name: me.name, av: me.av }); solo = kind === 'solo'; link.listen(hear, lost); } catch (why) { console.warn('join failed', why); ui.toast(SORRY[why] ?? SORRY.offline); if (why === 'nocode') history.replaceState(null, '', location.pathname + location.search); } finally { clearTimeout(slow); enter.busy = false; ui.busy(false); }
}
function lost(why) { const w = SORRY[why] ?? SORRY.dropped; leave(true); ui.toast(w); }
function leave(gone) {
  if (link && !gone) link.close(); link = null; room = null; phase = null; role = null; input.active = false; input.release(); wake?.release?.(); wake = null; ui.closeAll(); game.clear(); game.mode = 'menu'; ui.peek(null); ui.dread(0); ui.show('menu'); $('#still').classList.remove('gone'); if (location.hash) history.replaceState(null, '', location.pathname + location.search); $('#codeform').classList.remove('invite'); $('#codeform label').textContent = 'Have a code?'; $('.tag').textContent = 'Hide. Wear a box. Try not to giggle.'; stage.enter(me.av);
}
async function share() {
  const url = `${location.origin}${location.pathname}#${room.code}`, text = `Hide and seek? My room code is ${room.code}.`;
  try { if (navigator.share && input.touch) return await navigator.share({ title: 'Hush', text, url }); await navigator.clipboard.writeText(url); ui.toast('Link copied. Send it to your friends.'); } catch (e) { if (e.name !== 'AbortError') ui.toast(`Tell them the code: ${room.code}`); }
}

// ---- messages from the room ----
function hear(m) {
  switch (m.t) {
    case 'joined': id = m.id; if (!m.open && !solo) history.replaceState(null, '', `${location.pathname}${location.search}#${m.code}`); return;
    case 'room': return onRoom(m);
    case 'you': return game.level ? game.you(m) : (game.wantYou = m);
    case 's': ends = now() + m.l; hidersLeft = m.n; link.playing = true; return game.snapshot(m);
    case 'fix': return game.fix(m);
    case 'spot': game.intoSpot(m); if (m.id != null) tip('inside', 900); return ui.peek(m.id == null ? null : game.level.spots[m.id].kind);
    case 'ev': return game.level && onEvent(m);
    case 'say': { const p = player(m.id); if (!p) return; sound.tap(); if (ui.screen === 'lobby') return ui.bubble(m.id, m.k); return ui.feed([el('b', p.id === id ? 'You' : p.name), `: ${SAY[m.k]}`]); }
    case 'result': return finale(m);
    case 'kicked': link.close(); return lost('kicked');
    case 'link': return ui.toast(m.up ? { hosting: 'The room maker left, so your device runs the room now. Keep this page open.', moved: 'The room maker left. The room carries on, scores and all.', followed: 'The room carried on without you. You are back in it.' }[m.how] ?? 'Back in the room.' : m.how === 'moving' ? 'Lost the room maker. Keeping the room going…' : 'Connection lost. Trying to get back…');
  }
}
/** The bell, then a visit to each survivor's hiding place, then the scores. */
function finale(m) {
  ui.untoast(); ui.closeAll(); input.active = false; input.release(); ui.peek(null); ui.dread(0); ui.call(m.away ? 'Time!' : 'All found', '', '', 1500);
  game.rehearse(m.rows, id); const show = m.show ?? [], r = room.round, still = () => room?.phase === PHASE.END && room.round === r, at = (s, f) => setTimeout(() => still() && f(), s * 1000);
  show.forEach((s, i) => at(REVEAL.after + i * REVEAL.each, () => { const w = m.rows.find((p) => p.id === s.id); if (!w || !game.reveal(s)) return; const k = s.spot == null ? null : game.level.spots[s.spot].kind, where = k ? inSpot(k) : 'out in the open'; sound.noise('whistle', 0.5, null, 0, game.map); ui.call(w.id === id ? 'You' : w.name, k ? `${where[0].toUpperCase()}${where.slice(1)} all along` : 'Hiding in plain sight', 'gold', REVEAL.each * 1000 - 200); }));
  at(REVEAL.after + 0.2 + show.length * REVEAL.each, () => { ui.results(m, id, room, left()); const up = game.perform($('#podium'), (k, i) => (k === 'pop' ? (i < 3 ? sound.pop() : 0) : k === 'trick' ? sound.hop() : sound.tada())); $('#results').classList.toggle('staged', up); if (!up) m.won === (role0 === 'seek' ? 'seek' : 'hide') ? sound.good() : sound.bell(1); });
}
let showy = 0; $('#podium').addEventListener('click', () => link?.send({ t: 'emote', k: ['cheer', 'wave', 'clap'][showy++ % 3] })); // on stage these are a somersault, a spin and a wiggle
const dress = () => DISGUISE[game.map.id][2];
const buzz = (p) => { if (input.touch) try { navigator.vibrate?.(p); } catch { /* not every phone can */ } };
let role0 = null; // the side you started this round on
const el = (t, s) => { const n = document.createElement(t); n.textContent = s; return n; };

async function onRoom(m) {
  const was = room, old = phase, oldRole = role; room = m; phase = m.phase; const mine = player(id); role = mine?.role ?? 'wait'; if (m.left != null) ends = now() + m.left;
  if (phase === PHASE.LOBBY) {
    if (old !== PHASE.LOBBY) { game.clear(); game.mode = 'menu'; input.active = false; input.release(); ui.peek(null); ui.dread(0); ui.closeAll(); ui.show('lobby'); $('#still').classList.remove('gone'); } $('#still').style.backgroundImage = `url(./ui/map_${m.cfg.map}.webp)`; ui.lobby(m, id, solo); return;
  }
  const fresh = old == null || old === PHASE.LOBBY || (phase === PHASE.LOAD && old !== PHASE.LOAD); if (fresh) { role0 = role; if (!(await prepare(m))) return; }
  if (room !== m && !fresh) return; const r = room; game.roster(r.players, id); game.setPhase(r.phase); ui.roster(r.players, id); if (ui.screen === 'results') ui.resultHost(r, id);
  if (oldRole === 'out' && role === 'seek' && r.phase === PHASE.SEEK) { ui.call('Your turn to seek', 'Find the rest of them.', 'red'); ui.watch(null); }
  if ((was?.phase !== r.phase || fresh) && r.phase !== PHASE.LOAD && r.phase !== PHASE.END) begin(r.phase, fresh && r.phase === PHASE.SEEK);
}

async function prepare(m) {
  const map = m.cfg.map; ui.closeAll(); input.active = false; $('#still').style.backgroundImage = `url(./ui/map_${map}.webp)`; $('#still').classList.remove('gone'); ui.peek(null); ui.dread(0); ui.loading(map); game.mode = 'menu'; game.stage = null; stage.leave();
  try { await game.loadMap(map, (k) => ui.progress(k)); } catch (e) { console.error(e); ui.toast('Part of the scene did not load. Trying once more…'); try { await game.loadMap(map, (k) => ui.progress(k)); } catch { lost('offline'); return false; } }
  if (!link || !room || room.phase === PHASE.LOBBY) return false; if (game.wantYou) { game.you(game.wantYou); game.wantYou = null; }
  ui.note('Waiting for everyone to arrive…'); link.send({ t: 'ready' }); checked.clear(); baseOpen = false; whistleAt = listenAt = -99; try { wake = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim; nothing else changes */ }
  return true;
}
function begin(ph, late) {
  game.mode = 'play'; input.active = true; ui.show('play'); $('#still').classList.add('gone'); sound.ambience(game.map.ambience); input.lock(); searching = null;
  if (ph === PHASE.HIDE) { ui.tally(-1); peeks = PEEK.times; if (role === 'seek') tip('peek', 3600); if (role === 'seek') ui.call('You are seeking', 'Eyes shut. Keep your ears open.', 'red'); else if (role === 'hide') ui.call('Hide', `${TIME.hide} seconds. ${input.touch ? 'Push the stick further to run.' : 'Hold Shift to run.'}`, 'gold'); if (role === 'hide') tip('hide', 3000); }
  if (ph === PHASE.SEEK) { ui.tally(-1); if (late || role === 'wait') return ui.call('Round in progress', 'You join the next one. Watch for now.'); sound.bell(2); if (role === 'seek') { if (!late) { game.yaw = game.openYaw(); game.pitch = 0; } ui.call('Ready or not', 'Here you come.', 'red'); tip('seek', 3000); } else if (role === 'hide') { ui.call('They are looking', 'Stay quiet.', '', 2200); tip('duck', 5200); } }
}

function onEvent(m) {
  const spots = game.level.spots;
  switch (m.k) {
    case 'noise': {
      const at = { x: m.x, y: m.y, z: m.z }; sound.noise(m.n, m.v, at, m.m, game.map); if (m.spot != null) game.world.openSpot(m.spot);
      const who = m.id ? player(m.id) : null, foe = m.s && role === 'seek' ? false : m.n === 'ball' && role === 'hide' ? !!m.s : role === 'seek' ? !who || who.role !== 'seek' : role === 'hide' ? who?.role === 'seek' || m.n === 'search' : false; if (foe || (m.n === 'pebble' && role === 'seek')) ui.arc(game.bearing(m.x, m.z), m.v, role === 'seek' ? '#ffc21a' : '#ff5a3c'); return;
    }
    case 'found': {
      const p = player(m.id); sound.found(m.id === id); game.shake = m.id === id ? 1 : 0.35; if (m.spot != null) game.world.openSpot(m.spot);
      if (m.id === id) { ui.untoast(); buzz([60, 50, 180]); ui.peek(null); game.sm = null; game.watching = m.by; ui.call('Found', `${nameOf(m.by)} got you${room.cfg.mode === 'infection' ? '. You are about to become a seeker.' : '.'}`, 'red'); } else if (m.by === id) buzz(70), ui.call('Found you', p?.name, 'gold', 1800); if (m.id === id) return; game.caught(m); return ui.feed([el('b', nameOf(m.by)), ' found ', el('b', m.id === id ? 'you' : p?.name ?? '')], 'bad');
    }
    case 'safe': if (m.id === id) { sound.good(); ui.call('Home safe', '+200', 'gold'); const b = game.level.base; game.confetti(b.x, b.y, b.z); } else sound.bell(1); return ui.feed([el('b', nameOf(m.id)), ' made it home']);
    case 'spot': return game.world.openSpot(m.spot);
    case 'opened': return game.world.openSpot(m.spot);
    case 'searching': searching = m.spot; searchAt = now(); return;
    case 'searched': searching = null; return;
    case 'checked': searching = null; checked.set(m.spot, now() + m.for); return game.mark(m.spot, m.for);
    case 'rattle': game.shake = 0.9; buzz([40, 40, 40]); return ui.call('They are opening it', '', 'red', 900);
    case 'full': return ui.toast('Someone is already in there.');
    case 'hush': hushTill = now() + m.for; return ui.call('They are listening', input.touch ? 'Hold your breath' : game.spot != null ? 'Hold Space' : 'Hold V', 'red', m.for * 1000);
    case 'listening': sound.listenStart(); return ui.call('Listening…', 'Stand still', '', LISTEN.wait * 1000);
    case 'pings': if (!m.at.length) ui.toast('Not a sound nearby.'); return game.pings(m.at);
    case 'decoys': return game.decoys(m.at);
    case 'ducks': game.ducks(m.at); game.carry = m.mine; flock = [m.n, m.of]; return;
    case 'balls': return game.balls(m);
    case 'duck': { const at = game.duck(m.id); if (m.n == null) return; flock = [m.n, m.of]; if (m.by === id) { game.carry = (game.carry ?? 0) + 1; sound.quack(); buzz(40); } else ui.feed([el('b', nameOf(m.by)), ' grabbed a duck']); return at; }
    case 'flock': game.early = !!m.early; if (!m.early) ui.call('All the ducks!', role === 'hide' ? '+50 for everyone still hiding' : '', 'gold', 2600); return sound.quack(null, 0.7);
    case 'dud': sound.boing(m); game.dud(m); if (m.by === id) ui.call(`Just a ${dress()}`, '', '', 1100); return;
    case 'spotted': game.shout(m.id); sound.eek(m.id === id ? null : game.actors.get(m.id)?.pos); if (m.id === id) { game.shake = 0.6; buzz(60); ui.call('They see you!', '', 'red', 1000); } return;
    case 'haunt': game.rise(m); booAt = -99; if (role === 'out') setTimeout(() => game.floating && ui.call('You are a ghost', 'Go and cause trouble.', '', 2400), 2000); return tip('ghost', 4600);
    case 'boo': if (m.you) { ui.untoast(); game.scare(m); sound.boo(); buzz([30, 30, 200]); searching = null; ui.call('Boo!', `${nameOf(m.id)} got you.`, 'red low', 1300); return; } if (m.id === id) booAt = now(); game.actors.get(m.id)?.sheet?.boo(); return sound.boo(m, 0.7);
    case 'fright': return game.shout(m.id, '!', '#ff4b5c');
    case 'peek': if (m.id === id) { peeks = m.left; ui.untoast(); game.peek(m.for); ui.fingers(player(id)?.av, m.for); sound.giggle(); return ui.feed([el('b', `-${m.cost}`), ' Peeking'], 'bad'); } sound.eek(); game.shout(m.id, '!'); if (role === 'hide') { buzz(50); ui.call(`${nameOf(m.id)} is peeking!`, 'Stand still.', 'red', m.for * 1000); } return;
    case 'fooled': return sound.giggle();
    case 'gasp': sound.noise('gasp', 1, null, 0, game.map); return ui.call('You gasped', 'They may have heard that.', 'red', 1500);
    case 'points': return ui.feed([el('b', `+${m.n}`), ` ${m.why}`]);
    case 'whistled': whistleAt = now(); return sound.noise('whistle', 1, null, 0, game.map);
    case 'pebble': if (m.id === id) sound.noise('swing', 1, null, 0, game.map); return game.pebble(m.pts);
    case 'pebbles': game.pebbles = m.n; return;
    case 'emote': if (game.show?.place) return game.show.trick(m.id, m.e); game.actors.get(m.id)?.avatar?.gesture(m.e, 2.2); return;
    case 'swing': game.actors.get(m.id)?.avatar?.gesture('reach', 0.7); return;
    case 'base': { const early = game.early; game.early = false; game.baseOpen = baseOpen = true; if (role === 'hide') tip('home', 3500); sound.bell(2); return role === 'hide' ? ui.call(early ? 'All the ducks!' : 'Home is open', early ? 'Home is open early. Run!' : 'Touch the chalk circle to be safe.', 'gold', 3200) : role === 'seek' ? ui.call(early ? 'They got all the ducks' : 'Home is open', early ? 'Home is open early.' : 'They will run for the chalk circle.', '', 3000) : null; }
    case 'nervous': return role === 'hide' ? ui.call('You could not help it', 'Everyone still hiding just whistled.', 'red') : role === 'seek' ? ui.call('Hear that?', 'Everyone still hiding just whistled.', 'gold') : null;
  }
}

// ---- controls ----
const can = () => link && input.active && (role === 'hide' || role === 'seek');
input.on = (a, n) => {
  if (a === 'jump') { if (can() && game.spot == null && !(role === 'seek' && phase === PHASE.HIDE)) return game.leap(); a = 'breath'; } // nowhere to jump inside a cupboard: hold your breath instead
  if (a === 'unlocked') { if (!ui.dialog && ui.screen === 'play') ui.open('pause'); return; }
  if (a === 'menu') return ui.dialog ? ui.closeAll() : command('pause');
  if (a === 'say') return ui.wheel(); if (a === 'digit') { const w = $('#saywheel'); if (!w.hidden) w.children[n - 1]?.click(); return; }
  if (game.floating) { if (a === 'throw' || a === 'signal') return game.nextTarget(); if (['primary', 'use', 'breath'].includes(a) && now() - booAt > GHOST.cool) link.send({ t: 'boo' }); return; }
  if (role === 'seek' && phase === PHASE.HIDE) { if (['primary', 'use', 'breath'].includes(a) && peeks > 0) link.send({ t: 'peek' }); return; }
  if (a === 'primary' && !can()) return game.nextTarget(); if (!can()) return;
  const spot = game.aim();
  if (a === 'use' || (a === 'primary' && input.touch)) {
    if (role === 'hide') { if (game.spot != null) return link.send({ t: 'exit' }); if (spot) return link.send({ t: 'enter', id: spot.id }); return; }
    if (a === 'primary' && game.reach()) { game.lunge = 1; return link.send({ t: 'tag' }); }
    if (spot && searching == null && !(checked.get(spot.id) > now())) return link.send({ t: 'search', id: spot.id }); if (a === 'use') return;
  }
  if (a === 'primary') { if (role === 'seek' && phase === PHASE.SEEK) { game.lunge = 1; link.send({ t: 'tag' }); } return; }
  if (a === 'crouch') { game.crouched = !game.crouched; return; }
  if (a === 'box') { if (role === 'hide' && game.spot == null) { game.boxed = !game.boxed; tip('box', 400); } return; }
  if (a === 'breath' && role === 'hide') return link.send({ t: 'hold', on: true });
  if (a === 'signal') { if (role === 'hide') return link.send({ t: 'whistle' }); if (phase === PHASE.SEEK && now() - listenAt > LISTEN.cool) { listenAt = now(); link.send({ t: 'listen' }); } return; }
  if (a === 'throw' && role === 'hide' && game.spot == null && (game.pebbles ?? 3) > 0) return link.send({ t: 'throw', yaw: game.yaw, pitch: game.pitch });
  if (a === 'torch' && game.map.flashlight) { game.torch = !game.torch; return sound.play('click', { gain: 0.3 }); }
  if (a === 'emote') return link.send({ t: 'emote', k: 'wave' });
};
input.off = (a) => { if ((a === 'breath' || (a === 'jump' && game.held)) && link && role === 'hide') link.send({ t: 'hold', on: false }); };

function hud(dt) {
  const seek = role === 'seek', hide = role === 'hide', live = phase === PHASE.SEEK, L = left(); ui.clock(L, live && L < 30); const counting = seek && phase === PHASE.HIDE;
  if (counting) { const n = Math.min(30, Math.floor(TIME.hide - L)); if (n > (hud.n ?? -1)) sound.chalk(0.1); hud.n = n; ui.tally(n, 'Counting'); } else if (hud.n != null) { hud.n = null; ui.tally(-1); }
  const inside = game.spot != null, spot = can() ? game.aim() : null, busy = spot && checked.get(spot.id) > now(), prey = live ? game.reach() : null, nm = (s) => SPOT_NAME[s.kind] ?? s.kind;
  ui.prompt(hide && inside ? (input.touch ? null : 'Get out') : !spot ? null : hide ? `Hide ${inSpot(spot.kind)}` : busy ? null : `Search the ${nm(spot)}`);
  ui.dot(seek && live ? (prey ? 'hot' : spot && !busy ? 'warm' : '') : hide && !inside ? (spot ? 'warm' : '') : null); ui.ring(searching != null ? Math.min(1, (now() - searchAt) / SEARCH.time) : 0); if (searching != null && now() - searchAt > SEARCH.time + 1) searching = null;
  const near = game.near ?? 99, h = hide && live ? sound.heart(dt, near) : 0; ui.dread((hide && live ? Math.max(0, 1 - near / 9) * 0.35 + h * 0.4 : 0)); ui.inside = game.spot != null; ui.breath(hide && live, game.breath ?? 1, game.held, near); ui.wind(can() && !inside ? game.run ?? 1 : 1);
  const o = role === 'out' || role === 'safe' || role === 'wait' ? game.target() : null; const ghost = game.floating, booIn = Math.max(0, GHOST.cool - (now() - booAt)); ui.watch(ghost ? null : o?.info.name, hidersLeft + 1 > 1, ghost);
  ui.goal(phase === PHASE.HIDE ? (hide ? 'to hide' : 'until you open your eyes') : baseOpen && hide ? `${hidersLeft} hiding. Home is open` : `${hidersLeft} still hiding`); if (role === 'hide' && !live) ui.goal('until they come looking');
  ui.flock(live && !seek ? flock : [0, 0]);
  const tooSoon = now() - whistleAt < WHISTLE_COOL, listenIn = Math.max(0, game.listenIn ?? 0), torch = game.map.flashlight, pb = game.pebbles ?? 3;
  if (input.touch) $('#pad .stick').hidden = !(can() || game.haunt) || counting || inside;
  const quiet = inside || game.boxed || game.crouched || game.held || now() < hushTill; // on a phone, jump and hold breath share the spot under the thumb
  if (input.touch) ui.pad(ghost ? { primary: [booIn > 0 ? `Boo ${Math.ceil(booIn)}` : 'Boo', 'ghost', booIn > 0 ? 'dead' : 'hot'] } : counting ? { primary: [`Peek ${peeks}`, 'eye', peeks ? '' : 'dead'] } : !can() ? {} : hide ? { primary: inside ? ['Get out', 'door', ''] : ['Hide', 'door', spot ? 'hot' : 'dead'], jump: quiet ? null : ['Jump', 'jump', ''], breath: live && quiet ? ['Hold breath', 'breath', game.held ? 'lit' : ''] : null, box: inside ? null : [dress()[0].toUpperCase() + dress().slice(1), 'box', game.boxed ? 'lit' : ''], crouch: inside ? null : ['Crouch', 'crouch', game.crouched ? 'lit' : ''], throw: inside || !pb ? null : [`Pebble ${pb}`, 'pebble', ''], signal: live ? ['Whistle', 'whistle', tooSoon ? 'dead' : ''] : null, torch: torch && !inside ? ['Torch', 'torch', game.torch ? 'lit' : ''] : null }
    : { primary: prey ? ['Tag', 'hand', 'kill'] : spot && !busy ? ['Search', 'door', 'hot'] : ['Tag', 'hand', ''], signal: [listenIn > 0.5 ? `Listen ${Math.ceil(listenIn)}` : 'Listen', 'listen', listenIn > 0.5 ? 'dead' : ''], jump: ['Jump', 'jump', ''], crouch: ['Crouch', 'crouch', game.crouched ? 'lit' : ''], torch: torch ? ['Torch', 'torch', game.torch ? 'lit' : ''] : null });
  else ui.keys(ghost ? [['Click', booIn > 0 ? `Boo (${Math.ceil(booIn)})` : 'Boo', booIn > 0], ['W', 'Float where you look'], ['Q', 'Watch the others']] : counting ? [['Click', `Peek (${peeks})`, !peeks]] : !can() ? (game.haunt && game.following ? [['Click', 'Next player'], ['W', 'Back to being a ghost']] : []) : hide ? [...(inside ? [] : [['Space', 'Jump'], ['X', game.boxed ? `Lose the ${dress()}` : `Wear a ${dress()}`], ['C', game.crouched ? 'Stand up' : 'Crouch'], ['G', `Pebble (${pb})`, !pb]]), ...(live ? [['Q', 'Whistle', tooSoon]] : []), ...(torch && !inside ? [['F', 'Torch']] : [])] : [['Click', 'Tag'], ['Q', listenIn > 0.5 ? `Listen (${Math.ceil(listenIn)})` : 'Listen', listenIn > 0.5], ['Space', 'Jump'], ['C', game.crouched ? 'Stand up' : 'Crouch'], ...(torch ? [['F', 'Torch']] : [])]);
}

// ---- loop ----
let last = performance.now();
const cap = q.has('fps') ? Number(q.get('fps')) : 0;
function frame(t) {
  requestAnimationFrame(frame); if (cap && t - last < 1000 / cap) return; const dt = Math.min(0.2, (t - last) / 1000); last = t;
  if (ui.screen === 'play' || ui.screen === 'results') { game.frame(dt); if (ui.screen === 'play' && room) hud(dt); } else if (ui.screen === 'menu') stage.frame(dt); ui.lobbyTick(); ui.resultTick();
}
requestAnimationFrame(frame);
game.on = (w) => { if (w === 'lostgl') { ui.toast('The picture was lost. Reloading…'); setTimeout(() => location.reload(), 1200); } };
document.addEventListener('visibilitychange', async () => { if (!document.hidden && link && ui.screen === 'play') try { wake = await navigator.wakeLock?.request('screen'); } catch { /* optional */ } });
addEventListener('pagehide', () => link?.close());

const code = location.hash.slice(1).toUpperCase(); hasServer().then((up) => { if (!up) document.head.append(Object.assign(document.createElement('link'), { rel: 'preconnect', href: 'https://0.peerjs.com', crossOrigin: '' })); }); // a first connection can be slow, so open it while they read the menu
if (/^[A-Z0-9]{4}$/.test(code)) { $('#code').value = code; $('#code').closest('form').classList.add('invite'); $('#codeform label').textContent = 'Your invite'; $('.tag').textContent = `You are invited to room ${code}. Check your name, then press Join.`; }
stage.enter(me.av);
if (q.has('debug')) Object.assign(window, { game, ui, input, sound, stage, hush: { get link() { return link; }, get room() { return room; }, get role() { return role; }, get id() { return id; } } });

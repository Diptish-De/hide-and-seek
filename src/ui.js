// Everything made of text and buttons. main.js tells it what happened; it knows nothing about the network or the renderer.
import { isTouch } from './input.js';
import { MODES, SAY, TIME, inSpot, MAX_PLAYERS, PEEK } from '../shared/rules.js';
import { LOOKS } from '../shared/looks.js';
import { getMap, MAP_IDS } from '../shared/maps/index.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) n[k] = v; else if (k === 'class') n.className = v; else n.setAttribute(k, v); } n.append(...kids.filter((k) => k != null && k !== false)); return n; };
export const face = (av) => el('img', { src: `./ui/av_${av}.webp`, alt: '', loading: 'lazy' });
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };

export const SORRY = {
  nocode: 'No room has that code. Check the letters, or ask for a new one.', full: `That room already has ${MAX_PLAYERS} people.`, busy: 'Every public room is full right now. Try again in a minute.', offline: 'Could not reach the game. Check your connection.',
  blocked: 'Could not connect to that player. Their network or yours may block direct connections; try another Wi-Fi or mobile data.', version: 'One of you has an older version of the game open. Reload the page on both devices and try again.', dropped: 'The connection was lost.', hostleft: 'The person hosting the room left, so it closed.', self: 'You are already in this room in another tab.', crash: 'The room stopped working. Sorry about that.', kicked: 'The host removed you from the room.',
};

// What the room remembers people for. The number is how many, how long or how close.
const AWARD = {
  near: (v) => ['Closest shave', `A seeker came within ${v.toFixed(1)} m and never knew.`], ducks: (v) => ['Duck keeper', `Went home with ${v} rubber ducks.`], ghost: (v) => ['Best ghost', v === 1 ? 'Made a seeker jump.' : v === 2 ? 'Made seekers jump twice.' : `Made seekers jump ${v} times.`],
  finds: (v) => ['Top seeker', `Found ${v} people.`], quick: (v) => ['Sharp eyes', v < 2 ? 'First find before anyone could blink.' : `First find after ${Math.round(v)} seconds.`], last: (v) => ['Last one standing', `Held out for ${mmss(v)}.`],
  box: (v) => ['Best furniture', `Spent ${mmss(v)} in disguise.`], still: (v) => ['Statue', `Did not move a toe for ${mmss(v)}.`], ball: (v) => ['Footballer', `Kicked a ball ${v} times. In a game about being quiet.`],
  jump: (v) => ['Kangaroo', `Jumped ${v} times.`], loud: (v) => ['Loudest shoes', `Heard ${v} times.`], walk: (v) => ['Fidget', `Walked ${Math.round(v)} m instead of hiding.`],
};

export class UI {
  constructor(on) {
    this.on = on; this.$ = $; this.touch = false; this.screen = 'menu'; this.pegs = '';
    $$('dialog').forEach((d) => { d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }); d.addEventListener('close', () => on('closed', d.id)); });
    $$('[data-open]').forEach((b) => { b.onclick = () => this.open(b.dataset.open); });
    $('#codeform').onsubmit = (e) => { e.preventDefault(); const c = $('#code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length < 4) { this.toast('Room codes have four letters.'); $('#code').focus(); return; } on('go', 'join', c); };
    $$('[data-go]').forEach((b) => { b.onclick = () => on('go', b.dataset.go); }); $$('[data-cast]').forEach((b) => { b.onclick = () => on('cast', Number(b.dataset.cast)); });
    $('#name').onchange = (e) => on('name', e.target.value); $('#name').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
    for (const id of ['leave1', 'leave2', 'leave3']) $(`#${id}`).onclick = () => { $('#pause').close(); on('leave'); };
    $('#share').onclick = () => on('share'); $('#start').onclick = $('#again').onclick = () => on('start'); $('#tolobby').onclick = () => on('tolobby'); $('#nextwatch').onclick = () => on('next'); $('#pausebtn').onclick = () => on('pause'); $('#saybtn').onclick = () => this.wheel();
    $('#vol').oninput = (e) => on('vol', Number(e.target.value)); $('#sens').oninput = (e) => on('sens', Number(e.target.value)); $$('#qual button').forEach((b) => { b.onclick = () => on('quality', b.dataset.v); });
    const phrase = (i, n) => el('button', { onclick: () => { on('say', i); $('#saywheel').hidden = true; } }, n ? el('small', {}, String(n)) : null, SAY[i]);
    $('#phrases1').append(...[9, 6, 7, 8].map((i) => phrase(i))); $('#saywheel').append(...[0, 1, 2, 3, 4, 5, 7, 8].map((i, k) => phrase(i, k + 1)));
    this.words();
  }
  words() {
    const k = (...a) => el('p', {}, ...a), b = (t) => el('b', {}, t);
    $('#howbody').replaceChildren(k(b('Hiding. '), 'You get 28 seconds. Climb into wardrobes, lockers, bushes and barrels, or just crouch behind something. From inside you can still look out.'), k(b('Disguises. '), 'Pull on a box, bin, bush, barrel or vase. Stand still and you look like scenery. Move and your feet show. You score if a seeker walks right past.'), k(b('Rubber ducks. '), 'Once the seeking starts, a few ducks are loose about the place. Sneak out and touch them for points. They quack, and they ride on your head. Get the last one and home opens early.'), k(b('Balls. '), 'Run into one and it flies. A ball you have knocked can be heard and seen, so mind your feet, or use one to send a seeker the wrong way.'), k(b('Breathing. '), 'Seekers can hear you breathe from about four metres. Hold your breath when they come close, but not for too long: run out and you gasp.'), k(b('Getting home. '), 'Part-way through the round the chalk circle opens. Touch it without being caught and you are safe, for the most points.'), k(b('Ghosts. '), 'Found, or safe at home? Float through the walls. Rattle an empty wardrobe to fool a seeker, or get close and shout boo.'), k(b('Peeking. '), `A counting seeker can peek ${PEEK.times === 2 ? 'twice' : 'once'}. It costs ${PEEK.cost} points and everyone hears about it, so stand still.`), k(b('Seeking. '), 'Listen for footsteps and follow the marks at the edge of your view. Search hiding places, tag anyone you can reach, and use Listen to hear who is breathing nearby.'), k(b('Showing off. '), 'Whistle when a seeker is near for bonus points. Throw a pebble to send them the wrong way.'),
      el('dl', {}, ...(isTouch() ? [['Left thumb', 'Move. Push further to run (loud)'], ['Right thumb', 'Look around'], ['Door', 'Hide, get out, search'], ['Box', 'Put on or take off a disguise'], ['Hand', 'Tag'], ['Eye', 'Peek while counting'], ['Ghost', 'Boo, once you are found'], ['Crouch', 'Move without a sound'], ['Jump', 'Up onto tables and crates. It turns into Hold breath while you crouch or hide'], ['Ear', 'Listen for breathing, when seeking']] : [['W A S D', 'Move'], ['Shift', 'Run (loud)'], ['C', 'Crouch (silent)'], ['E', 'Hide, get out, search'], ['X', 'Put on or take off a disguise'], ['Space', 'Jump, or hold your breath inside a hiding place'], ['V', 'Hold your breath anywhere'], ['Click', 'Tag, peek while counting, or boo as a ghost'], ['Q', 'Whistle, or Listen when seeking'], ['G', 'Throw a pebble'], ['F', 'Torch'], ['T', 'Quick phrases'], ['R', 'Wave']]).flatMap(([a, c]) => [el('dt', {}, el('kbd', {}, a)), el('dd', {}, c)])));
    const a = (t, h) => el('a', { href: h, target: '_blank', rel: 'noopener' }, t);
    $('#creditbody').replaceChildren(k('The characters are sculpted for this game after early versions of famous cartoons and storybook people that are now in the public domain in the United States. The game is not connected with or endorsed by the companies that own the later versions or the names.'), k('Trees and surfaces were made for this game. Movement: ', a('Microsoft Rocketbox', 'https://github.com/microsoft/Microsoft-Rocketbox'), ' (MIT).'), k('Furniture, repainted, and skies: ', a('Poly Haven', 'https://polyhaven.com'), ' (CC0). Recorded sounds: ', a('Kenney', 'https://kenney.nl'), ' (CC0).'), k('Drawn with ', a('three.js', 'https://threejs.org'), ' and ', a('N8AO', 'https://github.com/N8python/n8ao'), '. Type: Bricolage Grotesque by Mathieu Triay (OFL).'), k(a('All licences', './licences.txt'), `. Version ${__VERSION__}`));
  }

  show(name) { this.screen = name; for (const s of ['menu', 'lobby', 'load', 'results']) $(`#${s}`).hidden = s !== name; $('#hud').hidden = !(name === 'play' || name === 'results'); $('#hud').classList.toggle('under', name === 'results'); if (name !== 'play') { this.peek(null); this.dread(0); this.call(''); $('#tally').hidden = true; } }
  open(id) { const d = $(`#${id}`); if (!d.open) { d.showModal(); d.scrollTop = 0; if (this.touch) document.activeElement?.blur(); } }
  get dialog() { return $('dialog[open]'); }
  closeAll() { $$('dialog[open]').forEach((d) => d.close()); }
  untoast() { $('#toast').classList.remove('on'); }
  toast(t) { const n = $('#toast'); n.textContent = t; n.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => n.classList.remove('on'), 2200 + t.length * 35); }
  busy(on) { $$('#menu button').forEach((b) => { b.disabled = on; }); }
  wheel() { const w = $('#saywheel'); w.hidden = !w.hidden; return !w.hidden; }
  settings({ vol, sens, quality }) { $('#vol').value = vol; $('#sens').value = sens; $$('#qual button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === quality)); }

  // ---- room ----
  lobby(r, me, solo) {
    const host = r.host === me && !r.open, humans = r.players.filter((p) => !p.bot), boss = r.players.find((p) => p.id === r.host);
    $('#roomcode').textContent = r.open ? 'Open to all' : solo ? 'Practice' : r.code; $('#codelabel').textContent = r.open ? 'Public room' : solo ? 'Just you and the computer' : 'Room code'; $('#share').hidden = r.open || solo;
    $('#folkhead').textContent = `${humans.length} ${humans.length === 1 ? 'player' : 'players'}${r.players.length > humans.length ? `, ${r.players.length - humans.length} played by the computer` : ''}`;
    $('#folk').replaceChildren(...r.players.map((p) => el('li', { class: p.bot ? 'bot' : null, 'data-id': p.id }, face(p.av), el('span', {}, p.name, ' ', p.id === me ? el('small', {}, 'you') : p.id === r.host ? el('small', {}, 'host') : p.bot ? el('small', {}, 'computer') : null, p.score ? el('small', {}, ` ${p.score}`) : null), host && !p.bot && p.id !== me ? el('button', { class: 'kick', onclick: () => this.on('kick', p.id) }, 'Remove') : null)));
    const cfg = (o) => () => this.on('cfg', o);
    $('#scenes').replaceChildren(...MAP_IDS.map((id) => { const m = getMap(id), n = el('button', { 'aria-pressed': String(r.cfg.map === id), disabled: host ? null : '', onclick: cfg({ map: id }) }, el('span', {}, m.name, el('small', {}, m.place))); n.style.backgroundImage = `url(./ui/map_${id}_s.webp)`; return n; }));
    const seg = (label, vals, cur, key, note) => el('div', { class: 'row' }, el('span', {}, label), el('div', { class: 'seg' }, ...vals.map(([v, t]) => el('button', { 'aria-pressed': String(cur === v), disabled: host ? null : '', onclick: cfg({ [key]: v }) }, t))), note && innerWidth > 1000 ? el('p', {}, note) : null);
    const c = r.cfg; $('#opts').replaceChildren(...(r.open ? [] : [seg('Rules', Object.entries(MODES).map(([k, m]) => [k, m.name]), c.mode, 'mode', MODES[c.mode].line), seg('Seekers', [[0, 'Auto'], [1, '1'], [2, '2'], [3, '3']], c.seekers, 'seekers'), seg('Round', TIME.seek.map((s) => [s, `${s / 60} min`]), c.time, 'time'), seg('Fill up to', [[1, 'People only'], [4, '4'], [6, '6'], [8, '8'], [10, '10']], c.fill, 'fill', 'Computer players take the empty places.')]));
    $('#start').hidden = !host; $('#lobbynote').textContent = r.open ? '' : host ? (humans.length < 2 && !solo ? 'Send your friends the code, or start now against the computer.' : '') : `Waiting for ${boss?.name ?? 'the host'} to start.`; this.lobbyLeft = r.open ? performance.now() + (r.left ?? 0) * 1000 : 0;
  }
  lobbyTick() { if (this.screen === 'lobby' && this.lobbyLeft) $('#lobbynote').textContent = `Starting in ${Math.max(0, Math.ceil((this.lobbyLeft - performance.now()) / 1000))}. More people can still join.`; }
  bubble(id, k) { const li = $(`#folk li[data-id="${id}"]`); if (!li) return; li.querySelector('em')?.remove(); const e = el('em', {}, SAY[k]); li.append(e); setTimeout(() => e.remove(), 3500); }

  loading(id, note = '') { const m = getMap(id); $('#lplace').textContent = m.place; $('#lname').textContent = m.name; $('#lblurb').textContent = m.blurb; $('#lnote').textContent = note; this.progress(0); this.show('load'); }
  progress(k) { $('#load .bar i').style.width = `${Math.round(k * 100)}%`; }
  note(t) { $('#lnote').textContent = t; }

  // ---- in play ----
  clock(s, late) { const t = mmss(s), n = $('#clock'); if (n.textContent !== t) n.textContent = t; n.classList.toggle('late', late); }
  roster(players, me) {
    const key = players.map((p) => p.id + p.role + p.av).join(); if (key === this.pegs) return; this.pegs = key; const o = { seek: 0, hide: 1, safe: 2, out: 3 };
    $('#pegs').replaceChildren(...players.filter((p) => p.role in o).sort((a, b) => o[a.role] - o[b.role]).map((p) => el('span', { class: { seek: 'seek', safe: 'safe', out: 'found' }[p.role], title: p.name + (p.id === me ? ' (you)' : '') }, face(p.av))));
  }
  goal(t) { if ($('#goal').textContent !== t) $('#goal').textContent = t; }
  flock([n, of]) { const k = `${n}/${of}`; if (k === this.fk) return; this.fk = k; const box = $('#flock'); box.hidden = !of; box.setAttribute('aria-label', `${n} of ${of} ducks found`); box.innerHTML = Array.from({ length: of }, (_, i) => `<svg class="${i < n ? 'got' : ''}"><use href="#i-duck"/></svg>`).join(''); }
  call(t, small = '', cls = '', ms = 2600) { const n = $('#call'); clearTimeout(this.ct); if (!t) { n.className = ''; return; } n.replaceChildren(t, small ? el('small', {}, small) : ''); n.className = `on ${cls}`; if (ms) this.ct = setTimeout(() => { n.className = ''; }, ms); }
  feed(parts, cls) { const p = el('p', { class: cls }, ...parts); const f = $('#feed'); f.append(p); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => p.remove(), 5500); }
  tally(n, text) { // chalk strokes, crossed in fives
    const box = $('#tally'); box.hidden = n < 0; if (n < 0) { this.strokes = 0; return; } const s = $('svg', box); if (n < (this.strokes ?? 0)) { s.replaceChildren(); this.strokes = 0; }
    while ((this.strokes ??= 0) < n) { const i = this.strokes++, g = (i / 5) | 0, k = i % 5, x = 22 + g * 106, w = Math.sin(i * 7.3) * 4, d = k === 4 ? `M${x - 10} ${88 + w}L${x + 72} ${30 - w}` : `M${x + k * 19 + w} ${24 + w}L${x + k * 19 - w * 0.6} ${98 - w}`; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); }
    if ($('p', box).textContent !== text) $('p', box).textContent = text;
  }
  prompt(t) { const n = $('#prompt'); if (this.pt === t) return; this.pt = t; n.hidden = !t; if (t) $('span', n).textContent = t; }
  dot(c) { if (this.dc !== c) { this.dc = c; $('#dot').className = c ?? ''; $('#dot').hidden = c == null; } }
  ring(k) { $('#ring').hidden = k <= 0; if (k > 0) $('#ring circle').style.strokeDashoffset = 126 * (1 - k); }
  breath(on, v, held, near) { const n = $('#breath'); n.hidden = !on; if (!on) return; if (this.touch) { $('#pad [data-act=breath]').style.setProperty('--v', v); return; } $('i', n).style.width = `${v * 100}%`; n.className = held ? (v < 0.3 ? 'held low' : 'held') : ''; const t = held ? 'Holding…' : near < 6 ? this.inside ? 'Hold your breath (Space)' : 'Hold your breath (V)' : ''; const s = $('span', n); if (s.textContent !== t) s.textContent = t; }
  wind(v) { $('#wind').classList.toggle('on', v < 0.98); $('#wind i').style.width = `${v * 100}%`; }
  /** Peeking through your fingers. */
  fingers(av, secs) { const n = $('#fingers'); n.style.setProperty('--skin', LOOKS[av]?.hand ?? LOOKS[av]?.skin ?? '#e8a67c'); n.classList.add('on'); clearTimeout(this.ft); this.ft = setTimeout(() => n.classList.remove('on'), secs * 1000); }
  dread(v) { $('#dread').style.opacity = v.toFixed(2); }
  peek(kind) { const n = $('#peek'); if (kind) n.dataset.k = kind; n.classList.toggle('on', !!kind); }
  arc(angle, v, color) { const i = el('i'); i.style.cssText = `--c:${color};transform:rotate(${angle}rad) scale(${1.25 - v * 0.25});opacity:${0.25 + v * 0.75}`; $('#arcs').append(i); i.animate([{ opacity: 0.25 + v * 0.75 }, { opacity: 0 }], { duration: 900, easing: 'ease-in' }).onfinish = () => i.remove(); }
  watch(name, more, ghost) { const n = $('#watch'); n.hidden = !name && !ghost; n.classList.toggle('ghost', !!ghost); if (name || ghost) { const t = ghost ? '' : `Watching ${name}`, l = ghost ? 'Watch the others' : 'Next player'; if ($('button', n).textContent !== l) $('button', n).textContent = l; const p = $('p', n); if (p.textContent !== t) p.textContent = t; $('button', n).hidden = !more; } }
  keys(rows) { const k = JSON.stringify(rows); if (k === this.kk) return; this.kk = k; $('#keys').replaceChildren(...rows.map(([a, t, off]) => el('li', { class: off ? 'off' : null }, el('kbd', {}, a), t))); }
  pad(map) { // map: action -> [label, icon, class] or null
    const k = JSON.stringify(map); if (k === this.pk) return; this.pk = k; for (const b of $$('#pad [data-act]')) { const m = map[b.dataset.act]; b.hidden = !m; if (!m) continue; $('span', b).textContent = m[0]; $('use', b).setAttribute('href', `#i-${m[1]}`); for (const c of ['hot', 'kill', 'lit', 'dead']) b.classList.toggle(c, (m[2] ?? '').includes(c)); }
  }

  results(m, me, room, secs = TIME.end) {
    const mine = m.rows.find((r) => r.id === me), name = (id) => m.rows.find((r) => r.id === id)?.name ?? 'someone'; const n = m.away, t = m.hiders;
    $('#rhead').textContent = !n ? 'Everyone was found' : n === t ? (t === 1 ? 'Never found' : 'Nobody was found') : n === 1 ? `${m.rows.find((r) => !r.seek && r.survived)?.name} got away` : `${n} of ${t} got away`;
    $('#rsub').textContent = !mine ? '' : mine.seek ? (mine.finds ? `You found ${mine.finds}.` : 'You found nobody. They will never let you forget it.') : mine.safe ? 'You made it home.' : mine.survived ? 'You were never found.' : `${name(mine.by)} found you after ${mine.found < 60 ? mine.found < 1.5 ? 'one second' : `${Math.round(mine.found)} seconds` : mmss(mine.found)}.`;
    const story = (r) => (r.seek ? (r.finds ? `Seeker, found ${r.finds}` : 'Seeker, found nobody') : r.safe ? 'Made it home' : r.survived ? (r.in ? `Never found. Was ${inSpot(r.in)}` : 'Never found') : `Found by ${name(r.by)}${r.in ? `, last hid ${inSpot(r.in)}` : ''}`);
    const prize = new Map((m.awards ?? []).map((a) => [a.id, AWARD[a.k]?.(a.v, m.map)]));
    $('#rows').replaceChildren(...m.rows.map((r) => el('li', { class: r.id === me ? 'me' : null }, face(r.av), el('b', {}, r.name), el('span', {}, ...(prize.get(r.id) ? [el('em', {}, prize.get(r.id)[0]), prize.get(r.id)[1]] : [story(r)])), el('small', {}, `${r.round < 0 ? '' : '+'}${r.round}`), el('strong', {}, String(r.score))))); this.rend = performance.now() + secs * 1000; this.rnext = getMap(m.next).name; this.resultHost(room, me); this.show('results'); const at = m.rows.findIndex((r) => r.id === me), ol = $('#rows'); ol.scrollTop = 0; if (at > 2) setTimeout(() => ol.children[at]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 2600);
  }
  resultHost(room, me) { const h = room.host === me && !room.open; $('#tolobby').hidden = $('#again').hidden = !h; }
  resultTick() { if (this.screen === 'results') $('#rnext').textContent = `Next: ${this.rnext}, in ${Math.max(0, Math.ceil((this.rend - performance.now()) / 1000))}`; }
}
export { mmss };

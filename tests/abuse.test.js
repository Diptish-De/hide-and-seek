// Nothing a client can send may crash a room or the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { Hub } from '../server/hub.js';
import { PHASE, PROTOCOL } from '../shared/rules.js';
import { rng } from '../shared/kit.js';
import { makeRoom } from './helpers.js';

const JUNK = [[NaN, {}, 'a', null], [1e9, -1e9, 4, 1, 1, 1, 1], undefined, null, 0, -1, 1e308, -1e308, 0.5, 3, NaN, '', 'house', 'infection', '__proto__', 'constructor', 'x'.repeat(900), [], {}, [1, 2], { toString: 1, valueOf: 1 }, true, false];
const TYPES = ['mv', 'cfg', 'start', 'lobby', 'kick', 'me', 'ready', 'hold', 'enter', 'exit', 'search', 'stop', 'tag', 'whistle', 'throw', 'listen', 'emote', 'say', 'join', 'nope', '__proto__'];
const KEYS = ['p', 'x', 'y', 'z', 'yaw', 'pitch', 'f', 'id', 'k', 'on', 'map', 'mode', 'fill', 'seekers', 'time', 'name', 'av', 'n'];

for (const map of ['house', 'park', 'museum']) test(`a room survives garbage: ${map}`, () => {
  const rand = rng(77), any = (a) => a[(rand() * a.length) | 0], { room, run } = makeRoom({ cfg: { map } }, 5), a = room.join({ name: 'A', av: 'x' }), b = room.join({ name: { toString: 1 }, av: {} });
  for (let i = 0; i < 6000; i++) {
    const m = { t: any(TYPES) }; for (let k = 0; k < 5; k++) m[any(KEYS)] = any(JUNK); room.msg(rand() < 0.5 ? a.id : b.id, m); if (i % 10 === 0) run(0.1);
    if (room.phase === PHASE.LOBBY && i % 50 === 0) room.begin(); for (const p of room.list) assert.ok([p.x, p.y, p.z, p.yaw].every((v) => v === undefined || Number.isFinite(v)), `player went to ${p.x},${p.y},${p.z},${p.yaw} after ${JSON.stringify(m)}`);
  }
});

test('the server survives garbage and still seats a normal player', async () => {
  const hub = new Hub(), server = http.createServer(), wss = new WebSocketServer({ server, maxPayload: 2048 }); wss.on('connection', (ws) => hub.connect(ws)); await new Promise((r) => server.listen(0, r)); const url = `ws://localhost:${server.address().port}`, quiet = console.error; console.error = () => {};
  const talk = (msgs, wait = 150) => new Promise((ok) => { const got = [], ws = new WebSocket(url); ws.on('message', (d) => got.push(JSON.parse(d))); ws.on('error', () => {}); ws.on('open', () => { for (const m of msgs) ws.send(m); setTimeout(() => { ws.terminate(); ok(got); }, wait); }); ws.on('close', () => ok(got)); });
  const j = (o) => JSON.stringify({ t: 'join', v: PROTOCOL, ...o });
  await Promise.all([['nope', '{', 'null', '[]', '7'], [j({ code: { toString: 1, valueOf: 1 } })], [j({ create: true, name: { toString: 1 }, av: [], key: {} })], [j({ code: '__proto__' })], [j({ quick: true, name: '\u202e<b>' }), '{"t":"cfg","map":{"toString":1}}'], ['x'.repeat(5000)], [Buffer.from([0, 255, 3])]].map((m) => talk(m)));
  const got = await talk([j({ create: true, name: 'Asha', av: 'betty' })]); console.error = quiet; assert.equal(got[0].t, 'joined'); assert.ok(got.some((m) => m.t === 'room' && m.players[0].name === 'Asha'));
  hub.stop(); wss.close(); server.closeAllConnections(); server.close();
});

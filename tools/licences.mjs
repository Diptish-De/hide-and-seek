// Writes public/licences.txt, which ships with the game. node tools/licences.mjs
import fs from 'node:fs';
const get = async (u) => { const r = await fetch(u, { headers: { 'user-agent': 'game-asset-fetch' } }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.text(); };
const mod = (m) => { const d = `node_modules/${m}`, f = fs.readdirSync(d).find((x) => /^licen[cs]e/i.test(x)); return fs.readFileSync(`${d}/${f}`, 'utf8'); };
const parts = [['Microsoft Rocketbox avatars and animations (characters and movement; converted, resized and re-compressed)', await get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/LICENSE.md')]];
for (const [m, what] of [['@dgreenheck/ez-tree', 'trees and bushes'], ['three', 'rendering'], ['n8ao', 'ambient occlusion'], ['postprocessing', 'picture effects'], ['peerjs', 'connections between browsers'], ['peerjs-js-binarypack', 'part of peerjs'], ['eventemitter3', 'part of peerjs'], ['webrtc-adapter', 'part of peerjs'], ['ws', 'server connections'], ['@fontsource-variable/bricolage-grotesque', 'typeface']]) parts.push([`${m} (${what})`, mod(m)]);
parts.push(['Poly Haven models, surfaces and skies', 'CC0 1.0 Universal, public domain. https://polyhaven.com/license'], ['Kenney Impact Sounds and RPG Audio', 'CC0 1.0 Universal, public domain. https://kenney.nl']);
fs.writeFileSync('public/licences.txt', `Hush uses the work below. Thank you to everyone who shared it.\n\n${parts.map(([t, l]) => `${'='.repeat(78)}\n${t}\n${'='.repeat(78)}\n\n${l.replace(/\r/g, '').trim()}\n`).join('\n')}`);

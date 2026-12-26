// Kenney "Impact Sounds" and "RPG Audio" (CC0) -> one small PCM pack: public/sfx.bin + sfx.json.
// Chrome does the decoding, so phones never need an Ogg decoder.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const RATE = 24000, ROOT = '.cache/snd';
const files = []; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.ogg$/i.test(f.name)) files.push(p); } }; walk(ROOT);
const WANT = { carpet: [/footstep_carpet_00/, 5], hard: [/footstep_concrete_00/, 5], grass: [/footstep_grass_00/, 5], wood: [/footstep_wood_00/, 5], click: [/impact_plate_light_00/, 3], stone: [/impact_mining_00/, 4], thud: [/impact_soft_heavy_00/, 4], punch: [/impact_punch_medium_00/, 4], metal: [/impact_metal_light_00/, 4], woodhit: [/impact_wood_light_00/, 4], bell: [/impact_bell_heavy_00/, 2], creak: [/creak_?\d/i, 3], open: [/door_?open_?\d/i, 2], close: [/door_?close_?\d/i, 4], cloth: [/cloth_?\d/i, 4], latch: [/metal_?latch/i, 1] };
const b = await puppeteer.launch({ channel: 'chrome', headless: true }), p = await b.newPage();
const index = {}, chunks = []; let off = 0;
for (const [name, [re, n]] of Object.entries(WANT)) {
  const list = files.filter((f) => re.test(path.basename(f))).sort().slice(0, n); if (!list.length) console.log('none for', name); index[name] = [];
  for (const f of list) {
    const out = await p.evaluate(async (b64, RATE) => {
      const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(raw.buffer);
      const o = new OfflineAudioContext(1, Math.ceil(a.duration * RATE), RATE), s = o.createBufferSource(); s.buffer = a; s.connect(o.destination); s.start(); const d = (await o.startRendering()).getChannelData(0);
      let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); let i = 0, j = d.length - 1; while (i < j && Math.abs(d[i]) < pk * 0.02) i++; while (j > i && Math.abs(d[j]) < pk * 0.012) j--; i = Math.max(0, i - 40); j = Math.min(j + 200, i + RATE * 1.1);
      const q = new Int16Array(Math.max(1, j - i)); for (let k = 0; k < q.length; k++) q[k] = ((d[i + k] ?? 0) / pk) * 30000 * Math.min(1, (q.length - k) / 200); let str = ''; const u = new Uint8Array(q.buffer); for (let k = 0; k < u.length; k += 8192) str += String.fromCharCode(...u.subarray(k, k + 8192)); return btoa(str);
    }, fs.readFileSync(f).toString('base64'), RATE);
    const buf = Buffer.from(out, 'base64'); index[name].push([off / 2, buf.length / 2]); chunks.push(buf); off += buf.length;
  }
}
await b.close(); fs.writeFileSync('public/sfx.bin', Buffer.concat(chunks)); fs.writeFileSync('public/sfx.json', JSON.stringify({ rate: RATE, index }));
console.log((off / 1024) | 0, 'KB', Object.entries(index).map(([k, v]) => `${k}:${v.length}`).join(' '));

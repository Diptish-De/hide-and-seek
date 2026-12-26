// node tools/tour.mjs <map> <outPrefix> [--av=...] [--torch] [--q=high] [--size=WxH] "x,y,z,yaw,pitch" ... : several views from one page load
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const a = process.argv.slice(2), opt = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => { const [k, ...v] = x.slice(2).split('='); return [k, v.join('=') || '1']; })), [map, out, ...views] = a.filter((x) => !x.startsWith('--'));
const [w, h] = (opt.size || '1100x640').split('x').map(Number);
const b = await puppeteer.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(); await p.setViewport({ width: w, height: h }); const seen = new Set();
const log = (t) => { const k = t.replace(/\s+/g, ' ').slice(0, 700); if (!seen.has(k) && seen.size < 6) { seen.add(k); console.log(k); } };
p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) log(m.text()); }); p.on('pageerror', (e) => log('PAGEERR ' + e.message));
await p.goto(`http://localhost:5199/dev/level.html?map=${map}&q=${opt.q || 'high'}&av=${encodeURIComponent(opt.av || '')}${opt.torch ? '&torch=1' : ''}`);
await p.waitForFunction('window.ready', { timeout: 60000 }).catch(() => log('timeout'));
const shots = [];
for (const v of views) { console.log(v, (await p.evaluate((c) => { try { return window.view(c).catch((e) => ["ERR " + e.stack]); } catch (e) { return ["ERR " + e.stack]; } }, v)).join(' calls ') + ' tris'); shots.push(await p.screenshot({ type: 'jpeg', quality: 88 })); }
await b.close();
const cols = +(opt.cols || 2); // contact sheet
await sharp({ create: { width: cols * w, height: Math.ceil(shots.length / cols) * h, channels: 3, background: '#000' } }).composite(shots.map((s, i) => ({ input: Buffer.from(s), left: (i % cols) * w, top: ((i / cols) | 0) * h }))).jpeg({ quality: 84 }).toFile(`${out}.jpg`);

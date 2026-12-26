// Portraits and scene pictures for the menus, taken in the real renderer. Needs `npx vite --port 5199`. node tools/stills.mjs [portraits] [maps] [menu]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { CAST } from '../shared/rules.js';
const want = process.argv.slice(2), all = !want.length, on = (k) => all || want.includes(k), URL0 = 'http://localhost:5199/dev';
const VIEWS = {
  house: ['1.2,1.5,9.8,130,-6', 'cheshire,5.6,0,5.9,310,look;popeye,3.1,0,7.1,140,crouch'], school: ['1.2,1.5,10,90,-3', 'felix,5.6,0,9.4,250,crouch;olive,14.2,0,10.3,270,walk'], park: ['6,1.6,20,120,0', 'pooh,9.4,0,18.9,250,crouch;minnie,11.8,0,16.6,290,run;alice,14.5,0,17.2,280,run'], depot: ['22,1.5,14.5,280,0', 'popeye,14.8,0,11.2,120,walk;tinman,17.2,0,14.7,250,crouch'], museum: ['21,1.5,16.5,215,3', 'pinocchio,18.2,0,11.3,250,crouch;betty,14.3,0,11.6,120,walk'],
};
const b = await puppeteer.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] }); await (await import('node:fs')).promises.mkdir('public/ui', { recursive: true });
if (on('portraits')) { const p = await b.newPage(); await p.goto(`${URL0}/portrait.html`); await p.waitForFunction('window.ready'); const T = ['#8fd9f5', '#ffd76a', '#ffb0b8', '#a5e5a8']; for (const [i, id] of CAST.entries()) { const d = await p.evaluate((a, t) => window.shot(a, t), id, T[i % 4]); await sharp(Buffer.from(d.split(',')[1], 'base64')).resize(192).webp({ quality: 82 }).toFile(`public/ui/av_${id}.webp`); } await p.close(); }
if (on('maps')) await Promise.all([['house', 'depot', 'museum'], ['school', 'park']].map(async (ids) => { for (const id of ids) { const p = await b.newPage(); await p.setViewport({ width: 1600, height: 1000 }); await p.goto(`${URL0}/level.html?map=${id}&fov=62&cam=${VIEWS[id][0]}&av=${VIEWS[id][1]}${id === 'depot' || id === 'museum' ? '&torch=1' : ''}`); await p.waitForFunction('window.ready', { timeout: 60000 }); const s = await p.screenshot(); await sharp(s).webp({ quality: 78 }).toFile(`public/ui/map_${id}.webp`); await sharp(s).resize(480).webp({ quality: 76 }).toFile(`public/ui/map_${id}_s.webp`); await p.close(); } }));
await b.close();

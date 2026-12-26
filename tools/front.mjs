// Icons, the front page's still pictures and the link preview, taken from the running game (needs it on :3000). node tools/front.mjs
import sharp from 'sharp';
import fs from 'node:fs';
import { open, sleep } from './play.mjs';
const svg = fs.readFileSync('public/ui/icon.svg');
for (const n of [192, 512]) await sharp(svg, { density: 72 * (n / 64) * 1.4 }).resize(n).png({ compressionLevel: 9 }).toFile(`public/ui/icon-${n}.png`);
const inner = await sharp(Buffer.from(svg.toString().replace(/<rect[^>]*>/, '')), { density: 600 }).resize(360).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 3, background: '#35b8f2' } }).composite([{ input: inner }]).png().toFile('public/ui/icon-mask.png');
const p = await open({ w: 1600, h: 900 }); await p.evaluate(() => { localStorage.setItem('hush.quality', 'high'); localStorage.setItem('hush.av', 'cheshire'); });
const take = async (w, h, css, empty, dpr = 1) => { await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr }); await p.reload(); await p.waitForFunction(() => document.querySelector('#still').classList.contains('gone'), { timeout: 60000 }); await p.addStyleTag({ content: css }); if (empty) await p.evaluate(() => { stage.mine.object.visible = stage.counter.object.visible = false; }); else await p.evaluate(() => stage.extra('pinocchio')); await sleep(3000); return p.screenshot({ type: 'png' }); };
const bare = '#menu,#toast{display:none!important}';
await sharp(await take(1600, 900, bare, true)).webp({ quality: 74 }).toFile('public/ui/menu.webp');
await sharp(await take(390, 844, '#menu,#toast{visibility:hidden!important}', true, 2)).webp({ quality: 74 }).toFile('public/ui/menu_p.webp');
await sharp(await take(1200, 630, '#menu .who,#menu .go,#menu footer,#toast{display:none!important}#menu{align-content:end;width:720px!important;grid-template-rows:auto auto!important;padding:0 0 44px 56px!important}#menu .mark{font-size:210px!important}#menu .tag{font-size:34px!important}')).jpeg({ quality: 84, mozjpeg: true }).toFile('public/ui/share.jpg');
console.log(p.errors); await p.b.close();

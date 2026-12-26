// node tools/shot.mjs <url-path> <out.jpg> [WxH] : screenshot a page in real Chrome once window.ready is set
import puppeteer from 'puppeteer-core';
const [, , ...jobs] = process.argv;
const b = await puppeteer.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
await Promise.all(jobs.map(async (j) => {
  const [url, out, size = '1600x1000'] = j.split('|'); const [w, h] = size.split('x').map(Number);
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text()) || /^INFO/.test(m.text())) console.log(out, m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log(out, 'PAGEERR', e.message.slice(0, 400)));
  await p.goto((process.env.BASE || 'http://localhost:5199/') + url); await p.bringToFront();
  await p.waitForFunction('window.ready', { timeout: 60000 }).catch(() => console.log(out, 'timeout'));
  await p.screenshot({ path: out, type: 'jpeg', quality: 82 }); await p.close();
}));
await b.close();

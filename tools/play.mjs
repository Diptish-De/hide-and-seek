// Drives the real game in Chrome. node tools/play.mjs <scenario> ; needs the game on :3000 (PORT or URL to change)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
export const BASE = process.env.URL ?? `http://localhost:${process.env.PORT || 3000}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function open({ w = 1280, h = 720, phone = false, query = '', hash = '', browser = null } = {}) {
  const b = browser ?? (await puppeteer.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }));
  const cx = await b.createBrowserContext(), p = await cx.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  p.errors = []; p.on('pageerror', (e) => p.errors.push('PAGEERR ' + e.message + (e.stack ?? '').split('\n').slice(1, 3).join(' '))); p.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !/GPU stall|GL Driver|favicon/.test(m.text())) p.errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  await p.goto(`${BASE}/?debug${phone ? '&touch' : ''}${query}${hash}`); p.b = b; return p;
}
export const shot = (p, f) => p.screenshot({ path: `shots/${f}.jpg`, type: 'jpeg', quality: 84 });
fs.mkdirSync('shots', { recursive: true });

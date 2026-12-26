// Lists the heaviest meshes in a map: node tools/stats.mjs <map> [quality]
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }); const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.stack?.slice(0, 900)));
await p.goto(`http://localhost:5199/dev/level.html?map=${process.argv[2]}&q=${process.argv[3] || 'high'}`); await p.waitForFunction('window.ready', { timeout: 40000 }).catch(() => console.log('not ready'));
console.log(await p.evaluate(() => { if (!window.world) return 'no world'; const m = {}; let n = 0; window.world.scene.traverse((o) => { if (!o.isMesh) return; n++; const k = o.name || o.material.name || '?'; const t = ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1); m[k] ??= [0, 0]; m[k][0]++; m[k][1] += t; }); return n + ' meshes\n' + Object.entries(m).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14).map(([k, v]) => `${k} x${v[0]} ${v[1] | 0}`).join('\n'); }));
await b.close();

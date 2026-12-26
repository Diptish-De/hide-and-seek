// Grows park trees in Chrome with ez-tree and saves GLBs that tools/props.mjs then compresses.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const SPEC = {
  oak_a: ['Oak Medium', { seed: 11, scale: 0.17, sections: [8, 5, 3, 2], segments: [8, 5, 4, 3], leaves: 7, grow: 1.1 }],
  oak_b: ['Oak Medium', { seed: 905, scale: 0.2, sections: [8, 5, 3, 2], segments: [8, 5, 4, 3], leaves: 7, grow: 1.1 }],
  ash_a: ['Ash Medium', { seed: 42, scale: 0.17, sections: [8, 5, 3, 2], segments: [8, 5, 4, 3], leaves: 7, grow: 1.1 }],
  aspen_a: ['Aspen Medium', { seed: 7, scale: 0.16, sections: [8, 5, 3, 2], segments: [7, 5, 3, 3] }],
  pine_a: ['Pine Medium', { seed: 3, scale: 0.17, sections: [8, 4, 3, 2], segments: [7, 4, 3, 3] }],
  pine_b: ['Pine Small', { seed: 77, scale: 0.17, sections: [7, 4, 3, 2], segments: [7, 4, 3, 3] }],
  bush_a: ['Bush 1', { seed: 5, scale: 0.12, sections: [4, 3, 2, 2], segments: [5, 4, 3, 3] }],
  bush_b: ['Bush 3', { seed: 9, scale: 0.12, sections: [4, 3, 2, 2], segments: [5, 4, 3, 3] }],
};
fs.mkdirSync('.cache/trees', { recursive: true });
const b = await puppeteer.launch({ channel: 'chrome', headless: true });
await Promise.all(Object.entries(SPEC).map(async ([id, [preset, o]]) => {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log(id, e.message));
  await p.goto('http://localhost:5199/dev/trees.html'); await p.waitForFunction('window.ready');
  const r = await p.evaluate((a, c) => window.make(a, c), preset, o).catch((e) => ({ err: e.message }));
  if (r.err) return console.log(id, r.err.slice(0, 300));
  fs.writeFileSync(`.cache/trees/${id}.glb`, Buffer.from(r.b64, 'base64')); console.log(id, r.tris.join('+'), r.s.join('x'), (r.b64.length / 1.37e6).toFixed(1) + 'MB'); await p.close();
}));
await b.close();

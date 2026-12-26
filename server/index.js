// Serves the built game and runs rooms over WebSocket. `npm start`, or `npm run dev` for live reload.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Hub } from './hub.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIST = path.join(ROOT, 'dist');
const DEV = process.argv.includes('--dev'), PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream' };
const ZIP = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.bin', '.hdr']), zipped = new Map();

const hub = new Hub();

function serve(req, res) {
  let url; try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let file = path.join(DIST, path.normalize(url));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
  if (url.endsWith('/')) file = path.join(file, 'index.html');
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
    const ext = path.extname(file), h = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': /[\\/]assets[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : ext === '.html' ? 'no-cache' : 'public, max-age=86400', etag: `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`, 'x-content-type-options': 'nosniff' };
    if (req.headers['if-none-match'] === h.etag) { res.writeHead(304, h).end(); return; }
    if (ZIP.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      const send = (b) => { res.writeHead(200, { ...h, 'content-encoding': 'gzip', 'content-length': b.length, vary: 'accept-encoding' }); res.end(req.method === 'HEAD' ? undefined : b); };
      const k = file + h.etag; if (zipped.has(k)) return send(zipped.get(k));
      fs.readFile(file, (er, b) => { if (er) return res.writeHead(500).end(); zlib.gzip(b, { level: 6 }, (e2, z) => { if (e2) return res.writeHead(500).end(); zipped.set(k, z); send(z); }); }); return;
    }
    res.writeHead(200, { ...h, 'content-length': st.size }); if (req.method === 'HEAD') return res.end(); fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
}

const server = http.createServer();
let handler = serve;
if (DEV) {
  const { createServer } = await import('vite');
  const vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  handler = (q, s) => vite.middlewares(q, s);
} else if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('No build found. Run `npm run build` first, or `npm run dev`.'); process.exit(1); }
server.on('request', (req, res) => {
  if (req.url.split('?')[0] === '/api/health') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ hush: 1, ...hub.stats() })); }
  handler(req, res);
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
server.on('upgrade', (req, sock, head) => { sock.on('error', () => sock.destroy()); if (req.url.split('?')[0] === '/play') wss.handleUpgrade(req, sock, head, (ws) => hub.connect(ws)); else if (!DEV) sock.destroy(); });
server.listen(PORT, () => {
  const lan = Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => `http://${i.address}:${PORT}`);
  console.log(`Hush is up: http://localhost:${PORT}${lan.length ? `\nOn your network: ${lan.join('  ')}` : ''}`);
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { hub.stop(); server.close(); process.exit(0); });

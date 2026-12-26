import { defineConfig } from 'vite';
import fs from 'node:fs';

// dev/*.html are asset and level viewers; they never ship.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rolldownOptions: { output: { manualChunks: (id) => (/node_modules[\\/]three/.test(id) ? 'three' : undefined) } } },
  define: { __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync('package.json')).version) },
  server: { host: true },
});

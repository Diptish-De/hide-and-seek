// Puts dist on the gh-pages branch, which GitHub Pages serves. npm run publish:pages
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const env = { ...process.env, GIT_INDEX_FILE: path.resolve('.cache/pages.index') }, git = (...a) => execFileSync('git', a, { env, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
fs.mkdirSync('.cache', { recursive: true }); fs.rmSync(env.GIT_INDEX_FILE, { force: true }); fs.writeFileSync('dist/.nojekyll', '');
git('fetch', '-q', 'origin', 'gh-pages'); const parent = git('rev-parse', 'FETCH_HEAD'), from = git('rev-parse', '--short', 'HEAD');
git('-c', 'core.autocrlf=false', '--work-tree=dist', 'add', '-A', '-f', '.'); const tree = git('write-tree');
if (tree === git('rev-parse', `${parent}^{tree}`)) console.log('The published copy is already up to date.');
else { const c = git('commit-tree', tree, '-p', parent, '-m', `Publish ${from}`, '-m', 'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>'); git('push', '-q', 'origin', `${c}:refs/heads/gh-pages`); console.log(`Published ${from} as ${c.slice(0, 7)}. GitHub needs a minute to show it.`); }
fs.rmSync(env.GIT_INDEX_FILE, { force: true });

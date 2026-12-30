// What the game is made of, ready to be handed on: the page, one plain script, and everything they show. Used by zip.mjs and mac.mjs.
// (A browser refuses to load JavaScript modules from a disk, so all of them are joined into one plain script here.)
// Joining needs esbuild, which npx fetches the first time (or name one:  ESBUILD=/path/to/esbuild).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (f) => readFileSync(join(root, f)), conf = String(read('js/config.js')), get = (k) => conf.match(new RegExp(`export const ${k} = '([^']*)'`))[1];
export const version = get('VERSION'), name = get('BUILD_NAME'), date = get('BUILD_DATE').split('-').map(Number);
export const licences = new Map(['three.LICENSE', 'fonts.LICENSE', 'music.LICENSE'].map((f) => [`${f}.txt`, read(`vendor/${f}`)]));
export const files = new Map();          // name: contents

// ---- the scripts, joined
const tmp = mkdtempSync(join(tmpdir(), 'imperium-'));
try {
  const cut = `${tmp}/game.js`, opt = [join(root, 'js/boot.js'), '--bundle', '--minify', '--format=iife', '--target=es2021', '--external:./debug.js', '--legal-comments=inline', '--log-level=error',
    '--define:import.meta.url=__HERE', '--define:__SCRIPTED=true', `--banner:js=var __HERE = new URL('js/core/offline.js', document.baseURI).href;`, `--outfile=${cut}`];
  if (process.env.ESBUILD) execFileSync(process.env.ESBUILD, opt, { stdio: 'inherit' });
  else execFileSync('npx', ['--yes', 'esbuild@0.25.12', ...opt], { stdio: 'inherit', shell: process.platform === 'win32' });
  files.set('game.js', readFileSync(cut));
} finally { rmSync(tmp, { recursive: true, force: true }); }

// ---- the page and what it shows
const TAG = '<script type="module" src="js/boot.js"></script>', page = String(read('index.html'));
if (!page.includes(TAG)) throw new Error('index.html does not load js/boot.js as expected');
files.set('index.html', Buffer.from(page.replace(TAG, '<script src="game.js"></script>')));
for (const f of ['manifest.webmanifest', ...['css', 'icons'].flatMap((d) => readdirSync(join(root, d)).map((n) => `${d}/${n}`))]) files.set(f, read(f));
// the music and the recorded effects, each inside a script: a page opened from a disk may load scripts, but not read files (js/core/recordings.js)
for (const d of ['music', 'sounds']) for (const n of readdirSync(join(root, d))) { const id = `${d}/${n.replace(/\.mp3$/, '')}`; files.set(`${id}.js`, Buffer.from(`(window.__recorded = window.__recorded || {})['${id}'] = '${read(`${d}/${n}`).toString('base64')}';\n`)); }

// ---- the offline copy of exactly these files
const list = [...files.keys()].sort(), sum = createHash('sha256');
for (const f of list) sum.update(f + '\0').update(files.get(f));
const sw = String(read('sw.js')).replace(/const STAMP = [\s\S]*?\n\/\/ end/, () => `const STAMP = '${sum.digest('hex').slice(0, 12)}';\nconst FILES = [\n${list.map((f) => `  './${f}',`).join('\n')}\n];\n// end`);
files.set('sw.js', Buffer.from(sw));

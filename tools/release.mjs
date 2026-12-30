#!/usr/bin/env node
// Prepare a release:   node tools/release.mjs 1.0.0 "First Blood"
// Sets the version shown in the game (js/config.js), then lists in sw.js every file the offline copy is made of,
// with a stamp of their contents. With no arguments, only the list is brought up to date.
// Installed copies notice a release by its changed sw.js: run this before every push, or they never will.
//   --check   change nothing; fail if sw.js is out of date
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), args = process.argv.slice(2), check = args.includes('--check');
const [version, name] = args.filter((a) => a !== '--check');
const read = (f) => readFileSync(root + f);

if (version && !check) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) { console.error('the version must look like 1.2.3'); process.exit(1); }
  let s = String(read('js/config.js'));
  const put = (k, v) => {
    const line = new RegExp(`export const ${k} = '[^']*';`);
    if (!line.test(s)) { console.error(`${k} not found in js/config.js`); process.exit(1); }
    s = s.replace(line, () => `export const ${k} = '${v.replace(/['\\]/g, '')}';`);
  };
  put('VERSION', version); put('BUILD_DATE', new Date().toISOString().slice(0, 10)); if (name) put('BUILD_NAME', name);
  writeFileSync(root + 'js/config.js', s);
}

const walk = (d) => readdirSync(root + d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const files = ['index.html', 'manifest.webmanifest', ...['css', 'icons', 'js', 'music', 'sounds', 'vendor'].flatMap(walk)]
  .filter((f) => !/LICENSE$|\/debug\.js$/.test(f)).sort();
const sum = createHash('sha256');
for (const f of files) sum.update(f + '\0').update(read(f));
const stamp = sum.digest('hex').slice(0, 12), sw = String(read('sw.js'));
const next = sw.replace(/const STAMP = [\s\S]*?\n\/\/ end/, () => `const STAMP = '${stamp}';\nconst FILES = [\n${files.map((f) => `  './${f}',`).join('\n')}\n];\n// end`);
if (!next.includes(`'${stamp}'`)) { console.error('the list was not found in sw.js'); process.exit(1); }
if (check) {
  if (next !== sw) { console.error('sw.js is out of date: run  node tools/release.mjs'); process.exit(1); }
  console.log('sw.js is up to date');
} else {
  writeFileSync(root + 'sw.js', next);
  console.log(`${files.length} files, ${(files.reduce((n, f) => n + read(f).length, 0) / 1048576).toFixed(2)} MB, stamp ${stamp}`);
}

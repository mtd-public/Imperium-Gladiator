#!/usr/bin/env node
// Pack a build to hand on:   node tools/zip.mjs [folder]
// Writes imperium-gladiator-<version>.zip. Unpacked, its index.html opens with a double-click: a browser refuses to
// load JavaScript modules from a disk, so all of them are joined into one plain script here. The same zip can be put
// on a web host as it is, where the game can also be installed and played without a connection.
// Joining needs esbuild, which npx fetches the first time (or name one:  ESBUILD=/path/to/esbuild).
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), out = resolve(process.argv[2] || '.');
const read = (f) => readFileSync(join(root, f)), conf = String(read('js/config.js')), get = (k) => conf.match(new RegExp(`export const ${k} = '([^']*)'`))[1];
const version = get('VERSION'), files = new Map();

// ---- the scripts, joined
const tmp = mkdtempSync(join(tmpdir(), 'imperium-'));
try {
  const cut = `${tmp}/game.js`, opt = [join(root, 'js/boot.js'), '--bundle', '--minify', '--format=iife', '--target=es2021', '--external:./debug.js', '--legal-comments=inline', '--log-level=error',
    '--define:import.meta.url=__HERE', `--banner:js=var __HERE = new URL('js/core/offline.js', document.baseURI).href;`, `--outfile=${cut}`];
  if (process.env.ESBUILD) execFileSync(process.env.ESBUILD, opt, { stdio: 'inherit' });
  else execFileSync('npx', ['--yes', 'esbuild@0.25', ...opt], { stdio: 'inherit', shell: process.platform === 'win32' });
  files.set('game.js', readFileSync(cut));
} finally { rmSync(tmp, { recursive: true, force: true }); }

// ---- the page and what it shows
const TAG = '<script type="module" src="js/boot.js"></script>', page = String(read('index.html'));
if (!page.includes(TAG)) throw new Error('index.html does not load js/boot.js as expected');
files.set('index.html', Buffer.from(page.replace(TAG, '<script src="game.js"></script>')));
for (const f of ['manifest.webmanifest', ...['css', 'icons'].flatMap((d) => readdirSync(join(root, d)).map((n) => `${d}/${n}`))]) files.set(f, read(f));

// ---- the offline copy of exactly these files
const list = [...files.keys()].sort(), sum = createHash('sha256');
for (const f of list) sum.update(f + '\0').update(files.get(f));
const sw = String(read('sw.js')).replace(/const STAMP = [\s\S]*?\n\/\/ end/, () => `const STAMP = '${sum.digest('hex').slice(0, 12)}';\nconst FILES = [\n${list.map((f) => `  './${f}',`).join('\n')}\n];\n// end`);
files.set('sw.js', Buffer.from(sw));

const word = createHash('sha256').update('imperium').digest('hex') === get('PASS_HASH') ? 'The password is: imperium' : 'It asks for a password.';
files.set('READ ME.txt', Buffer.from(`IMPERIUM GLADIATOR  ${version} "${get('BUILD_NAME')}"

TO PLAY ON A COMPUTER
1. Unpack the whole zip. Do not open the game from inside it.
2. Double-click index.html. It opens in your browser: Chrome, Edge, Firefox or Safari.
3. ${word}

It needs no connection and installs nothing. Progress is saved in that browser.

ON A PHONE OR TABLET
A phone cannot open the folder by itself. Put everything in it on your own web space with an
https address, open that address on the phone, and choose Add to Home Screen. From then on it
plays without a connection. (Sites that show a game in a frame, such as itch.io, take this zip
as it is, but there it plays only online.)

CONTROLS             Keyboard and mouse     Gamepad        Touch
Move                 W A S D or arrows      Left stick     Left thumb
Attack               J or click             X or RT        Tap the right side
Dodge roll           Shift or K             B              Swipe the right side
Jump                 Space                  A              Jump
Take, claim, mount   E                      Y              Take
Grenade              G (hold to aim)        RB             Bomb
Wrath, when full     R                      LB             Wrath
Pause                Esc                    Start          II

Gamepad buttons, colour or black and white, brightness and sound are under Settings.
`.replace(/\n/g, '\r\n')));
for (const f of ['three.LICENSE', 'fonts.LICENSE']) files.set(`licences/${f}.txt`, read(`vendor/${f}`));

// ---- the zip
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const [y, m, d] = get('BUILD_DATE').split('-').map(Number), day = ((y - 1980) << 9) | (m << 5) | d, noon = 12 << 11;
const parts = [], index = []; let at = 0;
for (const [name, body] of files) {
  const n = Buffer.from(name), z = deflateRawSync(body, { level: 9 }), h = Buffer.alloc(30), c = Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt16LE(noon, 10); h.writeUInt16LE(day, 12);
  h.writeUInt32LE(crc(body), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(body.length, 22); h.writeUInt16LE(n.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 28); c.writeUInt32LE(at, 42);
  parts.push(h, n, z); index.push(c, n); at += 30 + n.length + z.length;
}
const dir = Buffer.concat(index), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
mkdirSync(out, { recursive: true });
const zip = join(out, `imperium-gladiator-${version}.zip`);
writeFileSync(zip, Buffer.concat([...parts, dir, end]));
console.log(`${zip}  ${files.size} files, ${((at + dir.length + 22) / 1048576).toFixed(2)} MB`);

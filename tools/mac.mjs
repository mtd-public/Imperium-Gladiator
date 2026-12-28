#!/usr/bin/env node
// Make the Mac app:   node tools/mac.mjs [folder] [--app]
// Writes imperium-gladiator-<version>-mac.zip. In it is "Imperium Gladiator.app": the game as a program of its own, with
// everything it needs inside, for macOS 12 and later and for Macs with an Intel or an Apple chip alike. The window is
// mac/main.js, the game is what tools/pack.mjs joins, and Electron (a browser without the browser) shows it.
// With --app the folder gets the app itself and no zip.
//
// Works on a Mac and on Linux. Electron is fetched from its makers the first time (its sums are below), esbuild as in
// pack.mjs. Electron 44 and later do not start on macOS 12: stay with 43 for as long as that matters.
//
// The app is signed "ad hoc", without a developer's name, so a Mac asks before it opens it for the first time. On Linux
// that takes rcodesign, from github.com/indygreg/apple-platform-rs:   RCODESIGN=/path/to/rcodesign node tools/mac.mjs
// With the same signer the app comes out the same on both, byte for byte; "files" in the last line is the sum of it all.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, existsSync, lstatSync, lutimesSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { version, name as build, date, files, licences } from './pack.mjs';

const ELECTRON = '43.10.1', SUMS = {
  x64: 'e858eedb493d9280a51c17bfb29c37416a22a702d61519adce85d3bd0ead6089',
  arm64: '6f5c559b4ff713dbb87b38c28b128a2f26b824041bf1188ea8fa41f5188598ba',
};
const NAME = 'Imperium Gladiator', ID = 'game.imperium.gladiator', OLDEST = '12.0';
const root = fileURLToPath(new URL('../', import.meta.url)), args = process.argv.slice(2), loose = args.includes('--app'), out = resolve(args.find((a) => a !== '--app') || '.'), mac = process.platform === 'darwin';
const run = (cmd, args, opt = {}) => execFileSync(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 1 << 28, ...opt });
const sha = (b) => createHash('sha256').update(b).digest('hex');
const walk = (d, at = '') => readdirSync(join(d, at), { withFileTypes: true }).flatMap((e) => { const p = at ? `${at}/${e.name}` : e.name; return e.isDirectory() ? walk(d, p) : [p]; }).sort();
const machO = (b) => b.length > 32 && b.readUInt32LE(0) === 0xfeedfacf;

// ---- Electron, for both chips
const shelf = process.env.ELECTRON_SHELF || join(homedir(), '.cache', 'imperium-gladiator'), work = mkdtempSync(join(tmpdir(), 'imperium-mac-'));
mkdirSync(shelf, { recursive: true });
function kit(chip) {
  const file = `electron-v${ELECTRON}-darwin-${chip}.zip`, zip = join(shelf, file), good = () => existsSync(zip) && sha(readFileSync(zip)) === SUMS[chip];
  if (!good()) run('curl', ['-fsSL', '--retry', '3', '-o', zip, `https://github.com/electron/electron/releases/download/v${ELECTRON}/${file}`]);
  if (!good()) { rmSync(zip, { force: true }); throw new Error(`${file} is not what it should be`); }
  mkdirSync(join(work, chip)); run('unzip', ['-q', zip, '-d', join(work, chip)]);
  return join(work, chip);
}
const arm = kit('arm64'), intel = kit('x64');

// ---- one app for both: every program file carries the two of them side by side, the rest is the same in both kits
const folder = `${NAME} for Mac`, stage = join(work, 'stage'), home = join(stage, folder), APP = join(home, `${NAME}.app`), C = join(APP, 'Contents');
mkdirSync(home, { recursive: true }); renameSync(join(arm, 'Electron.app'), APP);
const pair = (a, b) => {          // (the frame around several programs in one file: big-endian, each part on a boundary of 16 KB)
  const step = 1 << 14, up = (n) => Math.ceil(n / step) * step, at = [step, up(step + a.length)], w = Buffer.alloc(at[1] + b.length);
  w.writeUInt32BE(0xcafebabe, 0); w.writeUInt32BE(2, 4);
  [a, b].forEach((m, i) => { [m.readUInt32LE(4), m.readUInt32LE(8), at[i], m.length, 14].forEach((v, k) => w.writeUInt32BE(v, 8 + i * 20 + k * 4)); m.copy(w, at[i]); });
  return w;
};
for (const f of walk(join(intel, 'Electron.app'))) {
  const from = join(intel, 'Electron.app', f), to = join(APP, f);
  if (lstatSync(from).isSymbolicLink()) continue;
  const a = readFileSync(from);
  if (!existsSync(to)) { if (!/v8_context_snapshot\.x86_64\.bin$/.test(f)) throw new Error(`only for Intel: ${f}`); copyFileSync(from, to); continue; }
  const b = readFileSync(to);
  if (machO(a) && machO(b)) { writeFileSync(to, pair(a, b)); chmodSync(to, 0o755); } else if (!a.equals(b)) throw new Error(`differs between the two: ${f}`);
}

// ---- without what it has no use for: the sample page, and the 54 other languages of a browser's own menus
rmSync(join(C, 'Resources/default_app.asar'));
const FW = join(C, 'Frameworks');
for (const d of [join(C, 'Resources'), join(FW, 'Electron Framework.framework/Versions/A/Resources')]) for (const l of readdirSync(d)) if (/\.lproj$/.test(l) && l !== 'en.lproj') rmSync(join(d, l), { recursive: true });

// ---- its name, wherever a Mac shows it
const plist = (file, set) => {
  let s = readFileSync(file, 'utf8');
  for (const [k, v] of Object.entries(set)) {
    s = s.replace(new RegExp(`\\t<key>${k}</key>\\n\\t(?:<string>[^<]*</string>|<true/>|<false/>|<dict>[\\s\\S]*?\\n\\t</dict>)\\n`), '');
    if (v !== null) s = s.replace(/<\/dict>\n<\/plist>\s*$/, () => `\t<key>${k}</key>\n\t<string>${v}</string>\n</dict>\n</plist>\n`);
  }
  writeFileSync(file, s);
};
for (const part of ['', ' (GPU)', ' (Plugin)', ' (Renderer)']) {
  const is = `${NAME} Helper${part}`, at = join(FW, `${is}.app`);
  renameSync(join(FW, `Electron Helper${part}.app`), at); renameSync(join(at, `Contents/MacOS/Electron Helper${part}`), join(at, `Contents/MacOS/${is}`));
  plist(join(at, 'Contents/Info.plist'), { CFBundleExecutable: is, CFBundleName: is, CFBundleDisplayName: is, CFBundleIdentifier: `${ID}.helper` });
}
renameSync(join(C, 'MacOS/Electron'), join(C, `MacOS/${NAME}`));
plist(join(C, 'Info.plist'), {
  CFBundleExecutable: NAME, CFBundleName: NAME, CFBundleDisplayName: NAME, CFBundleIdentifier: ID, CFBundleIconFile: 'icon.icns', CFBundleShortVersionString: version, CFBundleVersion: version,
  LSApplicationCategoryType: 'public.app-category.action-games', ElectronAsarIntegrity: null, NSCameraUsageDescription: null, NSMicrophoneUsageDescription: null, NSAudioCaptureUsageDescription: null,
});
if (!readFileSync(join(C, 'Info.plist'), 'utf8').includes(`<key>LSMinimumSystemVersion</key>\n\t<string>${OLDEST}</string>`)) throw new Error(`this Electron does not run on macOS ${OLDEST}`);
rmSync(join(C, 'Resources/electron.icns')); copyFileSync(join(root, 'mac/icon.icns'), join(C, 'Resources/icon.icns'));

// ---- the game
const put = (at, body) => { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, body); };
const inside = join(C, 'Resources/app');
put(join(inside, 'package.json'), JSON.stringify({ name: 'imperium-gladiator', productName: NAME, version, build, main: 'main.js' }, null, 2) + '\n');
put(join(inside, 'main.js'), readFileSync(join(root, 'mac/main.js')));
for (const [f, body] of files) if (f !== 'sw.js') put(join(inside, 'game', f), body);
for (const [f, body] of licences) put(join(C, 'Resources/licences', f), body);
put(join(C, 'Resources/licences/electron.LICENSE.txt'), readFileSync(join(arm, 'LICENSE'))); put(join(C, 'Resources/licences/chromium.LICENSES.html'), readFileSync(join(arm, 'LICENSES.chromium.html')));
put(join(home, 'READ ME FIRST.txt'), readFileSync(join(root, 'mac/READ ME FIRST.txt'), 'utf8').replace('for the Mac\n', `for the Mac  ${version} "${build}"\n`));

// ---- signed from the inside out: programs and libraries, then what holds them, then the app
if (mac && !process.env.RCODESIGN) {
  const sign = (p) => run('codesign', ['--force', '--sign', '-', p], { stdio: ['pipe', 'pipe', 'pipe'] }), deep = (a, b) => b.split('/').length - a.split('/').length || (a < b ? -1 : 1);
  for (const f of walk(FW).filter((f) => !lstatSync(join(FW, f)).isSymbolicLink() && readFileSync(join(FW, f)).subarray(0, 4).toString('hex') === 'cafebabe').sort(deep)) sign(join(FW, f));
  for (const d of readdirSync(FW).sort()) sign(join(FW, d));
  sign(APP);
} else run(process.env.RCODESIGN || 'rcodesign', ['sign', APP], { stdio: ['pipe', 'pipe', 'pipe'] });

// ---- packed, with the links a Mac app is held together by, and the same clock on everything
const folders = (d, at = '') => readdirSync(join(d, at), { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => { const p = at ? `${at}/${e.name}` : e.name; return [`${p}/`, ...folders(d, p)]; });
const all = walk(stage), when = Date.UTC(date[0], date[1] - 1, date[2], 12) / 1000, list = [...all, ...folders(stage)].sort();
for (const f of [...all, ...folders(stage)]) lutimesSync(join(stage, f), when, when);
mkdirSync(out, { recursive: true });
if (loose) { rmSync(join(out, `${NAME}.app`), { recursive: true, force: true }); cpSync(APP, join(out, `${NAME}.app`), { recursive: true, verbatimSymlinks: true }); rmSync(work, { recursive: true, force: true }); console.log(join(out, `${NAME}.app`)); process.exit(0); }
const zip = join(out, `imperium-gladiator-${version}-mac.zip`); rmSync(zip, { force: true });
run('zip', ['-9qyX@', zip], { cwd: stage, input: list.join('\n') + '\n', env: { ...process.env, TZ: 'UTC' } });
const tree = sha(all.map((f) => { const p = join(stage, f), s = lstatSync(p); return `${f} ${s.isSymbolicLink() ? `-> ${readlinkSync(p)}` : `${s.mode & 0o111 ? 'x' : '-'} ${sha(readFileSync(p))}`}`; }).join('\n'));
rmSync(work, { recursive: true, force: true });
console.log(`${zip}  ${(statSync(zip).size / 1048576).toFixed(0)} MB\nzip   ${sha(readFileSync(zip))}\nfiles ${tree}  (${all.length})`);

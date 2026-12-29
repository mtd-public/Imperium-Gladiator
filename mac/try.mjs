// Does the Mac app start, play, and remember?   PW=<folder where playwright-core is installed> node mac/try.mjs "<the app>" [word] [folder for pictures]
// GitHub's Macs run it (.github/workflows/mac.yml). Without a word it goes as far as the gate; to be played, a copy is built
// with a word of its own (tools/set-password.mjs). A Mac that is lent out may have no graphics chip and draw a picture in
// seconds, so there is patience in here, a small window, and DRAW=<switch> for another way of drawing.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const { _electron } = createRequire(`${resolve(process.env.PW || '.')}/`)('playwright-core');
const [APP, WORD, SHOTS = 'pictures'] = process.argv.slice(2), said = [];
const check = (what, good, more) => { said.push(!!good); console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${more === undefined ? '' : `  ${JSON.stringify(more)}`}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const diary = join(mkdtempSync(join(tmpdir(), 'imperium-try-')), 'network.json');          // everything the app asks of the network, written by itself
let app, page, errs;
process.on('uncaughtException', (e) => { console.log(`FAIL ${String(e.message).slice(0, 1500)}`); try { app.process().kill('SIGKILL'); } catch (x) { /* it never started */ } process.exit(1); });
async function start() {
  app = await _electron.launch({ executablePath: join(APP, 'Contents/MacOS/Imperium Gladiator'), args: [`--log-net-log=${diary}`, ...(process.env.DRAW ? [process.env.DRAW] : [])], timeout: 90000 });
  page = await app.firstWindow(); page.setDefaultTimeout(240000); errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.waitForSelector('#gate-input', { timeout: 60000 });
}
async function quit() { const p = app.process(), gone = new Promise((r) => p.once('exit', r)); await app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); }); await Promise.race([gone, wait(60000).then(() => { check('it quits', false); p.kill('SIGKILL'); })]); }
// a small copy goes into the log, where it can be looked at without downloading anything
async function shot(name) {
  mkdirSync(SHOTS, { recursive: true }); const f = join(SHOTS, `${name}.png`);
  await page.screenshot({ path: f }); print(name);
}
function print(name) {
  const f = join(SHOTS, `${name}.png`), s = join(SHOTS, `${name}.jpg`); execFileSync('sips', ['-Z', '1100', '-s', 'format', 'jpeg', '-s', 'formatOptions', '50', f, '--out', s], { stdio: 'ignore' });
  console.log(`::group::picture ${name}`); for (const line of readFileSync(s).toString('base64').match(/.{1,3000}/g)) console.log(`PIC ${name} ${line}`); console.log('::endgroup::'); rmSync(s);
}

// the whole screen, with the window as the Mac frames it and the icon in the Dock; a Mac may refuse to be photographed
function desk(name) { try { mkdirSync(SHOTS, { recursive: true }); execFileSync('screencapture', ['-x', join(SHOTS, `${name}.png`)], { stdio: 'ignore' }); print(name); } catch (e) { console.log(`no picture of the screen: ${String(e.message).slice(0, 200)}`); } }

await start();
const mac = await app.evaluate(({ app, screen }) => ({ macOS: process.getSystemVersion(), chip: process.arch, translated: app.runningUnderARM64Translation, name: app.getName(), version: app.getVersion(), data: app.getPath('userData'), display: screen.getPrimaryDisplay().size }));
check('it starts', mac.name === 'Imperium Gladiator' && !mac.translated, mac);
await page.fill('#gate-input', 'nonsense'); await page.press('#gate-input', 'Enter'); await wait(300);
check('a wrong word is refused', /does not know/.test(await page.textContent('#gate-msg')));
const gl = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g && g.getExtension('WEBGL_debug_renderer_info'); return g && g.getParameter(e.UNMASKED_RENDERER_WEBGL); });
check('it can draw', gl, gl); await shot(WORD ? 'gate' : 'gate-of-the-real-one');

if (WORD) {
  const state = (s) => page.waitForFunction((q) => document.body.dataset.state === q, s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1060, 680)); await wait(500);
  await page.fill('#gate-input', WORD); await page.press('#gate-input', 'Enter'); await state('title'); await page.waitForSelector('#gate', { state: 'detached' }); await wait(3000);          // while the gate still rises, the title behind it hears no key
  check('the title', true, (await page.innerText('.title')).replace(/\s+/g, ' ')); await shot('title'); desk('screen');
  await page.keyboard.press('Enter'); await state('arms'); await wait(1200); await page.keyboard.press('Enter'); await state('play');
  // a fight of twelve seconds: round the pit, striking
  await page.evaluate(() => { window.tryFrames = 0; const lap = () => { window.tryFrames++; requestAnimationFrame(lap); }; lap(); }); const t0 = Date.now();
  for (const k of ['KeyW', 'KeyD', 'KeyS', 'KeyA', 'KeyW', 'KeyD']) { await page.keyboard.down(k); for (let i = 0; i < 4; i++) { await page.keyboard.press('KeyJ'); await wait(420); } await page.keyboard.press(k === 'KeyS' ? 'Space' : 'ShiftLeft'); await page.keyboard.up(k); if (k === 'KeyS') await shot('fight'); }
  const hud = await page.evaluate(() => ({ state: document.body.dataset.state, round: document.querySelector('#round-label').textContent, doing: document.querySelector('#objective').textContent })), n = await page.evaluate(() => window.tryFrames);
  check('it plays', /^Round/.test(hud.round) && ['play', 'clear', 'dead', 'armory'].includes(hud.state), { ...hud, picturesASecond: Math.round(n / ((Date.now() - t0) / 1000)) });
  const full = await app.evaluate(({ BrowserWindow, screen }) => new Promise((r) => { const w = BrowserWindow.getAllWindows()[0]; w.once('enter-full-screen', () => setTimeout(() => r({ full: w.isFullScreen(), size: w.getContentSize(), display: screen.getPrimaryDisplay().size }), 1500)); setTimeout(() => r({ late: true }), 15000); w.setFullScreen(true); }));
  check('full screen', full.full && full.size[1] >= full.display.height - 40, full);
  await page.waitForFunction((k) => window.tryFrames > k + 5, await page.evaluate(() => window.tryFrames));          // until it has drawn again, a slow Mac shows the last small picture in a corner
  const fills = await page.evaluate(() => { const r = document.querySelector('#game').getBoundingClientRect(); return [innerWidth, innerHeight, Math.round(r.width), Math.round(r.height)]; });
  check('the game fills it', fills[0] === full.size[0] && fills[1] === full.size[1] && fills[2] === fills[0] && fills[3] === fills[1], fills); desk('full-screen');
  await page.evaluate(() => { localStorage.setItem('try.before', '1'); addEventListener('pagehide', () => localStorage.setItem('try.last', 'kept')); }); check('no errors', !errs.length, errs);
  await quit(); await start();
  const back = await page.evaluate(() => [localStorage.getItem('try.before'), localStorage.getItem('try.last')]), was = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
  check('it remembers up to the last moment', back[0] === '1' && back[1] === 'kept', back); check('it opens full screen again', was);
}
await quit();
const told = readFileSync(diary, 'utf8'), hosts = [...new Set([...told.matchAll(/"(?:url|host|hostname)":\s*"(?:https?:\/\/)?([^"\/]+)/g)].map((m) => m[1]).filter((h) => h.includes('.') && !/^(127\.|localhost)/.test(h)))];
check('it asks nothing of the network', !hosts.length, hosts.length ? hosts : `${told.length} letters of diary`);
let asked = true; try { execFileSync('security', ['find-generic-password', '-s', 'Imperium Gladiator Safe Storage'], { stdio: 'ignore' }); } catch (e) { asked = false; }
check('it leaves the keychain alone', !asked);
const good = said.every(Boolean); console.log(`::notice title=${WORD ? 'Played' : 'Started'} on macOS ${mac.macOS}, ${mac.chip}::${good ? `all ${said.length} checks passed` : 'NOT everything passed'}, drawn by ${gl}`);
process.exit(good ? 0 : 1);

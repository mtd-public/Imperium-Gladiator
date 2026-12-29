// Takes the pictures in art/, in both styles.      node concepts/gyre/shoot.cjs [ids,] [pixel|retro] [size, 1.5] [quality, 0.76]
//
// ids: scenes (scenes/*.js), lv-<place> (a guardian of the game as it is now), t-<0..7|end> (the title), m-gyre, m-labyrinth. None: all of them.
// It serves the repository to itself, starts the game without its password screen (which is no more than a curtain) and hangs the
// scenes into it, so that they are drawn by the game's own materials, lights and both of its styles. Needs playwright; a few
// browsers side by side, about two minutes for everything.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const root = path.join(__dirname, '../..'), out = path.join(__dirname, 'art'), [,, ids = '', style = '', size = '1.5', quality = '0.76'] = process.argv;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.webmanifest': 'application/json', '.json': 'application/json', '.webp': 'image/webp' };
const GATE = '<script type="module" src="js/boot.js"></script>', START = '<script type="module">import("./js/main.js").then(async (m) => { await m.start(() => {}); document.getElementById("gate").remove(); window.__ready = true; }).catch((e) => { window.__fail = String(e && e.stack || e); });</script>';
const server = http.createServer((q, r) => { let p = path.normalize(decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } let b = fs.readFileSync(f); if (p === '/index.html') b = Buffer.from(String(b).replace(GATE, START)); r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); });

const SCENES = ['works', 'dust', 'high', 'addict', 'folk', 'control', 'lens', 'eye', 'keeper', 'crown', 'face', 'choir'];
// where the gladiator stands before each guardian that is already in the game, how long the two of them have at each other, and how close one looks
const LEVELS = { ribs: [116, 59.5, 1.9], pens: [16.5, 122.6, 2.2], foundry: [80, 128.5, 2.0], blight: [167, 113, 3.4, 1.12], warren: [138, 154, 2.0], root: [27.6, 157.6, 1.6] };
const TITLES = ['0', '3', '7', 'end'], ORDER = [0, 6, 1, 5, 2, 4, 3];
const all = [...SCENES, ...Object.keys(LEVELS).map((k) => 'lv-' + k), ...TITLES.map((k) => 't-' + k)], want = ids ? ids.split(',') : [...all, 'm-gyre', 'm-labyrinth'], jobs = [];
for (const pic of ['pixel', 'retro']) if (!style || style === pic) { const s = want.filter((i) => SCENES.includes(i)), half = Math.ceil(s.length / 2); jobs.push([pic, s.slice(0, half)], [pic, [...s.slice(half), ...want.filter((i) => i.startsWith('t-'))]], [pic, want.filter((i) => i.startsWith('lv-'))]); }

async function open(b, port, pic) {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: +size, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', (e) => { console.log(pic, 'ERROR', e.message); process.exitCode = 1; });
  await p.addInitScript((pic) => localStorage.setItem('imperium-gladiator.settings.v1', JSON.stringify({ look: 2, picture: pic, quality: 'high', shake: 0, touchHints: false, damageNumbers: false })), pic);
  await p.goto(`http://localhost:${port}/?debug`); await p.waitForFunction(() => window.__ready || window.__fail, null, { timeout: 120000 }); const f = await p.evaluate(() => window.__fail); if (f) throw new Error(f); return p;
}
async function keep(p, name, png) { const b64 = await p.evaluate(async ([d, q]) => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + d)).blob()), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', q).split(',')[1]; }, [png.toString('base64'), +quality]); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, name + '.webp'), Buffer.from(b64, 'base64')); console.log(name); }
const bare = (p) => p.evaluate(() => { const s = document.createElement('style'); s.textContent = 'body > *:not(#game) { visibility: hidden !important; }'; document.head.append(s); });

async function work(port, [pic, list]) {
  if (!list.length) return; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await open(b, port, pic), titles = list.filter((i) => i.startsWith('t-')), levels = list.filter((i) => i.startsWith('lv-')), scenes = list.filter((i) => SCENES.includes(i));
    if (titles.length) { await p.waitForTimeout(3500); for (const t of titles) { const s = t.slice(2), n = s === 'end' ? 7 : +s, lit = Array(7).fill(0); for (let i = 0; i < n; i++) lit[ORDER[i]] = 1; await p.evaluate(async ([lit, shut]) => (await import('/concepts/gyre/scenes/title.js')).dress(lit, { shut }), [lit, s === 'end']); await p.waitForTimeout(1300); await keep(p, `${t}-${pic}`, await p.screenshot()); } }
    if (scenes.length || levels.length) await bare(p);
    if (levels.length) await p.evaluate(() => { const I = window.__ig; I.freeze(true); I.G.debug.god = true; I.Game.startRun(4242); I.UI.closeAll(); I.Game.descend(); I.step(300); I.credits(0); I.give('axe'); });
    for (const l of levels) {
      await p.evaluate(async ([x, z, t, zoom = 1.3]) => { const I = window.__ig, P = I.G.player, { groundAt } = await import('/js/world/gyremap.js'), { Descent } = await import('/js/game/descent.js'), { cam } = await import('/js/core/gfx.js'), put = () => { P.place(x, z); P.y = groundAt(x, z); }; if (P.mount) P.mount = null; Descent.lay(); I.act({}, 2); put(); P.vy = 0; P.hp = P.maxHp; I.step(4); put(); I.step(30); put(); const b = I.G.round.boss, turn = () => { if (b) P.facing = Math.atan2(b.z - P.z, b.x - P.x); }; turn(); I.step(Math.round(t * 60) - 6); turn(); cam.zoomUser = zoom; I.act({ attack: true, attackHeld: true }, 7); cam.zoomUser = zoom; I.draw(); }, LEVELS[l.slice(3)]);
      await keep(p, `${l}-${pic}`, await p.locator('#game').screenshot());
    }
    for (const s of scenes) { await p.evaluate(async (s) => { const m = await import('/concepts/gyre/stage.js'); await import('/concepts/gyre/scenes/all.js'); await m.show(s); }, s); await keep(p, `${s}-${pic}`, await p.locator('#game').screenshot()); }
  } finally { await b.close(); }
}
async function maps(port) {
  const list = want.filter((i) => i.startsWith('m-')); if (!list.length) return; const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 1400 }, deviceScaleFactor: 1.25 }); await p.goto(`http://localhost:${port}/concepts/gyre/plan/gyre.svg`); await p.goto('about:blank');
  for (const m of list) { const svg = fs.readFileSync(path.join(__dirname, 'plan', m.slice(2) + '.svg'), 'utf8').replace('<svg ', '<svg id="s" width="1600" style="display:block" '), css = fs.readFileSync(path.join(root, 'css/fonts.css'), 'utf8'); await p.setContent(`<style>${css}</style><body style="margin:0;background:#0a0710">${svg}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); await keep(p, m, await p.locator('#s').screenshot()); } await b.close();
}
server.listen(0, async () => { const { port } = server.address(), t = Date.now(), queue = [...jobs]; try { await maps(port); await Promise.all([0, 1, 2].map(async () => { while (queue.length) await work(port, queue.shift()); })); } catch (e) { console.log('FAILED', e.message); process.exitCode = 1; } server.close(); console.log(`${Math.round((Date.now() - t) / 1000)} s, ${(fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1e6).toFixed(1)} MB in art/`); });

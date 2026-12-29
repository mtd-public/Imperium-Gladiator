// The Mac app: one window with the game in it. It shows the same page as the zip (tools/pack.mjs), read from inside the
// app, so it needs neither a browser nor a connection. Put together by tools/mac.mjs.
const { app, BrowserWindow, Menu, nativeTheme, screen, session } = require('electron');
const { join } = require('node:path');
const fs = require('node:fs');
const about = require('./package.json');

// drawn by the Mac's graphics chip, the faster one where there are two; in software, slowly, where there is none to be had
for (const s of ['ignore-gpu-blocklist', 'force_high_performance_gpu', 'enable-unsafe-swiftshader']) app.commandLine.appendSwitch(s);

const PAGE = join(__dirname, 'game', 'index.html');
let win = null;

// ---- the window opens where it was left, at the size it had, and full screen if it was
const note = () => join(app.getPath('userData'), 'window.json');
function place() {
  let was = {};
  try { was = JSON.parse(fs.readFileSync(note(), 'utf8')) || {}; } catch (e) { /* the first time */ }
  const b = was.bounds, area = screen.getPrimaryDisplay().workArea;
  if (b && [b.x, b.y, b.width, b.height].every(Number.isFinite)) {
    const s = screen.getDisplayMatching(b).workArea;          // still on a display that is there?
    if (b.x < s.x + s.width - 80 && b.x + b.width > s.x + 80 && b.y >= s.y - 10 && b.y < s.y + s.height - 80) return { ...was, bounds: b };
  }
  const width = Math.min(1440, Math.round(area.width * 0.92)), height = Math.min(900, Math.round(area.height * 0.92));
  return { ...was, bounds: { width, height, x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2) } };
}
function keep() {
  try { fs.writeFileSync(note(), JSON.stringify({ bounds: win.getNormalBounds(), full: win.isFullScreen(), wide: win.isMaximized() })); } catch (e) { /* a full or locked disk: next time in the middle */ }
}

function open() {
  const was = place();
  win = new BrowserWindow({
    ...was.bounds, minWidth: 480, minHeight: 320, show: false, backgroundColor: '#0b0b12', title: about.productName,
    ...(was.full ? { fullscreen: true } : {}),          // never `false`: on a Mac that takes full screen away altogether
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },          // sound from the first moment, also for a gamepad
  });
  if (was.wide && !was.full) win.maximize();
  win.once('ready-to-show', () => win.show());
  // A page that is closed gets half a second to save, which is not enough where one picture takes longer than that to draw. So it is
  // asked to save first, and waited for; but not for ever.
  let parting = 0;          // 1: the page is saving, 2: it may go
  win.on('close', (e) => {
    keep(); if (parting === 2) return;
    e.preventDefault(); if (parting) return;
    parting = 1; const go = () => { if (parting === 2) return; parting = 2; if (win) win.close(); };          // and with the last window goes the app
    setTimeout(go, 5000); win.webContents.executeJavaScript("dispatchEvent(new Event('pagehide'))").then(go, go);
  });
  win.on('closed', () => { win = null; });
  win.webContents.on('render-process-gone', (e, d) => { if (win && d.reason !== 'clean-exit') win.reload(); });          // progress is saved as it is made
  win.loadFile(PAGE);
}

// ---- the page may do what the game needs, and nothing else: no other page, no other window, nothing from the network
app.on('web-contents-created', (e, page) => {
  page.on('will-navigate', (n) => { if (n.url !== page.getURL()) n.preventDefault(); });
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
});
const MAY = new Set(['fullscreen', 'screen-wake-lock', 'pointerLock', 'clipboard-sanitized-write']);

function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },          // so that a password can be pasted
    { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'close' }] },
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();          // two at once would write over each other's progress
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => session.defaultSession.flushStorageData());
  app.setAboutPanelOptions({ applicationName: about.productName, applicationVersion: about.version, version: about.build, copyright: 'An offline game. Progress is saved on this Mac.' });
  app.whenReady().then(() => {
    const s = session.defaultSession;
    s.setPermissionRequestHandler((page, what, answer) => answer(MAY.has(what)));
    s.setPermissionCheckHandler((page, what) => MAY.has(what));
    s.webRequest.onBeforeRequest((ask, answer) => answer({ cancel: !/^(file|data|blob|devtools|chrome-extension):/.test(ask.url) }));
    nativeTheme.themeSource = 'dark';          // the bar over the window as dark as the game
    menu();
    open();
  });
}

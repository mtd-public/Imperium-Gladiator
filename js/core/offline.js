// Playing without a connection, and from the Home Screen: this looks after the offline copy (see sw.js) and the
// browser's offer to install the game.

const attempt = (fn, or) => { try { return fn(); } catch (e) { return or; } };       // a page in a sandboxed frame may not even ask
const media = (m) => window.matchMedia && matchMedia(`(display-mode: ${m})`).matches;
const ua = navigator.userAgent;
let reg = null, offer = null, asked = 0;

export const Offline = {
  state: 'off',           // off: not possible at this address. saving, ready, failed: the copy on this device
  progress: 0,            // of the saving, 0..1
  update: false,          // a newer version is saved and waits to take over
  onChange: () => {},

  apple: /iP(ad|hone|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  phone: !!window.matchMedia && matchMedia('(pointer: coarse)').matches,          // or a tablet: worked with a finger
  // opened from the Home Screen already?
  get installed() { return navigator.standalone === true || media('standalone') || (media('fullscreen') && !document.fullscreenElement); },
  // will the browser put up its own prompt?
  get offered() { return !!offer; },
  get possible() { return this.state !== 'off'; },

  // from the very start: browsers make their offer early, and only once
  listen() {
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; this.onChange(); });
    window.addEventListener('appinstalled', () => { offer = null; this.onChange(); });
  },

  async begin() {
    const sw = attempt(() => location.protocol !== 'file:' && window.isSecureContext && window.top === window && navigator.serviceWorker, null);        // a folder on a disk is offline as it is
    if (!sw) return;
    const set = (o) => { Object.assign(this, o); this.onChange(); };
    if (this.state === 'off') {
      sw.addEventListener('message', (e) => { if (e.data && e.data.saving !== undefined && this.state !== 'ready') set({ state: 'saving', progress: e.data.saving }); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.check(); });
      window.addEventListener('online', () => { if (this.state === 'failed') this.begin(); });
    }
    set({ state: 'saving', progress: 0 });
    const follow = (w) => {
      if (!w) return;
      const look = () => {
        if (w.state === 'installed' && sw.controller) set({ update: true, state: 'ready' });
        else if (w.state === 'activated') set({ state: 'ready' });
        else if (w.state === 'redundant' && this.state === 'saving') set({ state: 'failed' });
      };
      w.addEventListener('statechange', look); look();
    };
    try {
      reg = await sw.register(new URL('../../sw.js', import.meta.url), { updateViaCache: 'none' });
      asked = Date.now();
      if (reg.active) set({ state: 'ready' });
      follow(reg.waiting); follow(reg.installing);
      reg.addEventListener('updatefound', () => follow(reg.installing));
      if (this.installed) attempt(() => navigator.storage.persist().catch(() => {}));      // please do not clear it when space runs short
    } catch (e) { set({ state: 'failed' }); }
  },
  // look for a newer version, once an hour at most
  check() { if (reg && Date.now() - asked > 3.6e6) { asked = Date.now(); reg.update().catch(() => {}); } },

  // the browser's own prompt
  async install() {
    if (!offer) return false;
    const e = offer; offer = null;                   // it can be used only once
    e.prompt();
    const yes = (await e.userChoice).outcome === 'accepted';
    this.onChange();
    return yes;
  },
  // let the newer version in, and start again with it
  takeOver() {
    if (!reg || !reg.waiting) { location.reload(); return; }
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    reg.waiting.postMessage('take over');
  },

  // how it stands, in a few words
  get line() {
    // (an iPhone or iPad keeps the Home Screen's copy apart from the browser's)
    return this.state === 'ready' ? `Saved ${this.apple && !this.installed ? 'in this browser' : 'on this device'}: plays without a connection`
      : this.state === 'saving' ? `Saving for play without a connection… ${Math.round(this.progress * 100)}%`
        : this.state === 'failed' ? 'Not saved for offline play yet: it will be tried again' : '';
  },
};

// The offline copy. When this file is installed it fetches everything the game is made of into one cache, and
// from then on the game is served from there: it opens and plays without a connection. A release carries a new
// stamp, so it is fetched whole beside the old one and takes over when the player says so, or the next time the
// game is opened with no other copy of it running. Old and new files are never mixed.

// written by  node tools/release.mjs
const STAMP = '3e1196c17a1e';
const FILES = [
  './css/fonts.css',
  './css/retro.css',
  './css/style.css',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon.svg',
  './icons/maskable-512.png',
  './index.html',
  './js/actors/blister.js',
  './js/actors/boots.js',
  './js/actors/drone.js',
  './js/actors/exo.js',
  './js/actors/highest.js',
  './js/actors/humanoid.js',
  './js/actors/keeper.js',
  './js/actors/oculist.js',
  './js/actors/ram.js',
  './js/actors/rig.js',
  './js/actors/scarab.js',
  './js/actors/tiger.js',
  './js/actors/victors.js',
  './js/actors/widow.js',
  './js/actors/youngworm.js',
  './js/boot.js',
  './js/config.js',
  './js/core/audio.js',
  './js/core/awake.js',
  './js/core/fx.js',
  './js/core/gfx.js',
  './js/core/input.js',
  './js/core/low.js',
  './js/core/music.js',
  './js/core/offline.js',
  './js/core/pace.js',
  './js/core/padmap.js',
  './js/core/pixels.js',
  './js/core/puffs.js',
  './js/core/recordings.js',
  './js/core/retro.js',
  './js/core/sprites.js',
  './js/core/strokes.js',
  './js/core/texels.js',
  './js/core/touchmap.js',
  './js/core/util.js',
  './js/game/aim.js',
  './js/game/beasts.js',
  './js/game/blight.js',
  './js/game/bosses.js',
  './js/game/combat.js',
  './js/game/crown.js',
  './js/game/descent.js',
  './js/game/drones.js',
  './js/game/dustfolk.js',
  './js/game/enemy.js',
  './js/game/epic.js',
  './js/game/execute.js',
  './js/game/eye.js',
  './js/game/flourish.js',
  './js/game/footing.js',
  './js/game/game.js',
  './js/game/gladiators.js',
  './js/game/guard.js',
  './js/game/gyreposts.js',
  './js/game/hazards.js',
  './js/game/haze.js',
  './js/game/highest.js',
  './js/game/items.js',
  './js/game/keep.js',
  './js/game/keeper.js',
  './js/game/kit.js',
  './js/game/lash.js',
  './js/game/master.js',
  './js/game/mercy.js',
  './js/game/player.js',
  './js/game/poison.js',
  './js/game/progress.js',
  './js/game/projectionist.js',
  './js/game/ram.js',
  './js/game/rest.js',
  './js/game/roundlist.js',
  './js/game/rounds.js',
  './js/game/scarabs.js',
  './js/game/shoulder.js',
  './js/game/skills.js',
  './js/game/stray.js',
  './js/game/strikes.js',
  './js/game/upgrades.js',
  './js/game/victor.js',
  './js/game/warm.js',
  './js/game/ways.js',
  './js/game/young.js',
  './js/items/models.js',
  './js/items/weapons.js',
  './js/main.js',
  './js/palette.js',
  './js/state.js',
  './js/ui/foebars.js',
  './js/ui/icons.js',
  './js/ui/night.js',
  './js/ui/skillicons.js',
  './js/ui/ui.js',
  './js/ui/wordmark.js',
  './js/world/arena.js',
  './js/world/blind.js',
  './js/world/caps.js',
  './js/world/crowd.js',
  './js/world/crown.js',
  './js/world/dustworks.js',
  './js/world/floortex.js',
  './js/world/fumes.js',
  './js/world/gyre.js',
  './js/world/gyremap.js',
  './js/world/gyrethings.js',
  './js/world/holdstone.js',
  './js/world/jumbotron.js',
  './js/world/props.js',
  './js/world/pyres.js',
  './js/world/rays.js',
  './js/world/scars.js',
  './js/world/shade.js',
  './js/world/space.js',
  './js/world/spire.js',
  './js/world/terrain.js',
  './js/world/titleview.js',
  './js/world/waters.js',
  './manifest.webmanifest',
  './music/devourer-loop.mp3',
  './music/eye.mp3',
  './music/sand.mp3',
  './music/skull-fields.mp3',
  './music/throne-march.mp3',
  './sounds/alternate-execution.mp3',
  './sounds/blade-deflect.mp3',
  './sounds/furnace.mp3',
  './sounds/gaze.mp3',
  './sounds/gladius.mp3',
  './sounds/laser-bolt.mp3',
  './sounds/laser-cannon.mp3',
  './sounds/parry.mp3',
  './sounds/perfect-reflect.mp3',
  './sounds/primary-execution.mp3',
  './sounds/pulse-rifle.mp3',
  './sounds/shield-deflect.mp3',
  './sounds/slide.mp3',
  './sounds/step.mp3',
  './sounds/warning.mp3',
  './vendor/three.module.min.js',
];
// end

const PREFIX = 'imperium-gladiator-', CACHE = PREFIX + STAMP, HOME = './index.html';

const tell = async (msg) => { for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage(msg); };

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), queue = [...FILES];
  let done = 0;
  const fetchNext = async () => {
    for (let f; (f = queue.shift());) {
      let r = await fetch(new Request(f === HOME ? './' : f, { cache: 'no-cache' }));
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      if (r.redirected) r = new Response(await r.blob(), { headers: r.headers });      // a page may not be opened with a redirected answer
      await cache.put(f, r);
      await tell({ saving: ++done / FILES.length });
    }
  };
  await Promise.all([1, 2, 3, 4, 5, 6].map(fetchNext));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => { if (e.data === 'take over') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const q = e.request, url = new URL(q.url), here = new URL('./', self.location).href;
  if (q.method !== 'GET' || !url.href.startsWith(here)) return;
  const home = q.mode === 'navigate';
  if (home && !['', 'index.html'].includes(url.pathname.slice(new URL(here).pathname.length))) return;      // another page that lives beside the game
  e.respondWith((async () => (await (await caches.open(CACHE)).match(home ? HOME : q, { ignoreSearch: true })) || fetch(q))());
});

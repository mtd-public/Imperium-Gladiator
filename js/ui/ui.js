// Interface: HUD, banners, and every menu screen. Menus are plain DOM and can
// be driven by mouse, touch, keyboard or gamepad (focus navigation).

import { Pace } from '../core/pace.js';
import { G, saveSettings, loadBest, clearBest, runName } from '../state.js';
import { VERSION, BUILD_DATE, BUILD_NAME, PIGMENTS, RUN_LENGTH } from '../config.js';
import { Input, glyph, padButton, padGlyph, nextPadButton, pressAction, flick, releaseAction } from '../core/input.js';
import { PAD_ACTIONS, padBind, padDefaults } from '../core/padmap.js';
import { applyPigment, setQuality, setPicture, setLook, gfx } from '../core/gfx.js';
import { Pixels } from '../core/pixels.js';
import { TitleView } from '../world/titleview.js';
import { paintWordmark, MARK_TALL } from './wordmark.js';
import { Audio } from '../core/audio.js';
import { Music, THEMES } from '../core/music.js';
import { FX } from '../core/fx.js';
import { clamp, roman } from '../core/util.js';
import { GRENADES, bagLabel } from '../items/weapons.js';
import { TRACKS, trackCost } from '../game/upgrades.js';
import { Profile, ARMS, STORE, storeCost, RELICS } from '../game/progress.js';
import { Keep } from '../game/keep.js';
import { turnName } from '../game/gyreposts.js';
import { WEAPONS, epicOf, modelOf } from '../items/weapons.js';
import { weaponIcon, wareIcon } from './icons.js';
import { SURGES } from '../game/drones.js';
import { EXO } from '../game/player.js';
import { TOUCH, SMALLEST, LARGEST, cleanLabel, touchLayout, touchLabel, renamed, attackSide, layButton } from '../core/touchmap.js';
import { Offline } from '../core/offline.js';
import { BRANCHES, SKILLS, Skills, skillOf } from '../game/skills.js';
import { skillIcon } from './skillicons.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const stack = [];          // open screens, top last: { name, node, onBack, focusables(), focus }
let D = null;              // cached HUD nodes
let bannerT = 0, toastT = 0, last = {}, hushed = '', hushT = 0;
let spoken = null;         // a line being spoken in the hall under the arena: { text, n (letters shown) }
const CALM = 600;
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 10;      // 1 in a small window; the display grows with a large one (css/style.css)

const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
// the name on the weapon card, and in a word what an epic one does
function nameWeapon(w) { D.weaponName.innerHTML = esc(w.name) + (w.epic ? `<em>${esc(w.epic.word)}</em>` : ''); }

export const UI = {
  actions: {},             // filled by the game: play, resume, abandon, nextRound, pickBoon, buy, title, recentre

  init() {
    D = {
      hud: $('hud'), hpFill: $('hp-fill'), hpLag: $('hp-lag'), hpText: $('hp-text'), ultBar: $('ult-bar'), ultFill: $('ult-fill'), ultText: $('ult-text'),
      stBar: $('st-bar'), stFill: $('st-fill'), dustRow: $('dust-row'), dustBar: $('dust-bar'), dustFill: $('dust-fill'), round: $('round-label'), objective: $('objective'), credits: $('credits-n'), creditsBox: $('credits'), weaponName: $('weapon-name'), weaponMeter: $('weapon-meter'), weaponCard: $('weapon-card'),
      surges: $('surges'), bagCard: $('bag-card'), bagCount: $('bag-count'), bagName: $('bag-name'), boss: $('boss'), bossName: $('boss-name'), bossFill: $('boss-fill'), bossLag: $('boss-lag'),
      prompt: $('prompt'), banner: $('banner'), bSup: $('banner-sup'), bMain: $('banner-main'), bSub: $('banner-sub'), toast: $('toast'), toastMain: $('toast-main'), toastSub: $('toast-sub'), vfx: $('vfx'), say: $('say'), sayName: $('say-name'), sayText: $('say-text'), sayMore: $('say-more'), fade: $('fade'), screens: $('screens'),
      touch: $('touch-buttons'), tbUlt: $('tb-ult'), tbPickup: $('tb-pickup'), tbGrenade: $('tb-grenade'),
    };
    D.touch.hidden = false;
    for (const b of D.touch.querySelectorAll('.tbtn')) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pressAction(b.dataset.act); b.classList.add('down'); });
      const up = (e) => { releaseAction(b.dataset.act, e.type === 'pointercancel'); b.classList.remove('down'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
      if (b.dataset.act !== 'block') continue;                   // a flick of the finger that is holding it is a sidestep
      let ax = 0, ay = 0, t = 0; b.addEventListener('pointerdown', (e) => { ax = e.clientX; ay = e.clientY; t = performance.now(); });
      b.addEventListener('pointermove', (e) => { const now = performance.now(), dx = e.clientX - ax, dy = e.clientY - ay; if (!b.classList.contains('down')) return; if (now - t > 200) { ax = e.clientX; ay = e.clientY; t = now; } else if (Math.hypot(dx, dy) > 30) { flick(dx, dy); ax = e.clientX; ay = e.clientY; t = now + 250; } });
    }
    D.prompt.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-act]');
      if (b) { e.preventDefault(); e.stopPropagation(); pressAction(b.dataset.act); }
    });
    D.say.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pressAction('pickup'); });
    $('pause-btn').addEventListener('click', () => UI.actions.pause && UI.actions.pause());
    layTouch();
  },

  // ------------------------------------------------------------------ HUD
  // hiding the HUD also clears the screen-edge mood, or a run abandoned in gas or Wrath would
  // leave its vignette over the title screen
  hideToast() { toastT = 0; D.toast.hidden = true; FX.makeWay(); },
  showHud(on) { D.hud.hidden = !on; if (!on) { D.vfx.className = ''; delete last.mood; } },

  hud(dt) {
    const p = G.player, run = G.run, rd = G.round;
    if (!p || !run) return;
    // vitae
    const hp = clamp(p.hp / p.maxHp, 0, 1);
    const back = clamp((p.hp + (p.rally || 0)) / p.maxHp, 0, 1);              // what can still be won back
    set('hp', hp.toFixed(3) + back.toFixed(3), () => { D.hpFill.style.transform = `scaleX(${hp})`; D.hpLag.style.transform = `scaleX(${back})`; });
    set('hpB', p.alive && p.rally > 1, (v) => D.hpLag.classList.toggle('back', v));
    set('hpT', Math.ceil(p.hp) + '/' + p.maxHp, (v) => { D.hpText.textContent = v; });
    // wrath
    const u = clamp(p.ult / 100, 0, 1);
    set('ult', u.toFixed(3), () => { D.ultFill.style.transform = `scaleX(${u})`; });
    const ready = !p.wrath && p.ult >= p.fuse;
    set('ultS', p.wrath ? 'a' : ready ? 'r' : '', (v) => {
      D.ultBar.classList.toggle('ready', v === 'r'); D.ultBar.classList.toggle('active', v === 'a');
      D.tbUlt.classList.toggle('ready', v === 'r'); D.tbUlt.classList.toggle('off', v === '');
    });
    set('ultT', p.wrath ? 'WRATH ' + p.ultT.toFixed(1) : ready ? (Input.device === 'touch' ? 'READY' : 'PRESS ' + glyph('ult')) : '', (v) => { D.ultText.textContent = v; });
    // stamina, notched by the cost of one roll
    const st = clamp(p.stamina / p.maxStamina, 0, 1);
    set('st', st.toFixed(3), () => { D.stFill.style.transform = `scaleX(${st})`; });
    set('stSeg', (p.rollCost / p.maxStamina * 100).toFixed(1), (v) => { D.stBar.style.setProperty('--seg', v + '%'); });
    set('stS', (p.stamina < p.rollCost && !p.wrath ? 's' : '') + (p.stamFlash > 0 ? 'd' : ''), (v) => { D.stBar.classList.toggle('spent', v.includes('s')); D.stBar.classList.toggle('deny', v.includes('d')); });
    const dk = G.deep ? G.deep.dust || 0 : 0; set('dust', dk.toFixed(3), () => { D.dustRow.hidden = dk < 0.005; D.dustFill.style.transform = `scaleX(${dk})`; D.dustBar.classList.toggle('see', dk > 0.35); D.dustBar.classList.toggle('full', dk > 0.99); });
    // round + objective
    const hall = G.hall, deep = G.deep;
    set('round', deep ? 'g' + deep.turn : rd ? rd.i + '|' + rd.def.name : hall ? hall.name : '', () => {
      D.round.innerHTML = deep ? `${esc(deep.name)}<small>${esc(deep.turn)}</small>` : hall ? esc(hall.name) : rd ? `${run.plus ? `<em>${runName(run.plus)}</em>` : ''}Round ${roman(rd.i)}<small>of ${roman(run.rounds.length)}</small>` : '';
    });
    set('obj', rd ? rd.objective || '' : hall ? hall.where : '', (v) => { D.objective.textContent = v; FX.makeWay(); });
    set('credits', Math.floor(run.credits), (v) => {
      D.credits.textContent = v;
      D.creditsBox.classList.remove('bump'); void D.creditsBox.offsetWidth; D.creditsBox.classList.add('bump');
    });
    // weapon card
    const w = p.mount ? null : p.weapon;
    const wKey = p.mount ? 'm' + p.mount.def.name + Math.ceil(p.mount.hp / p.mount.maxHp * 20) : w ? (w.epic ? w.epic.id : w.type) + (w.maxDur ? 'd' + w.dur + '/' + w.maxDur : 'a' + w.ammo + '/' + w.maxAmmo) : 'fists';
    set('weapon', wKey, () => {
      D.weaponMeter.innerHTML = '';
      if (p.mount) {
        D.weaponName.textContent = 'Riding ' + p.mount.def.name;
        const k = clamp(p.mount.hp / p.mount.maxHp, 0, 1);
        D.weaponMeter.innerHTML = `<div class="dur${k < 0.3 ? ' low' : ''}"><b style="width:${(k * 100).toFixed(0)}%"></b></div>`;
      } else if (!w) { D.weaponName.textContent = 'Fists'; D.weaponMeter.textContent = 'Unbreakable'; }
      else if (w.maxDur) {
        nameWeapon(w);
        const k = w.dur / w.maxDur;
        D.weaponMeter.innerHTML = `<div class="dur${k < 0.25 ? ' low' : ''}"><b style="width:${(k * 100).toFixed(0)}%"></b></div><span>${w.dur}</span>`;
      } else {
        nameWeapon(w);
        if (w.maxAmmo <= 32) for (let i = 0; i < w.maxAmmo; i++) D.weaponMeter.appendChild(el('i', i < w.ammo ? '' : 'off'));
        else D.weaponMeter.textContent = w.ammo + ' / ' + w.maxAmmo;
      }
      // a gun's rounds are counted in the colour they fly in
      const E = !p.mount && w && w.epic;
      D.weaponCard.dataset.shot = !p.mount && w && (w.def.proj || (E ? 'epic' : '')) || ''; D.weaponCard.classList.toggle('epic', !!E); D.weaponCard.style.setProperty('--glow', E ? css(E.acc.core) : '');
    });
    // what the drones have given them, for as long as it lasts
    const S = p.surge, on = [p.exo && ['exo', Math.ceil((p.exo.plate / p.exo.max) * 50) / 50, 'Exo-skeleton', p.exo.plate <= p.exo.max * EXO.keep], S.fury > 0 && ['fury', S.fury / 12], S.haste > 0 && ['haste', S.haste / 12], p.shell > 0 && ['aegis', p.shell / 45], p.boots && ['boots', p.boots.left / p.boots.max, null, p.boots.left <= 3]].filter(Boolean);
    set('surges', on.map((q) => q[0] + q[1].toFixed(2) + (q[3] ? '!' : '')).join(), () => { D.surges.innerHTML = on.map(([id, k, name, low]) => `<span class="surge ${id}${low ? ' low' : ''}">${name || SURGES[id].name}<i style="--k:${k.toFixed(2)}"></i></span>`).join(''); });
    // grenade bag
    const b = p.bag;
    set('bag', b ? b.type + b.count : '', () => {
      D.bagCard.hidden = !b;
      if (b) { D.bagCount.textContent = b.count; D.bagName.innerHTML = `Bag of ${GRENADES[b.type].name}${Input.device === 'touch' ? '' : ' ' + cap(glyph('grenade'))}`; D.bagCard.title = bagLabel(b); D.bagCard.dataset.type = b.type; }
      D.tbGrenade.classList.toggle('off', !b);
      D.tbGrenade.innerHTML = b ? `${esc(touchLabel('grenade'))}<b>${b.count}</b>` : esc(touchLabel('grenade')); D.tbGrenade.dataset.type = b ? b.type : '';      // always the name the prompt and How to Fight use
    });
    // boss bar
    const foe = rd && (rd.boss || rd.bar), boss = foe && foe.alive && !foe.tamed ? foe : null;
    set('boss', boss ? boss.title || boss.def.name : '', (v) => { D.boss.hidden = !v; D.bossName.textContent = v; FX.makeWay(); });
    if (boss) {
      // beaten: what the bar shows now is the time until it gets up again
      const beaten = boss.downT > 0, k = clamp(beaten ? boss.downT / boss.downMax : boss.hp / boss.maxHp, 0, 1);
      set('bossDown', beaten ? 1 : 0, (v) => { D.boss.classList.toggle('beaten', !!v); });
      set('bossHp', k.toFixed(3), () => { D.bossFill.style.transform = `scaleX(${k})`; D.bossLag.style.transform = `scaleX(${k})`; });
    }
    // context prompt
    const pr = hall ? hall.prompt : (G.state === 'play' || G.state === 'clear' || G.state === 'rest') && p.alive ? p.prompt : null;
    set('prompt', pr ? Input.device + pr.key + pr.text + (pr.also ? pr.also.key + pr.also.text : '') : '', () => {
      D.prompt.hidden = !pr;
      // with a finger on the glass each half is itself the button: a tap that missed would strike whoever stands there
      const touch = Input.device === 'touch';
      if (pr) D.prompt.innerHTML = [pr, pr.also].filter(Boolean).map((q) => (touch && q.act ? `<button type="button" tabindex="-1" data-act="${q.act}">${esc(q.text)}</button>` : `<span>${cap(q.key)}${esc(q.text)}</span>`)).join('');
      const act = pr && !pr.tip;           // a tip only tells; anything else is something the Take button does
      D.tbPickup.classList.toggle('off', !act);
      D.tbPickup.textContent = (act && !renamed('pickup') && pr.short) || touchLabel('pickup');
    });
    if (spoken && spoken.n < spoken.text.length) { const n = Math.floor(spoken.n); spoken.n = Math.min(spoken.text.length, spoken.n + dt * 62); if (Math.floor(spoken.n) !== n) D.sayText.firstChild.textContent = spoken.text.slice(0, Math.floor(spoken.n)), D.sayText.lastChild.textContent = spoken.text.slice(Math.floor(spoken.n)); D.say.classList.toggle('said', spoken.n >= spoken.text.length); }
    // screen-edge moods
    const mood = hall ? '' : p.exec ? (p.wrath ? 'wrath exec' : 'exec') : p.wrath ? 'wrath' : p.inGas ? 'gas ' + p.inGas : p.alive && p.hp < p.maxHp * 0.28 ? 'low' : p.hurtT > 0.3 ? 'hurt' : '';
    set('mood', mood, (v) => { D.vfx.className = v; });
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) { D.toast.hidden = true; FX.makeWay(); } }
    // banner timing
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) { FX.hush = false; D.banner.classList.add('out'); document.body.classList.remove('bannered'); setTimeout(() => { if (bannerT <= 0) D.banner.hidden = true; }, 520); } }
  },

  banner(sup, main, sub = '', dur = 2.4) {
    D.bSup.textContent = sup; D.bMain.textContent = main; D.bSub.textContent = sub;
    D.banner.hidden = false; D.banner.classList.remove('out'); document.body.classList.add('bannered');      // it says which round it is: the line above it need not
    D.banner.style.animation = 'none'; void D.banner.offsetWidth; D.banner.style.animation = '';
    bannerT = dur; FX.quiet(); FX.hush = true;
  },
  // Somebody in the hall speaks. The words come one after another; the box already has the size of all of them. more: there is another line after this one
  say(name, text = '', more = false) {
    spoken = name ? { text, n: 1 } : null; D.say.hidden = !name; document.body.classList.toggle('talking', !!name);
    if (!name) return;
    D.sayName.textContent = name; D.sayText.innerHTML = `<span>${esc(text.slice(0, 1))}</span><span class="unsaid">${esc(text.slice(1))}</span>`; D.say.classList.remove('said');
    D.sayMore.innerHTML = (Input.device === 'touch' ? 'Tap' : cap(glyph('pickup'))) + (more ? ' ▸' : '');
  },
  // the rest of a line at once; false if it has been said already
  sayAll() { if (!spoken || spoken.n >= spoken.text.length) return false; spoken.n = spoken.text.length - 0.01; return true; },
  fade(on) { D.fade.classList.toggle('on', on); },
  hideBanner() { bannerT = 0; FX.hush = false; D.banner.hidden = true; document.body.classList.remove('bannered'); toastT = 0; D.toast.hidden = true; },
  // a short notice under the round number
  toast(main, sub = '', epic = null) {
    D.toastMain.textContent = main; D.toast.classList.toggle('epic', !!epic); D.toast.style.setProperty('--glow', epic ? css(epic.acc.core) : ''); D.toastSub.textContent = sub; D.toast.hidden = false; FX.makeWay();
    D.toast.style.animation = 'none'; void D.toast.offsetWidth; D.toast.style.animation = '';
    toastT = epic ? 5 : 4;
  },

  // The Wrath look: lights, canvas filter, burning screen edges.
  setWrath(on) {
    setLook(on ? 'wrath' : 'normal');
    document.body.classList.toggle('wrath', on);
    if (on) { document.body.classList.add('wrath-hit'); setTimeout(() => document.body.classList.remove('wrath-hit'), 90); }
  },

  // ------------------------------------------------------------------ screens
  get open() { return stack.length > 0; },
  has(name) { return stack.some((s) => s.name === name); },
  get top() { return stack.length ? stack[stack.length - 1].name : null; },

  // o.calm: this screen opens by itself in the middle of a fight, so for a moment it takes no presses meant for that
  push(name, node, o = {}) {
    node.classList.add('screen', 'show');
    D.screens.appendChild(node);
    const s = { name, node, onBack: o.onBack || null, focus: null, deafT: o.calm ? performance.now() + CALM : 0 };
    if (o.calm) { node.classList.add('calm'); setTimeout(() => node.classList.remove('calm'), CALM); }
    stack.push(s);
    for (const f of focusables(s)) hover(s, f);
    setFocus(s, o.focus || focusables(s)[0] || null, true);
    return s;
  },
  pop(name) {
    const i = name ? stack.findIndex((s) => s.name === name) : stack.length - 1;
    if (i < 0) return;
    const [s] = stack.splice(i, 1);
    s.node.remove();
  },
  closeAll() { while (stack.length) stack.pop().node.remove(); document.body.classList.remove('arranging'); },

  // gamepad / keyboard navigation, called once per frame
  navigate() {
    const s = stack[stack.length - 1];
    if (!s) return;
    if (performance.now() < s.deafT) return;
    const list = focusables(s);
    if (!list.length) { if (Input.back && s.onBack) { Audio.play('uiBack'); s.onBack(); } return; }
    if (!s.focus || !s.focus.isConnected || s.focus.disabled) setFocus(s, list[0], true);
    const cur = s.focus;
    if (Input.navX && cur.dataset.adjust) { cur._adjust(Input.navX); Audio.play('ui'); }
    else if (Input.navX || Input.navY) {
      const next = (Input.navY && cur.matches('.rows:has([data-adjust]) > .row') && reading(cur, Input.navY)) || neighbour(list, cur, Input.navX, Input.navY);
      if (next && next !== cur) { setFocus(s, next); Audio.play('ui'); }
    }
    if (Input.confirm && cur) { cur.click(); }
    else if (Input.back && s.onBack) { Audio.play('uiBack'); s.onBack(); }
  },

  // ---- title ----
  title() {
    UI.closeAll();
    const best = loadBest();
    const n = el('div', 'title');
    n.innerHTML = `<div class="title-col">
      <h1 class="sr">Imperium Gladiator</h1>
      <div class="title-main">
      <canvas class="wordmark" aria-hidden="true"></canvas>
      <p class="boast">${best ? `${best.won ? 'Champion of the pit' + (best.round > RUN_LENGTH + 1 ? `, as far as round ${roman(best.round % RUN_LENGTH === 1 ? best.round - 1 : best.round)}` : '') : `Furthest: round ${roman(Math.min(RUN_LENGTH, best.round))}`} · ${best.kills} kills` : 'Ten rounds in the pit · one champion'}</p>
      <div class="menu">
        <button type="button" class="btn update" data-a="update" hidden><span>A new version is ready</span><small>Restart</small></button>
        <button type="button" class="btn primary" data-a="play">Enter the Pit</button>
        <button type="button" class="btn down" data-a="below">Start in the Gyre<small>A new gladiator, straight down</small></button>
        ${Keep.d ? `<button type="button" class="btn update" data-a="back"><span>Return to ${Keep.d.at === 'gyre' ? 'the Gyre' : 'the Blind'}</span><small>Your ${Keep.d.fresh ? 'gladiator' : 'champion'} is waiting</small></button>` : ''}
        <div class="title-links">
          <button type="button" class="link" data-a="store">Store<small class="tally"><span class="laurel"></span>${Profile.d.laurels}</small></button>
          <button type="button" class="link" data-a="skills">Skills${Skills.left ? `<small class="tally due" aria-label="${Skills.left} to spend">${Skills.left}</small>` : ''}</button>
          <button type="button" class="link" data-a="settings">Settings</button>
          <button type="button" class="link" data-a="controls">How to Fight</button>
        </div>
      </div>
      </div>
      <div class="version"><button type="button" class="link small" data-a="install" hidden><i class="plus"></i>${Offline.phone ? 'Add to Home Screen' : 'Install the Game'}</button><span>Version ${VERSION} · ${esc(BUILD_NAME)}</span><span data-offline></span><span data-hush>${hushed}</span></div>
    </div>`;
    wire(n, { play: () => UI.actions.play(), below: () => UI.below(), back: () => UI.actions.comeBack(), store: () => UI.store(() => UI.title()), skills: () => UI.skills({ done: () => UI.title() }), settings: () => UI.settings(), controls: () => UI.controls(), install: () => UI.install(), update: () => Offline.takeOver() });
    UI.push('title', n, { focus: n.querySelector('[data-a="play"]') });
    UI.offline();
  },
  // The lettering is painted on the picture's own pixels, lit from where the Eye is: again whenever either changes.
  wordmark() {
    const cv = document.querySelector('.title .wordmark');
    if (!cv) return;
    const main = cv.parentElement, col = main.parentElement, dpr = gfx.renderer.domElement.width / gfx.w, tall = gfx.w / gfx.h < 1.08, num = (e, ...k) => { const c = getComputedStyle(e); return k.reduce((s, q) => s + parseFloat(c[q] || 0), 0); };
    let free = gfx.h - num(col, 'paddingTop', 'paddingBottom') - 10;                     // what the other lines leave
    for (const e of [...main.children, col.lastElementChild]) if (e !== cv) free -= e.offsetHeight + num(e, 'marginTop', 'marginBottom');
    const wide = Math.max(120, Math.min(main.clientWidth, (tall ? 460 : 560) * rem(), gfx.h * (tall ? 0.36 : 0.62), free / MARK_TALL)), r = main.getBoundingClientRect();
    TitleView.words = tall ? Math.max(0.2, (free - wide * MARK_TALL) / gfx.h) : 0;
    const E = TitleView.eyeAt(), left = tall ? (gfx.w - wide) / 2 : r.left;
    const its = [wide, gfx.w, gfx.h, dpr, Pixels.on && Pixels.k, gfx.low, gfx.pigment, Math.round(cv.getBoundingClientRect().top / 20)].join();
    if (cv.dataset.its === its) return;                               // the lines beneath it change at every file while the offline copy is saved
    cv.dataset.its = its;
    paintWordmark(cv, { width: wide, cell: Pixels.on ? Pixels.k : 1, dpr, metal: gfx.low, mono: !gfx.colour.value, light: [(E.x * gfx.w - left) / wide, (E.y * gfx.h - cv.getBoundingClientRect().top) / wide] });
  },

  // the offline copy or the browser's offer has changed: every open screen that speaks of it follows
  offline() {
    for (const q of document.querySelectorAll('[data-offline]')) q.textContent = Offline.line;
    for (const s of stack) {
      const show = (a, on) => { const b = s.node.querySelector(`[data-a="${a}"]`); if (b && b.hidden === on) { b.hidden = !on; if (on) hover(s, b); } };
      if (s.name === 'title') { show('install', Offline.possible && !Offline.installed); show('update', Offline.update); UI.wordmark(); }
      if (s.name === 'install') show('go', Offline.offered);
    }
  },

  // Browsers let a page be heard only once it has been touched, and a gamepad does not touch it: say so, for as long as it is true.
  hush() {
    const t = performance.now();
    if (t < hushT) return;
    hushT = t + 800;
    const mute = Input.device === 'pad' && G.settings.master > 0, hand = navigator.userActivation;
    if (mute && Audio.asleep && (!hand || hand.hasBeenActive)) Audio.unlock();
    const line = mute && Audio.asleep ? (Offline.phone ? 'Touch the screen once for sound' : 'Click once for sound') : '';
    if (line === hushed) return;
    hushed = line;
    for (const q of document.querySelectorAll('[data-hush]')) q.textContent = line;
    if (UI.top === 'title') UI.wordmark();
  },

  // ---- onto the Home Screen ----
  install() {
    const n = el('div', 'veil'), phone = Offline.phone;
    const steps = Offline.apple ? ['Open the browser’s <b>Share</b> menu.', 'Choose <b>Add to Home Screen</b>, then <b>Add</b>.', 'Open the game from its new icon <b>once while you are online</b> and enter the password. It saves itself on this device; from then on it needs no connection.']
      : phone ? ['Open the browser’s <b>menu</b>.', 'Choose <b>Install app</b> or <b>Add to Home screen</b>.', 'Open the game from its new icon. Once it is saved on this device it needs no connection.']
        : ['Open the browser’s <b>menu</b>.', 'Choose <b>Install</b> (Chrome and Edge) or <b>File, Add to Dock</b> (Safari on a Mac).', 'Once it is saved on this device it needs no connection.'];
    n.innerHTML = `<div class="panel install">
      <img alt="" src="icons/icon-192.png" width="84" height="84">
      <h2>${phone ? 'Add to Home Screen' : 'Install the Game'}</h2>
      <p class="lede">Full screen · no connection needed</p>
      <ol class="steps">${steps.map((q) => `<li><span>${q}</span></li>`).join('')}</ol>
      <p class="saved" data-offline></p>
      <div class="menu inline"><button type="button" class="btn small" data-a="back">Back</button><button type="button" class="btn small primary" data-a="go" hidden>Install now</button></div></div>`;
    wire(n, { back: () => UI.pop('install'), go: async () => { if (await Offline.install()) UI.pop('install'); UI.offline(); } });
    UI.push('install', n, { onBack: () => UI.pop('install') });
    UI.offline();
  },

  // ---- straight down: a new gladiator, who begins in the Gyre ----
  // Asked only if there is something to lose or to choose: somebody who waits down there, or a Gyre that has been begun
  below() {
    const w = Keep.d, g = Profile.d.gyre, begun = Profile.begun, count = (k, what) => (k ? `, ${k} ${what}${k > 1 ? 's' : ''}` : '');
    if (!w && !begun) { UI.actions.below('anew'); return; }
    const n = el('div', 'veil');
    n.innerHTML = `<div class="panel below"><h2>A New Gladiator</h2>
      ${w ? `<p>Your ${w.fresh ? 'last gladiator' : 'champion'} is still waiting in the ${w.at === 'gyre' ? 'Gyre' : 'Blind'}, and there is room below for one. Whoever goes down now takes their place, and what they carry is gone for good.</p>` : ''}
      <div class="menu">
        <button type="button" class="btn stay" data-a="anew"><b>Begin anew</b><span>The First Turn, as on the first day, and gentler on a newcomer.${begun ? ' Camps, shortcuts and guardians start over. Your relics and the rack stay.' : ''}</span></button>
        ${begun ? `<button type="button" class="btn stay" data-a="on"><b>Go on</b><span>The ${turnName(g.turn)}, as it was left${count(g.lit.length, 'camp')}${count(g.slain.length, 'guardian')}${g.slain.length ? ' fallen' : ''}. ${g.turn ? 'It was never meant for a newcomer.' : 'Every shortcut stays open.'}</span></button>` : ''}
        <button type="button" class="btn small" data-a="back">Back</button></div></div>`;
    wire(n, { anew: () => UI.actions.below('anew'), on: () => UI.actions.below('on'), back: () => UI.pop('below') });
    UI.push('below', n, { onBack: () => UI.pop('below') });
  },

  // ---- the arms rack: which weapon a run begins with ----
  arms(gyre = false) {
    UI.closeAll();
    const n = el('div', 'side');
    n.innerHTML = `<div class="panel rack">
      <h2>Choose Your Weapon</h2>
      <p class="lede">${Profile.armsKnown} of ${ARMS.length} yours · claim the rest from fallen rivals</p>
      <div class="arms"></div>
      <div class="arm-note"></div>
      <div class="menu inline"><button type="button" class="btn small" data-a="back">Back</button><button type="button" class="btn small primary" data-a="start">Enter the ${gyre ? 'Gyre' : 'Pit'}</button></div></div>`;
    const grid = n.querySelector('.arms'), note = n.querySelector('.arm-note'), go = n.querySelector('[data-a="start"]');
    const pips = (k) => `<i class="pips">${[0, 1, 2, 3, 4].map((q) => `<u class="${q < k ? 'on' : ''}"></u>`).join('')}</i>`;
    const five = (v) => clamp(Math.ceil(v * 5), 1, 5);
    const tell = (a) => {
      const w = WEAPONS[a.id], own = Profile.has(a.id);
      note.innerHTML = `<b>${esc(w.name)}</b><span>${esc(own ? a.note : `Carried by the ${a.holder}. Fell one, then claim it where it lies.`)}</span>
        <div class="arm-stats"><span>Damage ${pips(five(w.dmg / 46))}</span><span>Pace ${pips(five(0.16 / w.time))}</span><span>Block ${pips(five(w.guard.holds ** 2 / w.guard.cost * 0.7))}</span><span>Lasts ${pips(a.id === 'fists' ? 5 : five(w.dur ? w.dur / 52 : w.ammo / 40))}</span></div>`;
    };
    for (const a of ARMS) {
      const w = WEAPONS[a.id], own = Profile.has(a.id), b = el('button', 'card arm' + (own ? '' : ' locked'));
      b.type = 'button';
      b.innerHTML = `${Profile.d.fresh.includes(a.id) ? '<em>New</em>' : ''}<img alt="" src="${weaponIcon(w.model)}"><b>${own ? esc(w.name) : 'Locked'}</b>`;
      b.setAttribute('aria-label', own ? w.name : `${w.name}, not yet claimed`);
      b._focus = () => tell(a);
      b.addEventListener('click', () => {
        tell(a);
        if (!UI.actions.arm(a.id)) { Audio.play('deny'); return; }
        for (const c of grid.children) c.classList.toggle('chosen', c === b);
        Audio.play(a.id === 'fists' ? 'punch' : 'pickup');
        setFocus(stack[stack.length - 1], go);
      });
      if (a.id === Profile.d.weapon && !Profile.d.epic) b.classList.add('chosen');
      grid.appendChild(b);
    }
    const epics = Profile.d.rack.map(epicOf); if (epics.length) n.querySelector('.panel').classList.add('full');
    for (const E of epics) {
      const b = epicCard(E, E.id === Profile.d.epic, () => { note.innerHTML = epicNote(E); });
      b.addEventListener('click', () => { note.innerHTML = epicNote(E); if (!UI.actions.arm(E.id)) return; for (const c of grid.children) c.classList.toggle('chosen', c === b); Audio.play('pickup'); setFocus(stack[stack.length - 1], go); });
      grid.appendChild(b);
    }
    wire(n, { start: () => UI.actions.start(), back: () => UI.actions.title() });
    const mine = () => { if (Profile.d.epic) note.innerHTML = epicNote(epicOf(Profile.d.epic)); else tell(ARMS.find((a) => a.id === Profile.d.weapon)); };
    go._focus = mine;                    // whoever has only looked at another one, and goes on, reads again what they will be carrying
    UI.push('arms', n, { onBack: () => UI.actions.title(), focus: go }); mine();
  },

  // ---- at a camp of the Gyre ----
  fireside(o) {
    const run = G.run, p = G.player, n = el('div', 'side');
    n.innerHTML = `<div class="panel hearth">
      <div class="wares-head"><h2>${esc(o.name)}</h2><div class="purse"></div></div>
      <p class="lede">Healed and mended. Whoever you have slain stands at their post again.</p>
      <div class="wares tracks"></div>
      ${o.fires.length ? `<h3>Travel to another camp</h3><div class="ways">${o.fires.map((f) => `<button type="button" class="btn small" data-to="${f.id}">${esc(f.name)}</button>`).join('')}</div>` : ''}
      <div class="menu inline"><button type="button" class="btn small" data-a="up">Up to the Blind</button><button type="button" class="btn small${skillsDue()}" data-a="skills">${skillsWord()}</button><button type="button" class="btn small primary" data-a="rise">Get up</button></div></div>`;
    const box = n.querySelector('.tracks'), purse = n.querySelector('.purse'), me = () => stack.find((q) => q.node === n);
    const draw = () => { purse.innerHTML = `<span class="credit-mark"></span><b>${Math.floor(run.credits)}</b>`; trackWares(box, run, p, (idx) => { o.bought(); draw(); const s = me(); if (!s) return; for (const f of focusables(s)) hover(s, f); setFocus(s, box.children[idx]); }); };
    draw(); for (const b of n.querySelectorAll('[data-to]')) b.addEventListener('click', () => o.go(b.dataset.to));
    const rise = () => UI.pop('fireside'); wire(n, { rise, up: () => o.up(), skills: () => UI.skills({ done: () => skillsAgain(n) }) });
    UI.push('fireside', n, { onBack: rise, focus: n.querySelector('[data-a="rise"]') });
  },
  // ---- the rack in the Blind: epic weapons from the Gyre ----
  armsRack(o) {
    const n = el('div', 'side'), have = o.list.map(epicOf).filter(Boolean);
    n.innerHTML = `<div class="panel rack${have.length > 8 ? ' full' : ''}">
      <h2>The Rack</h2>
      <p class="lede">Brought up out of the Gyre: take one, as often as you like</p>
      <div class="arms epics"></div><div class="arm-note"></div>
      <div class="menu inline">${o.aside ? `<button type="button" class="btn small" data-a="own">Take back ${o.aside.epic ? '' : 'the '}${esc(o.aside.name)}</button>` : ''}<button type="button" class="btn small primary" data-a="back">Leave it</button></div></div>`;
    const grid = n.querySelector('.arms'), note = n.querySelector('.arm-note'), done = () => UI.pop('rack');
    for (const E of have) { const b = epicCard(E, E.id === o.mine, () => { note.innerHTML = epicNote(E); }); b.addEventListener('click', () => { done(); o.take(E.id); }); grid.appendChild(b); }
    wire(n, { own: () => { done(); o.take(null); }, back: done }); UI.push('rack', n, { onBack: done, focus: grid.firstElementChild }); note.innerHTML = epicNote(have.find((E) => E.id === o.mine) || have[0]);
  },

  // ---- the store: permanent upgrades, bought with laurels ----
  store(done) {
    const n = el('div', 'veil');
    n.innerHTML = `<div class="panel store">
      <h2>The Store</h2>
      <p class="lede">Yours for good, in every run</p>
      <div class="purse"></div>
      <div class="wares"></div>
      ${relicList()}
      <p>Laurels are won for every round survived, more for a high grade, most for a champion, for each weapon claimed, and from the guardians of the Gyre. They are yours even when you fall.</p>
      <div class="menu foot"><button type="button" class="btn small primary" data-a="back">Back</button></div></div>`;
    const box = n.querySelector('.wares'), purse = n.querySelector('.purse'), back = n.querySelector('[data-a="back"]');
    const draw = (keep) => {
      const d = Profile.d;
      purse.innerHTML = `<span class="laurel"></span><b>${d.laurels}</b>${d.laurels === 1 ? 'laurel' : 'laurels'}`;
      box.innerHTML = '';
      STORE.forEach((w, idx) => {
        const lv = Profile.level(w.id), maxed = lv >= w.max, cost = storeCost(w, lv), poor = d.laurels < cost;
        const b = ware(wareIcon(w.id), w.name, w.unit + (lv && w.max > 1 ? ' · so far ' + w.now(lv) : ''), maxed ? 'Owned' : `<span class="laurel"></span>${cost}`, lv, w.max, maxed ? ' owned' : poor ? ' poor' : '');
        b.addEventListener('click', () => {
          if (!Profile.buy(w.id)) { Audio.play('deny'); return; }
          UI.actions.dress();
          Audio.play('coin'); Audio.play('bell');
          draw(idx);
        });
        box.appendChild(b);
      });
      const sc = stack.find((q) => q.node === n);
      if (sc) { for (const f of focusables(sc)) hover(sc, f); setFocus(sc, box.children[keep] || back, true); }
    };
    draw();
    const leave = () => { UI.pop('store'); if (done) done(); };
    wire(n, { back: leave });
    UI.push('store', n, { onBack: leave });
  },

  // ---- the skill tree: what they have learned by fighting, and what they might (game/skills.js) ----
  // o.forget: may everything be unlearned here? Not in the middle of a fight
  skills(o = {}) {
    const n = el('div', 'veil'), can = o.forget !== false;
    n.innerHTML = `<div class="panel skills">
      <h2>Skills</h2>
      <div class="learned"><div class="purse"></div><div class="lesson-bar" role="img"><i></i></div></div>
      <div class="branches">${BRANCHES.map((b) => `<section class="branch ${b.id}"><h3>${esc(b.name)}<small>${esc(b.motto)}</small></h3><div class="tree"><svg class="limbs" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true"></svg></div></section>`).join('')}</div>
      <div class="told"><div class="told-what"></div>
        <div class="menu inline"><button type="button" class="btn small" data-a="back">Back</button>${can ? '<button type="button" class="btn small" data-a="forget">Unlearn all</button>' : ''}<button type="button" class="btn small primary" data-a="learn">Learn</button></div></div></div>`;
    const purse = n.querySelector('.purse'), bar = n.querySelector('.lesson-bar'), told = n.querySelector('.told-what'), learn = n.querySelector('[data-a="learn"]'), forget = n.querySelector('[data-a="forget"]'), nodes = new Map();
    const pts = (k) => `${k} ${k === 1 ? 'point' : 'points'}`;
    let at = (SKILLS.find((s) => Skills.can(s)) || SKILLS[0]).id;
    const tell = (id) => {
      at = id; const s = skillOf(id), own = Skills.knows(id), open = Skills.open(s);
      told.className = 'told-what ' + s.branch;
      told.innerHTML = `${skillIcon(id)}<div><b>${esc(s.name)}</b><em>${own ? 'Learned' : !open ? `Needs ${s.needs.map((q) => esc(skillOf(q).name)).join(' or ')}` : pts(s.cost)}</em><p>${esc(s.desc)}</p></div>`;
      learn.disabled = !Skills.can(s); learn.textContent = own ? 'Learned' : open && Skills.left < s.cost ? `${pts(s.cost - Skills.left)} short` : 'Learn';
      for (const [q, b] of nodes) b.classList.toggle('told-now', q === id);
    };
    const draw = () => {
      purse.innerHTML = `<b>${Skills.left}</b>${Skills.left === 1 ? 'skill point' : 'skill points'}`;
      bar.firstElementChild.style.transform = `scaleX(${Skills.share.toFixed(3)})`; bar.setAttribute('aria-label', `${Math.round(Skills.share * 100)}% of the way to the next skill point`);
      for (const [id, b] of nodes) { const s = skillOf(id), own = Skills.knows(id); b.classList.toggle('own', own); b.classList.toggle('open', !own && Skills.open(s)); b.classList.toggle('can', Skills.can(s)); b.setAttribute('aria-label', `${s.name}, ${own ? 'learned' : pts(s.cost)}`); }
      BRANCHES.forEach((b, i) => { n.querySelectorAll('.limbs')[i].innerHTML = b.skills.flatMap((s) => s.needs.map((q) => { const a = skillOf(q).at, x0 = a[0] * 100 + 50, y0 = a[1] * 100 + 32, x1 = s.at[0] * 100 + 50, y1 = s.at[1] * 100 + 32; return `<path class="${Skills.knows(q) ? (Skills.knows(s.id) ? 'own' : 'open') : ''}" d="M${x0} ${y0}${a[1] ? `V${y1}H${x1}` : `H${x1}V${y1}`}"/>`; })).join(''); });
      if (forget) forget.disabled = !Skills.spent;
      tell(at);
    };
    const take = (id) => {
      if (!Skills.learn(id)) { Audio.play('deny'); return; }
      Audio.play('bell'); Audio.play('uiOk'); const b = nodes.get(id); b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); draw();
    };
    BRANCHES.forEach((b, i) => { const tree = n.querySelectorAll('.tree')[i]; for (const s of b.skills) {
      const c = el('button', 'btn node', `<span class="sign">${skillIcon(s.id)}</span><span class="n-name">${esc(s.name)}</span><span class="n-cost">${'<i></i>'.repeat(s.cost)}</span>`); c.type = 'button'; c.style.gridArea = `${s.at[1] + 1} / ${s.at[0] + 1}`;
      c._focus = () => tell(s.id);
      // a finger reads first, and learns with the button below or with a second tap; the others have read by the time they press
      c.addEventListener('click', () => { if (Input.device === 'touch' && at !== s.id) { Audio.play('ui'); tell(s.id); return; } if (!Skills.knows(s.id)) take(s.id); else Audio.play('ui'); });
      nodes.set(s.id, c); tree.appendChild(c);
    } });
    draw();
    const leave = () => { UI.pop('skills'); if (o.done) o.done(); };
    wire(n, { back: leave, learn: () => take(at), forget: () => UI.confirm('Unlearn everything?', 'You get every skill point back, and may spend them again as you like.', 'Unlearn all', () => { Skills.forget(); draw(); }, 'Keep them') });
    UI.push('skills', n, { onBack: leave, focus: nodes.get(at) });
  },

  // ---- pause (docked, so the pit stays visible for the free camera) ----
  pause() {
    const n = el('div', 'dock'), under = !!(G.hall || G.deep);
    const hint = Input.device === 'pad' ? `Right stick pans · ${padButton(6)} / ${padButton(7)} zoom · ${padButton(11)} recentres`
      : Input.device === 'touch' ? 'Drag to pan · pinch to zoom' : 'Drag or WASD to pan · wheel or + / − to zoom';
    n.innerHTML = `<div class="panel pause-panel">
      <h2>Paused — ${G.deep ? esc(G.deep.name) : G.hall ? esc(G.hall.name) : `Round ${roman(G.round ? G.round.i : 1)}`}</h2>
      <p>${hint}</p><p data-hush>${hushed}</p>
      <div class="menu inline">
        <button type="button" class="btn small primary" data-a="resume">Resume</button>
        <button type="button" class="btn small" data-a="recentre">Recentre</button>
        <button type="button" class="btn small${skillsDue()}" data-a="skills">${skillsWord()}</button>
        <button type="button" class="btn small" data-a="settings">Settings</button>
        ${G.deep ? '<button type="button" class="btn small" data-a="up">Up to the Blind</button>' : ''}
        <button type="button" class="btn small" data-a="abandon">${under ? 'Leave for now' : 'Abandon'}</button>
      </div>
    </div>`;
    wire(n, {
      resume: () => UI.actions.resume(), recentre: () => UI.actions.recentre(), settings: () => UI.settings(), skills: () => UI.skills({ forget: false, done: () => skillsAgain(n) }),
      up: () => (UI.actions.beset() ? (Audio.play('deny'), UI.actions.resume(), UI.toast('Not now', 'They are upon you')) : UI.actions.toBlind()),
      abandon: () => (under ? UI.confirm('Leave for now?', `Your ${G.run.fresh ? 'gladiator' : 'champion'} waits ${G.deep ? 'at the last camp' : 'in the Blind'}, with everything they carry, until you return.`, 'Leave', () => UI.actions.leave(), 'Stay here')
        : G.state === 'rest' ? UI.confirm('End this run?', 'Your victory stands, and your laurels are yours to keep.', 'End it', () => UI.actions.abandon(), 'Stay here') : UI.confirm('Abandon this run?', 'The pit keeps what you leave behind.', 'Abandon', () => UI.actions.abandon(), 'Keep fighting')),
    });
    UI.push('pause', n, { onBack: () => UI.actions.resume() });
  },

  confirm(title, text, yes, fn, no) {
    const n = el('div', 'veil');
    n.innerHTML = `<div class="panel"><h2>${esc(title)}</h2><p>${esc(text)}</p>
      <div class="menu inline"><button type="button" class="btn" data-a="no">${esc(no)}</button><button type="button" class="btn primary" data-a="yes">${esc(yes)}</button></div></div>`;
    wire(n, { no: () => UI.pop('confirm'), yes: () => { UI.pop('confirm'); fn(); } });
    UI.push('confirm', n, { onBack: () => UI.pop('confirm') });
  },

  // ---- settings ----
  settings() {
    const S = G.settings;
    const n = el('div', 'veil');
    const rows = [
      { k: 'master', label: 'Master volume', type: 'range', min: 0, max: 1, step: 0.1 },
      { k: 'sfx', label: 'Effects volume', type: 'range', min: 0, max: 1, step: 0.1 },
      { k: 'music', label: 'Music volume', type: 'range', min: 0, max: 1, step: 0.1 },
      { k: 'theme', label: 'Theme', type: 'pick', opts: [...Object.keys(THEMES), 'off'], names: { off: 'None', ...Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, t.name])) } },
      { k: 'shake', label: 'Screen shake', type: 'range', min: 0, max: 1.5, step: 0.25 },
      { k: 'colour', label: 'Colour', type: 'pick', opts: ['full', ...Object.keys(PIGMENTS)], names: { full: 'Full colour', ...Object.fromEntries(Object.entries(PIGMENTS).map(([k, p]) => [k, p.name])) } },
      { k: 'picture', label: 'Picture', type: 'pick', opts: ['smooth', 'retro', 'pixel', 'big pixel'], names: { smooth: 'Cel shaded', retro: 'Retro 64', pixel: 'Pixel art', 'big pixel': 'Big pixels' } },
      { k: 'shoulder', label: 'Camera', type: 'pick', opts: [false, true], names: { false: 'From above', true: 'Over the shoulder' }, when: () => S.picture === 'retro' },
      { k: 'camFar', label: 'Camera distance', type: 'pick', opts: ['close', 'middle', 'far'], names: { close: 'Close', middle: 'Middle', far: 'Far' }, when: () => S.picture === 'retro' && S.shoulder },
      { k: 'camSpeed', label: 'Camera speed', type: 'range', min: 0.4, max: 2, step: 0.2, from: 0, when: () => S.picture === 'retro' && S.shoulder },
      { k: 'camFlip', label: 'Camera up and down', type: 'pick', opts: [false, true], names: { false: 'As pushed', true: 'Turned round' }, when: () => S.picture === 'retro' && S.shoulder },
      { k: 'bright', label: 'Brightness', type: 'range', min: 0.8, max: 1.6, step: 0.1, from: 0 },      // from: where its line begins, if not at the least it can be
      { k: 'quality', label: 'Detail', type: 'pick', opts: ['low', 'medium', 'high'] },
      { k: 'vibration', label: 'Vibration', type: 'bool' },
      { k: 'aimAssist', label: 'Aim assist', type: 'bool' },
      { k: 'damageNumbers', label: 'Damage numbers', type: 'bool' },
      { k: 'foeBars', label: 'Health of foes', type: 'bool' },
    ];
    n.innerHTML = `<div class="panel wide settings"><h2>Settings</h2><div class="rows two"></div>
      <dl class="kv"><dt>Version</dt><dd>${VERSION}</dd><dt>Release</dt><dd>${esc(BUILD_NAME)}</dd><dt>Built</dt><dd>${BUILD_DATE}</dd><dt>Controller</dt><dd id="set-pad"></dd>${Offline.possible ? '<dt>Offline</dt><dd data-offline></dd>' : ''}</dl>
      <div class="menu foot"><button type="button" class="btn small primary" data-a="back">Done</button></div></div>`;
    const box = n.querySelector('.rows'), sometimes = [], fit = () => { for (const f of sometimes) f(); };          // a few only mean something beside others
    for (const r of rows) {
      const row = el('div', 'row ' + r.type), from = r.from ?? r.min;
      row.dataset.adjust = '1';
      row.tabIndex = -1;
      const draw = () => {
        const v = S[r.k];
        let val;
        if (r.type === 'range') val = `<span class="arrow" data-d="-1">‹</span><span class="track-line"><b style="width:${((v - from) / (r.max - from) * 100).toFixed(0)}%"></b></span><span class="arrow" data-d="1">›</span><span class="num">${Math.round(v * 100)}%</span>`;
        else if (r.type === 'pick') val = `<span class="arrow" data-d="-1">‹</span><span>${esc(r.names ? r.names[v] ?? v : v)}</span><span class="arrow" data-d="1">›</span>`;
        else val = `<span>${v ? 'On' : 'Off'}</span>`;
        row.innerHTML = `<span>${r.label}</span><span class="val">${val}</span>`;
      };
      row._adjust = (d) => {
        if (r.type === 'range') S[r.k] = clamp(Math.round((S[r.k] + d * r.step) / r.step) * r.step, r.min, r.max);
        else if (r.type === 'pick') S[r.k] = r.opts[(r.opts.indexOf(S[r.k]) + d + r.opts.length) % r.opts.length];
        else S[r.k] = !S[r.k];
        applySetting(r.k);
        saveSettings();
        draw(); fit();
      };
      if (r.when) { sometimes.push(() => { row.hidden = !r.when(); }); }
      row.addEventListener('click', (e) => {
        const a = e.target.closest('.arrow');
        if (!a && r.type === 'range') return;                      // its line is dragged, or pressed where it should be
        row._adjust(a ? Number(a.dataset.d) : 1);
        Audio.play('ui');
      });
      if (r.type === 'range') {
        let held = null, before = 0;
        const to = (e) => {
          const q = row.querySelector('.track-line').getBoundingClientRect(), k = clamp((e.clientX - q.left) / q.width, 0, 1), was = S[r.k];
          row._adjust((from + k * (r.max - from) - was) / r.step);
          if (S[r.k] !== was) Audio.play('ui');
        };
        row.addEventListener('pointerdown', (e) => {
          const q = row.querySelector('.track-line').getBoundingClientRect();
          if (e.target.closest('.arrow') || e.clientX < q.left - 14 || e.clientX > q.right + 14) return;
          held = e.pointerId; before = S[r.k]; row.setPointerCapture(held); to(e);
        });
        row.addEventListener('pointermove', (e) => { if (e.pointerId === held) to(e); });
        row.addEventListener('pointerup', (e) => { if (e.pointerId === held) held = null; });
        row.addEventListener('pointercancel', (e) => { if (e.pointerId === held) { held = null; row._adjust((before - S[r.k]) / r.step); } });      // the finger meant to scroll the page
      }
      draw();
      box.appendChild(row);
    }
    for (const [a, label, word] of [['glass', 'On-screen buttons', 'Change'], ['pads', 'Gamepad buttons', 'Change'], ['controls', 'Controls', 'Show'], ...(G.run ? [] : [['erase', 'All progress', 'Erase']])]) {      // and what leads elsewhere
      const row = el('div', 'row', `<span>${label}</span><span class="val"><span>${word}</span><span class="arrow">›</span></span>`);
      row.tabIndex = -1; row.dataset.a = a;
      box.appendChild(row);
    }
    fit();
    n.querySelector('#set-pad').textContent = Input.padConnected ? padTitle() : 'None detected';
    wire(n, {
      back: () => UI.pop('settings'), controls: () => UI.controls(), pads: () => UI.padButtons(), glass: () => UI.arrange(),
      erase: () => UI.confirm('Erase all progress?', 'Laurels, store upgrades and claimed weapons will be gone for good.', 'Erase', () => { Profile.erase(); clearBest(); UI.actions.dress(); UI.title(); }, 'Keep it'),
    });
    UI.push('settings', n, { onBack: () => UI.pop('settings') });
    UI.offline();
  },

  // ---- which gamepad button does what ----
  padButtons() {
    const S = G.settings, n = el('div', 'veil'), PICK = 'Pick an action, then press the button you want for it.';
    n.innerHTML = `<div class="panel wide pads"><h2>Gamepad Buttons</h2>
      <p class="lede" id="pads-name"></p>
      <div class="rows two"></div>
      <p id="pads-note" role="status">${PICK}</p>
      <div class="menu inline foot"><button type="button" class="btn small" data-a="usual">Defaults</button><button type="button" class="btn small primary" data-a="back">Done</button></div></div>`;
    const box = n.querySelector('.rows'), note = n.querySelector('#pads-note'), name = n.querySelector('#pads-name'), rows = {};
    name.dataset.pad = Input.padConnected + Input.padName;
    const draw = (lit = []) => {
      name.textContent = Input.padConnected ? padTitle() : 'No gamepad yet: press any button on it';
      for (const a of PAD_ACTIONS) {
        rows[a.id].innerHTML = `<span>${esc(a.name)}</span><span class="val">${cap(padGlyph(a.id))}</span>`;
        rows[a.id].classList.toggle('lit', lit.includes(a.id));
      }
      rows.move.innerHTML = `<span>Move with</span><span class="val"><span class="arrow">‹</span><span>${S.padStick === 'right' ? 'Right stick' : 'Left stick'}</span><span class="arrow">›</span></span>`;
    };
    const kept = (lit, text) => { note.textContent = text; draw(lit); saveSettings(); resetHudCache(); };
    for (const a of [...PAD_ACTIONS, { id: 'move' }]) {
      const row = rows[a.id] = el('div', 'row');
      row.tabIndex = -1; box.appendChild(row);
      if (a.id === 'move') {
        row.dataset.adjust = '1';
        row._adjust = () => { S.padStick = S.padStick === 'right' ? 'left' : 'right'; kept(['move'], `You move with the ${S.padStick} stick${S.padStick === 'left' ? '' : ', or the D-pad'}.`); };
        row.addEventListener('click', () => { row._adjust(); Audio.play('ui'); });
      } else row.addEventListener('click', () => UI.padListen(a, (i) => {
        const other = padBind(S.pad, a.id, i);
        kept([a.id, other && other.id], other ? `${a.name} is on ${padButton(i)} now, and ${other.name.toLowerCase()} on ${padGlyph(other.id)}.` : `${a.name} is on ${padButton(i)} now.`);
      }));
    }
    const watch = setInterval(() => { if (!n.isConnected) clearInterval(watch); else if (name.dataset.pad !== Input.padConnected + Input.padName) { name.dataset.pad = Input.padConnected + Input.padName; note.textContent = PICK; draw(); } }, 400);       // plugged in, or swapped for another
    draw();
    wire(n, { back: () => UI.pop('pads'), usual: () => { S.pad = padDefaults(); S.padStick = 'left'; kept([], 'Every button is back where it was.'); } });
    UI.push('pads', n, { onBack: () => UI.pop('pads') });
  },
  // The buttons on the glass, as they lie in a fight: drag one to move it, drag its corner (or pinch) to size it, give it another name.
  arrange() {
    const T = () => G.settings.touch, n = el('div', 'veil arrange'), HOW = 'Drag a button to move it. Drag its gold handle, or pinch, to resize it.';
    n.innerHTML = `<div class="ghost">Move</div><div class="mark"><i class="grip"></i></div>
      <div class="panel"><h2>On-screen Buttons</h2><p id="arr-note" role="status">${HOW}</p>
      <div class="rows"><div class="row" data-k="which" data-adjust="1"></div>
        <label class="row" data-k="name"><span>Label</span><span class="val"><input id="arr-name" maxlength="16" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></span></label>
        <div class="row" data-k="side" data-adjust="1"></div><div class="row" data-k="size" data-adjust="1"></div></div>
      <div class="menu inline foot"><button type="button" class="btn small" data-a="usual">Defaults</button><button type="button" class="btn small primary" data-a="back">Done</button></div></div>
      <div class="probe" style="position:fixed;visibility:hidden;pointer-events:none;padding:var(--sat) var(--sar) var(--sab) var(--sal)"></div>`;
    const q = (s) => n.querySelector(s), note = q('#arr-note'), name = q('#arr-name'), ghost = q('.ghost'), mark = q('.mark'), row = Object.fromEntries([...n.querySelectorAll('.row')].map((r) => [r.dataset.k, r]));
    const node = (id) => (id === 'stick' ? ghost : id === 'pause' ? $('pause-btn') : $('tb-' + id)), def = (id) => TOUCH.find((b) => b.id === id);
    let at = 'jump';
    const arrows = (v) => `<span class="arrow" data-d="-1">‹</span><span>${v}</span><span class="arrow" data-d="1">›</span>`;
    const draw = () => {
      layTouch();
      const S = T().stick, b = def(at), size = Math.round(T()[at].s * 100);
      ghost.classList.toggle('right', S.side === 'right');
      ghost.style.width = ghost.style.height = 116 * S.s + 'px';
      const r = node(at).getBoundingClientRect(), k = rem() * 10, W = innerWidth, H = innerHeight;
      Object.assign(mark.style, { left: r.left - 0.4 * k + 'px', top: r.top - 0.4 * k + 'px', width: r.width + 0.8 * k + 'px', height: r.height + 0.8 * k + 'px' });
      n.classList.toggle('over', r.left + r.width / 2 < W * 0.5); n.classList.toggle('low', r.top + r.height / 2 < H * 0.5);
      row.which.innerHTML = `<span>Button</span><span class="val">${arrows(esc(b.name))}</span>`;
      row.size.innerHTML = `<span>Size</span><span class="val">${arrows(size + '%')}</span>`;
      row.side.innerHTML = `<span>Side</span><span class="val">${arrows(S.side === 'right' ? 'Right' : 'Left')}</span>`;
      row.side.hidden = at !== 'stick'; row.name.hidden = at === 'stick';
      if (document.activeElement !== name) name.value = T()[at].label;
      name.placeholder = b.name;
    };
    const tell = () => {      // two that lie on one another are worth a word
      const c = (id) => { const r = node(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
      const me = c(at), hit = TOUCH.find((b) => b.id !== at && (() => { const o = c(b.id); return Math.hypot(o.x - me.x, o.y - me.y) < (o.r + me.r) * 0.86; })());
      note.textContent = hit ? `${def(at).name} and ${hit.name.toLowerCase()} overlap. Move one of them, or make it smaller.` : HOW;
    };
    const keep = () => { saveSettings(); resetHudCache(); draw(); tell(); };
    const sized = (s) => { T()[at].s = clamp(s, SMALLEST, LARGEST); };
    const place = (cx, cy) => {      // a middle on the screen, kept as how far it lies from the nearer edges
      const p = getComputedStyle(q('.probe')), k = rem() * 10, W = innerWidth, H = innerHeight, r = (def(at).d * T()[at].s * k) / 2, [t, ri, bo, l] = ['Top', 'Right', 'Bottom', 'Left'].map((e) => parseFloat(p['padding' + e]));
      const x = clamp(cx, l + r, W - ri - r), y = clamp(cy, t + r, H - bo - r), right = x > W / 2, low = y > H / 2;
      T()[at].at = { h: right ? 'r' : 'l', v: low ? 'b' : 't', x: +((right ? W - ri - x : x - l) / k).toFixed(2), y: +((low ? H - bo - y : y - t) / k).toFixed(2) };
    };
    const toSide = (side) => {      // the buttons cross over with the stick, to stay under the other thumb
      if (T().stick.side === side) return;
      T().stick.side = side;
      for (const b of TOUCH) if (b.x) { const P = T()[b.id].at || { h: 'r', v: 'b', x: b.x, y: b.y }; T()[b.id].at = { ...P, h: P.h === 'r' ? 'l' : 'r' }; }
    };
    row.which._adjust = (d) => { name.blur(); at = TOUCH[(TOUCH.findIndex((b) => b.id === at) + d + TOUCH.length) % TOUCH.length].id; draw(); tell(); };
    row.size._adjust = (d) => { sized(Math.round((T()[at].s + d * 0.1) * 10) / 10); keep(); };
    row.side._adjust = () => { toSide(T().stick.side === 'right' ? 'left' : 'right'); keep(); };
    for (const k of ['which', 'size', 'side']) row[k].addEventListener('click', (e) => { const a = e.target.closest('.arrow'); row[k]._adjust(a ? Number(a.dataset.d) : 1); Audio.play('ui'); });
    row.name.addEventListener('click', (e) => { if (e.target !== name) { e.preventDefault(); name.focus(); name.select(); } });
    name.addEventListener('input', () => { const c = cleanLabel(name.value); if (c !== name.value) name.value = c; T()[at].label = c.trimEnd(); saveSettings(); resetHudCache(); draw(); });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); name.blur(); } });
    name.addEventListener('blur', () => { window.scrollTo(0, 0); draw(); });
    // fingers on the glass (or the mouse)
    const down = new Map(); let grab = null, spread = 0;
    n.addEventListener('touchstart', (e) => { if (!e.target.closest('.panel')) e.preventDefault(); }, { passive: false });      // or the browser takes a quick drag for a flick, and swallows the next tap
    n.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.panel')) return;
      e.preventDefault(); name.blur(); n.setPointerCapture(e.pointerId);
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const mid = (id) => { const r = node(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
      if (down.size === 2) { const [a, b] = [...down.values()]; spread = Math.hypot(a.x - b.x, a.y - b.y) / T()[at].s; grab = { pinch: true, mid: mid(at) }; return; }
      if (down.size > 2) return;
      // nearer to the handle than to the middle: on a small button the two almost touch
      const g = q('.grip').getBoundingClientRect(), far = Math.hypot(e.clientX - g.left - g.width / 2, e.clientY - g.top - g.height / 2), own = mid(at);
      if (far < Math.max(22, g.width) && far < Math.hypot(e.clientX - own.x, e.clientY - own.y) * 0.9) { grab = { size: true, id: e.pointerId, mid: mid(at) }; return; }
      const near = TOUCH.map((b) => { const m = mid(b.id); return { id: b.id, ...m, d: Math.hypot(e.clientX - m.x, e.clientY - m.y) - m.r }; }).filter((m) => m.d < 14).sort((a, b) => a.d - b.d)[0];
      if (!near) return;
      at = near.id; grab = { id: e.pointerId, dx: near.x - e.clientX, dy: near.y - e.clientY, x: e.clientX, y: e.clientY, moved: false };
      Audio.play('ui'); draw(); tell();
    });
    n.addEventListener('pointermove', (e) => {
      const f = down.get(e.pointerId);
      if (!f || !grab) return;
      f.x = e.clientX; f.y = e.clientY;
      const inPlace = (s, m) => { sized(s); if (at !== 'stick' && (T()[at].at || def(at).x)) place(m.x, m.y); };
      if (grab.pinch) { if (down.size >= 2) { const [a, b] = [...down.values()]; inPlace(Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, spread), grab.mid); } }
      else if (e.pointerId !== grab.id) return;
      else if (grab.size) inPlace((2 * Math.hypot(e.clientX - grab.mid.x, e.clientY - grab.mid.y)) / (at === 'stick' ? 116 : def(at).d * rem() * 10), grab.mid);
      else {
        if (!grab.moved && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 5) return;
        grab.moved = true;
        if (at === 'stick') toSide(e.clientX > innerWidth / 2 ? 'right' : 'left'); else place(e.clientX + grab.dx, e.clientY + grab.dy);
      }
      n.classList.add('moving'); draw();
    });
    const up = (e) => { if (!down.delete(e.pointerId)) return; if (grab) { grab = null; n.classList.remove('moving'); keep(); } };
    n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
    const again = () => { if (n.isConnected) draw(); else removeEventListener('resize', again); };
    addEventListener('resize', again);
    const hud = $('hud'), was = hud.hidden;
    const done = () => { name.blur(); document.body.classList.remove('arranging'); hud.hidden = was; removeEventListener('resize', again); resetHudCache(); UI.pop('arrange'); };
    wire(n, { back: done, usual: () => { G.settings.touch = touchLayout(null); keep(); note.textContent = 'Every button is back where it was.'; } });
    hud.hidden = false; document.body.classList.add('arranging');
    UI.push('arrange', n, { onBack: done });
    draw();
  },

  // wait for a button to be pressed for an action; fn(index)
  padListen(a, fn) {
    const n = el('div', 'veil');
    n.innerHTML = `<div class="panel listen"><p class="lede">Press the button for</p><h2>${esc(a.name)}</h2>
      <p>It is on ${cap(padGlyph(a.id))} now.</p>
      <p id="listen-left"></p>
      <div class="menu"><button type="button" class="btn small" data-a="keep">Keep it</button></div></div>`;
    let left = 8;
    const line = n.querySelector('#listen-left');
    const close = () => { clearInterval(tick); stop(); UI.pop('listen'); };
    const say = () => { line.textContent = Input.padConnected ? `Press nothing and it stays there. ${left}` : 'No gamepad found: press any button on it to wake it.'; };
    const stop = nextPadButton((i) => { close(); Audio.play('uiOk'); fn(i); });
    const tick = setInterval(() => { if (Input.padConnected) left--; if (left <= 0 || !n.isConnected) close(); else say(); }, 1000);
    say();
    wire(n, { keep: close });
    UI.push('listen', n, { onBack: close });
  },

  controls() {
    const n = el('div', 'veil'), P = (id) => cap(padGlyph(id)), K = cap, hit = P('attack'), L = (id) => esc(touchLabel(id));
    const DEVICES = [['kbm', 'Keyboard'], ['pad', 'Gamepad'], ['touch', 'Touch']];
    const rows = [        // what to do, and how on each device
      ['Move', `${K('W')} ${K('A')} ${K('S')} ${K('D')}`, G.settings.padStick === 'right' ? 'Right stick or D-pad' : 'Left stick or D-pad', `${attackSide() === 'right' ? 'Left' : 'Right'} thumb`],
      ['Attack', `${K('J')} or mouse`, `${hit} or ${P('attack2')}`, `Tap the ${attackSide()} side`],
      ['Block', `Hold ${K('L')} or right button`, `Hold ${P('block')}`, `Hold the ${L('block')} button`],
      ['Parry', `Block, or ${K('J')}, as it lands`, `Block, or ${hit}, as it lands`, `${L('block')}, or tap, as it lands`],
      ['Answer a caught blow', `${K('J')} right after it`, `${hit} right after it`, 'Tap right after it'],
      ['Kick', `${K('J')} while you block`, `${hit} while you block`, 'Tap while you block'],
      ['Sidestep', `${K('Shift')} while you block`, `${P('roll')} while you block`, `Flick off the ${L('block')} button, or swipe`],
      ['Dodge roll', `${K('Shift')} or ${K('K')}`, P('roll'), `Swipe the ${attackSide()} side`],
      ['Jump', K('Space'), P('jump'), `${L('jump')} button`],
      ['Strike from above', `${K('Space')}, then ${K('J')}`, `${P('jump')}, then ${hit}`, `${L('jump')}, then tap`],
      ['Slide and strike', `${K('Shift')}, then ${K('J')}`, `${P('roll')}, then ${hit}`, 'Swipe, then tap'],
      ['Aim a throw', `Hold ${K('J')}, let go`, `Hold ${hit}, let go`, `Hold the ${attackSide()} side, let go`],
      ['Take, claim, mount', K('E'), P('pickup'), `${L('pickup')} button`],
      ['Throw a grenade', `${K('G')}, hold to aim`, `${P('grenade')}, hold to aim`, `${L('grenade')} button, hold to aim`],
      ['Send a bolt back', `As a parry, with a blade`, `As a parry, with a blade`, 'As a parry, with a blade'],
      ['Execute the beaten', `${K('J')} beside them`, `${hit} beside them`, 'Tap beside them'],
      ['Unleash your Wrath', K('R'), P('ult'), `${L('ult')} button`],
      ['Pause and look around', K('Esc'), P('pause'), 'Pause button'],
    ];
    if (G.settings.picture === 'retro') {          // the camera behind the gladiator is there in this picture only
      const other = G.settings.padStick === 'right' ? 'Left stick' : 'Right stick';
      if (G.settings.shoulder) rows.push(['Turn the camera', 'Mouse', other, `Draw slowly over the ${attackSide()} side`], ['Lock on, and let go', `${K('C')} or middle button`, `Press the ${other.toLowerCase()}`, 'It turns to the fight by itself']);
      rows.push(['Over the shoulder, or above', K('T'), 'Settings, Camera', 'Settings, Camera']);
    }
    const tips = [
      ['Keep a rhythm.', 'Blows struck in time make a chain, and the last is the heaviest. Each costs stamina; without it you are slow and weak.'],
      ['Strike in time.', 'Press again just as a swing ends, neither before nor after, and the next one is harder and shakes them more. Hammering does no harm, and no wonders.'],
      ['Block.', 'Hold it, and what comes from the front costs stamina instead of health. It hardly comes back while you do, and without any your guard breaks. The arc at your feet shows how much is left.'],
      ['Then answer.', 'Attack right after a blow you have caught, and the heaviest one of your weapon follows at once.'],
      ['Read the light.', 'It runs along a weapon just before it lands. White: strike or raise your block at that moment and you parry the blow, which leaves them open. Red: it cannot be parried, and half of it goes through a block, so get out of the way.'],
      ['Kick.', 'Attack while you block. It does little harm, but it stops a blow, opens a shield and throws them back. They kick too, if you stand behind your block for long.'],
      ['Sidestep.', 'Dodge while you block: half the stamina of a roll, and you still face them. Good for red blows from above.'],
      ['Skills.', 'Fighting well earns skill points, and you keep them when you fall. Spend them on the title screen, in the armory, at a camp or in the pause.'],
      ['Break their footing.', 'The thin line under a foe’s health is how firmly they stand. Empty it and they stagger, open to anything. Heavy blows, parries and walls do it fastest; whoever is winding up a heavy blow gives least.'],
      ['Roll through blows.', 'Nothing touches you in a roll, and it breaks off your own swing. Dodge a blow and your next is a counter; dodge at the very last moment and it is free, and far harder.'],
      ['Win it back.', 'The pale part of your health is what a blow has just cost you. Draw blood at once and some of it returns. Wait, and it is gone.'],
      ['Second chances.', 'Fall in the pit, and twice in a run the crowd will have you fight the same round again, whole, against foes a little weaker.'],
      ['Above and below.', 'Attack in a jump to fall on the nearest foe, or in a roll to slide past and cut them down. Guns and spears work both ways too. No shield stops either.'],
      ['Weapons wear out.', 'Blades break; guns run dry and are thrown. A thrown spear or dagger sticks in whoever it hits: walk over it to have it back.'],
      ['Epic weapons', 'glow. The best rivals carry them, and each has a power of its own.'],
      ['Poison Gauntlets', 'are worn on both hands and strike as fists do. No poison gas harms whoever wears them.'],
      ['Send bolts back.', 'With a dagger or sword, swing just as a magenta bolt reaches you: it flies back harder. One blow, well timed. An axe is too heavy to turn anything.'],
      ['Execute.', 'The beaten fall to one knee, or reel, with a hooked blade over them. Strike beside them: it mends you, feeds your Wrath and pays more. Left alone, they get up again.'],
      ['Or ride.', 'Climb onto the reeling beast and set it on the rest.'],
      ['Watch the sky.', 'Pale drones help: stand in the ring under one to be refuelled, and take what the others drop. Red ones bring another foe. Shoot them down first.'],
      ['Spiked boots', 'turn every landing into a blow. Jump on them: the harder you fall, the more it hurts, and not even a shark under the sand is safe. Fourteen stomps and the spikes are blunt; the armory whets them.'],
      ['The exo-skeleton', 'takes every blow for you until it is torn off. End a round with a quarter of its plating left and you wear it into the next.'],
      ['Wrath.', 'When the gauge is full, unleash it.'],
      ['Credits', 'are paid for every foe and every round, more for clean, fast, stylish fighting.'],
      ['Claim weapons.', 'Fell a rival whose weapon you have never held and it stands in the light. Claim it, and later runs can begin with it.'],
      ['Win ten rounds', 'and you may leave as champion, stay for Run+, or rest: walk out under the arena, to those who won before you.'],
      ['The Gyre', 'lies under that hall. Ride the lift down, and back up, whenever you like: your champion waits, even if you close the game.'],
      ['Start in the Gyre', 'from the title screen, and a new gladiator goes straight down, with nothing to their name. Up in the hall, the door to the pit is open to them as well.'],
      ['Camps', 'heal you, mend your weapon and sell upgrades, but everyone you have slain stands up again. Fall, and you wake at the last one; your unspent credits lie where you fell, until you fall again.'],
      ['The Pens', 'lie beside the way down: the Beast Master and all they have broken. The Gatebreaker is blind. Stand still and it loses you; run, and make sure there is a post behind you.'],
      ['The Blight', 'lies off the Foundry: a swamp of poison, crossed on caps. They are slick. A hard blow sends whoever takes it sliding, you or them, and foes who go over the edge are gone. The dark caps sink.'],
      ['The Dust Works', 'lie under the Root: a labyrinth full of Worm Dust. Breathe it and you see what is not there, and pass through walls that are not there either. Clean air comes up through the grates in the floor.'],
      ['Seven pyres', 'stand on the title screen, one for each guardian of the Gyre. Beat a guardian and theirs burns for good. When all seven burn, the lift at the end of the Dust Works goes to the top.'],
      ['Chain lifts', 'stand beyond every region you have fought through. Loose the chain, and it runs from there to the Wheelhouse beside the first camp, and back, without waking the slain.'],
      ['Caskets and guardians', 'hold epic weapons, which hang on the rack in the hall from then on, and relics that make every run stronger.'],
      ['Laurels', 'outlive you. Spend them in the store on the title screen.'],
    ];
    n.innerHTML = `<div class="panel wide primer"><h2>How to Fight</h2>
      <div class="tabs" role="tablist">${DEVICES.map(([id, name]) => `<button type="button" class="btn small" role="tab" data-d="${id}">${name}</button>`).join('')}</div>
      <div class="controls"></div>
      <div class="tips">${tips.map(([a, b]) => `<p><b>${esc(a)}</b> ${esc(b)}</p>`).join('')}</div>
      <div class="menu foot"><button type="button" class="btn small primary" data-a="back">Back</button></div></div>`;
    const list = n.querySelector('.controls'), tabs = [...n.querySelectorAll('[data-d]')];
    const show = (id) => {
      const c = 1 + Math.max(0, DEVICES.findIndex((d) => d[0] === id));
      list.innerHTML = rows.map((r) => `<div><span>${r[0]}</span><span>${r[c]}</span></div>`).join('');
      for (const b of tabs) { b.classList.toggle('on', b.dataset.d === id); b.setAttribute('aria-selected', b.dataset.d === id); }
    };
    for (const b of tabs) b.addEventListener('click', () => { Audio.play('ui'); show(b.dataset.d); });
    show(Input.device);
    wire(n, { back: () => UI.pop('controls') });
    UI.push('controls', n, { onBack: () => UI.pop('controls'), focus: n.querySelector('[data-a="back"]') });
    n.scrollTop = 0;
  },

  // ---- armory (between rounds): performance report, credit upgrades, supplies, one free boon ----
  armory({ boons, supplies, pay, nextLabel, next: ahead }) {
    const run = G.run, p = G.player;
    const n = el('div', 'armory');
    const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    n.innerHTML = `<div class="worth">
        <div class="worth-head"><div class="grade" aria-label="Grade ${pay.grade}">${pay.grade}</div><p>Round ${roman(run.round)} survived<br>${esc(run.rounds[run.round - 1].name)}</p></div>
        <dl class="sums">
          <dt>Damage taken</dt><dd>${pay.untouched ? 'None' : pay.taken}</dd>
          <dt class="fine">Time</dt><dd class="fine">${mm(pay.time)}</dd>
          <dt>Kills</dt><dd>${pay.kills}</dd>
          <dt class="fine">Dodges</dt><dd class="fine">${pay.dodges}</dd>
          <dt class="fine">Blocks and parries</dt><dd class="fine">${pay.blocks}</dd>
          ${pay.deflects ? `<dt class="fine">Blows and bolts turned</dt><dd class="fine">${pay.deflects}</dd>` : ''}
          <dt class="fine">Flair</dt><dd class="fine">${pay.flair}</dd>
          <dt class="fine">Kill pay</dt><dd class="pay fine">+${pay.fromKills}</dd>
          <dt>Round pay</dt><dd class="pay">+${pay.amount}</dd>
          <dt>Laurels</dt><dd class="pay">+${pay.laurels}</dd>
          ${run.pay > 1 ? `<dt class="double">${runName(run.plus)} pays double</dt>` : ''}
        </dl>
      </div>
      <div class="wares-side">
        <div class="wares-head"><h2>The Armory</h2><button type="button" class="btn small to-skills${skillsDue()}" data-a="skills">${skillsWord()}</button><div class="purse"></div></div>
        <section><h3>The Eye grants you one boon</h3><div class="boons"></div></section>
        <div class="arm-grid">
          <section><h3>Upgrades for this run</h3><div class="wares tracks"></div></section>
          <section><h3>Supplies</h3><div class="wares shop"></div></section>
        </div>
        <div class="onward"><p>Next<b>${esc(ahead.name)}</b><span>${esc(ahead.boss ? 'Nobody has walked away from this one' : ahead.sub)}</span></p>
          <button type="button" class="btn primary" data-a="next">Choose a boon</button></div>
      </div>`;
    const cards = n.querySelector('.boons'), shopBox = n.querySelector('.shop'), trackBox = n.querySelector('.tracks'), purse = n.querySelector('.purse'), next = n.querySelector('[data-a="next"]');
    const me = () => stack.find((q) => q.node === n);
    const refocus = (box, idx) => {
      const sc = me(); if (!sc) return;
      const list = focusables(sc), want = box.children[idx];
      setFocus(sc, want && list.includes(want) ? want : next);
      for (const f of list) hover(sc, f);
    };
    const draw = () => {
      purse.innerHTML = `<span class="credit-mark"></span><b>${Math.floor(run.credits)}</b>credits`;
      // upgrade tracks
      trackWares(trackBox, run, p, (idx) => { draw(); refocus(trackBox, idx); });
      // supplies
      shopBox.innerHTML = '';
      supplies.forEach((it, idx) => {
        const poor = !it.sold && (!it.can() || run.credits < it.cost);
        const b = ware(wareIcon(it.id, it.model), it.name, it.note(), it.sold ? 'Yours' : `<span class="credit-mark"></span>${it.cost}`, 0, 0, it.sold ? ' owned' : poor ? ' poor' : '');
        b.addEventListener('click', () => {
          if (it.sold || !it.can() || run.credits < it.cost) { Audio.play('deny'); return; }
          run.credits -= it.cost; it.buy(); Audio.play('coin');
          draw(); refocus(shopBox, idx);
        });
        shopBox.appendChild(b);
      });
    };
    let picked = false;
    boons.forEach((b) => {
      const c = el('button', 'card', `<b>${esc(b.name)}</b><span>${esc(b.desc)}</span>`);
      c.type = 'button';
      c.addEventListener('click', () => {
        if (picked) return;
        picked = true;
        UI.actions.pickBoon(b);
        for (const o of cards.children) if (o !== c) { o.classList.add('taken'); o.disabled = true; }
        c.classList.add('mine'); c.classList.remove('focus'); c.disabled = true;
        c.setAttribute('aria-label', b.name + ', yours');
        next.textContent = nextLabel;
        Audio.play('bell');
        draw(); refocus(cards, -1);
      });
      cards.appendChild(c);
    });
    draw();
    // a free boon is not left lying: until one is taken, the way on leads to them
    wire(n, { skills: () => UI.skills({ done: () => skillsAgain(n) }), next: () => {
      if (picked) { UI.actions.nextRound(); return; }
      const h = cards.previousElementSibling;
      h.classList.remove('lit'); void h.offsetWidth; h.classList.add('lit');
      n.scrollTo({ top: 0, behavior: 'smooth' }); setFocus(me(), cards.children[0], true);
    } });
    UI.push('armory', n, { calm: true, focus: cards.firstElementChild || next });
  },

  // ---- fallen in the pit, and not finished yet ----
  // o: { left, how, tip, name, round }
  fallen(o) {
    const n = el('div', 'ending fallen');
    n.innerHTML = `<header><h1>You Died</h1><p class="how">${esc(o.how)} in round ${o.round}: ${esc(o.name)}</p></header>
      <div class="ending-foot">${o.tip ? `<p class="lesson">${esc(o.tip)}</p>` : ''}
        <div class="menu"><button type="button" class="btn primary" data-a="again"><b>Fight it again</b><span>The crowd wants more of you. Full health, what you walked in with, and foes a little weaker.</span></button>
          ${Skills.left ? `<button type="button" class="btn${skillsDue()}" data-a="skills">${skillsWord()}</button>` : ''}<button type="button" class="btn" data-a="end">End the run</button></div>
        <p class="chances">${o.left === 1 ? 'This is the last time they will ask.' : `They will ask ${['', 'once', 'twice', 'three times', 'four times'][o.left] || o.left + ' times'} in this run.`}</p>
      </div>`;
    wire(n, { again: () => UI.actions.again(), end: () => UI.actions.end(), skills: () => UI.skills({ done: () => skillsAgain(n) }) });
    UI.push('ending', n, { calm: true });
  },
  // ---- end of run ----
  ending(won, info) {
    const run = G.run, st = run.stats, n = el('div', 'ending' + (won ? ' won' : ''));
    const title = ['Champion of the Pit', 'Twice Champion', 'Thrice Champion'][run.plus] || 'Undying Champion', more = runName(run.plus + 1);
    n.innerHTML = `<header><h1>${won ? title : 'You Died'}</h1>
        <p class="how">${won ? 'The Eye closes. The crowd will not forget.' : esc(info || '')}</p></header>
      <div class="ending-foot">
        <div class="tallies"><div><b>${won ? run.round : run.round - 1}</b>of ${run.rounds.length} rounds</div><div><b>${st.kills}</b>${st.kills === 1 ? 'kill' : 'kills'}</div><div class="pay"><b><span class="laurel"></span>+${run.laurels}</b><span data-laurels></span></div></div>
        <div class="menu"><button type="button" class="btn primary" data-a="again">${won ? 'Fight again' : 'Return to the pit'}</button>
          ${won ? `<button type="button" class="btn stay" data-a="plus"><b>${more}</b><span>Stay in the pit for ten harder rounds. You keep all you have, and they pay double.</span></button>` : ''}
          ${won ? `<button type="button" class="btn stay rest" data-a="rest"><b>Rest</b><span>Go down under the arena, to those who won before you. ${more} can wait at the top of the stair.</span></button>` : ''}
          <button type="button" class="btn${skillsDue()}" data-a="skills">${skillsWord()}</button><button type="button" class="btn" data-a="store">Store</button><button type="button" class="btn" data-a="deeds">Details</button><button type="button" class="btn" data-a="title">Title</button></div>
      </div>`;
    const purse = () => { n.querySelector('[data-laurels]').textContent = `laurels, ${Profile.d.laurels} to spend`; };
    purse();
    wire(n, { again: () => UI.actions.play(), plus: () => UI.actions.runPlus(), rest: () => UI.actions.rest(), store: () => UI.store(purse), skills: () => UI.skills({ done: () => skillsAgain(n) }), deeds: () => UI.deeds(won), title: () => UI.actions.title() });
    UI.push('ending', n, { calm: true });
  },
  // everything that was counted on the way
  deeds(won) {
    const run = G.run, st = run.stats, n = el('div', 'veil');
    const mm = Math.floor(st.time / 60), ss = String(Math.floor(st.time % 60)).padStart(2, '0');
    n.innerHTML = `<div class="panel deeds"><h2>The Record</h2>
      <dl class="kv">
        <dt>Rounds survived</dt><dd>${won ? run.round : run.round - 1} of ${run.rounds.length}</dd>
        <dt>Time in the pit</dt><dd>${mm}:${ss}</dd>
        <dt>Kills</dt><dd>${st.kills}</dd>
        <dt>Executions</dt><dd>${st.executions}</dd>
        <dt>Beasts ridden</dt><dd>${st.mounts}</dd>
        ${st.deflects ? `<dt>Blows and bolts turned</dt><dd>${st.deflects}</dd>` : ''}
        <dt>Damage dealt</dt><dd>${Math.round(st.dealt)}</dd>
        <dt>Damage taken</dt><dd>${Math.round(st.taken)}</dd>
        <dt>Credits earned</dt><dd>${run.earned}</dd>
        ${run.claims.length ? `<dt>Weapons claimed</dt><dd>${esc(run.claims.map((c) => WEAPONS[c].name).join(', '))}</dd>` : ''}
        <dt>Upgrades bought</dt><dd>${Object.values(run.levels).reduce((a, b) => a + b, 0) - Profile.level('armour')}</dd>
        <dt>Boons</dt><dd>${run.boons.length ? esc(run.boonNames.join(', ')) : 'None'}</dd>
      </dl>
      <div class="menu"><button type="button" class="btn small primary" data-a="back">Back</button></div>
      <div class="version">Version ${VERSION}</div></div>`;
    wire(n, { back: () => UI.pop('deeds') });
    UI.push('deeds', n, { onBack: () => UI.pop('deeds') });
  },
};

// ---- helpers ----
// the way to the skill tree, wherever there is one: it says how many points are waiting there
const skillsWord = () => (Skills.left ? `Skills · ${Skills.left} to spend` : 'Skills'), skillsDue = () => (Skills.left ? ' update' : '');
const skillsAgain = (n) => { const b = n.querySelector('[data-a="skills"]'); if (b) { b.textContent = skillsWord(); b.classList.toggle('update', !!Skills.left); } };
// what has been brought up out of the Gyre, and works in every run
function relicList() {
  const own = RELICS.filter((r) => Profile.relic(r.id));
  return own.length ? `<h3>Relics of the Gyre</h3><div class="relics">${own.map((r) => { const n = Profile.relic(r.id); return `<div><b>${esc(r.name)}${n > 1 ? ` <i>×${n}</i>` : ''}</b><span>${esc(r.now(n))}</span></div>`; }).join('')}</div>` : '';
}
function set(key, value, fn) { if (last[key] !== value) { last[key] = value; fn(value); } }
export function resetHudCache() { last = {}; }

// the buttons on the glass, by the player's own layout (core/touchmap.js)
function layTouch() {
  const own = G.settings.touch.pause.label;
  for (const b of TOUCH) if (b.id !== 'stick') layButton(b, b.id === 'pause' ? $('pause-btn') : $('tb-' + b.id));
  $('pause-btn').innerHTML = own ? `<b>${esc(own)}</b>` : '<i></i><i></i>';
  for (const id of ['jump', 'ult', 'pickup', 'block']) $('tb-' + id).textContent = touchLabel(id);
  const c = D.tbGrenade.querySelector('b'); D.tbGrenade.innerHTML = esc(touchLabel('grenade')) + (c ? c.outerHTML : '');
}

// something for sale: its name over what it does, its price over how much of it is owned already
// the five upgrades of a run, bought with credits: in the armory, and at a camp of the Gyre
function trackWares(box, run, p, bought) {
  box.innerHTML = '';
  TRACKS.forEach((t, idx) => {
    const lv = run.levels[t.id], maxed = lv >= t.max, cost = trackCost(t, lv), poor = run.credits < cost;
    const b = ware(wareIcon(t.id), t.name, ((t.next && t.next(lv)) || t.unit) + (lv ? ' · so far ' + t.now(lv) : ''), maxed ? 'Finished' : `<span class="credit-mark"></span>${cost}`, lv, t.max, maxed ? ' owned' : poor ? ' poor' : '');
    b.addEventListener('click', () => {
      if (maxed || run.credits < cost) { Audio.play('deny'); return; }
      run.credits -= cost; run.levels[t.id]++; t.apply(p); Audio.play('coin'); Audio.play('uiOk'); bought(idx);
    });
    box.appendChild(b);
  });
}
function ware(pic, name, desc, price, level, max, cls) {
  const b = el('button', 'btn ware' + cls, `<img alt="" src="${pic}"><span class="w-name">${esc(name)}</span><span class="w-cost">${price}</span><span class="w-desc">${esc(desc)}</span>`
    + `<span class="w-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`);
  b.type = 'button';
  return b;
}
// an epic weapon among the cards of a rack
function epicCard(E, mine, tell) {
  const b = el('button', 'card arm epic' + (mine ? ' chosen' : ''), `<img alt="" src="${weaponIcon(modelOf({ def: WEAPONS[E.type], epic: E }))}"><b>${esc(E.name)}</b>`);
  b.type = 'button'; b.style.setProperty('--glow', css(E.acc.core)); b._focus = tell; return b;
}
const epicNote = (E) => `<b>${esc(E.name)}</b><span>${esc(WEAPONS[E.type].name)}. ${esc(E.desc)}.</span>`;
// a button cap; the four shapes on a PlayStation pad are drawn larger than their letters would be
const cap = (t) => `<kbd${/^[✕○□△]$/.test(t) ? ' class="shape"' : ''}>${esc(t)}</kbd>`;
// the gamepad's own name, without the numbers the browser adds
const padTitle = () => Input.padName.replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim().slice(0, 40) || 'Connected';
function wire(node, map) {
  for (const b of node.querySelectorAll('[data-a]')) {
    const fn = map[b.dataset.a];
    if (fn) b.addEventListener('click', () => { if (!b.disabled) { Audio.unlock(); Audio.play('uiOk'); fn(); } });
  }
}
function focusables(s) { return [...s.node.querySelectorAll('.btn, .row, .card, .link')].filter((e) => !e.disabled && !e.hidden && !e.classList.contains('taken')); }
// The mouse takes the focus when it moves. A menu that opens beneath a resting pointer keeps its own choice, so the
// first press of a key or a pad button does what the menu shows.
const mouse = { x: NaN, y: NaN, moved: false };
window.addEventListener('pointermove', (e) => { mouse.moved = e.clientX !== mouse.x || e.clientY !== mouse.y; mouse.x = e.clientX; mouse.y = e.clientY; }, { capture: true, passive: true });
function hover(s, node) {
  if (node._hov) return;
  node._hov = true;
  node.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') setFocus(s, node, true); });
  node.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && mouse.moved && Input.device !== 'touch' && s.focus !== node) setFocus(s, node, true); });      // a tap leaves a mouse behind that nobody holds
}
function setFocus(s, node, quiet) {
  if (s.focus) s.focus.classList.remove('focus');
  s.focus = node;
  if (node) { node.classList.add('focus'); if (node._focus) node._focus(); if (!quiet && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' }); }
}
// the line after (or before) this one in a list of settings
const reading = (row, d) => { const L = [...row.parentElement.children].filter((r) => !r.hidden); return L[L.indexOf(row) + d]; };
// nearest focusable in a direction, by screen geometry
function neighbour(list, cur, dx, dy) {
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = 1e9;
  // what truly lies beside it comes first: the nearest, and of those the one most nearly level with it
  for (const o of list) {
    if (o === cur) continue;
    const b = o.getBoundingClientRect(), gap = dx > 0 ? b.left - a.right : dx < 0 ? a.left - b.right : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
    if (gap < -4) continue;
    const off = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right), mid = dx ? Math.abs(b.top + b.height / 2 - ay) : Math.abs(b.left + b.width / 2 - ax);
    const score = gap + off * 2.5 + mid * 0.1;
    if (score < bs) { bs = score; best = o; }
  }
  if (best) return best;
  for (const o of list) {
    if (o === cur) continue;
    const b = o.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const along = (bx - ax) * dx + (by - ay) * dy, across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
    if (along < 4) continue;
    const score = along + across * 2.5;
    if (score < bs) { bs = score; best = o; }
  }
  return best;
}
function applySetting(k) {
  const S = G.settings;
  if (k === 'master' || k === 'sfx' || k === 'music') Audio.applyVolumes();
  if (k === 'music' || k === 'theme') Music.hear(k === 'theme');
  if (k === 'colour') { applyPigment(S.colour); if (gfx.look === 'wrath') setLook('wrath'); UI.wordmark(); }
  if (k === 'quality') { Pace.reset(); setQuality(S.quality); }
  if (k === 'picture') { Pace.reset(); setPicture(S.picture); UI.wordmark(); }
  if (k === 'bright') Pixels.bright.value = S.bright;
}

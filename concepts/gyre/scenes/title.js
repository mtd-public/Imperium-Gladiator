// The title screen with its seven pyres. They stand in an arch between the towers, from the ground on the left, up over the
// gladiator, down to the ground on the right; the middle one, the last to be lit, stands right under the Eye, in its beam.
// Not a scene of the stage: it is hung into the title of the running game.   await dress([1, 1, 1, 0, 0, 0, 0], { shut: false })
import { Scene, pyre, P, THREE, FRONT, TAU, PI, GAZE } from '../stage.js';
import { gfx } from '../../../js/core/gfx.js';
import { standingFire } from '../../../js/core/sprites.js';
import { ACCENT } from '../../../js/config.js';

// right and up on the screen, in metres from the middle of the pit (titleview.js), and how far behind the gladiator
export const ARCH = [[-28.5, 31.5, 22], [-22, 43.5, 25], [-12.2, 52.5, 28], [0, 48.6, 24], [12.2, 52.5, 28], [22, 43.5, 25], [28.5, 31.5, 22]];
let S = null, fire = null, hook = null;
export function dress(lit, o = {}) {
  if (S) { gfx.scene.remove(S.group); gfx.before.splice(gfx.before.indexOf(hook), 1); }
  S = new Scene(); const K = 2.15, H = (0.88 + 3 * 0.33 + 0.16 + 0.24) * K;
  ARCH.forEach(([r, up, u], i) => {
    const [x, z] = P(r, u), y = (up - u / Math.sqrt(3)) / Math.sqrt(2 / 3) - H, k = i === 3 ? 1.12 : 1;
    S.model((g) => { const h = y + 6; g.cyl(1.5 * k, 2.1 * k, h, 14, { p: [x, y - h / 2, z], v: [0.02, 0.15] }); for (let q = 0; q < 6; q++) { const a = q * TAU / 6; g.cyl(0.24, 0.3, h, 6, { p: [x + Math.sin(a) * 1.75, y - h / 2, z + Math.cos(a) * 1.75], v: [0.03, 0.22] }); } for (let q = 0; q < 5; q++) g.torus(2.0 * k, 0.24, 5, 18, { p: [x, y - 0.6 - q * 7.5, z], r: [PI / 2, 0, 0], v: q ? 0.34 : 0.62, dye: 'brass' }); for (let q = 0; q < 4; q++) g.box(0.3, 0.8, 0.2, { p: [x + 1.35, y - 4 - q * 7.5, z + 1.35], r: [0, FRONT, 0], c: lit[i] ? [ACCENT.fire.deep, ACCENT.fire.core] : 0x120d16 }); }, { dye: 'spire', gloss: 0.5 }, undefined, false);
    pyre(S, x, z, { y, k: K * k, h: 0.5, lit: lit[i] ? 1.5 : 0, light: false });
    if (lit[i]) { S.glow(x + 2, y + H + 3, z + 2, 26, 0.3, ACCENT.fire.mid); S.glow(x + 2, y + H + 2, z + 2, 12, 0.34, ACCENT.fire.core); }
  });
  fire = standingFire(S.flames); fire.mesh.frustumCulled = false; S.add(fire.mesh); gfx.scene.add(S.group);
  // and when all of it is over: the lids are down, and there is no beam any more
  if (o.shut) { const A = window.__ig.G.arena, E = A.eye; S.model((g) => g.at([E.x, E.y, E.z], [0, E.yaw, 0], (g) => { for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = (i - 4) * 1.32, h = 2.8 * Math.max(0, 1 - (a / 6.2) ** 2); g.box(1.3, h + 0.25, 0.3, { p: [a, s * (h / 2 + 0.05), 1.0 + (i % 2) * 0.08], v: s > 0 ? [0.12, 0.34] : [0.2, 0.1], dye: 'iron' }); g.box(1.3, 0.16, 0.36, { p: [a, s * 0.12, 1.04 + (i % 2) * 0.08], v: 0.6, dye: 'brass' }); } }), { gloss: 0.5 }, undefined, false); }
  hook = () => { if (o.shut) for (const m of gfx.scene.children) if (m.userData.r && m.userData.f) m.visible = false; if (o.shut) { const A = window.__ig.G.arena; A.eye.glow.visible = false; } }; gfx.before.push(hook);
}

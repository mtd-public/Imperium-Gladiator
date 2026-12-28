// How the finished picture is made: in cel shading, or in pixels.
//
// The pixel picture. The scene is drawn small and without smoothing, then developed like a sprite: a handful of
// greys with an ordered dither between them, a light line along every edge that stands out toward the viewer and
// a dark one in every crease. Last of all it is shown in big square pixels.
//
// The small picture lies on a grid that is fixed to the world, not to the screen. So a stone is always cut into
// the same pixels, whichever way the camera goes, and the finished picture is slid by the fraction of a pixel that
// is left over: nothing crawls, and nothing moves in jerks.

import * as THREE from '../../vendor/three.module.min.js';

const FINE = { pixel: 30, 'big pixel': 18 };      // about so many pixels to a metre at the game's own zoom: a gladiator is some fifty of them tall
const S2 = Math.SQRT1_2, S6 = 1 / Math.sqrt(6);
const mod4 = (n) => ((n % 4) + 4) % 4;

const VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
// Everything here is in the values the eye sees (sRGB), as they were written by the scene's own shaders. The alpha of
// the picture says what a pixel is (see inkPatch in gfx.js): ink, the skin of an inked model, or the set.
const DEVELOP = /* glsl */`
uniform sampler2D tCol, tDep; uniform ivec2 uSize; uniform vec2 uGrid; uniform float uRange, uTexel, uInner, uRim, uBoth, uLift, uLight, uDark, uColour; uniform vec2 uSkin, uSet; uniform vec3 uRimCol, uLine;
vec4 pic(ivec2 p) { return texelFetch(tCol, clamp(p, ivec2(0), uSize - 1), 0); }
float depth(ivec2 p) { return texelFetch(tDep, clamp(p, ivec2(0), uSize - 1), 0).x * uRange; }             // metres from the camera
float bayer(vec2 p) {             // 0..1 in sixteen steps
  vec2 a = floor(mod(p, 4.0)), b = floor(a * 0.5); a = mod(a, 2.0);
  return (4.0 * (2.0 * a.x + 3.0 * a.y - 4.0 * a.x * a.y) + (2.0 * b.x + 3.0 * b.y - 4.0 * b.x * b.y) + 0.5) / 16.0;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), side[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  vec4 t = pic(p); vec3 c = t.rgb; float d = depth(p), k[4];
  bool ink = t.a < 0.25, skin = !ink && t.a < 0.75, own = uColour > 0.5 && (abs(t.a - 0.625) < 0.06 || abs(t.a - 0.875) < 0.06);      // own: fire, shots, lit eyes. They keep their own drawing
  if (ink) {                      // around a figure the line is black; inside it, only a darker shade of what it divides
    vec3 sum = vec3(0.0); float n = 0.0; bool open = false;
    for (int i = 0; i < 4; i++) {
      vec4 q = pic(p + side[i]);
      if (q.a >= 0.75 || depth(p + side[i]) - d > 0.9) open = true; else if (q.a >= 0.25) { sum += q.rgb; n += 1.0; }
    }
    c = open || n < 0.5 ? uLine : mix(vec3(1.0), vec3(0.86, 0.78, 1.06), uColour) * sum / n * uInner;
  }
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), v = hi;
  float grey = own ? 0.0 : mix(1.0 - smoothstep(0.3, 0.6, (hi - lo) / max(hi, 0.001)), 1.0, uColour), light = 0.0, dark = 0.0, rim = 0.0;
  if (!ink && hi > (uBoth > 0.0 ? 0.004 : 0.055)) {
    for (int i = 0; i < 4; i++) k[i] = pic(p + side[i]).a < 0.25 ? 0.0 : depth(p + side[i]) - d;           // what lies beyond a line of ink is another matter
    float h = k[0] + k[1], u = k[2] + k[3], bend = abs(h) > abs(u) ? h : u, least = uTexel * 0.55, far = uTexel * 9.0;      // how the surface folds here; beyond \`far\` it is not a fold but a gap
    if (bend > least && bend < far) light = grey * (0.35 + 0.65 * hi);
    else if (bend < -least && bend > -far) dark = grey;
    v += uLight * light - uDark * dark * hi;
    if (skin) {
      v = mix(v, pow(v, uLift), grey);                                                                      // the dark figures are lifted a little out of the dark,
      ivec2 up[3] = ivec2[3](ivec2(-1, 1), ivec2(0, 1), ivec2(-1, 0)); float lit = 0.0;                    // and have a thin bright edge on the side the light comes from
      for (int i = 0; i < 3; i++) if (pic(p + up[i]).a < 0.25 && depth(p + up[i] * 3) - d > 0.5) lit += i == 0 ? 0.4 : 0.6;
      if (uBoth > 0.0) for (int i = 0; i < 2; i++) { ivec2 q = ivec2(1, i); if (pic(p + q).a < 0.25 && depth(p + q * 3) - d > 0.5) lit += uBoth * 0.6; }      // the light stands behind them: both sides
      rim = grey * min(lit, 1.0) * (uBoth > 0.0 ? 1.0 : smoothstep(0.03, 0.12, hi));
      v += uRim * rim;
    }
  }
  if (uColour > 0.5) {            // the dyes have mixed the tones already (dyed() in gfx.js): all that is left is to draw on them, light lines in the colour of the light
    c = pow(c, vec3(skin ? uLift : 1.0));
    c = mix(c, uRimCol, light * uLight * 1.1); c *= mix(vec3(1.0), vec3(0.62, 0.52, 0.74), dark * uDark * 1.6); c = mix(c, uRimCol, rim * uRim * 1.5);
    gl_FragColor = vec4(c, 1.0);
    return;
  }
  vec2 s = skin || ink ? uSkin : uSet;                                                                    // how many greys, and how wide the dither between two of them
  float q = floor(clamp(v, 0.0, 1.0) * s.x + 0.5 + (bayer(vec2(p) + uGrid) - 0.5) * s.y) / s.x;
  gl_FragColor = vec4(c * (q / max(hi, 0.001)), 1.0);
}`;
const SHOW = /* glsl */`
uniform sampler2D tPic; uniform vec2 uPic, uOff; uniform float uK, uBright;
void main() { gl_FragColor = vec4(pow(texelFetch(tPic, ivec2(clamp(gl_FragCoord.xy / uK + uOff, vec2(0.5), uPic - 0.5)), 0).rgb, vec3(1.0 / uBright)), 1.0); }`;

// The cel picture. The scene is drawn at full size, and then inked like a page of a comic: a dark line wherever one thing
// stands before another, a thinner one in every crease and a light one along every edge that is turned to the viewer; a
// bright rim on the side of a figure that the light comes from; a glow round whatever burns or shines. Every line is found by
// asking a ring of pixels round this one, and is as dark as the share of them that say so: that is what makes it smooth.
const CEL = /* glsl */`
uniform sampler2D tCol, tDep, tGlow; uniform vec2 uSize; uniform float uRange, uPx, uTexel, uBoth, uRim, uColour, uGlow, uBright; uniform vec3 uRimCol, uLine, uDusk;
vec4 pic(vec2 p) { return texelFetch(tCol, ivec2(clamp(p, vec2(0.0), uSize - 1.0)), 0); }
float depth(vec2 p) { return texelFetch(tDep, ivec2(clamp(p, vec2(0.0), uSize - 1.0)), 0).x * uRange; }
void main() {
  vec2 p = gl_FragCoord.xy; vec4 t = pic(p); vec3 c = t.rgb; float d = depth(p), w = uPx;
  bool own = abs(t.a - 0.625) < 0.05 || abs(t.a - 0.875) < 0.05;
  float set = smoothstep(0.8, 0.98, t.a), skin = 1.0 - smoothstep(0.1, 0.25, abs(t.a - 0.5));
  float hi = max(c.r, max(c.g, c.b));
  if (!own) {
    if (set > 0.0) {
      float gap = 0.0, fold = 0.0, crest = 0.0, m = uTexel * w;
      for (int i = 0; i < 6; i++) {
        float a = float(i) * 0.5236 + 0.26; vec2 q = vec2(cos(a), sin(a)); float r = i % 2 == 0 ? 1.7 : 1.15;
        float d0 = depth(p + q * w * r), d1 = depth(p - q * w * r), b = d0 + d1 - 2.0 * d;
        gap += step(0.32 + m * 6.0, d - min(d0, d1)) * step(b, -0.2);
        fold += smoothstep(0.5, 1.0, -b / (m * r)) * step(-0.5, b);
        crest += smoothstep(0.5, 1.1, b / (m * r)) * step(b, 0.6);
      }
      vec3 dark = c * mix(vec3(0.42), vec3(0.34, 0.27, 0.42), uColour);
      c = mix(c, dark, set * 0.85 * smoothstep(0.1, 0.6, fold / 6.0));
      c = mix(c, min(vec3(1.0), c * 1.28 + uRimCol * 0.1), set * 0.8 * smoothstep(0.12, 0.7, crest / 6.0) * smoothstep(0.03, 0.2, hi));
      c = mix(c, uLine, set * smoothstep(0.06, 0.4, gap / 6.0));
    }
    if (skin > 0.0) {
      float lit = 0.0;
      for (int i = 0; i < 6; i++) {
        float a = 1.5708 + (float(i) - 2.0) * 0.42; vec2 q = vec2(cos(a), sin(a)) * w; float r = 1.3 + 0.55 * float(i % 3);
        lit += (1.0 - smoothstep(0.15, 0.4, pic(p + q * r).a)) * step(0.4, depth(p + q * (r + 3.2)) - d);
        if (uBoth > 0.0) { q.x = -q.x; lit += uBoth * (1.0 - smoothstep(0.15, 0.4, pic(p + q * r).a)) * step(0.4, depth(p + q * (r + 3.2)) - d); }
      }
      c = mix(c, min(vec3(1.0), uRimCol * 0.85 + c * 0.35), skin * uRim * smoothstep(0.12, 0.62, lit / 6.0));
    }
  }
  if (uGlow > 0.0) { vec3 g = texture2D(tGlow, p / uSize).rgb; c = 1.0 - (1.0 - c) * (1.0 - g * uGlow); }
  // the grade: deeper darks, fuller colour, and the corners of the page a little in the dusk
  vec2 e = p / uSize - 0.5; float edge = smoothstep(0.34, 0.86, length(e * vec2(1.0, 0.92)));
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(y), c, mix(1.0, 1.13, uColour));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  c = mix(c, c * mix(vec3(0.6), uDusk, uColour), edge * 0.62);
  gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / uBright)), 1.0);
}`;
// What glows: things that shine in a colour of their own, and whatever is nearly white. A quarter of the size, and spread.
const PICK = /* glsl */`
uniform sampler2D tCol; uniform vec2 uSize;
void main() {
  vec2 p = gl_FragCoord.xy * 4.0; vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 t = texelFetch(tCol, ivec2(clamp(p + vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0), vec2(0.0), uSize - 1.0)), 0);
    float own = max(1.0 - smoothstep(0.03, 0.06, abs(t.a - 0.625)), 1.0 - smoothstep(0.03, 0.06, abs(t.a - 0.875))), hi = max(t.r, max(t.g, t.b)), lo = min(t.r, min(t.g, t.b));
    sum += t.rgb * t.rgb * max(own * smoothstep(0.25, 0.8, hi), smoothstep(0.9, 1.0, hi) * smoothstep(0.35, 0.8, hi - lo) * 0.9);
  }
  gl_FragColor = vec4(sum * 0.25, 1.0);
}`;
const SPREAD = /* glsl */`
uniform sampler2D tCol; uniform vec2 uCell, uWay;
void main() {
  vec2 p = gl_FragCoord.xy * uCell, s = uCell * uWay;
  vec3 c = texture2D(tCol, p).rgb * 0.2;
  c += (texture2D(tCol, p + s * 1.4).rgb + texture2D(tCol, p - s * 1.4).rgb) * 0.2;
  c += (texture2D(tCol, p + s * 3.3).rgb + texture2D(tCol, p - s * 3.3).rgb) * 0.13;
  c += (texture2D(tCol, p + s * 6.0).rgb + texture2D(tCol, p - s * 6.0).rgb) * 0.07;
  gl_FragColor = vec4(c, 1.0);
}`;

// The 64-bit picture, in two steps: fewer colours, and then the soft glass of a television.
const LINES = 480;
const BITS = /* glsl */`
uniform sampler2D tCol;
const int MAGIC[16] = int[16](0, 6, 1, 7, 4, 2, 5, 3, 3, 5, 2, 4, 7, 1, 6, 0);                  // the square of numbers that such a machine laid over every picture
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = texelFetch(tCol, p, 0).rgb; float d = (float(MAGIC[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 8.0;
  gl_FragColor = vec4(floor(c * 31.0 + d) / 31.0, 1.0);
}`;
const TUBE = /* glsl */`
uniform sampler2D tPic; uniform vec2 uPic, uOut; uniform float uBright, uColour;
void main() {
  vec2 p = gl_FragCoord.xy / uOut * uPic, i = floor(p - 0.5) + 0.5, f = p - i, s = f * f * (3.0 - 2.0 * f); f = mix(f, s, 0.45);                                  // between square and smooth
  vec2 q = (i + f) / uPic, d = vec2(0.62, 0.0) / uPic; vec3 c = texture2D(tPic, q).rgb;
  c = c * 0.56 + (texture2D(tPic, q + d).rgb + texture2D(tPic, q - d).rgb) * 0.22;
  vec2 e = gl_FragCoord.xy / uOut - 0.5; c *= 1.0 - 0.3 * smoothstep(0.4, 0.9, length(e));
  gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / uBright)), 1.0);
}`;

const eye = new THREE.Camera(), sheet = new THREE.BufferGeometry();
sheet.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const pass = (fragmentShader, uniforms) => {
  const m = new THREE.Mesh(sheet, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));
  m.frustumCulled = false;
  const s = new THREE.Scene(); s.add(m);
  return { scene: s, u: uniforms };
};

let first = null, second = null, soft = null, glowA = null, glowB = null, develop = null, show = null, cel = null, pick = null, spread = null, bits = null, tube = null;
// The scene's shaders write to such a target exactly what they write to the screen: the same colours, mixed the same
// way, and no shader has to be built twice. (That is what three.js does for a headset's screens.)
export const likeScreen = (t) => { t.isXRRenderTarget = true; t.texture.colorSpace = THREE.SRGBColorSpace; t.texture.internalFormat = 'RGBA8'; return t; };
const NEAREST = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
function passes() {
  if (develop) return;
  develop = pass(DEVELOP, { tCol: { value: null }, tDep: { value: null }, uSize: { value: new THREE.Vector2() }, uGrid: { value: new THREE.Vector2() }, uRange: { value: 1 }, uTexel: { value: 1 }, uInner: { value: 0 }, uRim: { value: 0 }, uBoth: { value: 0 }, uLift: { value: 1 }, uLight: { value: 0 }, uDark: { value: 0 }, uSkin: { value: [16, 0] }, uSet: { value: [16, 0] }, uColour: Pixels.colour, uRimCol: { value: new THREE.Color(1, 1, 1) }, uLine: { value: new THREE.Color(0, 0, 0) } });
  const v2 = () => ({ value: new THREE.Vector2() }), n = (v) => ({ value: v });
  cel = pass(CEL, { tCol: n(null), tDep: n(null), tGlow: n(null), uSize: v2(), uRange: n(1), uPx: n(1), uTexel: n(1), uBoth: n(0), uRim: n(0), uColour: Pixels.colour, uGlow: n(0), uBright: Pixels.bright, uRimCol: n(new THREE.Color()), uLine: n(new THREE.Color()), uDusk: n(new THREE.Color(0.44, 0.42, 0.62)) });
  pick = pass(PICK, { tCol: n(null), uSize: v2() }); spread = pass(SPREAD, { tCol: n(null), uCell: v2(), uWay: v2() });
  bits = pass(BITS, { tCol: n(null) }); tube = pass(TUBE, { tPic: n(null), uPic: v2(), uOut: v2(), uBright: Pixels.bright, uColour: Pixels.colour });
  show = pass(SHOW, { tPic: { value: null }, uPic: { value: new THREE.Vector2() }, uOff: { value: new THREE.Vector2() }, uK: { value: 1 }, uBright: Pixels.bright });
}

export const Pixels = {
  on: false, cel: false, low: false, fine: 30, edge: 1, both: 0,         // edge: how strong the bright edge of a figure is; both: how much of it falls on the side away from the light too
  bright: { value: 1 },           // a curve over the finished picture: the dark is lifted, fire does not burn out
  k: 2,                           // screen pixels to one of these
  texel: 1 / 30,                  // metres to one of these, at the zoom of the moment
  tune: { skin: [16, 0.3], set: [14, 0.34], inner: 0.45, rim: 0.3, lift: 0.78, light: 0.12, dark: 0.3 },
  hues: { skin: [16, 0.38], set: [16, 0.34], inner: 0.5, rim: 0.5, lift: 0.9, light: 0.16, dark: 0.3 },      // the same, in colour
  // shared with the scene's own shaders, which mix the tones of a dyed surface themselves (dyed() in gfx.js)
  grid: { value: new THREE.Vector2() }, steps: { value: new THREE.Vector4() }, colour: { value: 1 }, rim: null, line: new THREE.Color(0.03, 0.015, 0.055),

  set(mode) { this.on = mode in FINE; this.low = mode === 'retro'; this.cel = !this.on && !this.low; this.fine = this.on ? FINE[mode] || FINE.pixel : 0; this.steps.value.set(0, 0, 0, 0); this.free(); },

  // called when the canvas changes size. unit: screen pixels to a metre at the game's own zoom
  resize(W, H, unit) {
    this.k = Math.max(2, Math.round(unit / this.fine - 0.1));
    const w = (Math.ceil(W / this.k / 2) + 1) * 2, h = (Math.ceil(H / this.k / 2) + 1) * 2;              // even, with a margin to slide in
    this.W = W; this.H = H;
    if (first && first.width === w && first.height === h) return;
    this.free();
    first = likeScreen(new THREE.WebGLRenderTarget(w, h, { ...NEAREST, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }));
    second = new THREE.WebGLRenderTarget(w, h, { ...NEAREST, depthBuffer: false });
    passes();
    develop.u.tCol.value = first.texture; develop.u.tDep.value = first.depthTexture; develop.u.uSize.value.set(w, h);
  },
  free() {
    if (first) { first.depthTexture.dispose(); first.dispose(); }
    if (second) second.dispose();
    for (const t of [soft, glowA, glowB]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    first = second = soft = glowA = glowB = null;
  },

  // The cel picture. unit: screen pixels to a metre at the zoom of the moment. px: how many pixels of the picture one line is wide.
  // glow: 0 to do without it.
  ink(renderer, scene, camera, unit, px, glow, samples = 4) {
    const { width: W, height: H } = renderer.domElement;
    if (!soft || soft.width !== W || soft.height !== H || soft.samples !== samples) {
      this.free(); passes();
      soft = likeScreen(new THREE.WebGLRenderTarget(W, H, { ...NEAREST, samples, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }));
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }, w = Math.ceil(W / 4), h = Math.ceil(H / 4);
      glowA = new THREE.WebGLRenderTarget(w, h, o); glowB = new THREE.WebGLRenderTarget(w, h, o);
    }
    renderer.setRenderTarget(soft); renderer.render(scene, camera);
    if (glow > 0) {
      pick.u.tCol.value = soft.texture; pick.u.uSize.value.set(W, H);
      renderer.setRenderTarget(glowA); renderer.render(pick.scene, eye);
      const s = spread.u; s.uCell.value.set(1 / glowA.width, 1 / glowA.height);
      for (const [k, wide] of [[0, 1], [1, 2.2]]) for (const [a, b, x, y] of [[glowA, glowB, wide, 0], [glowB, glowA, 0, wide]]) { s.tCol.value = a.texture; s.uWay.value.set(x * px / 1.6 + k * 0, y * px / 1.6); renderer.setRenderTarget(b); renderer.render(spread.scene, eye); }
    }
    const u = cel.u;
    u.tCol.value = soft.texture; u.tDep.value = soft.depthTexture; u.tGlow.value = glowA.texture; u.uSize.value.set(W, H);
    u.uRange.value = camera.far - camera.near; u.uPx.value = px; u.uTexel.value = 1 / unit; u.uBoth.value = this.both; u.uRim.value = Math.min(1, 0.62 * this.edge); u.uGlow.value = glow;
    if (this.rim) u.uRimCol.value.copy(this.rim);
    if (this.colour.value) u.uLine.value.copy(this.line); else u.uLine.value.setRGB(0, 0, 0);
    renderer.setRenderTarget(null); renderer.render(cel.scene, eye);
  },
  // The 64-bit picture: about so many lines as a television had, smoothed at its edges, in five bits to a colour with a pattern of
  // dots to hide the steps, and then spread over the screen a little out of focus. unit: screen pixels to a metre at the zoom of the moment.
  soften(renderer, scene, camera, unit, ready, strain = 0) {
    const { width: W, height: H } = renderer.domElement, k = Math.min(1, [LINES, 430, 360, 300][strain] / Math.min(H, W * 1.1)), w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k)), samples = strain > 1 ? 2 : 4;
    if (!soft || soft.width !== w || soft.height !== h || soft.samples !== samples) {
      this.free(); passes();
      soft = likeScreen(new THREE.WebGLRenderTarget(w, h, { ...NEAREST, samples }));
      second = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
    }
    camera.updateMatrixWorld(); if (ready) ready(w, h, unit * k);
    renderer.setRenderTarget(soft); renderer.render(scene, camera);
    bits.u.tCol.value = soft.texture; renderer.setRenderTarget(second); renderer.render(bits.scene, eye);
    tube.u.tPic.value = second.texture; tube.u.uPic.value.set(w, h); tube.u.uOut.value.set(W, H); renderer.setRenderTarget(null); renderer.render(tube.scene, eye);
  },
  lay(renderer, from, x, y, k) {
    const u = show.u; u.tPic.value = from.texture; u.uPic.value.set(from.width, from.height); u.uOff.value.set(x, y); u.uK.value = k;
    renderer.setRenderTarget(null); renderer.render(show.scene, eye);
  },

  // ready(w, h, metre): called once the camera is set for the small picture, with its size and the pixels to a metre
  draw(renderer, scene, camera, viewH, ready) {
    const w = first.width, h = first.height, k = this.k, t = this.texel = viewH / (this.H / k), p = camera.position;
    // where the camera is on the grid, along its own right and up (it never turns)
    const a = (p.x - p.z) * S2 / t, b = (2 * p.y - p.x - p.z) * S6 / t, ga = Math.round(a), gb = Math.round(b), fa = a - ga, fb = b - gb;
    const { left, right, top, bottom } = camera;
    camera.left = (-w / 2 - fa) * t; camera.right = (w / 2 - fa) * t; camera.bottom = (-h / 2 - fb) * t; camera.top = (h / 2 - fb) * t;
    camera.updateProjectionMatrix();
    const T = this.colour.value ? this.hues : this.tune;
    this.grid.value.set(mod4(ga - w / 2), mod4(gb - h / 2)); this.steps.value.set(...T.skin, ...T.set);
    camera.updateMatrixWorld(); if (ready) ready(w, h, 1 / t);
    renderer.setRenderTarget(first); renderer.render(scene, camera);
    camera.left = left; camera.right = right; camera.top = top; camera.bottom = bottom; camera.updateProjectionMatrix();
    const D = develop.u;
    if (this.rim) D.uRimCol.value.copy(this.rim);
    if (this.colour.value) D.uLine.value.copy(this.line); else D.uLine.value.setRGB(0, 0, 0);
    D.uGrid.value.copy(this.grid.value); D.uRange.value = camera.far - camera.near; D.uTexel.value = t;
    D.uSkin.value = T.skin; D.uSet.value = T.set; D.uInner.value = T.inner; D.uRim.value = T.rim * this.edge; D.uBoth.value = this.both; D.uLift.value = T.lift; D.uLight.value = T.light; D.uDark.value = T.dark;
    renderer.setRenderTarget(second); renderer.render(develop.scene, eye);
    this.lay(renderer, second, w / 2 + fa - this.W / (2 * k), h / 2 + fb - this.H / (2 * k), k);
  },
};

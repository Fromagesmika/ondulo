/* Le ressort et les marches du jeu, redessinés en WebGL2 sans bibliothèque
   Les formules viennent de Ressort.shader, Eclairage.hlsl, RessortVisuel.cs et Ressort.cs */
const Ondulo3D = (() => {
'use strict';
const TAU = Math.PI * 2, HAUT = [0, 1, 0];
const borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mele = (a, b, t) => a + (b - a) * t;
const doux = t => { t = borne(t); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const vmele = (a, b, t) => [mele(a[0], b[0], t), mele(a[1], b[1], t), mele(a[2], b[2], t)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norme = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const horizon = a => { const l = Math.hypot(a[0], a[2]); return l < 1e-3 ? [0, 0, -1] : [a[0] / l, 0, a[2] / l]; };
const hasard = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = h => hex(h).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);

// ---------- Shaders ----------
const LUMIERE = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec3 uOeil, uCiel[3], uAmb[2], uOmbre, uSoleil, uLum; uniform vec3 uBrume; uniform mat4 uOmbreM; uniform sampler2DShadow uCarte;
vec3 ciel(vec3 d) {
  vec3 c = mix(uCiel[1], uCiel[0], smoothstep(-.35, .45, d.y));
  return mix(uCiel[2], c, smoothstep(-.85, -.35, d.y));
}
float portee(vec3 p, vec3 n) {
  vec3 q = (uOmbreM * vec4(p + n * .035, 1.)).xyz;
  vec2 b = smoothstep(.5, .44, abs(q.xy - .5)); float s = 0.; q.z -= .0012;
  const vec2 k[5] = vec2[5](vec2(0.), vec2(.9, .4), vec2(-.4, .9), vec2(-.9, -.4), vec2(.4, -.9));
  for (int i = 0; i < 5; i++) s += texture(uCarte, vec3(q.xy + k[i] * 1.3 / float(textureSize(uCarte, 0).x), q.z));
  return mix(1., s * .2, b.x * b.y);
}
vec3 eclairer(vec3 alb, vec3 p, vec3 n, float brillance, float lisse, float lisere) {
  vec3 v = normalize(uOeil - p); float ndl = dot(n, uLum), diff = smoothstep(-.35, .95, ndl);
  float omb = mix(1., portee(p, n), smoothstep(-.05, .2, ndl)), lum = diff * omb;
  vec3 c = alb * mix(alb * .55 + .45, vec3(1.), lum) * (mix(uAmb[1], uAmb[0], n.y * .5 + .5) + mix(uOmbre, uSoleil, lum));
  float s = pow(clamp(dot(n, normalize(uLum + v)), 0., 1.), exp2(3. + lisse * 7.));
  vec3 r = reflect(-v, n); float boite = smoothstep(.45, .9, r.y) * .22, fr = pow(1. - clamp(dot(n, v), 0., 1.), 3.);
  c += brillance * (smoothstep(.15, .6, s) * omb * .75 + boite) * uSoleil;
  return mix(c, ciel(r) * 1.1, fr * lisere);
}
vec3 brumer(vec3 c, vec3 p, float fondu) {
  vec3 v = p - uOeil; float d = length(v), f = clamp((d - uBrume.x) / (uBrume.y - uBrume.x), 0., 1.);
  return mix(c, ciel(v / d), max(f * f * uBrume.z, fondu));
}
vec4 sortie(vec3 c) {
  c = clamp(c, 0., 1.);
  return vec4(mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;

const S_CIEL = [`#version 300 es
out vec2 q; void main() { q = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(q, 1., 1.); }`,
LUMIERE + `
in vec2 q; out vec4 f; uniform vec3 uF, uR, uU; uniform vec4 uOptique;
void main() { f = sortie(ciel(normalize(uF + uR * ((q.x - uOptique.x) * uOptique.z) + uU * ((q.y - uOptique.y) * uOptique.w)))); }`];

const S_PLAST = [`#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t;
layout(location=3) in vec4 m0; layout(location=4) in vec4 m1; layout(location=5) in vec4 m2; layout(location=6) in vec4 c;
uniform mat4 uVP; out vec3 w; out vec3 nn; out vec3 al; out float fo;
void main() {
  vec4 q = vec4(p, 1.); w = vec3(dot(m0, q), dot(m1, q), dot(m2, q));
  nn = vec3(dot(m0.xyz, n), dot(m1.xyz, n), dot(m2.xyz, n)); al = c.rgb * t.x;
  fo = max(smoothstep(1.1, 5.2, -p.y) * t.y, c.a); gl_Position = uVP * vec4(w, 1.);
}`, LUMIERE + `
in vec3 w; in vec3 nn; in vec3 al; in float fo; out vec4 f; uniform vec3 uMat;
void main() { f = sortie(brumer(eclairer(al, w, normalize(nn), uMat.x, uMat.y, uMat.z), w, fo)); }`];

const S_FIL = [`#version 300 es
precision highp float;
layout(location=0) in vec3 i;
uniform mat4 uVP; uniform vec4 uCoupe, uComptes, uTeinte, uForme; uniform vec3 uO, uX, uY, uZ, uP[4], uD, uC;
out vec3 w; out vec3 nn; out float m;
vec2 contour(float a) {
  vec2 d = vec2(cos(a), sin(a)); if (uForme.x == 0.) return d;
  float s = d.y * uForme.w; a = atan(s, d.x);
  if (uForme.x > 90.) {
    vec2 h = vec2(1.05 * s * s * s, .85 * d.x - .325 * cos(2. * a) - .13 * cos(3. * a) - .065 * cos(4. * a) + .13);
    return vec2(-h.x, h.y * uForme.w) * 1.06;
  }
  float r, n = abs(uForme.x), k = 6.2831853 / n;
  if (uForme.x > 0.) {
    float u = abs(fract(a / k + (mod(n, 2.) > .5 ? 0. : .5)) * 2. - 1.);
    r = mix(1. - uForme.y, 1. + uForme.y * .6, mix(u, u * u * (3. - 2. * u), uForme.z));
  } else {
    float b = a + k * .5; b -= k * floor(b / k) + k * .5;
    r = mix(.93 / cos(b) * (1. + .5 * (1. - cos(k * .5))), 1., uForme.z);
    if (n < 5.) r = min(r, 1.24);
  }
  return d * r;
}
vec3 fil(float n, out vec3 radial) {
  vec2 f = contour(uTeinte.x + 6.2831853 * n); vec3 o = uX * f.x + uZ * f.y, p; float nB = uComptes.x, nA = uComptes.y, cs = 1., sn = 0.;
  if (n <= nB || nA < .001) p = uO + uY * (n * uComptes.z);
  else if (n >= nB + nA && uCoupe.w - nB - nA > .001) { p = uC + uY * ((uCoupe.w - n) * uComptes.w); cs = -1.; }
  else {
    float u = min((n - nB) / nA, 1.), m = uTeinte.w, t = u * (m + u * ((3. - 3. * m) + u * (2. * m - 2.))), q = 1. - t;
    p = q * q * q * uP[0] + 3. * q * q * t * uP[1] + 3. * q * t * t * uP[2] + t * t * t * uP[3];
    vec3 d = q * q * (uP[1] - uP[0]) + 2. * q * t * (uP[2] - uP[1]) + t * t * (uP[3] - uP[2]);
    vec2 e = vec2(dot(d, uY), dot(d, uD)); e /= max(length(e), 1e-5); cs = e.x; sn = e.y;
  }
  vec3 k = cross(uD, uY); radial = k * dot(o, k) + (uD * cs - uY * sn) * dot(o, uD);
  return p + radial * uCoupe.x;
}
void main() {
  float N = uCoupe.w, n = clamp(i.x, 0., N); vec3 rad, x, c = fil(n, rad);
  vec3 t = normalize(fil(min(n + .02, N), x) - fil(max(n - .02, 0.), x)), r = normalize(rad - t * dot(rad, t)), b = cross(t, r);
  float bord = min(n, N - n) / .035, g = sqrt(clamp(1. - pow(1. - clamp(bord, 0., 1.), 2.), 0., 1.));
  w = c + r * (i.y * uCoupe.y * g) + b * (i.z * uCoupe.z * g);
  nn = normalize(r * (i.y * uCoupe.z) + b * (i.z * uCoupe.y) + 1e-5 * r); m = uTeinte.y + uTeinte.z * n;
  gl_Position = uVP * vec4(w, 1.);
}`, LUMIERE + `
in vec3 w; in vec3 nn; in float m; out vec4 f; uniform sampler2D uDegrade; uniform vec4 uPlast;
void main() {
  vec3 alb = textureLod(uDegrade, vec2(m, .5), 0.).rgb, c = eclairer(alb, w, normalize(nn), uPlast.x, uPlast.y, uPlast.z);
  f = sortie(brumer(mix(c, alb * 1.25, uPlast.w), w, 0.));
}`];
const VIDE = `#version 300 es
precision mediump float; void main() {}`;

// ---------- Volumes ----------
// Chaque sommet : position, normale, teinte, fondu vers le ciel
function forme() { return { v: [], i: [] }; }
function sommet(f, p, n, t = 1, fo = 0) { f.v.push(...p, ...n, t, fo); return f.v.length / 8 - 1; }
function boite(f, [l, h, p], r, seg, o = [0, 0, 0], t = 1, fo = 0) {
  const T = []; for (const s of [-1, 1]) for (let j = 0; j <= seg; j++) T.push([s, Math.tan((s < 0 ? j / seg - 1 : j / seg) * Math.PI / 4)]);
  const d = [l / 2 - r, h / 2 - r, p / 2 - r], N = T.length;
  for (let axe = 0; axe < 3; axe++) for (const s of [-1, 1]) {
    const a1 = (axe + 1) % 3, a2 = (axe + 2) % 3, base = f.v.length / 8;
    for (const [sa, oa] of T) for (const [sb, ob] of T) {
      const q = [0, 0, 0], c = [0, 0, 0]; q[axe] = s; q[a1] = oa; q[a2] = ob; c[axe] = s * d[axe]; c[a1] = sa * d[a1]; c[a2] = sb * d[a2];
      const n = norme(q); sommet(f, add(add(c, n, r), o), n, t, fo);
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) { const k = base + i * N + j; f.i.push(k, k + 1, k + N, k + 1, k + N + 1, k + N); }
  }
  return f;
}
// Profil tourné autour de l'axe vertical : liste de [rayon, hauteur, nr, ny]
function tour(f, profil, seg, o = [0, 0, 0], t = 1, e = 1) {
  const base = f.v.length / 8, N = profil.length;
  for (let a = 0; a <= seg; a++) {
    const c = Math.cos(a / seg * TAU), s = Math.sin(a / seg * TAU);
    for (const [r, y, nr, ny] of profil) sommet(f, [o[0] + r * c * e, o[1] + y * e, o[2] + r * s * e], [nr * c, ny, nr * s], t);
  }
  for (let a = 0; a < seg; a++) for (let j = 0; j < N - 1; j++) { const k = base + a * N + j; f.i.push(k, k + 1, k + N, k + 1, k + N + 1, k + N); }
  return f;
}
const arc = (n, a0, a1, r, x = 0, y = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = mele(a0, a1, i / n), c = Math.cos(a), s = Math.sin(a); return [x + c * r, y + s * r, c, s]; });
const boule = (f, o, r, seg = 20) => tour(f, arc(12, -Math.PI / 2, Math.PI / 2, 1), seg, o, 1, r);
function marcheVolume() {
  const f = boite(forme(), [3.6, .3, 1.45], .085, 4, [0, -.15, 0]);
  return boite(f, [3.5, 6.4, 1.35], .05, 2, [0, -3.4, .02], .94, 1);
}
function podiumVolume() {
  const f = forme(), r = 1.28;
  tour(f, [[0, 0, 0, 1], ...arc(6, Math.PI / 2, 0, .1, r, -.1), ...arc(6, 0, -Math.PI / 2, .1, r, -.22), [0, -.32, 0, -1]], 64);
  tour(f, [...arc(3, 0, 0, 0, r * .9, -.3), [r * .9, -.62, 1, 0], ...arc(6, 0, -Math.PI / 2, .06, r * .9 - .06, -.62), [0, -.68, 0, -1]], 64, [0, 0, 0], .94);
  return f;
}
function nuageVolume(g) {
  const f = forme(), n = 6 + g % 3;
  for (let j = 0; j < n; j++) {
    const u = j / (n - 1) * 2 - 1, r = mele(.42, 1, (1 - u * u)) * mele(.8, 1.12, hasard(g * 31 + j));
    boule(f, [u * 2.5, (r - .8) * .55 + (hasard(g * 7 + j) - .5) * .3, (hasard(g * 13 + j) - .5) * .9], r);
  }
  return f;
}

// ---------- Ressort ----------
const R = .52, PAS0 = .1, HAUTMAX = 3.4, SEG = 28, COTE = 8, SPIRES = 38;
const dessinees = n => 90 * (1 - Math.exp(-(7 + 1.6 * n) / 90));
const pas = v => HAUTMAX * (1 - Math.exp(-v * PAS0 / HAUTMAX)) / v;
const poseDroite = () => ({ x: [1, 0, 0], y: HAUT, z: [0, 0, 1], d: [0, 0, -1], m: .5, sens: 1, o: [0, 0, 0], c: [0, 0, 0], p: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], nB: 0, nArc: 0, eB: .1, eC: .1, phase: 0, c0: 0, cPas: .05 });
function degrade(peau) {
  const co = peau.k.map(hex), px = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const u = i / 256 * co.length, a = Math.floor(u), f = peau.fr ? borne((u - a) * 30 - 29) : u - a, p = co[a % co.length], q = co[(a + 1) % co.length];
    for (let j = 0; j < 3; j++) px[i * 4 + j] = Math.round(mele(p[j], q[j], f) * 255); px[i * 4 + 3] = 255;
  }
  return px;
}

// Couleurs du monde Guimauve
const MONDE = { a: '#FFA9C6', b: '#FFF1DC', ciel: ['#2F9BFF', '#63BEFF', '#B9E6FF'], soleil: '#FFE9CC', amb: ['#8FA6C8', '#8C7FA8'], ombre: '#4A3A78' };
const ANNEAUX = ['#FF4D6D', '#FF9F1C', '#FFD60A', '#2EC4B6', '#3A86FF', '#9B4DFF'].map(lin);
const LUM = norme([-.314, .743, -.591]);

class Moteur {
  constructor(toile, { alpha = false, carte = 1024, rayon = 6 } = {}) {
    const gl = this.gl = toile.getContext('webgl2', { alpha, antialias: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 absent');
    Object.assign(this, { toile, alpha, carte, rayon });
    this.para = gl.getExtension('KHR_parallel_shader_compile');
    this.fil = this.programme(S_FIL); this.plast = this.programme(S_PLAST); this.ciel = alpha ? null : this.programme(S_CIEL);
    this.filO = this.programme([S_FIL[0], VIDE]); this.plastO = this.programme([S_PLAST[0], VIDE]);
    this.vide = gl.createVertexArray(); this.volumes = {}; this.maille();
    const t = this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, carte, carte);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST);
    this.degrade = gl.createTexture();
  }
  programme(src) {
    const gl = this.gl, p = gl.createProgram();
    src.forEach((s, i) => { const o = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); });
    gl.linkProgram(p); return { p, u: {} };
  }
  // La carte graphique compile en parallèle : la page ne l'attend pas, la scène commence quand tout est prêt
  pret() {
    if (this.ok || this.perdu) return !!this.ok;
    const gl = this.gl, tous = [this.fil, this.plast, this.ciel, this.filO, this.plastO].filter(Boolean);
    if (this.para && !tous.every(q => gl.getProgramParameter(q.p, this.para.COMPLETION_STATUS_KHR))) return false;
    for (const { p, u } of tous) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        this.perdu = true; console.warn('3D indisponible :', gl.getProgramInfoLog(p) || gl.getAttachedShaders(p)?.map(s => gl.getShaderInfoLog(s)).join());
        this.toile.dispatchEvent(new Event('webglcontextlost')); return false;
      }
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    }
    this.monde(); return this.ok = true;
  }
  maille() {
    const gl = this.gl, n = SPIRES * SEG + 1, v = new Float32Array(n * COTE * 3), t = new Uint16Array((n - 1) * COTE * 6), arrondi = x => Math.sign(x) * Math.abs(x) ** .6;
    for (let i = 0, k = 0; i < n; i++) for (let j = 0; j < COTE; j++) { const a = (j + .5) * TAU / COTE; v[k++] = i / SEG; v[k++] = arrondi(Math.cos(a)); v[k++] = arrondi(Math.sin(a)); }
    for (let i = 0, k = 0; i < n - 1; i++) for (let j = 0; j < COTE; j++) { const a = i * COTE + j, b = i * COTE + (j + 1) % COTE; t.set([a, b, a + COTE, b, b + COTE, a + COTE], k); k += 6; }
    this.vaoFil = gl.createVertexArray(); gl.bindVertexArray(this.vaoFil);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, t, gl.STATIC_DRAW); gl.bindVertexArray(null);
  }
  volume(nom, f, mat = [0, .5, .15]) {
    const gl = this.gl, vao = gl.createVertexArray(), inst = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f.v), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([a, n, o]) => { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, n, gl.FLOAT, false, 32, o); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(f.i), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, 64 * 80, gl.DYNAMIC_DRAW);
    for (let a = 3; a < 7; a++) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 64, (a - 3) * 16); gl.vertexAttribDivisor(a, 1); }
    gl.bindVertexArray(null); this.volumes[nom] = { vao, inst, mat, n: f.i.length, t: new Float32Array(256), k: 0 };
  }
  // Une copie d'un volume : position, trois axes, échelle, couleur linéaire, fondu
  poser(nom, p, x, y, z, e, c, fondu = 0) {
    const o = this.volumes[nom]; if (o.k + 16 > o.t.length) { const g = new Float32Array(o.t.length * 2); g.set(o.t); o.t = g; }
    const t = o.t; let k = o.k; for (let i = 0; i < 3; i++) { t[k++] = x[i] * e; t[k++] = y[i] * e; t[k++] = z[i] * e; t[k++] = p[i]; }
    t[k++] = c[0]; t[k++] = c[1]; t[k++] = c[2]; t[k++] = fondu; o.k = k;
  }
  peindre(peau) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.degrade);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, degrade(peau));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.peau = peau; this.maj = true;
  }
  monde() {
    const gl = this.gl, m = MONDE;
    for (const { p, u } of [this.fil, this.plast, this.ciel].filter(Boolean)) {
      gl.useProgram(p); if (u.uCiel) gl.uniform3fv(u.uCiel, m.ciel.flatMap(lin));
      if (u.uAmb) gl.uniform3fv(u.uAmb, m.amb.flatMap(lin)); if (u.uOmbre) gl.uniform3fv(u.uOmbre, lin(m.ombre).map(v => v * .35));
      if (u.uSoleil) gl.uniform3fv(u.uSoleil, lin(m.soleil).map(v => v * 1.05)); if (u.uLum) gl.uniform3fv(u.uLum, LUM);
      if (u.uBrume) gl.uniform3f(u.uBrume, 24, 60, .92); if (u.uCarte) gl.uniform1i(u.uCarte, 0); if (u.uDegrade) gl.uniform1i(u.uDegrade, 1);
    }
  }
  taille(l, h, max = 2) {
    const petit = l * h < 5e5, d = Math.min(Math.max(petit ? 1.75 : 1, Math.min(max, devicePixelRatio || 1)), Math.sqrt(2.2e6 / Math.max(1, l * h))) * (petit ? Math.max(finesse, .85) : finesse), a = Math.round(l * d), b = Math.round(h * d);
    if (this.toile.width !== a || this.toile.height !== b) { this.toile.width = a; this.toile.height = b; }
    this.l = l; this.h = h;
  }
  // Vue : oeil, cible, px = pixels par unité à la distance de la cible, cx et cy = place de la cible dans l'image
  dessiner(oeil, cible, px, cx, cy, pose, v, ombreCentre) {
    const gl = this.gl, f = norme(add(cible, oeil, -1)), r = norme(croix(HAUT, f)), u = croix(f, r), foc = px * Math.hypot(...add(cible, oeil, -1));
    const sx = 2 * foc / this.l, sy = 2 * foc / this.h, ox = 2 * cx / this.l - 1, oy = 1 - 2 * cy / this.h, N = .5, F = 90, za = (F + N) / (F - N), zb = -2 * F * N / (F - N);
    const L = (a, k) => [a[0], a[1], a[2], -dot(a, oeil) * k], vr = L(r, 1), vu = L(u, 1), vf = L(f, 1);
    const lignes = [vr.map((a, i) => a * sx + vf[i] * ox), vu.map((a, i) => a * sy + vf[i] * oy), vf.map((a, i) => a * za + (i === 3 ? zb : 0)), vf];
    const VP = this.VP = colonnes(lignes); this.R = r; this.U = u;
    const lf = LUM.map(a => -a), lr = norme(croix(HAUT, lf)), lu = croix(lf, lr), k = 1 / this.rayon, c = ombreCentre || cible;
    const LO = [[...lr.map(a => a * k), -dot(lr, c) * k], [...lu.map(a => a * k), -dot(lu, c) * k], [...lf.map(a => a * .05), -dot(lf, c) * .05], [0, 0, 0, 1]];
    const LV = colonnes(LO), LB = colonnes(LO.map((l, i) => i < 3 ? l.map((a, j) => a * .5 + (j === 3 ? .5 : 0)) : l));
    for (const o of Object.values(this.volumes)) { o.c = o.k / 16; if (o.c) { gl.bindBuffer(gl.ARRAY_BUFFER, o.inst); gl.bufferData(gl.ARRAY_BUFFER, o.t, gl.DYNAMIC_DRAW, 0, o.k); } o.k = 0; }
    // Carte d'ombre
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.carte, this.carte); gl.clear(gl.DEPTH_BUFFER_BIT); this.passe(this.plastO, this.filO, LV, pose, v);
    // Image
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.toile.width, this.toile.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.degrade); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const { p, u } of [this.fil, this.plast]) { gl.useProgram(p); gl.uniform3fv(u.uOeil, oeil); gl.uniformMatrix4fv(u.uOmbreM, false, LB); }
    this.passe(this.plast, this.fil, VP, pose, v);
    if (this.ciel) {
      const s = this.ciel; gl.useProgram(s.p); gl.uniform3fv(s.u.uF, f); gl.uniform3fv(s.u.uR, r); gl.uniform3fv(s.u.uU, u); gl.uniform4f(s.u.uOptique, ox, oy, 1 / sx, 1 / sy);
      gl.bindVertexArray(this.vide); gl.depthFunc(gl.LEQUAL); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    }
  }
  passe(plast, fil, VP, q, v) {
    const gl = this.gl, clair = plast === this.plast; gl.useProgram(plast.p); gl.uniformMatrix4fv(plast.u.uVP, false, VP);
    for (const [nom, o] of Object.entries(this.volumes)) if (o.c && (clair || nom[0] !== 'n')) { gl.bindVertexArray(o.vao); if (clair) gl.uniform3fv(plast.u.uMat, o.mat); gl.drawElementsInstanced(gl.TRIANGLES, o.n, gl.UNSIGNED_SHORT, 0, o.c); }
    if (!q) return;
    const u = fil.u, P = this.peau, e = pas(v); gl.useProgram(fil.p); gl.uniformMatrix4fv(u.uVP, false, VP);
    gl.uniform4f(u.uCoupe, R, P.l || .075, Math.max(e * .47, .02), v); gl.uniform4f(u.uComptes, q.nB, q.nArc, q.eB, q.eC); gl.uniform4f(u.uTeinte, q.phase, q.c0, q.cPas, q.m);
    gl.uniform4f(u.uForme, ...(P.f || [0, 0, 0]), q.sens); gl.uniform3fv(u.uO, q.o); gl.uniform3fv(u.uX, q.x); gl.uniform3fv(u.uY, q.y); gl.uniform3fv(u.uZ, q.z); gl.uniform3fv(u.uP, q.p.flat()); gl.uniform3fv(u.uD, q.d); gl.uniform3fv(u.uC, q.c);
    if (clair) gl.uniform4f(u.uPlast, P.b ?? .8, P.s ?? .6, P.r ?? .35, P.q ?? 0);
    gl.bindVertexArray(this.vaoFil); gl.drawElements(gl.TRIANGLES, Math.min(SPIRES * SEG, Math.ceil(v * SEG) + 1) * COTE * 6, gl.UNSIGNED_SHORT, 0);
  }
  ecran(p) { const V = this.VP, w = V[3] * p[0] + V[7] * p[1] + V[11] * p[2] + V[15]; return [(V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12]) / w * .5 * this.l + .5 * this.l, .5 * this.h - (V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13]) / w * .5 * this.h]; }
}
const colonnes = l => new Float32Array([0, 1, 2, 3].flatMap(j => l.map(r => r[j])));

// Sur un appareil trop lent, la moitié des pixels. Si la cadence ne monte pas, la lenteur vient d'ailleurs et la netteté revient
let finesse = 1, moyenne = 16, mesures = 0, avantEssai = 0, bloque = 0, remonter = true;
function surveiller(ms) {
  if (ms > 150) return;
  moyenne += (ms - moyenne) * .05; mesures++;
  if (avantEssai) {
    if (mesures < 60) return;
    if (moyenne > avantEssai * .92) { finesse = 1; bloque = 1500; }
    avantEssai = mesures = 0;
  }
  if (bloque > 0) { bloque--; return; }
  if (mesures > 50 && moyenne > 26 && finesse > .7) { if (finesse < 1) remonter = false; avantEssai = moyenne; finesse = .7; mesures = 0; }
  if (remonter && mesures > 240 && moyenne < 18 && finesse < 1) { finesse = Math.min(1, finesse / .85); mesures = 0; }
}
// Boucle qui ne tourne que lorsque l'élément est à l'écran
function boucle(cadre, image) {
  let vu = false, id = 0, avant = 0;
  const pas = t => { id = requestAnimationFrame(pas); const dt = Math.min(.05, (t - avant) / 1000 || .016); if (avant) surveiller(t - avant); avant = t; image(dt); };
  const regler = () => { const va = vu && !document.hidden; if (va && !id) { avant = 0; id = requestAnimationFrame(pas); } else if (!va && id) { cancelAnimationFrame(id); id = 0; } };
  new IntersectionObserver(l => { vu = l[l.length - 1].isIntersecting; regler(); }, { rootMargin: '60px' }).observe(cadre);
  document.addEventListener('visibilitychange', regler);
}
const inclinaison = (a, b) => { const y = norme([Math.sin(a) * .5, 1, Math.sin(b) * .5]), x = norme(croix(y, [0, 0, 1])); return [x, y, croix(x, y)]; };

// ---------- L'arche d'une marche à l'autre ----------
const ELAN = .58, poignee = (p, q, a) => borne(a * .085, .5, 1.4) + .7 * Math.max(0, q[1] - p[1]);
// Le haut du ressort passe de A à C par-dessus B
function voler(q, v, a, eB, libre0, A, B, C, f) {
  const u = borne((f - 1 + ELAN) / ELAN), s = mele(u, doux(u), .55), cs = Math.cos(Math.PI * s), sn = Math.sin(Math.PI * s), P0 = add(B, HAUT, (v - a) * eB), libre = a * libre0, apex = P0[1] + libre * 1.55 + .25, w = sn * sn, P3 = vmele(B, s < .5 ? A : C, Math.abs(cs));
  P3[1] = mele(A[1], C[1], s) + (apex - (A[1] + C[1]) * .5) * sn; q.d = s < .5 ? horizon(add(A, B, -1)) : horizon(add(C, B, -1));
  const th = Math.PI * Math.abs(cs) ** .85, T = add([0, Math.cos(th), 0], q.d, Math.sin(th)), dist = Math.hypot(...add(P3, P0, -1)) / 3;
  q.nB = v - a; q.nArc = a; q.o = B; q.c = C; q.m = mele(.5, 1, w);
  q.p = [P0, add(P0, HAUT, mele(poignee(P0, P3, a), dist, w)), add(P3, T, -mele(poignee(P3, P0, a), dist, w)), P3];
  return q;
}
// Les spires se vident de B vers C
function verser(q, v, a, eB, B, C, f) {
  const t = borne(f / (1 - ELAN)), g = mele(t, doux(t), .5), reste = v - a, nC = reste * g, P0 = add(B, HAUT, (reste - nC) * eB), P3 = add(C, HAUT, nC * eB);
  q.nB = reste - nC; q.nArc = a; q.o = B; q.d = horizon(add(C, B, -1)); q.c = C; q.p = [P0, add(P0, HAUT, poignee(P0, P3, a)), add(P3, HAUT, poignee(P3, P0, a) + .02), P3];
  return q;
}

// ---------- L'escalier de l'accueil ----------
// Avec « jeu », il devient un niveau : jouer() lance la descente, et « jeu » reçoit l'état à chaque marche
// La scie du jeu : lame à facettes de Formes.Lame, moyeu rouge des deux côtés, fente sombre dans la marche
function lameVolume(r = .58, dents = 12, ep = .09) {
  const f = forme(), r1 = r * .78, pas = TAU / dents, P = (l, a, z) => [Math.cos(a) * l, Math.sin(a) * l, z];
  const face = (a, b, c, n, t) => { for (const p of [a, b, c]) f.i.push(sommet(f, p, n, t)); };
  for (const s of [1, -1]) for (let i = 0; i < dents; i++) {
    const a0 = i * pas, a1 = a0 + pas, z = ep * .5 * s, A = P(r1, a0, z), B = P(r1, a1, z), pointe = P(r, a0 + pas * .85, 0);
    face([0, 0, z], A, B, [0, 0, s], .84); face(A, B, pointe, norme(add([0, 0, s], P(1, a0 + pas / 2, 0), .5)), 1.26);
    if (s > 0) { face(A, P(r1, a0, -z), pointe, P(1, a0 - .6, 0), 1.26); face(B, P(r1, a1, -z), pointe, P(1, a1 + .9, 0), 1.26); }
  }
  return f;
}
function moyeuVolume() {
  const f = forme(), profil = [[.2, -.09, 1, 0], [.2, .06, 1, 0], [.2, .06, .6, .8], [.16, .09, .6, .8], [.16, .09, 0, 1], [0, .09, 0, 1]];
  tour(f, profil, 20, [0, 0, 0], 1.15); const n = f.v.length; tour(f, profil, 20, [0, 0, 0], 1.15);
  for (let k = 0; k < f.v.length; k += 8) { const s = k < n ? 1 : -1; for (const j of [k, k + 3]) { const y = f.v[j + 1]; f.v[j + 1] = f.v[j + 2]; f.v[j + 2] = y * s; } }
  return f;
}
const LONGUEUR = 40;
function escalier(cadre, toile, { peau, place, compteur, jeu, son }) {
  const m = new Moteur(toile, { carte: innerWidth < 700 ? 1024 : 1536, rayon: 6.5 });
  m.volume('marche', marcheVolume(), [.25, .45, .2]); m.volume('anneau', tour(forme(), arc(14, 0, TAU, .1, .6), 48), [.8, .6, .35]);
  m.volume('grain', boite(forme(), [.17, .17, .03], .012, 1), [.3, .5, .2]); for (let g = 0; g < 3; g++) m.volume('nuage' + g, nuageVolume(g), [0, .4, .35]);
  if (jeu) { m.volume('scie', lameVolume(), [.8, .7, .3]); m.volume('nmoyeu', moyeuVolume(), [.7, .6, .3]); m.volume('nfente', boite(forme(), [1.25, .03, .2], .014, 2), [.1, .3, 0]); }
  m.peindre(peau);
  const H = .62, P = 1.35, VOIE = 1.35, TEMPO = 1.12, A = lin(MONDE.a), B = lin(MONDE.b), BLANC = lin('#FFFFFF'), OR = lin('#FFC62E'), ACIER = lin('#D3DBEC'), ROUGE = lin('#FF3B4E'), FENTE = lin('#4A3F66');
  const J = { actif: false, debut: 0, graine: 0, anneaux: 0, touche: 0 };
  const marches = new Map();
  const cap = k => .4 * Math.sin(k * .2) + .22 * Math.sin(k * .083 + 1);
  function marche(k) {
    let s = marches.get(k); if (s) return s;
    const d = c => [Math.sin(c), 0, -Math.cos(c)], a = cap(k); let p = [0, 0, 0];
    if (marches.has(k - 1)) { const q = marches.get(k - 1); p = add(add(q.p, q.d, P), HAUT, -H); } else if (marches.has(k + 1)) { const q = marches.get(k + 1); p = add(add(q.p, d(a), -P), HAUT, H); }
    s = { k, p, d: d(a), L: [Math.cos(a), 0, Math.sin(a)], dy: 0, vy: 0, pris: 0, anneau: null, scie: null, casse: null };
    garnir(s); marches.set(k, s); return s;
  }
  function garnir(s) {
    const k = s.k, i = k - J.debut, h = hasard(k * 5 + J.graine), x = 1.02 * Math.sin(k * 1.07 + 2 * Math.sin(k * .31)); s.scie = s.casse = null;
    if (!J.actif) { s.anneau = k > 2 && hasard(k) > .3 ? x : null; return; }
    // Trois marches libres au départ, puis des scies de plus en plus fréquentes, jamais deux de suite
    const libre = i < 3 || i >= LONGUEUR, coupe = !libre && i > 5 && i % 2 === 0 && h < mele(.5, .95, i / LONGUEUR);
    s.anneau = libre || (!coupe && h > .86) ? null : x;
    if (coupe) { s.scie = x > 0 ? mele(-.95, -.35, h) : mele(.35, .95, h); s.anneau = i % 4 ? borne(s.scie - Math.sign(s.scie) * 1.35, -1.1, 1.1) : null; }
  }
  for (let k = 0; k < 14; k++) marche(k); for (let k = -1; k > -12; k--) marche(k);
  const e = { kA: -1, kB: 0, kC: 1, xA: 0, xB: 0, xC: 0, X: 0, but: 0, pont: false, temps: 0, angle: 0, c0: .12, cPas: 1 / (peau.t || 22), sens: 1, n: 11, nVu: 11, ec: 0, ecV: 0, pris: 0 };
  const grains = [], souris = { x: null, y: 0, t: -99, vx: 0, vy: 0 }; let duree = 0, orig = [0, 0, 0], pose = null, premier = true;
  const sol = (k, x) => { const s = marche(k); return add(add(s.p, s.L, x), [0, s.dy, 0]); };
  const local = p => add(p, orig, -1);

  cadre.addEventListener('pointermove', ev => { const r = toile.getBoundingClientRect(); souris.x = ev.clientX - r.left; souris.y = ev.clientY - r.top; souris.t = duree; });
  cadre.addEventListener('pointerleave', () => { souris.t = Math.min(souris.t, duree - 3.4); });

  const total = () => { let n = 0; const s = {}; for (let i = 0; i < LONGUEUR; i++) { s.k = J.debut + i; garnir(s); if (s.anneau !== null) n++; } return n; };
  function dire(fin) { jeu({ fin, spires: e.n < 2 ? 0 : e.n, anneaux: J.anneaux, total: J.total, marche: Math.max(0, Math.min(LONGUEUR, e.kC - J.debut)), longueur: LONGUEUR }); }
  function gerbe(o, n, c) { for (let j = 0; j < n; j++) { const a = j / n * TAU + hasard(j), v = 1.6 + 2.4 * hasard(j * 3); grains.push({ p: o, v: [Math.cos(a) * v, 3 + 3 * hasard(j + 5), Math.sin(a) * v], a: a * 3, w: 5 + 8 * hasard(j), t: 0, c: c || ANNEAUX[j % 6] }); } }
  const allure = () => mele(.85, 1, borne((e.kC - J.debut) / LONGUEUR));
  function finir(fin) { dire(fin); if (son) son.fin(fin === 'gagne'); J.actif = false; J.touche = 0; e.n = Math.max(e.n, 8); for (const s of marches.values()) if (s.k > e.kC) garnir(s); }
  function jouer() {
    J.actif = true; J.debut = e.kC + 1; J.graine = Math.floor(Math.random() * 997); J.anneaux = 0; J.touche = 0; J.total = total(); e.n = 8; souris.x = null; e.but = 0;
    for (const s of marches.values()) if (s.k >= e.kC) garnir(s); dire(); if (son) son.debut(e.temps);
  }
  function poserMarche() {
    if (J.actif && son) son.marche(e.temps, allure());
    const s = marche(e.kC); e.xC = e.X; e.pont = true; e.ecV += 5; s.vy = -1.5;
    if (s.anneau !== null && !s.pris && Math.abs(e.X - s.anneau) < .68) {
      s.pris = duree; e.n = Math.min(20, e.n + 1); e.pris++; e.ecV -= 7;
      const c = ANNEAUX[((s.k % 6) + 6) % 6], o = add(add(s.p, s.L, s.anneau), HAUT, .5);
      for (let j = 0; j < 14; j++) { const a = j / 14 * TAU + hasard(s.k + j), v = 1.6 + 1.8 * hasard(j * 3 + s.k); grains.push({ p: o, v: [Math.cos(a) * v, 3 + 2.4 * hasard(j + s.k * 5), Math.sin(a) * v], a: a * 3, w: 5 + 8 * hasard(j * 9), c: j % 3 ? c : j % 2 ? BLANC : ANNEAUX[j % 6], t: 0 }); }
      if (compteur && duree - souris.t < 4) compteur(e.pris);
      if (J.actif) { J.anneaux++; if (son) son.anneau(e.temps, allure()); }
    }
    if (!J.actif) return;
    if (s.scie !== null && Math.abs(e.X - s.scie) < .6) {
      gerbe(add(add(s.p, s.L, s.scie), HAUT, .5), 18, ROUGE); s.casse = { x: s.scie, t: duree }; s.scie = null; if (son) son.scie(e.temps, allure()); e.n -= 3; e.ecV += 9;
      if (e.n < 2) return finir('perdu');
    }
    if (s.k - J.debut >= LONGUEUR) { gerbe(add(s.p, HAUT, 1), 48); return finir('gagne'); }
    dire();
  }
  function echanger() {
    const v = dessinees(e.nVu), d = horizon(add(sol(e.kC, e.xC), sol(e.kB, e.xB), -1)), k = croix(d, HAUT), tourne = (x, m) => x - m * Math.floor(x / m);
    e.angle = tourne(2 * Math.atan2(k[2], k[0]) - e.angle - TAU * v, TAU); e.c0 = tourne(e.c0 + e.cPas * v, 1); e.cPas = -e.cPas; e.sens = -e.sens;
    e.kA = e.kB; e.xA = e.xB; e.kB = e.kC; e.xB = e.xC; e.kC++; e.pont = false; e.nVu = e.n;
    marche(e.kC + 12); marches.delete(e.kC - 14);
  }
  function calculer() {
    const v = dessinees(e.nVu), libre0 = pas(v), eB = libre0 * (1 - e.ec), a = Math.min(v * .72, 17), q = poseDroite(), n = Math.floor(e.temps), f = e.temps - n;
    q.phase = e.angle; q.sens = e.sens; q.c0 = e.c0; q.cPas = e.cPas; q.eB = q.eC = eB;
    const Bs = local(sol(e.kB, e.xB));
    if (!e.pont) voler(q, v, a, eB, libre0, local(sol(e.kA, e.xA)), Bs, local(sol(e.kC, e.X)), f);
    else verser(q, v, a, eB, Bs, local(sol(e.kC, e.xC)), f);
    return [q, v];
  }
  function image(dt) {
    if (!m.pret()) return;
    const g = place(); m.taille(toile.clientWidth, toile.clientHeight); if (!m.l || !m.h) return;
    duree += dt; const avant = Math.floor(e.temps); e.temps += dt * (J.actif ? allure() * 140 / 60 : TEMPO); if (J.actif && son) son.suivre(e.temps, allure());
    if (Math.floor(e.temps) > avant) { if (e.pont) echanger(); poserMarche(); }
    if (e.pont && e.temps % 1 >= 1 - ELAN) echanger();
    for (let r = dt; r > 0; r -= .008) { const h = Math.min(r, .008); e.ecV += (-e.ec * 420 - e.ecV * 17) * h; e.ec = borne(e.ec + e.ecV * h, -.5, .45); }
    for (const s of marches.values()) { s.vy += (-s.dy * 190 - s.vy * 15) * dt; s.dy += s.vy * dt; }
    // Le pointeur guide le ressort, sinon il vise tout seul le prochain anneau
    const main = souris.x !== null && (J.actif || duree - souris.t < 4), cible = marche(e.kC);
    if (J.touche && m.VP) { const p0 = m.ecran(local(cible.p)), p1 = m.ecran(local(add(cible.p, cible.L))); e.but = borne(e.but + Math.sign(p1[0] - p0[0]) * J.touche * dt * 4.5, -VOIE, VOIE); }
    else if (main && m.VP) { const p0 = m.ecran(local(cible.p)), p1 = m.ecran(local(add(cible.p, cible.L))); e.but = borne((souris.x - p0[0]) / Math.max(20, p1[0] - p0[0]), -VOIE, VOIE); }
    else if (!J.actif) e.but = cible.anneau ?? e.but * .98;
    e.X += (e.but - e.X) * (1 - Math.exp(-dt * (J.actif ? 13 : main ? 9 : 5)));
    if (premier) for (let j = 0; j < 1; j++) e.X = 0;
    // Caméra : elle glisse à vitesse constante pendant que le ressort avance par bonds
    const tc = e.temps - .15, k0 = Math.floor(tc), fr = tc - k0, c = vmele(marche(k0).p, marche(k0 + 1).p, fr), yaw = mele(cap(k0), cap(k0 + 1), fr) * .55;
    orig = marche(e.kB).p.slice();
    souris.vx += (((main ? souris.x / m.l : g.cx / m.l) - .5) * .22 - souris.vx) * (1 - Math.exp(-dt * 3)); souris.vy += (((main ? souris.y / m.h : .5) - .5) * .9 - souris.vy) * (1 - Math.exp(-dt * 3));
    const ay = yaw + souris.vx, co = Math.cos(ay), si = Math.sin(ay), tr = p => [p[0] * co - p[2] * si, p[1], p[0] * si + p[2] * co], lc = local(c);
    const vise = add(lc, [0, .75, 0]), oeil = add(lc, tr([3.9, 4.4 + souris.vy, -9.2]));
    // Décor. Sur grand écran, aucun nuage du côté du texte
    for (const s of marches.values()) {
      const p = local(add(s.p, [0, s.dy, 0])), arrive = doux((s.k - (e.temps + 9)) / 3); if (arrive >= 1) continue;
      m.poser('marche', add(p, [0, -1.6 * arrive, 0]), s.L, HAUT, s.d.map(x => -x), 1, J.actif && s.k - J.debut === LONGUEUR ? OR : s.k & 1 ? A : B, arrive);
      if (s.scie !== null || s.casse) {
        const t = s.casse ? (duree - s.casse.t) / .5 : 0, x = s.casse ? s.casse.x : s.scie, a = duree * 9.08 + s.k, c = Math.cos(a), n = Math.sin(a), e = (1 - arrive) * (1 - t * t);
        if (t < 1) {
          const o = add(add(p, s.L, x), HAUT, .16 + 2.2 * t); m.poser('scie', o, add(s.L.map(v => v * c), HAUT, n), add(s.L.map(v => -v * n), HAUT, c), s.d, e, ACIER, arrive); m.poser('nmoyeu', o, s.L, HAUT, s.d, e, ROUGE, arrive);
          if (!s.casse) m.poser('nfente', add(add(p, s.L, x), HAUT, .012), s.L, HAUT, s.d, e, FENTE, arrive);
        } else s.casse = null;
      }
      if (s.anneau !== null) {
        const t = s.pris ? (duree - s.pris) / .38 : 0; if (t < 1) { const [x, y, z] = inclinaison(.55 * Math.sin(duree * 1.7 + s.k), .5 * Math.cos(duree * 1.3 + s.k) - .5), o = local(add(add(s.p, s.L, s.anneau), HAUT, .42 + .07 * Math.sin(duree * 2.4 + s.k) + t * .9)); m.poser('anneau', o, x, y, z, (1 + .5 * t) * (1 - t * t), ANNEAUX[((s.k % 6) + 6) % 6], arrive); }
      }
      if (s.k % 2 === 0) {
        const h = hasard(s.k * 3 + 5), cote = toile.clientWidth > 900 ? 1 : s.k % 4 ? 1 : -1, l = cote * mele(3.6, 7.5, h) , x = [Math.cos(h * 9), 0, Math.sin(h * 9)];
        const o = local(add(add(s.p, s.L, l), HAUT, mele(-2.6, .7, hasard(s.k * 7)) + .12 * Math.sin(duree * .5 + s.k))); m.poser('nuage' + ((s.k / 2 % 3) + 3) % 3, o, x, HAUT, [-x[2], 0, x[0]], mele(.42, .8, hasard(s.k * 11)), BLANC, arrive);
      }
    }
    for (let j = grains.length - 1; j >= 0; j--) { const q = grains[j]; q.t += dt; if (q.t > 1.5) { grains.splice(j, 1); continue; } q.v[1] -= 9 * dt; q.p = add(q.p, q.v, dt); q.a += q.w * dt; const [x, y, z] = [[Math.cos(q.a), Math.sin(q.a), 0], [-Math.sin(q.a) * .5, Math.cos(q.a) * .5, .866], [.866 * Math.sin(q.a), -.866 * Math.cos(q.a), .5]]; m.poser('grain', local(q.p), x, y, z, Math.min(1, (1.5 - q.t) * 3), q.c); }
    const [q, v] = calculer(); m.dessiner(oeil, vise, g.px, g.cx, g.cy, q, v, add(lc, [0, 0, 0]));
    if (premier) { premier = false; cadre.classList.add('vivant'); }
  }
  toile.addEventListener('webglcontextlost', () => cadre.classList.remove('vivant'));
  if (jeu) {
    const viser = ev => { const r = toile.getBoundingClientRect(); souris.x = ev.clientX - r.left; souris.y = ev.clientY - r.top; souris.t = duree; J.touche = 0; };
    cadre.addEventListener('pointerdown', viser); cadre.addEventListener('pointermove', viser);
    const TOUCHES = { ArrowLeft: -1, ArrowRight: 1 };
    addEventListener('keydown', ev => { if (J.actif && TOUCHES[ev.key]) { ev.preventDefault(); souris.x = null; J.touche = TOUCHES[ev.key]; } });
    addEventListener('keyup', ev => { if (TOUCHES[ev.key] === J.touche) J.touche = 0; });
  }
  boucle(cadre, image);
  return { image, etat: e, moteur: m, jouer, partie: J, marche };
}

// ---------- Le ressort choisi dans l'album ----------
function vitrine(cadre, toile, peau) {
  const m = new Moteur(toile, { alpha: true, carte: 1024, rayon: 2.6 });
  m.volume('podium', podiumVolume(), [.3, .5, .25]); m.volume('grain', boite(forme(), [.13, .13, .025], .01, 1), [.3, .5, .2]);
  const ROSE = lin('#FFA9C6'), v = dessinees(9), e0 = pas(v);
  const s = { y: 0, vy: 0, ec: 0, ecV: 0, a: 0, va: .55, b: [0, 0], vb: [0, 0], but: [0, 0], tire: 0, prise: null, pret: false }, grains = [];
  function choisir(p) {
    m.peindre(p); s.y = 2.6; s.vy = 0; s.ec = -.35; s.ecV = 0; s.va = 7; if (s.pret) s.fete = true; s.pret = true;
  }
  toile.addEventListener('pointerdown', ev => { s.prise = [ev.clientX, ev.clientY]; toile.setPointerCapture(ev.pointerId); });
  toile.addEventListener('pointermove', ev => { if (!s.prise) return; const k = 150, x = (ev.clientX - s.prise[0]) / k, y = (ev.clientY - s.prise[1]) / k; s.but = [borne(x, -1.25, 1.25), 0]; s.tire = borne(y, -.8, .42); s.va = mele(s.va, x * 3, .2); });
  const lacher = () => { s.prise = null; s.but = [0, 0]; s.tire = 0; }; toile.addEventListener('pointerup', lacher); toile.addEventListener('pointercancel', lacher);
  function image(dt) {
    if (!m.pret()) return;
    m.taille(toile.clientWidth, toile.clientHeight); if (!m.l || !m.h) return;
    for (let r = dt; r > 0; r -= .008) {
      const h = Math.min(r, .008); s.vy -= 26 * h; s.y += s.vy * h;
      if (s.y < 0) { if (s.vy < -2) { s.ecV += -s.vy * 1.5; if (s.fete) { s.fete = false; const c = m.peau.k.map(lin); for (let j = 0; j < 18; j++) { const a = j / 18 * TAU, w = 1.5 + hasard(j) * 1.3; grains.push({ p: [Math.cos(a) * .7, .1, Math.sin(a) * .7], v: [Math.cos(a) * w, 3 + 2 * hasard(j * 3), Math.sin(a) * w], a, w: 6 + 6 * hasard(j * 5), c: c[j % c.length], t: 0 }); } } } s.y = 0; s.vy = s.vy < -2 ? -s.vy * .18 : 0; }
      s.ecV += (-(s.ec - s.tire) * 260 - s.ecV * (s.prise ? 22 : 9)) * h; s.ec = borne(s.ec + s.ecV * h, -.9, .5);
      for (let j = 0; j < 2; j++) { s.vb[j] += (-(s.b[j] - s.but[j]) * 130 - s.vb[j] * (s.prise ? 16 : 5)) * h; s.b[j] += s.vb[j] * h; }
    }
    s.va += (.55 - s.va) * (1 - Math.exp(-dt * 1.8)); s.a += s.va * dt;
    const q = poseDroite(), eB = e0 * (1 - s.ec), pied = v * .16, a = v - pied, H = a * eB, b = [s.b[0], 0, s.b[1]], l = Math.hypot(b[0], b[2]);
    q.x = [Math.cos(s.a), 0, Math.sin(s.a)]; q.z = [-Math.sin(s.a), 0, Math.cos(s.a)]; q.eB = q.eC = eB; q.cPas = 1 / (m.peau.t || 22); q.nB = pied; q.nArc = a; q.m = 1; q.o = [0, s.y, 0]; if (l > 1e-3) q.d = [b[0] / l, 0, b[2] / l];
    const P0 = [0, s.y + pied * eB, 0], P3 = add(add(P0, HAUT, H * (1 - .32 * l * l)), b, H * .8), T = norme(add(HAUT, b, 1.7)); q.p = [P0, add(P0, HAUT, H / 3), add(P3, T, -H / 3), P3];
    m.poser('podium', [0, 0, 0], [1, 0, 0], HAUT, [0, 0, 1], 1, ROSE);
    for (let j = grains.length - 1; j >= 0; j--) { const g = grains[j]; g.t += dt; if (g.t > 1.3) { grains.splice(j, 1); continue; } g.v[1] -= 9 * dt; g.p = add(g.p, g.v, dt); g.a += g.w * dt; const c = Math.cos(g.a), n = Math.sin(g.a); m.poser('grain', g.p, [c, n, 0], [-n * .5, c * .5, .866], [.866 * n, -.866 * c, .5], Math.min(1, (1.3 - g.t) * 3), g.c); }
    m.dessiner([0, 3.5, -9.5], [0, .82, 0], Math.min(m.h / 3.5, m.l / 3.4), m.l / 2, m.h * .5, q, v, [0, .8, 0]);
    if (!cadre.classList.contains('vivant')) cadre.classList.add('vivant');
  }
  toile.addEventListener('webglcontextlost', () => cadre.classList.remove('vivant'));
  choisir(peau); boucle(cadre, image);
  return { choisir, image };
}
// ---------- Les médailles des badges ----------
const joindre = (f, g) => { const b = f.v.length / 8; for (const x of g.v) f.v.push(x); for (const i of g.i) f.i.push(i + b); return f; };
// Normales tirées des faces, puis tournées vers l'extérieur
function lisser(f, centre = [0, 0, 0]) {
  const n = f.v.length / 8, N = new Float32Array(n * 3), P = i => f.v.slice(i * 8, i * 8 + 3); let sens = 0;
  for (let k = 0; k < f.i.length; k += 3) {
    const [a, b, c] = [f.i[k], f.i[k + 1], f.i[k + 2]], A = P(a), q = croix(add(P(b), A, -1), add(P(c), A, -1));
    for (const s of [a, b, c]) for (let j = 0; j < 3; j++) N[s * 3 + j] += q[j];
  }
  for (let i = 0; i < n; i++) sens += dot(N.slice(i * 3, i * 3 + 3), add(P(i), centre, -1));
  for (let i = 0; i < n; i++) { const m = norme([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]); for (let j = 0; j < 3; j++) f.v[i * 8 + 3 + j] = sens < 0 ? -m[j] : m[j]; }
  return f;
}
function facette(f, a, b, c, t) {
  let n = norme(croix(add(b, a, -1), add(c, a, -1))); if (dot(n, add(add(a, b), c)) < 0) n = n.map(x => -x);
  f.i.push(sommet(f, a, n, t), sommet(f, b, n, t), sommet(f, c, n, t));
}
// Contours : t fait le tour de 0 à 1, s vaut 1 au bord
const cercle = t => [Math.sin(t * TAU), Math.cos(t * TAU)];
const denteler = (n, creux) => (t, s) => { const r = 1 + creux * Math.cos(n * t * TAU) * doux((s - .8) / .2); return cercle(t).map(v => v * r); };
// Moitié droite en deux courbes, du haut vers la pointe, puis la même en miroir
function blason(...courbes) {
  const p = []; for (const [a, b, c] of courbes) for (let i = 0; i < 24; i++) { const t = i / 24, q = 1 - t; p.push([0, 1].map(j => q * q * a[j] + 2 * q * t * b[j] + t * t * c[j])); }
  const bas = courbes[courbes.length - 1][2], tout = [...p, bas, ...p.slice(1).reverse().map(([x, y]) => [-x, y])];
  return t => { const u = t * tout.length % tout.length, i = Math.floor(u), a = tout[i], b = tout[(i + 1) % tout.length]; return [mele(a[0], b[0], u - i), mele(a[1], b[1], u - i)]; };
}
const ECU = blason([[0, 1], [.36, .74], [.88, .76]], [[.88, .76], [1, -.4], [0, -1.16]]), GOUTTE = blason([[0, 1], [.95, 1], [.95, .1]], [[.95, .1], [.95, -.5], [0, -1.16]]);
const BORD = [[0, .07], [.74, .07], [.74, .07], [.785, .155], [.82, .18], [.9, .18], [.95, .16], [.985, .11], [1, .04]];
function plaque(contour, bord = BORD, seg = 96) {
  const profil = [...bord, ...bord.slice().reverse().map(([s, z]) => [s, -z])], f = forme(), N = profil.length;
  for (let a = 0; a < seg; a++) for (const [s, z] of profil) { const [x, y] = contour(a / seg, s); sommet(f, [x * s, y * s, z], HAUT); }
  for (let a = 0; a < seg; a++) for (let j = 0; j < N - 1; j++) { const k = a * N + j, l = (a + 1) % seg * N + j; f.i.push(k, k + 1, l, k + 1, l + 1, l); }
  return lisser(f);
}
function etoileVolume() {
  const f = forme(), P = Array.from({ length: 10 }, (_, i) => cercle(i / 10).map(v => v * (i % 2 ? .29 : .6)));
  for (const g of [1, -1]) for (let i = 0; i < 10; i++) facette(f, [...P[i], .06 * g], [...P[(i + 1) % 10], .06 * g], [0, 0, .24 * g], i % 2 ? .8 : 1.08);
  return f;
}
function gemmeVolume(contour, n = 12) {
  const f = forme(), tour = (s, z, d) => Array.from({ length: n }, (_, i) => [...contour((i + d) / n % 1, 0).map(v => v * s), z]); let k = 0;
  for (const g of [1, -1]) {
    const A = tour(.77, .08 * g, 0), B = tour(.47, .3 * g, .5), t = () => mele(.5, 1.5, hasard(++k));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; facette(f, A[i], A[j], B[i], t()); facette(f, B[i], A[j], B[j], t()); facette(f, B[i], B[j], [0, 0, .33 * g], t()); }
  }
  return f;
}
// Plumes d'une paire d'ailes : départ x, y, angle, longueur, largeur
function ailesVolume() {
  const f = forme();
  [[.5, .22, 1.08, 1.02, .17], [.6, .1, .78, 1.02, .17], [.62, -.06, .47, .92, .16], [.6, -.22, .14, .74, .145], [.52, -.38, -.2, .56, .125]].forEach(([x, y, a, l, e], i) => {
    for (const c of [1, -1]) {
      const g = boule(forme(), [0, 0, 0], 1, 14), C = Math.cos(a), S = Math.sin(a);
      for (let k = 0; k < g.v.length; k += 8) {
        const [u, v, w] = [g.v[k + 1], g.v[k], g.v[k + 2]], le = (u + 1) / 2 * l, la = v * e * (1 + .22 * u);
        g.v.splice(k, 3, c * (x + C * le - S * la), y + S * le + C * la + .16 * le * le, w * .1); g.v[k + 6] = i % 2 ? .84 : 1;
      }
      const m = (l / 2); joindre(f, lisser(g, [c * (x + C * m), y + S * m + .16 * m * m, 0]));
    }
  });
  return f;
}
function couronneVolume() {
  const f = tour(forme(), [[.3, -.02, -1, 0], [.3, -.02, 0, -1], [.36, -.02, 0, -1], [.36, -.02, 1, 0], [.36, .1, 1, 0], [.36, .1, 0, 1], [.3, .1, 0, 1], [.3, .1, -1, 0], [.3, -.02, -1, 0]], 28);
  for (let j = 0; j < 6; j++) { const a = (j + .5) / 6 * TAU, o = [Math.cos(a) * .33, .08, Math.sin(a) * .33]; tour(f, [[.11, 0, .93, .37], [0, .28, .93, .37]], 10, o); boule(f, add(o, HAUT, .3), .062, 10); }
  return f;
}
// Un seul canevas pour toutes les médailles. place() rend le centre de chacune dans le canevas et px, la taille d'une unité
function badges(cadre, toile, { place, cases }) {
  const m = new Moteur(toile, { alpha: true, carte: 2048, rayon: 13 }), METAL = [.95, .62, .5], gl = m.gl;
  m.volume('rond', plaque(cercle), METAL); m.volume('feston', plaque(denteler(20, .055)), METAL); m.volume('soleil', plaque(denteler(14, .13), [[0, .02], [.8, .1], [.94, .08], [1, .02]], 168), METAL);
  m.volume('ecu', plaque(ECU), METAL); m.volume('goutte', plaque(GOUTTE), METAL); m.volume('etoile', etoileVolume(), METAL);
  m.volume('taille', gemmeVolume(ECU), [1.1, .85, .6]); m.volume('perle', gemmeVolume(GOUTTE), [1.1, .85, .6]);
  m.volume('ailes', ailesVolume(), [.45, .55, .35]); m.volume('couronne', couronneVolume(), METAL);
  const or = '#FFC23A', MEDAILLES = [
    [1.24, ['rond', '#D98A5C'], ['etoile', '#F2AE84']],
    [1.2, ['feston', '#CDD5E3'], ['etoile', '#EEF2FA']],
    [1.12, ['soleil', '#FFAE1F', 1.16], ['rond', or, .96], ['etoile', '#FFDD6B', .96]],
    [.98, ['ecu', or], ['taille', '#FF2447'], ['ailes', '#FFCF55']],
    [.98, ['ecu', '#C9D6EC'], ['taille', '#1F5BFF'], ['ailes', '#4C9DFF']],
    [.98, ['goutte', or], ['perle', '#12C55A'], ['ailes', '#4FD67E'], ['couronne', or]],
    [.98, ['goutte', or], ['perle', '#4CC9FF'], ['ailes', '#A66BFF'], ['couronne', or]]
  ].map(([e, ...pieces]) => ({ e, pieces: pieces.map(([nom, c, k = 1]) => [nom, lin(c), k]), elan: 5, saut: 0, vs: 0 }));
  MEDAILLES.forEach((d, i) => { d.a = -i * .5; });
  const lancer = i => { const d = MEDAILLES[i]; d.elan = 9; if (d.saut < .02) d.vs = 2.6; };
  cases.forEach((c, i) => { c.addEventListener('pointerenter', () => lancer(i)); c.addEventListener('pointerdown', () => lancer(i)); });
  let duree = 0, net = false;
  function image(dt) {
    if (!m.pret()) return;
    if (!net) { net = true; gl.useProgram(m.plast.p); gl.uniform3f(m.plast.u.uBrume, 500, 900, 0); }
    m.taille(toile.clientWidth, toile.clientHeight); if (!m.l || !m.h) return;
    duree += dt; const g = place();
    MEDAILLES.forEach((d, i) => {
      // Elle ralentit de face et file de profil, sans jamais s'arrêter
      d.a += dt * (1.15 + d.elan); d.elan *= Math.exp(-dt * 1.9);
      d.vs -= 11 * dt; d.saut += d.vs * dt; if (d.saut < 0) { d.saut = 0; d.vs = d.vs < -1 ? -d.vs * .35 : 0; }
      const a = d.a - .3 * Math.sin(2 * d.a), C = Math.cos(a), S = Math.sin(a), e = d.e;
      const p = [(g.p[i][0] - m.l / 2) / g.px, (m.h / 2 - g.p[i][1]) / g.px + d.saut + .035 * Math.sin(duree * 1.8 + i), 0];
      for (const [nom, c, k] of d.pieces) m.poser(nom, nom === 'couronne' ? add(p, HAUT, 1.0 * e) : p, [C, 0, S], HAUT, [-S, 0, C], e * k, c);
    });
    m.dessiner([0, 5, -58], [0, 0, 0], g.px, m.l / 2, m.h / 2, null, 0, [0, 0, 0]);
    if (!cadre.classList.contains('vivant')) cadre.classList.add('vivant');
  }
  toile.addEventListener('webglcontextlost', () => cadre.classList.remove('vivant'));
  boucle(cadre, image);
  return { image, lancer };
}

// ---------- Le ressort qui passe d'une section à la suivante ----------
// liste : { cadre, toile, peau, mesure() }. mesure() rend n marches, large et haut en pixels, marge au-dessus, part (l'avancée du défilement de 0 à 1), et si besoin px (pixels par unité, le ressort a un diamètre d'une unité) et dessus (hauteur du pied sous le bord de la marche)
function passages(liste, { touche } = {}) {
  const m = new Moteur(document.createElement('canvas'), { alpha: true, carte: 1024, rayon: 2.6 }), v = 13, a = v * .72, libre0 = pas(v); let peinte = null, lMax = 0, hMax = 0;
  m.toile.addEventListener('webglcontextlost', () => liste.forEach(s => s.toile.remove()));
  function pose(T, H, peau, P) {
    const n = Math.floor(T), f = T - n, pont = n > 0 && f < 1 - ELAN, q = poseDroite(), sol = j => [(j - n) * P, -(j - n) * H, 0], tourne = (x, k) => x - k * Math.floor(x / k);
    let angle = 0, c0 = .12, cPas = 1 / (peau.t || 22), sens = 1;
    for (let j = pont ? n - 1 : n; j > 0; j--) { angle = tourne(Math.PI - angle - TAU * v, TAU); c0 = tourne(c0 + cPas * v, 1); cPas = -cPas; sens = -sens; }
    const eB = pont ? libre0 * (1 - .3 * Math.sin(Math.PI * f / (1 - ELAN)) ** 2) : libre0;
    q.phase = angle; q.sens = sens; q.c0 = c0; q.cPas = cPas; q.eB = q.eC = eB;
    return pont ? verser(q, v, a, eB, sol(n - 1), sol(n), f) : voler(q, v, a, eB, libre0, sol(n - 1), sol(n), sol(n + 1), f);
  }
  for (const s of liste) {
    const ctx = s.toile.getContext('2d'); let T = 1 + 1 - ELAN, vu = '', pied = -9;
    boucle(s.cadre, dt => {
      if (!m.pret()) return;
      const g = s.mesure(), but = Math.floor(1 + g.part * (g.n + 1.999)) + 1 - ELAN + 1e-4, reste = but - T, pas = Math.min(Math.abs(reste) * 6 + .4, 3.6) * dt;
      T = Math.abs(reste) <= pas ? but : T + Math.sign(reste) * pas;
      const l = s.toile.clientWidth, h = s.toile.clientHeight, d = Math.min(2, Math.max(1.5, devicePixelRatio || 1)), cle = [T.toFixed(4), l, h, d].join(); if (cle === vu || !l) return; vu = cle;
      if (s.toile.width !== Math.round(l * d) || s.toile.height !== Math.round(h * d)) { s.toile.width = Math.round(l * d); s.toile.height = Math.round(h * d); }
      const px = g.px || g.large / 1.35, P = g.large / px, n = Math.floor(T), x = (n - 2 + .5) * g.large, y = g.marge + (n - 2) * g.haut + (g.dessus ?? g.haut * .25);
      if (n !== pied) { pied = n; if (touche && T !== but) touche(s, n - 2); }
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, l, h);
      if (n - 2 >= g.n || n < 2 && T === but) return;
      m.taille(lMax = Math.max(lMax, Math.ceil((2 * P + 1.6) * px)), hMax = Math.max(hMax, Math.ceil(3.6 * px))); if (peinte !== s.peau) m.peindre(peinte = s.peau); m.dessiner([0, 12, -40], [0, 2.4, 0], px, m.l / 2, .7 * px, pose(T, g.haut / px, s.peau, P), v, [0, .5, 0]);
      // L'ombre du pied, posée sur la marche
      const f = T - n, vol = f < 1 - ELAN ? f / (1 - ELAN) : 1;
      for (const [dx, dy, o] of [[-g.large, -g.haut, 1 - vol], [0, 0, 1]]) if (o > .01) { ctx.fillStyle = `rgba(43, 26, 85, ${.22 * o})`; ctx.beginPath(); ctx.ellipse(x + dx, y + dy + 1, px * .62, px * .115, 0, 0, TAU); ctx.fill(); }
      ctx.drawImage(m.toile, x - m.l / 2, y - 3.04 * px, m.l, m.h);
    });
  }
}
return { escalier, vitrine, badges, passages };
})();

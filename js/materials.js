// Material Manager library on wheel parts.
// Every material uses the library's own values (colour, metal, roughness, clear coat, sheen, thin film, glow).
// The surface patterns are re-drawn here as small seamless tiles, a simpler form than the Material Manager's own baked textures.
import * as THREE from 'three';
import { GROUPS, PATTERNS, ROWS } from './matlib.js';

export const LIB = ROWS.map((r) => ({
  id: r[0], name: r[1], group: GROUPS[r[2]], color: r[3], metal: r[4], rough: r[5], coat: r[6], coatRough: r[7], sheen: r[8], sheenColor: r[9],
  film: r[10], filmNm: r[11], pattern: PATTERNS[r[12]], amount: r[13], color2: r[14], bump: r[15], scale: r[16], trans: r[17], emit: r[18], glow: r[19],
}));
export const byId = new Map(LIB.map((m) => [m.id, m]));

// which drawing routine each of the library's 33 pattern names uses
const KIND = {
  none: 'none', brushed: 'brushed', flakes: 'flakes', spangle: 'flakes', carbon: 'carbon', weave: 'carbon',
  pitted: 'pitted', leather: 'pitted', wrinkles: 'pitted', cracks: 'pitted', bark: 'pitted', stones: 'pitted', cells: 'pitted', scales: 'pitted', armour: 'pitted',
  ribs: 'bands', stripes: 'bands', strata: 'bands', wood: 'bands', veins: 'bands', ripples: 'bands',
  grid: 'grid', mesh: 'grid', tiles: 'grid', brick: 'grid', motif: 'grid',
};
const S = 256;
const hash = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// value noise that repeats every nu x nv cells, so every tile is seamless
function noise(u, v, nu, seed, nv = nu) {
  const x = u * nu, y = v * nv, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), wu = (i) => ((i % nu) + nu) % nu, wv = (i) => ((i % nv) + nv) % nv;
  const a = hash(wu(x0), wv(y0), seed), b = hash(wu(x0 + 1), wv(y0), seed), c = hash(wu(x0), wv(y0 + 1), seed), d = hash(wu(x0 + 1), wv(y0 + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (u, v, n, seed) => 0.5 * noise(u, v, n, seed) + 0.25 * noise(u, v, n * 2, seed + 1) + 0.15 * noise(u, v, n * 4, seed + 2) + 0.1 * noise(u, v, n * 8, seed + 3);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Per texel: h = height 0..1, m = how much of colour2 shows, r = roughness offset, plus an optional extra normal tilt.
const DRAW = {
  brushed(u, v) { const g = 0.55 * noise(u, v, 3, 5, 128) + 0.45 * noise(u, v, 6, 9, 256); return { h: g, m: (g - 0.5) * 0.5, r: (g - 0.5) * 0.25 }; },
  flakes(u, v) { const g = hash(Math.floor(u * 128), Math.floor(v * 128), 11); return { h: 0.5, m: g > 0.82 ? 0.6 : 0, r: (g - 0.5) * 0.3, nx: (hash(Math.floor(u * 128), Math.floor(v * 128), 12) - 0.5) * 0.6, ny: (hash(Math.floor(u * 128), Math.floor(v * 128), 13) - 0.5) * 0.6 }; },
  carbon(u, v) {
    const n = 24, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const warp = ((i + j) % 4 + 4) % 4 < 2, t = warp ? fx : fy, round = Math.sin(Math.PI * t), edge = Math.min(fx, fy, 1 - fx, 1 - fy);
    return { h: 0.35 + 0.65 * round * sm(0, 0.08, edge), m: warp ? 0.75 : 0.1, r: warp ? -0.08 : 0.08 };
  },
  pitted(u, v) { const g = fbm(u, v, 12, 21), pit = sm(0.52, 0.7, noise(u, v, 40, 27)); return { h: 0.75 * g + 0.25 - 0.5 * pit, m: pit * 0.8 + (g - 0.5) * 0.5, r: pit * 0.2 }; },
  bands(u, v) { const w = fbm(u, v, 4, 31), b = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (v * 12 + w * 1.5)); return { h: b, m: b, r: (b - 0.5) * 0.15 }; },
  grid(u, v) { const n = 8, fx = u * n - Math.floor(u * n), fy = v * n - Math.floor(v * n), e = Math.min(fx, fy, 1 - fx, 1 - fy), line = 1 - sm(0.02, 0.07, e); return { h: 1 - line, m: line, r: line * 0.2 }; },
  noise(u, v) { const g = fbm(u, v, 6, 41), f = noise(u, v, 96, 47); return { h: 0.6 * g + 0.4 * f, m: sm(0.5, 0.7, g) * 0.55 + (f - 0.5) * 0.2, r: (g - 0.5) * 0.3 }; },
};

const cache = new Map();
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toLin = (c) => Math.pow(c / 255, 2.2), toSrgb = (l) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, l)), 1 / 2.2));

// Seamless colour, normal and roughness/metal tiles for one library material (null for a plain one).
export function tilesFor(m, anisotropy = 4) {
  const kind = KIND[m.pattern] || 'noise';
  if (kind === 'none') return null;
  if (cache.has(m.id)) return cache.get(m.id);
  const draw = DRAW[kind], c1 = rgb(m.color).map(toLin), c2 = rgb(m.color2).map(toLin);
  const H = new Float32Array(S * S), col = new Uint8Array(S * S * 4), nrm = new Uint8Array(S * S * 4), orm = new Uint8Array(S * S * 4), tilt = new Float32Array(S * S * 2);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const t = draw((i + 0.5) / S, (j + 0.5) / S), o = (j * S + i) * 4, k = Math.min(1, Math.max(0, t.m * m.amount));
    H[j * S + i] = t.h; tilt[(j * S + i) * 2] = t.nx || 0; tilt[(j * S + i) * 2 + 1] = t.ny || 0;
    for (let q = 0; q < 3; q++) col[o + q] = toSrgb(c1[q] + (c2[q] - c1[q]) * k);
    col[o + 3] = 255;
    orm[o] = 255; orm[o + 1] = Math.round(255 * Math.min(1, Math.max(0.02, m.rough + t.r * (0.4 + m.amount)))); orm[o + 2] = Math.round(255 * m.metal); orm[o + 3] = 255;
  }
  const strength = (kind === 'brushed' ? 1.2 : kind === 'carbon' ? 3 : 5) * (0.25 + m.bump);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const w = (a) => (a + S) % S, o = (j * S + i) * 4;
    const sx = (H[j * S + w(i + 1)] - H[j * S + w(i - 1)]) * strength + tilt[(j * S + i) * 2] * m.amount;
    const sy = (H[w(j + 1) * S + i] - H[w(j - 1) * S + i]) * strength + tilt[(j * S + i) * 2 + 1] * m.amount;
    const l = Math.hypot(sx, sy, 1);
    nrm[o] = Math.round((-sx / l) * 127.5 + 127.5); nrm[o + 1] = Math.round((-sy / l) * 127.5 + 127.5); nrm[o + 2] = Math.round((1 / l) * 127.5 + 127.5); nrm[o + 3] = 255;
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = anisotropy; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  };
  const set = { map: mk(col, true), normalMap: mk(nrm, false), orm: mk(orm, false) };
  cache.set(m.id, set);
  return set;
}

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap'];
export function clearLibrary(mat) {
  for (const s of SLOTS) mat[s] = null;
  for (const t of mat.userData.libTex || []) t.dispose();
  mat.userData.libTex = null; mat.userData.lib = null;
  mat.sheen = 0; mat.iridescence = 0; mat.emissive.setHex(0); mat.emissiveIntensity = 0; mat.transparent = false; mat.opacity = 1; mat.depthWrite = true;
}

// Put a library material on a MeshPhysicalMaterial. `repeat` = tiles per UV unit (the parts' UVs are in metres).
export function applyLibrary(mat, m, repeat, anisotropy) {
  clearLibrary(mat);
  const t = tilesFor(m, anisotropy);
  if (t) {
    const own = [t.map, t.normalMap, t.orm].map((src) => { const c = src.clone(); c.repeat.set(repeat, repeat); c.needsUpdate = true; return c; });
    mat.map = own[0]; mat.normalMap = own[1]; mat.roughnessMap = mat.metalnessMap = own[2];
    mat.userData.libTex = own;
    mat.color.setHex(0xffffff); mat.roughness = 1; mat.metalness = 1;
  } else { mat.color.set(m.color); mat.roughness = Math.max(0.02, m.rough); mat.metalness = m.metal; }
  mat.clearcoat = m.coat; mat.clearcoatRoughness = m.coatRough || 0.06;
  mat.sheen = m.sheen; mat.sheenColor.set(m.sheenColor); mat.sheenRoughness = 0.5;
  mat.iridescence = m.film; mat.iridescenceIOR = 1.6; mat.iridescenceThicknessRange = [m.filmNm * 0.6, m.filmNm * 1.2];
  if (m.glow > 0) { mat.emissive.set(m.emit); mat.emissiveIntensity = Math.min(3, m.glow); }
  if (m.trans > 0.5) { mat.transparent = true; mat.opacity = 0.45; mat.depthWrite = false; }
  mat.userData.lib = m.id;
  mat.needsUpdate = true;
}

export function luminance(hex) { const [r, g, b] = rgb(hex).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

// Words in the query must all appear in the name, group or id; best-known materials first (library order).
export function search(q, limit = 40) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), out = [];
  for (const m of LIB) {
    const hay = (m.name + ' ' + m.group + ' ' + m.id).toLowerCase();
    if (words.every((w) => hay.includes(w))) { out.push(m); if (out.length >= limit) break; }
  }
  return out;
}

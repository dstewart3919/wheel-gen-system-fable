// Procedural tire: spline cross-section, tread cut into the mesh, matching normal + shade maps, sidewall lettering.
import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, revolve } from './geo.js';

const wrap = (x) => x - Math.round(x);
const tri = (x) => 4 * Math.abs(x - Math.floor(x) - 0.5) - 1;
// 0 inside a groove of width w centred on d = 0, 1 outside; e is the edge softness
const cut = (d, w, e) => smoothstep(w / 2 - e / 2, w / 2 + e / 2, Math.abs(d));
const SMAX = 1.5; // texture covers s in [-SMAX, SMAX]; s = 1 is the tread edge

// Each pattern returns [major, fine] heights (1 = tread surface, 0 = groove floor).
// a: position within one pitch 0..1, s: across the tread -1..1 (beyond 1 = shoulder), q: edge softness.
export const TREADS = {
  // q.k converts a lateral distance (in half tread widths) into pitches, so slopes below are tan(angle).
  sport(a, s, q) {
    const x = Math.abs(s);
    let m = Math.min(cut(x - 0.13, 0.1, q.eS), cut(x - 0.5, 0.085, q.eS));
    if (x > 0.2 && x < 0.5) m = Math.min(m, Math.max(cut(wrap(a - q.k * 0.6 * (x - 0.13)), 0.13, q.eA), 1 - smoothstep(0.27 - q.eS, 0.27 + q.eS, x)));
    else if (x >= 0.5) m = Math.min(m, cut(wrap(a - q.k * (0.222 + 0.2 * (x - 0.5))), 0.18, q.eA));
    return [m, 1];
  },
  touring(a, s, q) {
    const x = Math.abs(s);
    let m = Math.min(cut(x - 0.2, 0.08, q.eS), cut(x - 0.58, 0.07, q.eS));
    if (x > 0.6) m = Math.min(m, cut(wrap(a - q.k * 0.15 * (x - 0.6)), 0.16, q.eA));
    const f = x < 0.58 ? cut(wrap(2 * a - q.k * s), 0.1, q.eA * 2) : cut(wrap(2 * a + 0.5 - q.k * 0.3 * (x - 0.6)), 0.1, q.eA * 2);
    return [m, f];
  },
  allTerrain(a, s, q) {
    const x = Math.abs(s), sg = s < 0 ? -1 : 1, zig = 0.045 * tri(a);
    let m = Math.min(cut(s - zig, 0.07, q.eS), cut(x - 0.36 - zig * 0.8, 0.085, q.eS), cut(x - 0.7 + zig * 0.6, 0.085, q.eS));
    if (x < 0.36) m = Math.min(m, cut(wrap(a - 0.25 * sg - q.k * 0.3 * s), 0.24, q.eA));
    else if (x < 0.7) m = Math.min(m, cut(wrap(a - 0.5 + q.k * 0.25 * x), 0.26, q.eA));
    else m = Math.min(m, cut(wrap(a - 0.1), 0.3, q.eA));
    return [m, cut(wrap(2 * a + q.k * 0.4 * s + 0.25), 0.1, q.eA * 2)];
  },
  mud(a, s, q) {
    const x = Math.abs(s), off = s > 0 ? 0.5 : 0;
    let m = Math.min(cut(s - 0.1 * tri(a), 0.11, q.eS), cut(x - 0.6 - 0.05 * tri(a + 0.25), 0.15, q.eS));
    if (x < 0.6) m = Math.min(m, cut(wrap(a - q.k * 0.45 * x - off), 0.4, q.eA));
    else m = Math.min(m, cut(wrap(a - off - 0.25), 0.46, q.eA));
    return [m, 1];
  },
  slick() { return [1, 1]; },
  semi(a, s, q) {
    const x = Math.abs(s);
    let m = cut(x - 0.3, 0.09, q.eS);
    const inZone = smoothstep(0.45 - q.eS, 0.45 + q.eS, x) * (1 - smoothstep(0.95 - q.eS, 0.95 + q.eS, x));
    m = Math.min(m, Math.max(cut(wrap(a - q.k * 0.5 * (x - 0.42)), 0.2, q.eA), 1 - inZone));
    return [m, 1];
  },
  winter(a, s, q) {
    const x = Math.abs(s);
    let m = Math.min(cut(x - 0.2 - 0.03 * tri(2 * a), 0.07, q.eS), cut(x - 0.58 - 0.03 * tri(2 * a + 0.5), 0.07, q.eS));
    m = Math.min(m, x > 0.2 ? cut(wrap(a - q.k * 0.35 * x), 0.16, q.eA) : cut(wrap(a + 0.5), 0.1, q.eA));
    return [m, cut(wrap(5 * a + 0.25 * tri(6 * s)), 0.3, q.eA * 5)];
  },
};
const fadeEnd = (pattern) => (pattern === 'mud' ? 1.45 : pattern === 'allTerrain' ? 1.32 : 1.2);

// ---- cross-section ----
function crossSection(L, P, nT, nS) {
  const { Rr, rimW, W, H, Rt } = L;
  const sq = P.shoulder;
  const tw = W * lerp(0.72, 0.86, sq);
  const crown = lerp(0.016, 0.005, sq) * (W / 0.245);
  const c = [
    [0, Rt],
    [tw * 0.28, Rt - crown * 0.3],
    [tw / 2, Rt - crown],
    [W / 2 * lerp(0.93, 0.985, sq), Rt - crown - H * lerp(0.2, 0.12, sq)],
    [W / 2, Rr + H * 0.52],
    [lerp(W / 2, rimW / 2 + 0.012, 0.55), Rr + H * 0.24],
    [rimW / 2 + 0.009, Rr + 0.021],
    [rimW / 2 - 0.001, Rr + 0.013],
    [rimW / 2 - 0.004, Rr + 0.0005],
  ];
  const curve = new THREE.CatmullRomCurve3(c.map((p) => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal');
  const tEdge = 2 / (c.length - 1);
  const half = [];
  // tread: even steps in z
  const hT = Math.max(2, Math.round(nT / 2));
  for (let k = 0; k <= hT; k++) {
    const z = (k / hT) * (tw / 2);
    let lo = 0, hi = tEdge;
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (curve.getPoint(mid).x < z) lo = mid; else hi = mid; }
    const p = curve.getPoint((lo + hi) / 2);
    half.push({ z, r: p.y, s: z / (tw / 2) });
  }
  // sidewall: dense by arc length near the shoulder, coarser below
  const dense = [];
  for (let i = 0; i <= 240; i++) { const p = curve.getPoint(lerp(tEdge, 1, i / 240)); dense.push([p.x, p.y]); }
  const acc = [0];
  for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = acc[acc.length - 1];
  const dz = (tw / 2) / hT;
  const Ls = Math.min(0.5 * (tw / 2), total * 0.45);
  const stops = [];
  for (let d = dz; d < Ls; d += dz) stops.push(d);
  for (let i = 0; i <= nS; i++) stops.push(lerp(Ls, total, i / nS));
  let k = 0;
  for (const d of stops) {
    while (k < acc.length - 2 && acc[k + 1] < d) k++;
    const t = clamp((d - acc[k]) / Math.max(1e-9, acc[k + 1] - acc[k]), 0, 1);
    half.push({ z: lerp(dense[k][0], dense[k + 1][0], t), r: lerp(dense[k][1], dense[k + 1][1], t), s: 1 + d / (tw / 2), arc: d / total });
  }
  return { half, tw, sideArc: total };
}

export function buildTire(L, P, Q) {
  const pitches = P.pitches;
  const kSeg = clamp(Math.round(Q.tireSegs / pitches), 3, 12);
  const segs = pitches * kSeg;
  const { half, tw, sideArc } = crossSection(L, P, Q.treadCols, Q.sideCols);
  // front bead -> crown -> back bead, so faces point outward
  const prof = [];
  for (let i = half.length - 1; i >= 0; i--) prof.push({ z: half[i].z, r: half[i].r, s: half[i].s });
  for (let i = 1; i < half.length; i++) prof.push({ z: -half[i].z, r: half[i].r, s: -half[i].s });
  const n = prof.length;
  for (let i = 0; i < n; i++) {
    const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)];
    const tr = b.r - a.r, tz = b.z - a.z, l = Math.hypot(tr, tz) || 1;
    prof[i].nr = -tz / l; prof[i].nz = tr / l;
  }
  const pat = TREADS[P.tread] || TREADS.sport;
  const depth = P.tread === 'slick' ? 0 : P.treadDepth / 1000;
  const fEnd = fadeEnd(P.tread);
  const pitchLen = (TAU * L.Rt) / pitches;
  const q = { eS: (tw / Math.max(2, Q.treadCols)) / (tw / 2), eA: 1 / kSeg, k: (tw / 2) / pitchLen };
  const cols = segs + 1;
  const pos = new Float32Array(n * cols * 3), uv = new Float32Array(n * cols * 2), nor = new Float32Array(n * cols * 3);
  for (let j = 0; j < cols; j++) {
    const th = (j / segs) * TAU, cs = Math.cos(th), sn = Math.sin(th);
    const a = (j % kSeg) / kSeg;
    for (let i = 0; i < n; i++) {
      const p = prof[i], x = Math.abs(p.s);
      let d = 0;
      if (depth > 0 && x < fEnd) d = depth * (1 - smoothstep(1.02, fEnd, x)) * (1 - pat(a, p.s, q)[0]);
      const r = p.r - d * p.nr, z = p.z - d * p.nz;
      const o = (j * n + i) * 3;
      pos[o] = r * cs; pos[o + 1] = r * sn; pos[o + 2] = z;
      // shade from the smooth carcass; the normal map supplies the crisp groove walls
      nor[o] = p.nr * cs; nor[o + 1] = p.nr * sn; nor[o + 2] = p.nz;
      uv[(j * n + i) * 2] = j / kSeg;
      uv[(j * n + i) * 2 + 1] = p.s / (2 * SMAX) + 0.5;
    }
  }
  const idx = new Uint32Array(segs * (n - 1) * 6);
  let o = 0;
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[o++] = a; idx[o++] = b; idx[o++] = c; idx[o++] = b; idx[o++] = d; idx[o++] = c;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));

  // sidewall lettering band (front side), floated a hair off the rubber
  const side = half.filter((p) => p.arc !== undefined && p.arc > 0.42 && p.r > L.Rr + 0.03);
  let letters = null, bandLen = 0, bandR = 0;
  if (side.length >= 3) {
    const band = [];
    for (let i = side.length - 1; i >= 0; i--) band.push(side[i]); // bead side first -> faces point outward (+z)
    const pr = band.map((p, i) => {
      const a = band[Math.max(0, i - 1)], b = band[Math.min(band.length - 1, i + 1)];
      const tr = b.r - a.r, tz = b.z - a.z, l = Math.hypot(tr, tz) || 1;
      return [p.r + (-tz / l) * 0.0006, p.z + (tr / l) * 0.0006];
    });
    for (let i = 1; i < pr.length; i++) bandLen += Math.hypot(pr[i][0] - pr[i - 1][0], pr[i][1] - pr[i - 1][1]);
    bandR = (pr[0][0] + pr[pr.length - 1][0]) / 2;
    letters = revolve(pr, 144, { crease: 0, flip: false, uv: (v, u) => [2 * (1 - u), v] });
  }
  return { geometry: g, letters, bandLen, bandR, tw, pitchLen };
}

// Normal map + groove shading for one tread pitch (tiles around the tire).
export function treadMaps(pattern, depth, pitchLen, tw, size = 512) {
  const TW = size, TH = size;
  const pat = TREADS[pattern] || TREADS.sport;
  const fEnd = fadeEnd(pattern);
  const q = { eS: 0.016, eA: clamp(0.0016 / pitchLen, 0.02, 0.09), k: (tw / 2) / pitchLen };
  const Hh = new Float32Array(TW * TH);
  for (let j = 0; j < TH; j++) {
    const s = (((j + 0.5) / TH) * 2 - 1) * SMAX, x = Math.abs(s);
    const fade = pattern === 'slick' ? 0 : 1 - smoothstep(1.02, fEnd, x);
    for (let i = 0; i < TW; i++) {
      let h = 1;
      if (fade > 0) { const [m, f] = pat((i + 0.5) / TW, s, q); h = 1 - fade * (1 - Math.min(m, 1 - 0.45 * (1 - f))); }
      Hh[j * TW + i] = h;
    }
  }
  const nrm = new Uint8Array(TW * TH * 4), col = new Uint8Array(TW * TH * 4);
  const ku = (depth * TW) / (2 * pitchLen), kv = (depth * TH) / (2 * SMAX * tw);
  const strength = 0.9;
  for (let j = 0; j < TH; j++) {
    const j0 = Math.max(0, j - 1), j1 = Math.min(TH - 1, j + 1);
    for (let i = 0; i < TW; i++) {
      const i0 = (i + TW - 1) % TW, i1 = (i + 1) % TW;
      const sx = (Hh[j * TW + i1] - Hh[j * TW + i0]) * ku * strength;
      const sy = (Hh[j1 * TW + i] - Hh[j0 * TW + i]) * kv * strength;
      const l = Math.hypot(sx, sy, 1), o = (j * TW + i) * 4;
      nrm[o] = Math.round((-sx / l) * 127.5 + 127.5);
      nrm[o + 1] = Math.round((-sy / l) * 127.5 + 127.5);
      nrm[o + 2] = Math.round((1 / l) * 127.5 + 127.5);
      nrm[o + 3] = 255;
      const c = Math.round(255 * (0.42 + 0.58 * Math.pow(Hh[j * TW + i], 1.4)));
      col[o] = col[o + 1] = col[o + 2] = c; col[o + 3] = 255;
    }
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, TW, TH, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { normalMap: mk(nrm, false), map: mk(col, true) };
}

// Canvas for the sidewall band: brand at 12 and 6 o'clock, size at 3 and 9, two thin rings; or a whitewall band or a red line.
export function drawSidewall(canvas, brand, size, bandLen, bandR, mode = 'text') {
  const Wc = canvas.width, Hc = canvas.height, ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, Wc, Hc);
  ctx.fillStyle = '#fff';
  if (mode === 'whitewall') { ctx.fillRect(0, Math.round(Hc * 0.1), Wc, Math.round(Hc * 0.62)); return; }
  if (mode === 'redline') { ctx.fillRect(0, Math.round(Hc * 0.4), Wc, Math.round(Hc * 0.11)); return; }
  ctx.fillRect(0, Math.round(Hc * 0.06), Wc, 2);
  ctx.fillRect(0, Math.round(Hc * 0.94) - 2, Wc, 2);
  const sx = (Wc / (Math.PI * bandR)) / (Hc / bandLen); // keeps letters undistorted on the tire
  const px = Math.round(Hc * 0.64);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const put = (text, x, weight, scale) => {
    ctx.save();
    ctx.translate(x, Hc * 0.52); ctx.scale(sx, 1);
    ctx.font = `${weight} ${Math.round(px * scale)}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    try { ctx.letterSpacing = `${Math.round(px * 0.09)}px`; } catch (e) { /* older engines */ }
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  put(String(brand || '').toUpperCase().slice(0, 22), Wc / 2, 700, 1);
  put(size, 0, 600, 0.72); put(size, Wc, 600, 0.72);
}

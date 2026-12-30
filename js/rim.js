// Procedural rim: most face styles are one disc with "windows" cut out, extruded, bevelled and dished.
import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, polar, creased, revolve, roundPoly, polyArea, circlePoly, extrude, prismZ, merge,
  tessellateForBend, boxUV, cylUV, splitByFlag, rod } from './geo.js';

// key, label, values applied when the style is picked
export const RIM_STYLES = [
  ['star', 'Star', { spokes: 5 }], ['split', 'Split Y', { spokes: 5 }], ['twin', 'Twin', { spokes: 5 }], ['triple', 'Trident', { spokes: 5 }],
  ['vee', 'V-spoke', { spokes: 6 }], ['alt', 'Alternating', { spokes: 6 }], ['hollow', 'Hollow spoke', { spokes: 5 }], ['turbine', 'Turbine', { spokes: 12 }],
  ['saw', 'Sawblade', { spokes: 8 }], ['petal', 'Petal', { spokes: 7 }], ['mesh', 'Mesh', { spokes: 10 }], ['lattice', 'Lattice', { spokes: 12 }],
  ['web', 'Web', { spokes: 8 }], ['wire', 'Wire', { spokes: 18 }], ['holes', 'Big holes', { spokes: 5 }], ['steel', 'Steel', { spokes: 10 }],
  ['slot', 'Slot mag', { spokes: 5 }], ['comb', 'Honeycomb', { spokes: 12 }], ['arc', 'Arc slots', { spokes: 6 }], ['aero', 'Aero', { spokes: 9 }],
  ['disc', 'Moon disc', { spokes: 5 }],
];

// One window: the gap between a left and a right boundary (angles as functions of rho 0..1),
// pulled in by the spoke half-width on each side.
function windowPoly(L, o) {
  const r0 = L.hubR, r1 = L.Rw, n = o.n || 28, minGap = o.minGap || 0.0045;
  const ra = Math.max(o.ra, 0.035); // keep a solid ring around the hub
  const hwL = o.hwL || o.hw, hwR = o.hwR || o.hw, rows = [];
  for (let k = 0; k <= n; k++) {
    const rho = lerp(ra, o.rb, k / n), r = lerp(r0, r1, rho), tw = o.tw(rho);
    const a = o.thL(rho) + hwL(rho) / r + tw, b = o.thR(rho) - hwR(rho) / r + tw;
    rows.push({ r, a, b, ok: (b - a) * r >= minGap });
  }
  let i0 = rows.findIndex((q) => q.ok), i1 = rows.length - 1;
  if (i0 < 0) return null;
  while (i1 > i0 && !rows[i1].ok) i1--;
  for (let i = i0; i <= i1; i++) if (!rows[i].ok) { i1 = i - 1; break; }
  if (i1 - i0 < 2) return null;
  const pts = [];
  for (let i = i0; i <= i1; i++) pts.push(polar(rows[i].r, rows[i].a));
  const arc = (q, from, to) => {
    const m = Math.ceil((Math.abs(to - from) * q.r) / 0.006);
    for (let k = 1; k < m; k++) pts.push(polar(q.r, lerp(from, to, k / m)));
  };
  arc(rows[i1], rows[i1].a, rows[i1].b);
  for (let i = i1; i >= i0; i--) pts.push(polar(rows[i].r, rows[i].b));
  arc(rows[i0], rows[i0].b, rows[i0].a);
  if (Math.abs(polyArea(pts)) < 6e-5) return null;
  let per = 0;
  for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; per += Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); }
  return roundPoly(pts, clamp(per / 70, 0.0016, 0.004), o.round ?? 5);
}

// All the openings of a face style as 2D polygons (also used to draw the style thumbnails).
export function rimWindows(L, P) {
  const N = P.spokes, Pd = TAU / N, twist = (P.twist * Math.PI) / 180, s = P.spokeWidth, style = P.rimStyle;
  const span = L.Rw - L.hubR, rAt = (rho) => lerp(L.hubR, L.Rw, rho), out = [];
  const tw = style === 'turbine' ? (rho) => twist * rho + 0.55 * rho * rho : (rho) => twist * rho;
  const win = (o) => { const w = windowPoly(L, { tw, ...o }); if (w) out.push(w); };
  const taper = (w0, k = 0.65) => (rho) => 0.5 * lerp(w0, w0 * (1 - k * P.taper), rho);
  const hubArc = (TAU * L.hubR) / N;

  if (style === 'star' || style === 'turbine') {
    const w0 = Math.min(0.075, s * hubArc * (style === 'turbine' ? 0.72 : 0.8));
    for (let i = 0; i < N; i++) win({ ra: 0, rb: 1, thL: () => i * Pd, thR: () => (i + 1) * Pd, hw: taper(w0) });
  } else if (style === 'split' || style === 'twin' || style === 'vee') {
    const w0 = Math.min(0.06, s * hubArc * (style === 'split' ? 0.62 : 0.36));
    const hw = style === 'split' ? (rho) => 0.5 * lerp(w0, w0 * (0.62 - 0.25 * P.taper), smoothstep(0.1, 0.7, rho)) : () => w0 / 2;
    const phi = style === 'twin' ? (rho) => (w0 * 0.95) / rAt(rho)
      : style === 'split' ? (rho) => Pd * 0.21 * smoothstep(0.22, 1, rho)
        : (rho) => Pd * 0.23 * (1 - smoothstep(0.05, 1, rho));
    for (let i = 0; i < N; i++) {
      win({ ra: 0, rb: 1, thL: (r) => i * Pd + phi(r), thR: (r) => (i + 1) * Pd - phi(r), hw });
      win({ ra: style === 'split' ? 0.2 : 0.04, rb: style === 'vee' ? 0.97 : 1, thL: (r) => i * Pd - phi(r), thR: (r) => i * Pd + phi(r), hw, round: 3, n: 36 });
    }
  } else if (style === 'triple') {
    const w0 = Math.min(0.05, s * hubArc * 0.5);
    const hw = (rho) => 0.5 * lerp(w0, w0 * (0.55 - 0.2 * P.taper), smoothstep(0.1, 0.7, rho));
    const phi = (rho) => Pd * 0.27 * smoothstep(0.12, 1, rho);
    for (let i = 0; i < N; i++) {
      win({ ra: 0, rb: 1, thL: (r) => i * Pd + phi(r), thR: (r) => (i + 1) * Pd - phi(r), hw });
      win({ ra: 0.18, rb: 1, thL: (r) => i * Pd - phi(r), thR: () => i * Pd, hw, round: 3, n: 36 });
      win({ ra: 0.18, rb: 1, thL: () => i * Pd, thR: (r) => i * Pd + phi(r), hw, round: 3, n: 36 });
    }
  } else if (style === 'alt') {
    const M = N * 2, Pm = TAU / M, w0 = Math.min(0.06, s * ((TAU * L.hubR) / M) * 0.95);
    const thick = taper(w0), thin = taper(w0 * 0.38, 0.3);
    for (let i = 0; i < M; i++) win({ ra: 0, rb: 1, thL: () => i * Pm, thR: () => (i + 1) * Pm, hwL: i % 2 ? thin : thick, hwR: i % 2 ? thick : thin, hw: thick });
  } else if (style === 'hollow') {
    const w0 = Math.min(0.09, s * hubArc), hwS = taper(w0, 0.4), rib = 0.0075, zero = () => 0;
    for (let i = 0; i < N; i++) {
      win({ ra: 0, rb: 1, thL: () => i * Pd, thR: () => (i + 1) * Pd, hw: hwS });
      const q = (rho) => Math.max(0, hwS(rho) - rib) / rAt(rho);
      win({ ra: 0.2, rb: 0.88, thL: (r) => i * Pd - q(r), thR: (r) => i * Pd + q(r), hw: zero, round: 4, n: 30, minGap: 0.004 });
    }
  } else if (style === 'saw') {
    const hw = () => clamp(s * 0.012, 0.004, 0.012);
    for (let i = 0; i < N; i++) win({ ra: 0, rb: 1, thL: () => i * Pd, thR: (r) => i * Pd + Pd * (0.18 + 0.82 * r), hw });
  } else if (style === 'petal') {
    const zero = () => 0, wmin = 0.006 + s * 0.02;
    const shape = (rho) => Math.min(1, 1.7 * Math.pow(rho, 0.75)) * Math.sqrt(Math.max(0, 1 - Math.pow(rho, 6)));
    for (let i = 0; i < N; i++) {
      const c = (i + 0.5) * Pd, half = (rho) => Math.max(0, Pd / 2 - wmin / 2 / rAt(rho)) * shape(rho);
      win({ ra: 0.04, rb: 0.99, thL: (r) => c - half(r), thR: (r) => c + half(r), hw: zero, round: 4, n: 40, minGap: 0.004 });
    }
  } else if (style === 'mesh' || style === 'lattice') {
    const m = style === 'mesh' ? 2 : 3, w = clamp(s * (m === 2 ? 0.016 : 0.012), 0.004, 0.02), hw = () => w / 2;
    for (let k = 0; k <= m; k++) {
      const rc = k / m;
      for (let i = 0; i < N; i++) {
        const c = i * Pd + (k % 2 ? Pd / 2 : 0), f = (rho) => (Pd / 2) * (1 - Math.abs(rho - rc) * m);
        win({ ra: Math.max(0, rc - 1 / m), rb: Math.min(1, rc + 1 / m), n: 36, round: 3, hw, thL: (r) => c - f(r), thR: (r) => c + f(r) });
      }
    }
  } else if (style === 'web') {
    const w0 = Math.min(0.03, s * hubArc * 0.45), hw = () => w0 / 2, hw2 = () => w0 * 0.35, Pm = Pd / 2;
    for (let i = 0; i < N; i++) win({ ra: 0, rb: 0.465, thL: () => i * Pd, thR: () => (i + 1) * Pd, hw, round: 4 });
    for (let j = 0; j < 2 * N; j++) win({ ra: 0.535, rb: 1, thL: () => j * Pm, thR: () => (j + 1) * Pm, hwL: j % 2 ? hw2 : hw, hwR: j % 2 ? hw : hw2, hw, round: 4 });
  } else if (style === 'holes' || style === 'steel') {
    const big = style === 'holes', rc = L.hubR + span * (big ? 0.55 : 0.64);
    const a = big ? Math.min(span * 0.42, ((Math.PI * rc) / N) * (0.95 - 0.4 * s)) : Math.min(0.022, ((Math.PI * rc) / N) * (0.35 + 0.4 * (1 - s)), span * 0.3);
    const rad = big ? Math.min(span * 0.42, a * 1.15) : a * 1.25;
    for (let i = 0; i < N; i++) { const th = (i + 0.5) * Pd + twist * 0.5, [x, y] = polar(rc, th); out.push(circlePoly(x, y, rad, big ? 44 : 28, a, th)); }
  } else if (style === 'slot') {
    const zero = () => 0, half = Pd * (0.4 - 0.12 * s);
    for (let i = 0; i < N; i++) { const c = (i + 0.5) * Pd; win({ ra: 0.5, rb: 0.86, thL: () => c - half, thR: () => c + half, hw: zero, round: 7, n: 12 }); }
  } else if (style === 'comb') {
    [0.2, 0.5, 0.8].forEach((rho, k) => {
      const r = rAt(rho), a = Math.min(((Math.PI * r) / N) * (0.92 - 0.3 * s), span * 0.145);
      for (let i = 0; i < N; i++) { const th = (i + (k % 2) * 0.5) * Pd + twist * rho, [x, y] = polar(r, th); out.push(circlePoly(x, y, a, 6, a, th)); }
    });
  } else if (style === 'arc') {
    const zero = () => 0, half = Pd * (0.42 - 0.14 * s);
    [[0.2, 0.33], [0.47, 0.6], [0.74, 0.87]].forEach(([ra, rb], k) => {
      for (let i = 0; i < N; i++) { const c = (i + (k % 2) * 0.5) * Pd; win({ ra, rb, thL: () => c - half, thR: () => c + half, hw: zero, round: 4, n: 8, minGap: 0.003 }); }
    });
  } else if (style === 'aero') {
    const slot = lerp(0.016, 0.005, s), zero = () => 0;
    for (let i = 0; i < N; i++) {
      const c = (i + 0.5) * Pd, q = (r) => (slot * (0.5 + 0.9 * r)) / rAt(r);
      win({ ra: 0.3, rb: 0.93, n: 30, round: 3, hw: zero, minGap: 0.002, thL: (r) => c - q(r), thR: (r) => c + q(r) });
    }
  }
  return out; // 'disc' and 'wire' have no windows
}

// Wire wheel lacing: [hub point, rim point] pairs, two flanges, alternating directions.
export function wireSegments(L, P) {
  const W = P.spokes * 4, rf = L.hubR - 0.006, rr = L.Rlip - 0.001, segs = [];
  const zFront = L.zHub - 0.006, zBack = L.zHub - L.tS - 0.008, zRim = L.zFace - L.tS * 0.5;
  for (let j = 0; j < W; j++) {
    const th = (j / W) * TAU, dir = j % 2 ? 1 : -1, front = j % 4 < 2;
    const [hx, hy] = polar(rf, th), [rx, ry] = polar(rr, th + dir * 0.42);
    segs.push([[hx, hy, front ? zFront : zBack], [rx, ry, zRim + (front ? 0.006 : -0.006)]]);
  }
  return segs;
}

function barrelProfile(L) {
  const { Rr, rimW: w, zf } = L, e = L.flangeR, zb = -zf, h = w / 2, ws = L.wellStart;
  const k = Math.min(1, L.b1 / 0.075);
  const p = [
    [e, zf - 0.0015], [e, h + 0.004], [Rr + 0.006, h + 0.0005], [Rr, h - 0.006], [Rr - 0.0008, h - 0.02],
    [Rr + 0.0012, h - 0.024], [Rr - 0.003, h - 0.03],
  ];
  if (ws < h - 0.036) p.push([Rr - 0.003, ws]);
  p.push(
    [L.Rb + 0.006, ws - 0.014], [L.Rb + 0.006, -h + 0.075 * k], [Rr - 0.006, -h + 0.045 * k], [Rr - 0.003, -h + 0.03 * k],
    [Rr + 0.0012, -h + 0.024 * k], [Rr - 0.0008, -h + 0.02 * k], [Rr, -h + 0.006], [Rr + 0.006, -h - 0.0005], [e, -h - 0.004], [e, zb + 0.0015],
    // inner surface, back to front
    [e - 0.003, zb], [Rr + 0.006, zb + 0.001], [Rr - 0.004, zb + 0.006], [Rr - 0.011, -h + 0.028 * k], [Rr - 0.013, -h + 0.044 * k],
    [L.Rb, -h + 0.078 * k], [L.Rb, ws - 0.016], [L.Rlip, ws + 0.002], [L.Rlip, zf - 0.014], [Rr - 0.006, zf - 0.006], [Rr + 0.004, zf - 0.0005], [e - 0.003, zf],
  );
  return p;
}

// flag the triangles of the flat caps before the part is moved or dished: 1 = front, 2 = back
function capFlags(g, zTop) {
  const p = g.attributes.position.array, f = new Uint8Array(p.length / 9);
  for (let t = 0; t < f.length; t++) {
    const a = p[t * 9 + 2], b = p[t * 9 + 5], c = p[t * 9 + 8];
    f[t] = a > zTop && b > zTop && c > zTop ? 1 : a < 1e-6 && b < 1e-6 && c < 1e-6 ? 2 : 0;
  }
  return f;
}

// The caps follow the dish exactly, so give them its true normals instead of ones averaged from thin triangles.
function dishNormals(g, flags, L) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, e = 1e-4;
  for (let t = 0; t < flags.length; t++) {
    if (!flags[t]) continue;
    const sgn = flags[t] === 1 ? 1 : -1;
    for (let k = 0; k < 3; k++) {
      const o = t * 9 + k * 3, r = Math.hypot(p[o], p[o + 1]) || 1e-9;
      const d = (L.bend(r + e) - L.bend(r - e)) / (2 * e), l = Math.hypot(d, 1);
      n[o] = (-d * p[o]) / r / l * sgn; n[o + 1] = (-d * p[o + 1]) / r / l * sgn; n[o + 2] = sgn / l;
    }
  }
}

export function buildRim(L, P, Q) {
  const out = {}, style = P.rimStyle, wire = style === 'wire';
  // ---- face: a flat hub disc plus a dished spoke ring, so the dish never cuts across the hub ----
  const hubHoles = [circlePoly(0, 0, 0.027, 40)];
  for (let i = 0; i < L.lugs; i++) { const [x, y] = polar(L.rP, (i / L.lugs) * TAU + Math.PI / 2); hubHoles.push(circlePoly(x, y, 0.0112, 18)); }
  const Rf = L.Rf, nHub = Math.round((TAU * L.hubR) / 0.004), top = L.tS - 1e-6;
  const thin = style === 'mesh' || style === 'lattice';
  const bevel = thin ? Math.min(0.0025, P.spokeWidth * 0.012 * 0.3) : ['steel', 'comb', 'arc', 'slot'].includes(style) ? 0.002 : 0.003;
  const hubDisc = extrude(circlePoly(0, 0, L.hubR, nHub), hubHoles, L.tS, { bevel });
  const parts = [hubDisc], flags = [capFlags(hubDisc, top)];
  hubDisc.translate(0, 0, L.zHub - L.tS);
  if (!wire) {
    let ring = extrude(circlePoly(0, 0, Rf, Q.rimSegs), [circlePoly(0, 0, L.hubR, nHub), ...rimWindows(L, P)], L.tS, { bevel });
    if (L.conc > 0.0005) ring = tessellateForBend(ring, L.bend, Q.bendTol || 0.0003);
    flags.push(capFlags(ring, top));
    const fp = ring.attributes.position.array;
    for (let i = 0; i < fp.length; i += 3) fp[i + 2] += L.zFace - L.tS + L.bend(Math.hypot(fp[i], fp[i + 1]));
    parts.push(ring);
  } else {
    // wire wheels: a hub shell instead of a spoke ring
    const zb0 = L.zHub - L.tS;
    const shell = revolve([[L.hubR - 0.012, zb0 + 0.001], [L.hubR - 0.002, zb0 - 0.004], [L.hubR - 0.002, zb0 - 0.012], [L.hubR - 0.014, zb0 - 0.012]], 48, { closed: true });
    parts.push(shell); flags.push(new Uint8Array(shell.attributes.position.count / 3));
    out.wires = creased(merge(wireSegments(L, P).map(([a, b]) => rod(a, b, 0.0021))), 1.2);
  }
  // hub pad behind the face
  const zb = L.zHub - L.tS;
  const pad = revolve([[0.03, zb + 0.002], [L.hubR - 0.006, zb + 0.002], [L.hubR - 0.012, zb - 0.012], [0.03, zb - 0.012]], 48, { closed: true });
  parts.push(pad); flags.push(new Uint8Array(pad.attributes.position.count / 3));
  let total = 0;
  for (const f of flags) total += f.length;
  const allFlags = new Uint8Array(total);
  let o = 0;
  for (const f of flags) { allFlags.set(f, o); o += f.length; }
  const face = creased(merge(parts), 0.9);
  dishNormals(face, allFlags, L);
  if (P.rimMachined) { const [body, cut] = splitByFlag(face, allFlags.map((v) => (v === 1 ? 1 : 0))); out.face = boxUV(body, 3); out.faceCut = cut ? boxUV(cut, 3) : null; }
  else out.face = boxUV(face, 3);

  // ---- barrel ----
  out.barrel = cylUV(revolve(barrelProfile(L), Q.rimSegs, { closed: true, crease: 0.55 }), L.Rr);

  // ---- centre cap ----
  const zc = L.zHub, cap = P.capStyle;
  if (cap === 'dome') out.cap = revolve([[0, zc + 0.0075], [0.012, zc + 0.0072], [0.024, zc + 0.0052], [0.0305, zc + 0.002], [0.032, zc - 0.004]], 40, { crease: 0.5 });
  else if (cap === 'flat') out.cap = revolve([[0, zc + 0.003], [0.02, zc + 0.003], [0.021, zc + 0.0045], [0.029, zc + 0.0045], [0.0315, zc + 0.002], [0.032, zc - 0.004]], 40, { crease: 0.5 });
  else if (cap === 'spinner') {
    const ears = [];
    for (let i = 0; i < 120; i++) { const th = (i / 120) * TAU; ears.push(polar(0.024 + 0.036 * Math.pow(Math.abs(Math.cos(1.5 * th)), 5), th + Math.PI / 2)); }
    const wing = extrude(ears, [], 0.011, { bevel: 0.0035 }); wing.translate(0, 0, zc + 0.001);
    const nose = revolve([[0, zc + 0.026], [0.008, zc + 0.0245], [0.015, zc + 0.02], [0.02, zc + 0.012], [0.021, zc + 0.006]], 32, { crease: 0.5 });
    out.spinner = creased(merge([wing, nose]), 0.9);
  }

  // ---- lug nuts, valve, bolts, beadlock ----
  const nuts = [];
  for (let i = 0; i < L.lugs; i++) {
    const [x, y] = polar(L.rP, (i / L.lugs) * TAU + Math.PI / 2);
    nuts.push(prismZ(x, y, 0.0092, zc - 0.014, zc + 0.004, 6));
    nuts.push(prismZ(x, y, 0.0092, zc + 0.004, zc + 0.0075, 6, { r1: 0.0062 }));
  }
  out.nuts = merge(nuts);

  const va = Math.PI / 2 + TAU / (2 * P.spokes) + (P.twist * Math.PI) / 180;
  const valve = new THREE.CylinderGeometry(0.0028, 0.004, 0.024, 10);
  valve.deleteAttribute('uv');
  valve.applyMatrix4(new THREE.Matrix4().makeRotationZ(va - Math.PI / 2)
    .multiply(new THREE.Matrix4().makeTranslation(0, L.Rlip - 0.0015, L.zFace + 0.004))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 + 0.5))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0.009, 0)));
  out.valve = creased(valve, 0.9);

  const hard = [];
  if (P.rimBolts && !wire) {
    const nb = Math.max(12, Math.round((TAU * L.Rw) / 0.03)), rb = L.Rw + L.ring * 0.5;
    for (let i = 0; i < nb; i++) { const [x, y] = polar(rb, ((i + 0.5) / nb) * TAU); hard.push(prismZ(x, y, 0.0036, L.zFace + L.bend(rb) - 0.001, L.zFace + L.bend(rb) + 0.0032, 6)); }
  }
  if (P.beadlock) {
    const e = L.flangeR, z0 = L.zf + 0.0008;
    out.beadlock = revolve([[L.Rr - 0.005, z0], [e + 0.011, z0], [e + 0.013, z0 + 0.003], [e + 0.013, z0 + 0.008], [e + 0.011, z0 + 0.0095], [L.Rr - 0.003, z0 + 0.0095], [L.Rr - 0.005, z0 + 0.008]], Q.rimSegs, { closed: true, crease: 0.55 });
    const nb = Math.max(16, Math.round((TAU * (L.Rr + 0.012)) / 0.045));
    for (let i = 0; i < nb; i++) { const [x, y] = polar(L.Rr + 0.012, (i / nb) * TAU); hard.push(prismZ(x, y, 0.0052, z0 + 0.009, z0 + 0.0135, 6)); }
  }
  out.hardware = merge(hard);
  return out;
}

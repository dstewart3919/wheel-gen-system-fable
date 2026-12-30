// Procedural brakes: rotor (plates, vanes or solid core, hat), caliper (fixed or floating) and the hub.
import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, polar, creased, revolve, roundPoly, circlePoly, polarBand, extrude, prismZ, merge } from './geo.js';

const moveZ = (g, z) => { g.translate(0, 0, z); return g; };

// ---------------- rotor ----------------
export function buildRotor(L, P, Q) {
  const { Rrot, ri, band, T, tp, zR } = L, out = {};
  const wave = P.rotorWave, nO = Q.rimSegs + 48;
  const nw = Math.max(8, Math.round((TAU * Rrot) / 0.075));
  const rEdge = (th) => (wave ? Rrot - 0.0075 * (0.5 - 0.5 * Math.cos(nw * th)) : Rrot);
  const ring = (inset) => { const p = []; for (let i = 0; i < nO; i++) { const th = (i / nO) * TAU; p.push(polar(rEdge(th) - inset, th)); } return p; };

  // face pattern
  const holes = [circlePoly(0, 0, ri, 96)];
  const S = Math.max(6, Math.round((TAU * Rrot) / 0.09));
  const eff = band * (wave ? 1 - 0.0085 / band : 1);
  const rAt = (rho) => ri + eff * rho, sweep = (rho) => 0.4 * (rho - 0.5);
  const hr = clamp(band * 0.07, 0.003, 0.0048);
  const face = P.rotorFace;
  const drill = (th0, rhos) => { for (const rho of rhos) { const r = rAt(rho); const [x, y] = polar(r, th0 + sweep(rho)); holes.push(circlePoly(x, y, hr, 12)); } };
  if (face === 'slotted' || face === 'both') {
    for (let i = 0; i < S; i++) {
      const th0 = (i / S) * TAU, a = [], b = [];
      for (let k = 0; k <= 12; k++) {
        const rho = lerp(0.12, 0.9, k / 12), r = rAt(rho), th = th0 + sweep(rho), hw = 0.0017 / r;
        a.push(polar(r, th - hw)); b.push(polar(r, th + hw));
      }
      holes.push(roundPoly([...a, ...b.reverse()], 0.002, 2));
    }
  }
  if (face === 'drilled') for (let c = 0; c < 2 * S; c++) drill((c / (2 * S)) * TAU, c % 2 ? [0.34, 0.66] : [0.18, 0.5, 0.82]);
  if (face === 'both') for (let i = 0; i < S; i++) drill(((i + 0.5) / S) * TAU, [0.2, 0.5, 0.8]);

  const plate = creased(extrude(ring(0), holes, tp), 0.85);
  const front = plate.clone(); moveZ(front, zR + T / 2 - tp);
  moveZ(plate, zR - T / 2);
  out.plates = merge([front, plate]);
  const pp = out.plates.attributes.position.array, uv = new Float32Array((pp.length / 3) * 2);
  for (let i = 0, j = 0; i < pp.length; i += 3, j += 2) { uv[j] = pp[i] / (2 * Rrot) + 0.5; uv[j + 1] = pp[i + 1] / (2 * Rrot) + 0.5; }
  out.plates.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  // between the plates
  const gap = T - 2 * tp;
  if (L.vented) {
    const nV = Math.round((TAU * Rrot) / 0.024), vanes = [];
    for (let i = 0; i < nV; i++) {
      const th = (i / nV) * TAU, [x, y] = polar(ri + band * 0.5, th);
      const b = new THREE.BoxGeometry(band * 0.9, 0.0045, gap + 0.0006);
      b.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, zR).multiply(new THREE.Matrix4().makeRotationZ(th + 0.35)));
      vanes.push(b);
    }
    out.core = merge(vanes);
  } else {
    out.core = moveZ(creased(extrude(ring(0.0004), [circlePoly(0, 0, ri + 0.0004, 96)], gap), 0.85), zR - T / 2 + tp);
  }

  // hat (bell) from the mounting face down to the friction ring
  const zM = L.zM, rh = L.rh, zA = zR + T / 2 - 0.0015;
  out.hat = revolve([
    [0.032, zM], [rh - 0.003, zM], [rh, zM - 0.003], [rh, zA + 0.006], [rh + 0.006, zA], [ri + 0.007, zA],
    [ri + 0.007, zA - 0.005], [rh - 0.006, zA - 0.005], [rh - 0.006, zM - 0.007], [0.032, zM - 0.007],
  ], 72, { closed: true, crease: 0.6 });
  if (P.rotorHat === 'two') {
    const nb = Math.max(8, Math.round((TAU * ri) / 0.05)), bob = [];
    for (let i = 0; i < nb; i++) { const [x, y] = polar(ri - 0.0035, ((i + 0.5) / nb) * TAU); bob.push(prismZ(x, y, 0.0045, zA - 0.001, zA + 0.0036, 12, { flat: false })); }
    out.bobbins = merge(bob);
  }
  return out;
}

// ---------------- hub ----------------
export function buildHub(L) {
  const zM = L.zM, fr = Math.min(L.rh - 0.007, Math.max(L.rh - 0.012, L.rP + 0.009));
  const hub = revolve([
    [0, zM + 0.012], [0.016, zM + 0.011], [0.022, zM + 0.006], [0.022, zM - 0.0072], [fr, zM - 0.0072], [fr, zM - 0.02],
    [0.046, zM - 0.026], [0.046, zM - 0.078], [0.034, zM - 0.084], [0, zM - 0.084],
  ], 48, { crease: 0.6 });
  const studs = [];
  for (let i = 0; i < L.lugs; i++) { const [x, y] = polar(L.rP, (i / L.lugs) * TAU + Math.PI / 2); studs.push(prismZ(x, y, 0.0056, zM - 0.012, L.zHub - 0.006, 10, { flat: false })); }
  return { hub, studs: merge(studs) };
}

// ---------------- caliper ----------------
// Built centred on angle 0 (3 o'clock); the app rotates the group to its clock position.
export function buildCaliper(L, P) {
  const sc = L.calScale, { Rrot, band, T, zR, alpha, rOut, rIn, rc, pr, padT } = L;
  const A = alpha / 2, n = L.perSide;
  const zo0 = zR + T / 2 + padT + 0.002;   // inner face of the outboard half
  const zi0 = zR - T / 2 - padT - 0.002;   // inner face of the inboard half
  const gapZ = zo0 - zi0;
  const body = [], hard = [], bracket = [], dark = [];
  const radial = (g, th, r, z) => { // lay a Y-axis part along the radius at angle th
    g.applyMatrix4(new THREE.Matrix4().makeRotationZ(th - Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(0, r, z)));
    g.deleteAttribute('uv');
    return creased(g, 0.9);
  };
  let decal;

  if (L.fixed) {
    const u = (th) => (th + A) / alpha;
    const rOutF = (th) => rOut - 0.0045 * sc * (0.5 + 0.5 * Math.cos(TAU * n * u(th)));
    const rInF = (th) => rIn + 0.003 * sc * (0.5 + 0.5 * Math.cos(TAU * n * u(th)));
    const outline = roundPoly(polarBand(rInF, rOutF, -A, A, 48), 0.003, 5);
    body.push(moveZ(extrude(outline, [], L.bodyOut, { bevel: 0.0035 * sc }), zo0));
    body.push(moveZ(extrude(outline, [], L.bodyIn, { bevel: 0.0035 * sc }), zi0 - L.bodyIn));
    // bridge: two ends plus a tie bar between each pair of pistons, leaving windows over the pads
    const d = 0.003 / rc, beta = Math.min(alpha * 0.2, 0.034 / rc);
    const spans = [[-A + d, -A + beta], [A - beta, A - d]];
    for (let k = 1; k < n; k++) { const c = -A + (alpha * k) / n; spans.push([c - 0.0055 / rc, c + 0.0055 / rc]); }
    for (const [a0, a1] of spans) body.push(moveZ(extrude(polarBand(Rrot + 0.0045, (th) => rOutF(th) - 0.0005, a0, a1, 8), [], gapZ + 0.004, { bevel: 0.0012 }), zi0 - 0.002));
    // inboard piston housings, mounting ears, bleed nipples
    for (let k = 0; k < n; k++) {
      const [x, y] = polar(rc, -A + (alpha * (k + 0.5)) / n);
      body.push(prismZ(x, y, pr * 0.98, zi0 - L.bodyIn - 0.007 * sc, zi0 - L.bodyIn + 0.002, 24, { r1: pr * 1.14, flat: false }));
    }
    for (const sgn of [-1, 1]) {
      const th = sgn * A * 0.7, hw = (0.012 * sc) / rc;
      const ear = roundPoly(polarBand(rIn - 0.03 * sc, rIn + 0.006, th - hw, th + hw, 4), 0.003, 3);
      body.push(moveZ(extrude(ear, [], 0.022 * sc, { bevel: 0.002 }), zi0 - 0.024 * sc));
      const [x, y] = polar(rIn - 0.017 * sc, th);
      hard.push(prismZ(x, y, 0.0068 * sc, zi0 - 0.024 * sc - 0.005, zi0 - 0.024 * sc + 0.001, 6));
      for (const z of [zo0 + L.bodyOut * 0.5, zi0 - L.bodyIn * 0.5]) hard.push(radial(new THREE.CylinderGeometry(0.0024, 0.0036, 0.008, 8), sgn * A * 0.6, rOut, z));
    }
    const hT = Math.min(0.024, (rOut - rIn) * 0.4), rm = (rIn + rOut) / 2 - 0.001;
    decal = { r0: rm - hT / 2, r1: rm + hT / 2, tA: A * 0.74, z: zo0 + L.bodyOut + 0.0004 };
  } else {
    const Ab = A * 0.74, wn = (1.15 * pr) / rc;
    const centres = []; for (let k = 0; k < n; k++) centres.push(-Ab * 0.62 + (n > 1 ? (k / (n - 1)) * Ab * 1.24 : Ab * 0.62));
    const notch = (th) => { let m = 0; for (const c of centres) m = Math.max(m, 1 - smoothstep(0.5 * wn, wn, Math.abs(th - c))); return m; };
    const fingers = roundPoly(polarBand((th) => rIn + band * 0.1 + band * 0.5 * notch(th), rOut - 0.001, -Ab, Ab, 72), 0.0025, 4);
    body.push(moveZ(extrude(fingers, [], L.bodyOut, { bevel: 0.0022 }), zo0));
    for (const [a0, a1] of [[-Ab, -Ab * 0.42], [Ab * 0.42, Ab]]) body.push(moveZ(extrude(polarBand(Rrot + 0.0045, rOut - 0.0015, a0, a1, 10), [], gapZ + 0.004, { bevel: 0.0012 }), zi0 - 0.002));
    body.push(moveZ(extrude(roundPoly(polarBand(rIn + band * 0.1, rOut - 0.001, -Ab, Ab, 32), 0.003, 4), [], L.bodyIn, { bevel: 0.0022 }), zi0 - L.bodyIn));
    for (const c of centres) { const [x, y] = polar(rc, c); body.push(prismZ(x, y, pr * 1.1, zi0 - L.bodyIn - 0.034 * sc, zi0 - L.bodyIn + 0.002, 24, { r1: pr * 1.28, flat: false })); }
    // carrier bracket and slide pins
    const aw = 0.017 / rc;
    for (const sgn of [-1, 1]) {
      const th = sgn * (A - aw / 2);
      bracket.push(moveZ(extrude(polarBand(rIn - 0.002, rOut - 0.004, th - aw / 2, th + aw / 2, 4), [], gapZ + 0.012, { bevel: 0.0015 }), zi0 - 0.008));
      const [x, y] = polar(rOut - 0.013, sgn * (Ab + (A - Ab) * 0.45));
      dark.push(prismZ(x, y, 0.0062, zi0 - L.bodyIn - 0.01, zi0 - 0.003, 12, { flat: false }));
      hard.push(prismZ(x, y, 0.0048, zi0 - L.bodyIn - 0.016, zi0 - L.bodyIn - 0.01, 6));
    }
    bracket.push(moveZ(extrude(roundPoly(polarBand(rIn - 0.018, rIn + 0.004, -A, A, 28), 0.003, 3), [], 0.011, { bevel: 0.0015 }), zi0 - 0.013));
    hard.push(radial(new THREE.CylinderGeometry(0.0024, 0.0036, 0.008, 8), 0, rOut, zi0 - L.bodyIn * 0.6));
    decal = { r0: rOut - 0.0165, r1: rOut - 0.0045, tA: Ab * 0.6, z: zo0 + L.bodyOut + 0.0004 };
  }

  // pads: friction material and steel backing, both sides
  const Ap = (L.fixed ? A * 0.8 : A * 0.66);
  const padPoly = roundPoly(polarBand(Rrot - band * 0.9, Rrot - 0.0015, -Ap, Ap, 24), 0.003, 2);
  const tf = padT * 0.66, tb = padT * 0.3, backing = [];
  dark.push(moveZ(extrude(padPoly, [], tf), zR + T / 2 + 0.0008), moveZ(extrude(padPoly, [], tf), zR - T / 2 - 0.0008 - tf));
  backing.push(moveZ(extrude(padPoly, [], tb), zR + T / 2 + 0.0008 + tf), moveZ(extrude(padPoly, [], tb), zR - T / 2 - 0.0008 - tf - tb));

  // decal strip for the lettering (flat on the outboard face)
  const nt = 32, pos = [], uv = [], idx = [];
  for (let i = 0; i <= nt; i++) {
    const th = lerp(-decal.tA, decal.tA, i / nt);
    for (const [r, v] of [[decal.r0, 0], [decal.r1, 1]]) { pos.push(r * Math.cos(th), r * Math.sin(th), decal.z); uv.push(1 - i / nt, v); }
    if (i < nt) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  dg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  dg.setIndex(idx); dg.computeVertexNormals();

  const fin = (list, a = 0.85) => { const m = merge(list); return m ? creased(m, a) : null; };
  return {
    body: fin(body), dark: fin(dark, 0.5), backing: fin(backing, 0.5), hardware: fin(hard, 0.5), bracket: fin(bracket),
    decal: dg, decalAspect: (2 * decal.tA * (decal.r0 + decal.r1) / 2) / (decal.r1 - decal.r0),
  };
}

// Canvas texture for the machined friction faces: fine concentric rings.
export function drawSwept(canvas, ceramic) {
  const S = canvas.width, ctx = canvas.getContext('2d');
  ctx.fillStyle = ceramic ? '#8a8a8a' : '#d6d6d6';
  ctx.fillRect(0, 0, S, S);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (ceramic) {
    for (let i = 0; i < 9000; i++) { const g = 90 + Math.floor(rnd() * 110); ctx.fillStyle = `rgba(${g},${g},${g},0.5)`; ctx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2.5, 1 + rnd() * 2.5); }
    return;
  }
  for (let r = S * 0.12; r < S * 0.5; r += 0.6 + rnd() * 1.6) {
    const g = 150 + Math.floor(rnd() * 105);
    ctx.strokeStyle = `rgba(${g},${g},${g},${0.35 + rnd() * 0.5})`;
    ctx.lineWidth = 0.5 + rnd() * 1.2;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, r, 0, TAU); ctx.stroke();
  }
}

export function drawCaliperText(canvas, text, color) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let px = Math.round(H * 0.78);
  const font = (p) => `italic 700 ${p}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
  ctx.font = font(px);
  try { ctx.letterSpacing = `${Math.round(px * 0.06)}px`; } catch (e) { /* older engines */ }
  const w = ctx.measureText(text).width;
  if (w > W * 0.94) { px = Math.floor((px * W * 0.94) / w); ctx.font = font(px); }
  ctx.fillText(text, W / 2, H * 0.53);
}

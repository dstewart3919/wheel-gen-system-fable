// Shared geometry helpers. Everything is built in metres, axle along +Z, outer face toward +Z.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const polar = (r, th) => [r * Math.cos(th), r * Math.sin(th)];

// Smooth normals across faces that meet at less than `angle`, keep harder edges sharp.
// Works at 0.02 mm resolution (three's own helper quantises to 1 cm, too coarse for metre-scale parts).
export function creased(geometry, angle = 0.7) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  const pos = g.attributes.position.array;
  const nTri = pos.length / 9;
  const fn = new Float32Array(nTri * 3), fa = new Float32Array(nTri); // unit face normals and areas
  const map = new Map();
  const Q = 5e4;
  const keys = new Array(nTri * 3);
  for (let t = 0; t < nTri; t++) {
    const o = t * 9;
    const ax = pos[o], ay = pos[o + 1], az = pos[o + 2];
    const ux = pos[o + 3] - ax, uy = pos[o + 4] - ay, uz = pos[o + 5] - az;
    const vx = pos[o + 6] - ax, vy = pos[o + 7] - ay, vz = pos[o + 8] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-14) { nx /= l; ny /= l; nz /= l; } else { nx = ny = nz = 0; }
    fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz; fa[t] = l;
    for (let k = 0; k < 3; k++) {
      const p = o + k * 3;
      const key = Math.round(pos[p] * Q) + ',' + Math.round(pos[p + 1] * Q) + ',' + Math.round(pos[p + 2] * Q);
      keys[t * 3 + k] = key;
      let arr = map.get(key);
      if (!arr) map.set(key, (arr = []));
      arr.push(t);
    }
  }
  const cosA = Math.cos(angle);
  const out = new Float32Array(pos.length);
  for (let t = 0; t < nTri; t++) {
    const fx = fn[t * 3], fy = fn[t * 3 + 1], fz = fn[t * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const arr = map.get(keys[t * 3 + k]);
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < arr.length; i++) {
        const u = arr[i] * 3;
        // area-weighted, so a large flat face stays flat next to its small bevel facets
        if (fn[u] * fx + fn[u + 1] * fy + fn[u + 2] * fz >= cosA) { const w = fa[arr[i]]; x += fn[u] * w; y += fn[u + 1] * w; z += fn[u + 2] * w; }
      }
      const l = Math.hypot(x, y, z);
      const p = t * 9 + k * 3;
      if (l > 1e-20) { out[p] = x / l; out[p + 1] = y / l; out[p + 2] = z / l; } else out[p + 2] = 1; // zero-area sliver
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

// Revolve a profile of [r, z] points around the Z axis.
// Faces point to the left of the direction of travel along the profile (r to the right, z up);
// closed profiles are oriented outward automatically.
export function revolve(profile, segs, { closed = false, flip = null, crease = 0.6, uv = null } = {}) {
  const pts = closed ? [...profile, profile[0]] : profile;
  const n = pts.length;
  if (flip === null) {
    let area = 0;
    if (closed) for (let i = 0; i < n - 1; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
    flip = area > 0;
  }
  const cols = segs + 1;
  const pos = new Float32Array(n * cols * 3);
  const uvs = uv ? new Float32Array(n * cols * 2) : null;
  for (let j = 0; j < cols; j++) {
    const th = (j / segs) * TAU, c = Math.cos(th), s = Math.sin(th);
    for (let i = 0; i < n; i++) {
      const o = (j * n + i) * 3;
      pos[o] = pts[i][0] * c; pos[o + 1] = pts[i][0] * s; pos[o + 2] = pts[i][1];
      if (uvs) { const q = uv(i / (n - 1), j / segs); uvs[(j * n + i) * 2] = q[0]; uvs[(j * n + i) * 2 + 1] = q[1]; }
    }
  }
  const idx = [];
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = j * n + i + 1, c = (j + 1) * n + i, d = (j + 1) * n + i + 1;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (uvs) g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(idx);
  if (crease) return creased(g, crease);
  g.computeVertexNormals();
  return g;
}

// ---- closed 2D polygons ([x, y] arrays) ----
export function polyArea(p) {
  let a = 0;
  for (let i = 0, n = p.length; i < n; i++) { const q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
  return a / 2;
}

export function resampleClosed(p, ds) {
  const n = p.length;
  const acc = [0];
  for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; acc.push(acc[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); }
  const total = acc[n];
  const m = Math.max(8, Math.round(total / ds));
  const out = [];
  let k = 0;
  for (let i = 0; i < m; i++) {
    const d = (i / m) * total;
    while (acc[k + 1] < d) k++;
    const a = p[k], b = p[(k + 1) % n];
    const t = (d - acc[k]) / Math.max(1e-12, acc[k + 1] - acc[k]);
    out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  }
  return out;
}

export function smoothClosed(p, iters) {
  let cur = p;
  const n = p.length;
  for (let it = 0; it < iters; it++) {
    const nx = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = cur[(i + n - 1) % n], b = cur[i], c = cur[(i + 1) % n];
      nx[i] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
    }
    cur = nx;
  }
  return cur;
}

// Round the corners of a polygon: even resample, then a few smoothing passes.
export function roundPoly(p, ds, iters) {
  return smoothClosed(resampleClosed(p, ds), iters);
}

export function circlePoly(cx, cy, r, n = 16, ry = r, rot = 0) {
  const out = [];
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, x = r * Math.cos(a), y = ry * Math.sin(a);
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}

// Polygon between two radius functions over an angular range (a "polar quad").
export function polarBand(rIn, rOut, a0, a1, n = 24) {
  const f = (v) => (typeof v === 'function' ? v : () => v);
  const fi = f(rIn), fo = f(rOut), out = [];
  for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); out.push(polar(fo(a), a)); }
  for (let i = n; i >= 0; i--) { const a = lerp(a0, a1, i / n); out.push(polar(fi(a), a)); }
  return out;
}

// Extrude an outline (with holes) along +Z from z = 0 to z = depth. Bevels stay inside the outline.
export function extrude(outer, holes, depth, { bevel = 0, bevelSegs = 2 } = {}) {
  const shape = new THREE.Shape(outer.map((p) => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  const b = Math.min(bevel, depth * 0.45);
  let g;
  if (b > 1e-5) {
    g = new THREE.ExtrudeGeometry(shape, {
      depth: depth - 2 * b, steps: 1, curveSegments: 1,
      bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: bevelSegs,
    });
    g.translate(0, 0, b);
  } else {
    g = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, curveSegments: 1, bevelEnabled: false });
  }
  g.deleteAttribute('uv');
  return g;
}

// A cylinder (or n-gon prism) along Z from z0 to z1, centred on (x, y).
export function prismZ(x, y, r, z0, z1, sides = 6, { r1 = r, flat = sides <= 8 } = {}) {
  let g = new THREE.CylinderGeometry(r1, r, z1 - z0, sides, 1, false);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, (z0 + z1) / 2);
  g.deleteAttribute('uv');
  if (flat) { const t = g.toNonIndexed(); g.dispose(); g = t; g.computeVertexNormals(); }
  else { g = creased(g, 0.9); }
  return g;
}

export function merge(list) {
  const geos = list.filter(Boolean).map((g) => {
    let h = g.index ? g.toNonIndexed() : g;
    if (h.attributes.uv) h.deleteAttribute('uv');
    return h;
  });
  if (!geos.length) return null;
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o);
    o += g.attributes.position.count * 3;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// Apply a 4x4 matrix to a geometry and return it (chaining helper).
export function xf(g, m) { g.applyMatrix4(m); return g; }

// Split edges of flat (Z-facing) triangles wherever moving the vertices by zOf(r) would leave the
// straight edge more than `tol` away from the bent surface. Only edges that need it are split.
export function tessellateForBend(g, zOf, tol = 0.0002) {
  let p = Array.from(g.attributes.position.array);
  const flat = (i) => Math.abs(p[i + 2] - p[i + 5]) < 1e-7 && Math.abs(p[i + 2] - p[i + 8]) < 1e-7;
  const area2 = (i) => (p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) - (p[i + 6] - p[i]) * (p[i + 4] - p[i + 1]);

  // 1. The cap triangulation can contain a few needle triangles wound the wrong way round (they overlap their
  //    neighbours). Flat they are invisible; dished they would show as dark wedges, so they are dropped here.
  const sum = new Map();
  for (let i = 0; i < p.length; i += 9) if (flat(i)) sum.set(p[i + 2], (sum.get(p[i + 2]) || 0) + area2(i));
  let out = [];
  for (let i = 0; i < p.length; i += 9) {
    if (flat(i) && area2(i) * sum.get(p[i + 2]) <= 0) continue;
    for (let k = 0; k < 9; k++) out.push(p[i + k]);
  }
  p = out;

  // 2. Split each triangle until every edge follows the bend. The decision depends only on the edge itself,
  //    so two triangles sharing an edge always split it at the same point and no gaps open.
  const err = (ax, ay, bx, by) => Math.abs(zOf(Math.hypot((ax + bx) / 2, (ay + by) / 2)) - (zOf(Math.hypot(ax, ay)) + zOf(Math.hypot(bx, by))) / 2);
  const res = [], stack = [];
  for (let i = 0; i < p.length; i += 9) {
    if (!flat(i)) { for (let k = 0; k < 9; k++) res.push(p[i + k]); continue; }
    const z = p[i + 2];
    stack.push(p[i], p[i + 1], p[i + 3], p[i + 4], p[i + 6], p[i + 7], 0);
    while (stack.length) {
      const depth = stack.pop(), cy = stack.pop(), cx = stack.pop(), by = stack.pop(), bx = stack.pop(), ay = stack.pop(), ax = stack.pop();
      const e0 = err(ax, ay, bx, by), e1 = err(bx, by, cx, cy), e2 = err(cx, cy, ax, ay), worst = Math.max(e0, e1, e2);
      if (worst <= tol || depth > 40) { res.push(ax, ay, z, bx, by, z, cx, cy, z); continue; }
      if (worst === e0) { const mx = (ax + bx) / 2, my = (ay + by) / 2; stack.push(ax, ay, mx, my, cx, cy, depth + 1, mx, my, bx, by, cx, cy, depth + 1); }
      else if (worst === e1) { const mx = (bx + cx) / 2, my = (by + cy) / 2; stack.push(bx, by, mx, my, ax, ay, depth + 1, mx, my, cx, cy, ax, ay, depth + 1); }
      else { const mx = (cx + ax) / 2, my = (cy + ay) / 2; stack.push(cx, cy, mx, my, bx, by, depth + 1, mx, my, ax, ay, bx, by, depth + 1); }
    }
  }
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.Float32BufferAttribute(res, 3));
  g.dispose();
  return ng;
}

// ---- UVs in metres, so tiling materials keep their real scale on any part ----
// Tangents are written too: thin triangles give the renderer's own per-pixel tangent frame nothing stable to work from.
function tangentFor(n, o, tx, ty, tz, bx, by, bz, out) {
  const nx = n[o], ny = n[o + 1], nz = n[o + 2], d = nx * tx + ny * ty + nz * tz;
  let x = tx - nx * d, y = ty - ny * d, z = tz - nz * d;
  const l = Math.hypot(x, y, z) || 1;
  x /= l; y /= l; z /= l;
  const cx = ny * z - nz * y, cy = nz * x - nx * z, cz = nx * y - ny * x;
  const q = (o / 3) * 4;
  out[q] = x; out[q + 1] = y; out[q + 2] = z; out[q + 3] = cx * bx + cy * by + cz * bz >= 0 ? 1 : -1;
}

// Box projection: each triangle is mapped along the axis its face points down (zBias > 1 keeps tilted faces on the Z projection).
export function boxUV(g, zBias = 1) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = new Float32Array((p.length / 3) * 2), tan = new Float32Array((p.length / 3) * 4);
  const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let t = 0; t < p.length; t += 9) {
    const ax = Math.abs(n[t] + n[t + 3] + n[t + 6]), ay = Math.abs(n[t + 1] + n[t + 4] + n[t + 7]), az = Math.abs(n[t + 2] + n[t + 5] + n[t + 8]);
    const [a, b] = az * zBias >= ax && az * zBias >= ay ? [0, 1] : ax >= ay ? [1, 2] : [0, 2];
    for (let k = 0; k < 3; k++) {
      const o = t + k * 3;
      uv[(o / 3) * 2] = p[o + a]; uv[(o / 3) * 2 + 1] = p[o + b];
      tangentFor(n, o, AX[a][0], AX[a][1], AX[a][2], AX[b][0], AX[b][1], AX[b][2], tan);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('tangent', new THREE.BufferAttribute(tan, 4));
  return g;
}

// Wrap-around mapping for turned parts: u runs a whole number of tiles around the axle, v along the profile.
export function cylUV(g, radius, perMetre = 8) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = new Float32Array((p.length / 3) * 2), tan = new Float32Array((p.length / 3) * 4);
  const nU = Math.max(1, Math.round(TAU * radius * perMetre));
  for (let t = 0; t < p.length; t += 9) {
    const th = [0, 1, 2].map((k) => Math.atan2(p[t + k * 3 + 1], p[t + k * 3]));
    if (Math.max(...th) - Math.min(...th) > Math.PI) for (let k = 0; k < 3; k++) if (th[k] < 0) th[k] += TAU;
    for (let k = 0; k < 3; k++) {
      const o = t + k * 3, r = Math.hypot(p[o], p[o + 1]) || 1e-9, cx = p[o] / r, cy = p[o + 1] / r;
      uv[(o / 3) * 2] = (th[k] / TAU) * nU;
      uv[(o / 3) * 2 + 1] = (p[o + 2] + r) * perMetre;
      tangentFor(n, o, -cy, cx, 0, cx, cy, 1, tan);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('tangent', new THREE.BufferAttribute(tan, 4));
  return g;
}

// Split a non-indexed geometry (position + normal) into [unflagged, flagged] by a per-triangle flag.
export function splitByFlag(g, flags) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, out = [];
  for (const want of [0, 1]) {
    let c = 0;
    for (let t = 0; t < flags.length; t++) if (flags[t] === want) c++;
    if (!c) { out.push(null); continue; }
    const pp = new Float32Array(c * 9), nn = new Float32Array(c * 9);
    let o = 0;
    for (let t = 0; t < flags.length; t++) if (flags[t] === want) { pp.set(p.subarray(t * 9, t * 9 + 9), o); nn.set(n.subarray(t * 9, t * 9 + 9), o); o += 9; }
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.BufferAttribute(pp, 3)); h.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    out.push(h);
  }
  g.dispose();
  return out;
}

// A thin rod between two points [x, y, z].
export function rod(a, b, radius, sides = 5) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(radius, radius, len, sides, 1, true);
  g.deleteAttribute('uv');
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g;
}

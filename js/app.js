// Wheel Systems: scene, materials, controls, presets and export.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TAU, clamp, boxUV } from './geo.js';
import { layout, specLine } from './layout.js';
import { buildTire, treadMaps, drawSidewall } from './tire.js';
import { buildRim, RIM_STYLES, rimWindows, wireSegments } from './rim.js';
import { buildRotor, buildCaliper, buildHub, drawSwept, drawCaliperText } from './brakes.js';
import { zipStore } from './zip.js';
import { LIB, byId, applyLibrary, clearLibrary, luminance, search } from './materials.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, kids = []) => {
  const e = document.createElement(tag);
  for (const k in props) { if (k === 'text') e.textContent = props[k]; else if (k in e) e[k] = props[k]; else e.setAttribute(k, props[k]); }
  for (const c of kids) e.append(c);
  return e;
};

// ---------------- parameters ----------------
const DEFAULTS = {
  tireWidth: 245, aspect: 40, tread: 'sport', treadDepth: 8, pitches: 72, shoulder: 0.5, letters: 'white', brand: 'WHEEL SYSTEMS', gloss: 0.3,
  rimDia: 18, rimWidth: 8.5, rimStyle: 'split', spokes: 5, spokeWidth: 0.6, taper: 0.5, twist: 0, concavity: 30, lipDepth: 15, lugs: 5,
  rimFinish: 'gunmetal', lipPolished: false, rimBolts: false, dishCurve: 0, rimMachined: false, beadlock: false, capStyle: 'dome', lugFinish: 'chrome',
  matFace: '', matBarrel: '', matCaliper: '', matDetail: 3,
  rotorDia: 355, rotorThick: 32, rotorVent: 'vented', rotorFace: 'both', rotorWave: false, rotorHat: 'one', rotorMat: 'iron', heat: 0,
  showCaliper: true, calType: 'fixed', pistons: 3, calSize: 1, calPos: 150, calColor: 'red', calText: 'WS RACING',
  spin: 0, explode: 0, showTire: true, showRim: true, showRotor: true, showHub: true, autoRotate: false, quality: 'med', backdrop: 'auto',
};
const KEEP = ['spin', 'explode', 'showTire', 'showRim', 'showRotor', 'showHub', 'showCaliper', 'autoRotate', 'quality', 'backdrop', 'brand', 'calText', 'matDetail'];
const PRESETS = [
  ['Street sport', {}],
  ['Track day', { tireWidth: 305, aspect: 30, tread: 'semi', treadDepth: 5, pitches: 64, shoulder: 0.8, rimDia: 19, rimWidth: 11, rimStyle: 'mesh', spokes: 10,
    concavity: 25, lipDepth: 55, rimFinish: 'gold', lipPolished: true, rimBolts: true, rotorDia: 380, rotorThick: 34, rotorFace: 'slotted', rotorHat: 'two',
    calColor: 'yellow' }],
  ['Classic steel', { tireWidth: 205, aspect: 70, tread: 'touring', pitches: 60, shoulder: 0.2, rimDia: 15, rimWidth: 7, rimStyle: 'steel', spokes: 10, spokeWidth: 0.5,
    concavity: 20, lipDepth: 30, rimFinish: 'gloss', lipPolished: true, letters: 'whitewall', rotorDia: 280, rotorThick: 12, rotorVent: 'solid', rotorFace: 'plain',
    calType: 'floating', pistons: 1, calColor: 'silver' }],
  ['Off-road', { tireWidth: 285, aspect: 70, tread: 'mud', treadDepth: 17, pitches: 34, shoulder: 0.75, letters: 'raised', rimDia: 17, rimWidth: 9, rimStyle: 'star',
    spokes: 6, spokeWidth: 0.9, taper: 0.2, concavity: 10, lipDepth: 40, lugs: 6, rimFinish: 'matte', beadlock: true, lugFinish: 'black', rotorDia: 330, rotorThick: 30,
    rotorFace: 'plain', calType: 'floating', pistons: 2, calColor: 'black' }],
  ['Grand tourer', { tireWidth: 275, aspect: 35, tread: 'touring', pitches: 80, letters: 'raised', rimDia: 21, rimWidth: 9.5, rimStyle: 'star', spokes: 10, spokeWidth: 0.55,
    taper: 0.6, twist: 14, concavity: 35, lipDepth: 5, rimFinish: 'silver', rotorDia: 400, rotorFace: 'drilled', rotorHat: 'two', calColor: 'black' }],
  ['Rally', { tireWidth: 215, aspect: 60, tread: 'allTerrain', treadDepth: 11, pitches: 52, shoulder: 0.6, rimDia: 15, rimWidth: 7, rimStyle: 'star', spokes: 8,
    spokeWidth: 0.7, taper: 0.3, concavity: 15, lipDepth: 10, rimFinish: 'white', rotorDia: 300, rotorThick: 26, rotorFace: 'plain', pistons: 2 }],
  ['Hypercar', { tireWidth: 335, aspect: 30, pitches: 84, shoulder: 0.9, letters: 'raised', rimDia: 21, rimWidth: 12.5, rimStyle: 'twin', spokes: 5, spokeWidth: 0.7,
    twist: -8, concavity: 60, lipDepth: 0, rimFinish: 'gloss', rotorDia: 420, rotorThick: 38, rotorFace: 'drilled', rotorHat: 'two', rotorMat: 'ceramic',
    pistons: 4, calColor: 'orange' }],
  ['Aero EV', { tireWidth: 235, aspect: 45, tread: 'touring', pitches: 76, letters: 'raised', rimDia: 19, rimWidth: 8, rimStyle: 'aero', spokes: 9, spokeWidth: 0.5,
    twist: 22, concavity: 0, lipDepth: 0, rimFinish: 'gunmetal', rotorDia: 340, rotorFace: 'plain', pistons: 2, calColor: 'blue' }],
  ['Wire classic', { tireWidth: 215, aspect: 70, tread: 'touring', pitches: 64, shoulder: 0.2, letters: 'whitewall', rimDia: 15, rimWidth: 7, rimStyle: 'wire', spokes: 18,
    concavity: 40, lipDepth: 50, rimFinish: 'chrome', lipPolished: true, capStyle: 'spinner', rotorDia: 280, rotorThick: 12, rotorVent: 'solid', rotorFace: 'plain',
    calType: 'floating', pistons: 1, calColor: 'black' }],
  ['Turbine', { tireWidth: 265, aspect: 35, pitches: 80, letters: 'raised', rimDia: 20, rimWidth: 9.5, rimStyle: 'turbine', spokes: 12, taper: 0.7, concavity: 30,
    dishCurve: 0.5, lipDepth: 0, rimFinish: 'gloss', rimMachined: true, rotorDia: 380, rotorFace: 'slotted', calColor: 'green' }],
  ['Carbon trident', { tireWidth: 295, aspect: 30, tread: 'semi', treadDepth: 5, pitches: 70, shoulder: 0.85, letters: 'redline', rimDia: 20, rimWidth: 10.5, rimStyle: 'triple',
    spokes: 5, spokeWidth: 0.65, concavity: 45, dishCurve: 0.4, lipDepth: 10, rimFinish: 'matte', matFace: 'plastic.forged_carbon', matBarrel: 'metal.titanium_anodized',
    rotorDia: 400, rotorMat: 'ceramic', rotorFace: 'drilled', rotorHat: 'two', calColor: 'gold', lugFinish: 'gold' }],
];
const QUALITY = {
  low: { tireSegs: 320, treadCols: 30, sideCols: 9, rimSegs: 72, bendTol: 0.0012 },
  med: { tireSegs: 576, treadCols: 52, sideCols: 12, rimSegs: 112, bendTol: 0.0005 },
  high: { tireSegs: 864, treadCols: 72, sideCols: 16, rimSegs: 160, bendTol: 0.00025 },
};
const FINISH = {
  silver: { label: 'Silver', c: 0xc7cacf, m: 1, r: 0.3, cc: 0 },
  gunmetal: { label: 'Gunmetal', c: 0x4b4f56, m: 1, r: 0.34, cc: 0 },
  gloss: { label: 'Gloss black', c: 0x0c0c0d, m: 0.5, r: 0.22, cc: 1 },
  matte: { label: 'Matte black', c: 0x161617, m: 0.4, r: 0.72, cc: 0 },
  bronze: { label: 'Bronze', c: 0x8d6639, m: 1, r: 0.36, cc: 0 },
  gold: { label: 'Gold', c: 0xc8a03c, m: 1, r: 0.28, cc: 0 },
  chrome: { label: 'Chrome', c: 0xf4f4f4, m: 1, r: 0.03, cc: 0 },
  white: { label: 'White', c: 0xecece8, m: 0.05, r: 0.32, cc: 0.8 },
  red: { label: 'Candy red', c: 0x8f0f14, m: 0.7, r: 0.3, cc: 1 },
};
const CAL = {
  red: ['Red', 0xc4161c], yellow: ['Yellow', 0xf2c200], blue: ['Blue', 0x1546b8], orange: ['Orange', 0xf06a0c],
  green: ['Green', 0x3d9a2a], black: ['Black', 0x121214], silver: ['Silver', 0xb9bcc1], gold: ['Gold', 0xb8923a],
};
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// control schema: [type, key, label, ...]; `parts` says what must be rebuilt
const UI = {
  Tire: [
    ['seg', 'tread', 'Tread pattern', [['sport', 'Sport'], ['touring', 'Touring'], ['allTerrain', 'All-terrain'], ['mud', 'Mud'], ['winter', 'Winter'], ['semi', 'Semi-slick'], ['slick', 'Slick']], 'tire'],
    ['range', 'tireWidth', 'Section width', 155, 355, 5, 'tire', (v) => v + ' mm'],
    ['range', 'aspect', 'Aspect ratio', 25, 85, 5, 'tire', (v, L) => (L.aspect !== v ? `${L.aspect} (minimum sidewall)` : String(v))],
    ['range', 'treadDepth', 'Tread depth', 2, 20, 1, 'tire', (v) => v + ' mm'],
    ['range', 'pitches', 'Tread blocks around', 28, 110, 2, 'tire', (v) => String(v)],
    ['range', 'shoulder', 'Shoulder', 0, 1, 0.05, 'tire', (v) => (v < 0.34 ? 'Round' : v < 0.67 ? 'Medium' : 'Square')],
    ['seg', 'letters', 'Sidewall', [['none', 'Plain'], ['raised', 'Black letters'], ['white', 'White letters'], ['whitewall', 'Whitewall'], ['redline', 'Red line']], 'tire'],
    ['text', 'brand', 'Sidewall text', 22, 'tire'],
    ['range', 'gloss', 'Tire shine', 0, 1, 0.05, 'mat', (v) => Math.round(v * 100) + '%'],
  ],
  Rim: [
    ['rimstyle'],
    ['range', 'rimDia', 'Diameter', 13, 24, 1, 'all', (v) => v + ' in'],
    ['range', 'rimWidth', 'Width', 5, 13, 0.5, 'all', (v) => v + ' J'],
    ['range', 'spokes', 'Spokes or openings', 3, 24, 1, 'rim', (v) => String(v)],
    ['range', 'spokeWidth', 'Spoke width', 0.2, 1, 0.05, 'rim', (v) => Math.round(v * 100) + '%'],
    ['range', 'taper', 'Spoke taper', -0.5, 1, 0.05, 'rim', (v) => Math.round(v * 100) + '%'],
    ['range', 'twist', 'Twist', -40, 40, 1, 'rim', (v) => v + '°'],
    ['range', 'concavity', 'Concavity', 0, 80, 1, 'wheel', (v, L) => Math.round(L.conc * 1000) + ' mm'],
    ['range', 'dishCurve', 'Dish curve', -1, 1, 0.05, 'wheel', (v) => (Math.abs(v) < 0.03 ? 'Straight cone' : v > 0 ? `Bowl ${Math.round(v * 100)}%` : `Flared ${Math.round(-v * 100)}%`)],
    ['range', 'lipDepth', 'Lip depth', 0, 120, 1, 'wheel', (v, L) => Math.round(L.lipDepth * 1000) + ' mm'],
    ['seg', 'lugs', 'Lug nuts', [[4, '4'], [5, '5'], [6, '6']], 'wheel'],
    ['swatch', 'rimFinish', 'Finish', Object.entries(FINISH).map(([k, f]) => [k, f.label, hex(f.c)]), 'mat'],
    ['toggles', [['lipPolished', 'Polished barrel', 'mat'], ['rimMachined', 'Machined face', 'rim'], ['rimBolts', 'Three-piece bolts', 'wheel'], ['beadlock', 'Beadlock ring', 'rim']]],
    ['seg', 'capStyle', 'Centre cap', [['dome', 'Dome'], ['flat', 'Flat'], ['spinner', 'Spinner'], ['open', 'Open']], 'rim'],
    ['seg', 'lugFinish', 'Lug nuts', [['chrome', 'Chrome'], ['black', 'Black'], ['gold', 'Gold'], ['red', 'Red']], 'mat'],
  ],
  Rotor: [
    ['range', 'rotorDia', 'Diameter', 240, 420, 5, 'brakes', (v, L) => Math.round(L.Rrot * 2000) + ' mm' + (L.Rrot * 2000 < v - 1 ? ' (largest that fits)' : '')],
    ['range', 'rotorThick', 'Thickness', 8, 40, 1, 'brakes', (v, L) => Math.round(L.T * 1000) + ' mm'],
    ['seg', 'rotorVent', 'Construction', [['vented', 'Vented'], ['solid', 'Solid']], 'brakes'],
    ['seg', 'rotorFace', 'Friction face', [['plain', 'Plain'], ['drilled', 'Drilled'], ['slotted', 'Slotted'], ['both', 'Drilled + slotted']], 'brakes'],
    ['seg', 'rotorHat', 'Hat', [['one', 'One-piece'], ['two', 'Two-piece floating']], 'brakes'],
    ['seg', 'rotorMat', 'Material', [['iron', 'Cast iron'], ['ceramic', 'Carbon ceramic']], 'mat'],
    ['toggles', [['rotorWave', 'Wave edge', 'brakes']]],
    ['range', 'heat', 'Brake heat', 0, 1, 0.02, 'mat', (v) => Math.round(20 + v * v * 880) + ' °C'],
  ],
  Caliper: [
    ['toggles', [['showCaliper', 'Show caliper', 'xf']]],
    ['seg', 'calType', 'Type', [['fixed', 'Fixed monoblock'], ['floating', 'Floating']], 'brakes'],
    ['range', 'pistons', 'Pistons', 1, 4, 1, 'brakes', (v, L) => L.pistons + (L.fixed ? ` (${L.perSide} per side)` : '')],
    ['range', 'calSize', 'Size', 0.8, 1.2, 0.05, 'brakes', (v) => Math.round(v * 100) + '%'],
    ['range', 'calPos', 'Clock position', 0, 355, 5, 'caliper', (v) => v + '°'],
    ['swatch', 'calColor', 'Paint', Object.entries(CAL).map(([k, c]) => [k, c[0], hex(c[1])]), 'calpaint'],
    ['text', 'calText', 'Lettering', 14, 'caliper'],
  ],
  Materials: [
    ['materials'],
    ['range', 'matDetail', 'Pattern size', 1, 8, 1, 'mat', (v) => ['Largest', 'Large', 'Medium', 'Medium', 'Small', 'Small', 'Fine', 'Finest'][v - 1]],
  ],
  View: [
    ['range', 'spin', 'Spin', 0, 240, 5, 'xf', (v, L) => (v ? `${v} rpm · ${Math.round(((v * TAU) / 60) * L.Rt * 3.6)} km/h` : 'Stopped')],
    ['range', 'explode', 'Exploded view', 0, 1, 0.02, 'xf', (v) => Math.round(v * 100) + '%'],
    ['toggles', [['showTire', 'Tire', 'xf'], ['showRim', 'Rim', 'xf'], ['showRotor', 'Rotor', 'xf'], ['showHub', 'Hub and studs', 'xf'], ['autoRotate', 'Turntable', 'xf']]],
    ['seg', 'quality', 'Mesh detail', [['low', 'Low'], ['med', 'Medium'], ['high', 'High']], 'all'],
    ['seg', 'backdrop', 'Backdrop', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], 'xf'],
    ['buttons', [['btn-v-front', 'Front view'], ['btn-view', 'Three-quarter'], ['btn-v-side', 'Side view'], ['btn-v-back', 'Back view'], ['btn-reset', 'Reset everything']]],
  ],
};

let P = { ...DEFAULTS };
let L = layout(P);
let activePreset = 'Street sport';
const pending = new Set();
const readouts = [];
let dirty = true;

function sanitize(saved) {
  const out = { ...DEFAULTS };
  if (saved && typeof saved === 'object') for (const k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k]) out[k] = saved[k];
  return out;
}

// ---------------- scene ----------------
const stage = $('stage'), canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  $('fallback').style.display = 'flex';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x000000, 0);
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-2.2, 3, 4); scene.add(key);
const rimLight = new THREE.DirectionalLight(0xdfe8ff, 1.1); rimLight.position.set(2.5, 1.6, -3); scene.add(rimLight);

const camera = new THREE.PerspectiveCamera(30, 1, 0.02, 30);
camera.position.set(-0.95, 0.32, 1.35);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
controls.autoRotateSpeed = 1.6;
controls.addEventListener('change', () => { dirty = true; });
controls.addEventListener('start', () => { $('hud-hint').style.visibility = 'hidden'; });

const assembly = new THREE.Group(); assembly.name = 'WheelAssembly'; scene.add(assembly);
const spin = new THREE.Group(); spin.name = 'Rotating'; assembly.add(spin);
const G = {};
for (const n of ['tire', 'rim', 'nuts', 'rotor', 'hub']) { G[n] = new THREE.Group(); G[n].name = n; spin.add(G[n]); }
G.caliper = new THREE.Group(); G.caliper.name = 'caliper'; assembly.add(G.caliper);
const calInner = new THREE.Group(); G.caliper.add(calInner);

// soft contact shadow
const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.45, 'rgba(0,0,0,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const shadows = [0.75, 0.4].map((o) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: o, color: 0x000000 }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1; scene.add(m); return m;
});

// ---------------- materials ----------------
const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
const decalOpts = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
const M = {
  tire: std({ color: 0x1b1b1c, roughness: 0.8, metalness: 0 }),
  letters: std({ color: 0xe9e7df, roughness: 0.75, ...decalOpts }),
  rimFace: phys({}), rimBarrel: phys({}),
  rimCut: phys({ color: 0xdfe2e6, metalness: 1, roughness: 0.17 }),
  lug: std({ color: 0xc9ccd0, roughness: 0.22, metalness: 1 }),
  cap: std({ color: 0x15161a, roughness: 0.35, metalness: 0.6 }),
  steel: std({ color: 0xc9ccd0, roughness: 0.22, metalness: 1 }),
  plate: std({ color: 0xffffff, roughness: 0.4, metalness: 1, emissive: 0xff4a0a, emissiveIntensity: 0 }),
  core: std({ color: 0x5d6064, roughness: 0.62, metalness: 0.9, emissive: 0xff4a0a, emissiveIntensity: 0 }),
  hat: std({ color: 0x66696d, roughness: 0.55, metalness: 0.9 }),
  hub: std({ color: 0x3a3c40, roughness: 0.6, metalness: 0.85 }),
  calBody: phys({ roughness: 0.32, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12 }),
  calDark: std({ color: 0x1f1f21, roughness: 0.9, metalness: 0.1 }),
  calBacking: std({ color: 0x8a8d91, roughness: 0.45, metalness: 1 }),
  calBracket: std({ color: 0x45474a, roughness: 0.7, metalness: 0.8 }),
  calDecal: std({ color: 0xffffff, roughness: 0.5, ...decalOpts }),
};
const sweptCanvas = { iron: document.createElement('canvas'), ceramic: document.createElement('canvas') };
const sweptTex = {};
for (const k of ['iron', 'ceramic']) {
  sweptCanvas[k].width = sweptCanvas[k].height = 512; drawSwept(sweptCanvas[k], k === 'ceramic');
  sweptTex[k] = new THREE.CanvasTexture(sweptCanvas[k]); sweptTex[k].colorSpace = THREE.SRGBColorSpace; sweptTex[k].anisotropy = Math.min(8, maxAniso);
}
const letterCanvas = el('canvas', { width: 2048, height: 160 });
const letterTex = new THREE.CanvasTexture(letterCanvas);
letterTex.wrapS = THREE.RepeatWrapping; letterTex.colorSpace = THREE.SRGBColorSpace; letterTex.anisotropy = Math.min(8, maxAniso);
M.letters.map = letterTex;
let calTex = null, calCanvas = null;
let tireMaps = null, tireMapKey = '';

const LUG = { chrome: [0xc9ccd0, 0.22, 1], black: [0x141416, 0.4, 0.8], gold: [0xc8a03c, 0.25, 1], red: [0xb01018, 0.35, 0.6] };
const LIB_TARGETS = [['matFace', 'Rim face', () => M.rimFace], ['matBarrel', 'Barrel', () => M.rimBarrel], ['matCaliper', 'Caliper', () => M.calBody]];

function applyMaterials() {
  const f = FINISH[P.rimFinish] || FINISH.gunmetal;
  const set = (m, o) => { m.color.setHex(o.c); m.metalness = o.m; m.roughness = o.r; m.clearcoat = o.cc; m.clearcoatRoughness = 0.08; };
  // parts wearing a Material Manager material keep it; the others take the built-in finish
  for (const [k, , get] of LIB_TARGETS) if (!byId.has(P[k]) && get().userData.lib) clearLibrary(get());
  if (!byId.has(P.matFace)) set(M.rimFace, f);
  if (!byId.has(P.matBarrel)) set(M.rimBarrel, P.lipPolished ? { c: 0xe6e8ea, m: 1, r: 0.09, cc: 0 } : f);
  if (!byId.has(P.matCaliper)) {
    set(M.calBody, { c: (CAL[P.calColor] || CAL.red)[1], m: P.calColor === 'silver' || P.calColor === 'gold' ? 0.9 : 0.25, r: 0.32, cc: 1 });
    M.calBody.clearcoatRoughness = 0.12;
  }
  for (const [k, , get] of LIB_TARGETS) {
    const m = byId.get(P[k]);
    if (!m) continue;
    const perMetre = P.matDetail * 4 * (m.scale || 1), repeat = k === 'matBarrel' ? Math.max(1, Math.round(perMetre / 8)) : perMetre, mat = get();
    if (mat.userData.lib !== m.id || mat.userData.libRepeat !== repeat) { applyLibrary(mat, m, repeat, Math.min(8, maxAniso)); mat.userData.libRepeat = repeat; }
  }
  const lug = LUG[P.lugFinish] || LUG.chrome;
  M.lug.color.setHex(lug[0]); M.lug.roughness = lug[1]; M.lug.metalness = lug[2];
  M.tire.roughness = 0.86 - 0.42 * P.gloss;
  const cer = P.rotorMat === 'ceramic';
  M.plate.map = sweptTex[cer ? 'ceramic' : 'iron'];
  M.plate.color.setHex(cer ? 0x8c9096 : 0xc4c7cb); M.plate.metalness = cer ? 0.45 : 1; M.plate.roughness = cer ? 0.5 : 0.36;
  M.core.color.setHex(cer ? 0x3a3c3f : 0x5d6064);
  const two = P.rotorHat === 'two';
  M.hat.color.setHex(two ? 0x17181b : cer ? 0x3a3c3f : 0x66696d); M.hat.roughness = two ? 0.38 : 0.55;
  // heat: the metal darkens as it starts to glow, so low heat reads as dull red instead of pink
  const h = P.heat, glow = Math.pow(h, 1.5) * 1.7;
  M.plate.color.multiplyScalar(1 - 0.8 * Math.min(1, h * 2.5)); M.core.color.multiplyScalar(1 - 0.6 * Math.min(1, h * 2.5));
  M.plate.emissive.setRGB(1, 0.07 + 0.3 * h * h, 0.02 * h * h); M.core.emissive.copy(M.plate.emissive);
  M.plate.emissiveMap = M.plate.map;
  M.plate.emissiveIntensity = glow; M.core.emissiveIntensity = glow * 0.8;
  for (const k in M) M[k].needsUpdate = true;
  dirty = true;
}

// ---------------- building ----------------
function fill(group, items) {
  for (const c of [...group.children]) { if (c.isMesh) { c.geometry.dispose(); group.remove(c); } }
  for (const [geo, mat, name] of items) if (geo) { const m = new THREE.Mesh(geo, mat); m.name = name; group.add(m); }
}

function buildParts(parts) {
  const Q = dragLow ? QUALITY.low : QUALITY[P.quality] || QUALITY.med;
  if (parts.has('tire')) {
    const t = buildTire(L, P, Q);
    const depth = P.treadDepth / 1000, keyNow = [P.tread, P.treadDepth, Math.round(t.pitchLen * 2000), Math.round(t.tw * 500)].join('|');
    if (keyNow !== tireMapKey) {
      if (tireMaps) { tireMaps.normalMap.dispose(); tireMaps.map.dispose(); }
      tireMaps = treadMaps(P.tread, depth, t.pitchLen, t.tw, 512);
      tireMaps.normalMap.anisotropy = tireMaps.map.anisotropy = Math.min(8, maxAniso);
      tireMapKey = keyNow;
      M.tire.normalMap = tireMaps.normalMap; M.tire.map = tireMaps.map; M.tire.normalScale.set(1, 1); M.tire.needsUpdate = true;
    }
    const withLetters = P.letters !== 'none' && t.letters;
    if (withLetters) {
      const band = P.letters === 'whitewall' || P.letters === 'redline' ? P.letters : 'text';
      drawSidewall(letterCanvas, P.brand, `${P.tireWidth}/${L.aspect} R${P.rimDia}`, t.bandLen, t.bandR, band); letterTex.needsUpdate = true;
      M.letters.color.setHex({ white: 0xe9e7df, whitewall: 0xf0ede4, redline: 0xc8201a }[P.letters] || 0x303032);
      M.letters.roughness = P.letters === 'raised' ? 0.5 : 0.75;
    }
    else if (t.letters) t.letters.dispose();
    fill(G.tire, [[t.geometry, M.tire, 'Tire'], [withLetters ? t.letters : null, M.letters, 'SidewallLettering']]);
  }
  if (parts.has('rim')) {
    const r = buildRim(L, P, Q);
    fill(G.rim, [[r.face, M.rimFace, 'RimFace'], [r.faceCut, M.rimCut, 'RimFaceMachined'], [r.barrel, M.rimBarrel, 'RimBarrel'], [r.wires, M.steel, 'WireSpokes'],
      [r.beadlock, M.rimFace, 'BeadlockRing'], [r.hardware, M.steel, 'RimBolts'], [r.valve, M.cap, 'ValveStem']]);
    fill(G.nuts, [[r.cap, M.cap, 'CenterCap'], [r.spinner, M.steel, 'Spinner'], [r.nuts, M.lug, 'LugNuts']]);
  }
  if (parts.has('rotor')) {
    const r = buildRotor(L, P, Q);
    fill(G.rotor, [[r.plates, M.plate, 'RotorFaces'], [r.core, M.core, 'RotorCore'], [r.hat, M.hat, 'RotorHat'], [r.bobbins, M.steel, 'RotorBobbins']]);
  }
  if (parts.has('hub')) {
    const h = buildHub(L);
    fill(G.hub, [[h.hub, M.hub, 'Hub'], [h.studs, M.steel, 'Studs']]);
  }
  if (parts.has('caliper')) {
    const c = buildCaliper(L, P);
    const text = (P.calText || '').trim().toUpperCase();
    const w = 1024, h = clamp(Math.round(w / c.decalAspect), 48, 512);
    if (!calCanvas || calCanvas.height !== h) {
      if (calTex) calTex.dispose();
      calCanvas = el('canvas', { width: w, height: h });
      calTex = new THREE.CanvasTexture(calCanvas); calTex.colorSpace = THREE.SRGBColorSpace; calTex.anisotropy = Math.min(8, maxAniso);
      calTex.center.set(0.5, 0.5); M.calDecal.map = calTex; M.calDecal.needsUpdate = true;
    }
    if (c.body) boxUV(c.body);
    const libPaint = byId.get(P.matCaliper);
    const lightPaint = libPaint ? luminance(libPaint.color) > 0.35 : ['yellow', 'silver', 'gold'].includes(P.calColor);
    drawCaliperText(calCanvas, text, lightPaint ? '#16171a' : '#f4f4f2');
    calTex.rotation = Math.sin((P.calPos * Math.PI) / 180) < -0.15 ? Math.PI : 0;
    calTex.needsUpdate = true;
    if (!text) c.decal.dispose();
    fill(calInner, [[c.body, M.calBody, 'CaliperBody'], [c.dark, M.calDark, 'BrakePads'], [c.backing, M.calBacking, 'PadBacking'],
      [c.hardware, M.steel, 'CaliperHardware'], [c.bracket, M.calBracket, 'CaliperBracket'], [text ? c.decal : null, M.calDecal, 'CaliperLettering']]);
  }
}

function applyTransforms() {
  const e = P.explode, s = Math.max(0.3, L.W * 1.35);
  G.rim.position.z = 0.36 * s * e; G.nuts.position.z = 0.62 * s * e;
  G.rotor.position.z = -0.36 * s * e; G.hub.position.z = -0.66 * s * e;
  G.caliper.position.z = -0.36 * s * e; calInner.position.x = 0.5 * L.Rrot * e;
  G.caliper.rotation.z = (P.calPos * Math.PI) / 180;
  G.tire.visible = P.showTire; G.rim.visible = G.nuts.visible = P.showRim; G.rotor.visible = P.showRotor; G.hub.visible = P.showHub; G.caliper.visible = P.showCaliper;
  shadows[0].position.set(0, -L.Rt - 0.0005, 0); shadows[0].scale.set(L.Rt * 0.9, L.W * 1.5, 1);
  shadows[1].position.set(0, -L.Rt - 0.001, 0); shadows[1].scale.set(L.Rt * 2.6, L.W * 3.2 + 1.3 * s * e, 1);
  for (const m of shadows) m.visible = P.showTire;
  if (e !== lastExplode) { camera.position.multiplyScalar((1 + 0.9 * e) / (1 + 0.9 * lastExplode)); lastExplode = e; }
  controls.autoRotate = P.autoRotate;
  stage.dataset.backdrop = P.backdrop;
  const dark = P.backdrop === 'dark' || (P.backdrop === 'auto' && (document.documentElement.dataset.theme === 'dark' ||
    (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)));
  stage.dataset.tone = dark ? 'dark' : 'light';
  dirty = true;
}

function countTris() {
  let n = 0;
  assembly.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return n;
}

function updateReadouts() {
  const spec = $('spec'); spec.replaceChildren(...specLine(P, L).map((t) => el('span', { text: t })));
  for (const r of readouts) r();
  $('hud-tris').textContent = `${(countTris() / 1000).toFixed(0)}k triangles`;
}

const GROUPS = { all: ['tire', 'rim', 'rotor', 'caliper', 'hub'], wheel: ['rim', 'rotor', 'caliper', 'hub'], brakes: ['rotor', 'caliper'] };
function schedule(what) {
  if (what === 'mat') { applyMaterials(); if (pending.size === 0) pending.add('none'); return; }
  if (what === 'calpaint') { applyMaterials(); pending.add('caliper'); return; }
  for (const p of GROUPS[what] || [what]) pending.add(p);
}

let fitRt = 0, lastExplode = 0, dragLow = false;
function flush() {
  const parts = new Set(pending); pending.clear();
  L = layout(P);
  buildParts(parts);
  applyTransforms();
  updateReadouts();
  if (fitRt && Math.abs(L.Rt - fitRt) > 1e-4) { camera.position.multiplyScalar(L.Rt / fitRt); }
  fitRt = L.Rt;
  controls.minDistance = L.Rt * 1.3; controls.maxDistance = L.Rt * 16;
  save();
}

function frameCamera(dir = [-0.62, 0.2, 0.76]) {
  const w = stage.clientWidth, h = stage.clientHeight, aspect = w / Math.max(1, h);
  const half = THREE.MathUtils.degToRad(camera.fov / 2);
  const fit = (L.Rt * 1.22) / Math.sin(Math.atan(Math.tan(half) * Math.min(1, aspect)));
  camera.position.set(...dir).normalize().multiplyScalar(fit * (1 + 0.9 * P.explode));
  controls.target.set(0, 0, 0); controls.update(); fitRt = L.Rt; lastExplode = P.explode; dirty = true;
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const old = camera.aspect; camera.aspect = w / h; camera.updateProjectionMatrix();
  // keep the wheel the same apparent size when the stage gets narrower than it is tall
  const k = (a) => 1 / Math.sin(Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, a)));
  if (old) camera.position.multiplyScalar(k(camera.aspect) / k(old));
  dirty = true;
}

// ---------------- controls ----------------
const sync = [];
function setParam(k, v, parts) {
  if (P[k] === v) return;
  P[k] = v;
  if (!KEEP.includes(k)) { activePreset = null; markPreset(); }
  schedule(parts);
}
function setFill(input) { input.style.setProperty('--p', ((input.value - input.min) / (input.max - input.min)) * 100 + '%'); }

function buildUI() {
  const tabs = $('tabs'), panes = $('panes'), scroller = el('div', { className: 'tabscroll' });
  tabs.append(scroller);
  Object.keys(UI).forEach((name, ti) => {
    const pane = el('div', { className: 'pane' + (ti === 0 ? ' on' : ''), id: 'pane-' + name, role: 'tabpanel' });
    const tab = el('button', { className: 'tab', type: 'button', id: 'tab-' + name, role: 'tab', text: name });
    tab.setAttribute('aria-selected', ti === 0 ? 'true' : 'false'); tab.setAttribute('aria-controls', pane.id);
    tab.addEventListener('click', () => {
      for (const t of tabs.querySelectorAll('.tab')) t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      scroller.scrollLeft = Math.max(0, tab.offsetLeft - scroller.offsetLeft - 60);
      for (const p of panes.children) p.classList.toggle('on', p === pane);
      $('panel').classList.remove('closed'); $('collapse').setAttribute('aria-expanded', 'true');
      panes.scrollTop = 0; try { localStorage.setItem('wheel-systems-tab', name); } catch (e) { /* private mode */ }
    });
    scroller.append(tab);
    for (const def of UI[name]) pane.append(control(def));
    panes.append(pane);
  });
  const col = el('button', { id: 'collapse', type: 'button', title: 'Hide or show the controls' });
  col.setAttribute('aria-expanded', 'true'); col.setAttribute('aria-label', 'Hide or show the controls');
  col.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l5 5 5-5"/></svg>';
  col.addEventListener('click', () => { const c = $('panel').classList.toggle('closed'); col.setAttribute('aria-expanded', String(!c)); });
  tabs.append(col);
  try { const t = localStorage.getItem('wheel-systems-tab'); if (t && $('tab-' + t)) $('tab-' + t).click(); } catch (e) { /* private mode */ }

  const nav = $('presets');
  for (const [name, vals] of PRESETS) {
    const b = el('button', { className: 'chip', type: 'button', text: name, id: 'preset-' + name.toLowerCase().replace(/\W+/g, '-') });
    b.addEventListener('click', () => { loadParams({ ...DEFAULTS, ...vals }, name); });
    nav.append(b);
  }
  markPreset();
}

function markPreset() { for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.textContent === activePreset)); }

function control(def) {
  const [type, k, label] = def;
  if (type === 'range') {
    const [, , , min, max, step, parts, fmt] = def;
    const input = el('input', { type: 'range', id: 'c-' + k, min, max, step });
    const out = el('output', { id: 'o-' + k }); out.setAttribute('for', input.id);
    const heavy = ['tire', 'rim', 'wheel', 'brakes', 'all', 'caliper'].includes(parts);
    // while a slider is being dragged the meshes are rebuilt at low detail, then once more at full detail on release
    input.addEventListener('input', () => { setFill(input); if (heavy && P.quality !== 'low') dragLow = true; setParam(k, Number(input.value), parts); });
    input.addEventListener('change', () => { if (dragLow) { dragLow = false; schedule(parts); } });
    sync.push(() => { input.value = P[k]; setFill(input); });
    readouts.push(() => { out.textContent = fmt(P[k], L); });
    return el('div', { className: 'ctl' }, [el('div', { className: 'ctl-h' }, [el('label', { htmlFor: input.id, text: label }), out]), input]);
  }
  if (type === 'seg' || type === 'swatch') {
    const [, , , opts, parts] = def;
    const box = el('div', { className: type === 'seg' ? 'seg' : 'sw', role: 'group' }); box.setAttribute('aria-label', label);
    const out = type === 'swatch' ? el('output', { id: 'o-' + k }) : null;
    const btns = opts.map(([val, text, css]) => {
      const b = el('button', { type: 'button', id: `c-${k}-${val}` });
      if (type === 'seg') b.textContent = text; else { b.style.background = css; b.title = text; b.setAttribute('aria-label', text); }
      b.addEventListener('click', () => { setParam(k, val, parts); paint(); });
      return [b, val, text];
    });
    const paint = () => { for (const [b, val, text] of btns) { const on = P[k] === val; b.setAttribute('aria-pressed', String(on)); if (on && out) out.textContent = text; } };
    sync.push(paint);
    for (const [b] of btns) box.append(b);
    return el('div', { className: 'ctl' }, [el('div', { className: 'ctl-h' }, [el('span', { className: 'lab', text: label }), ...(out ? [out] : [])]), box]);
  }
  if (type === 'rimstyle') return rimStylePicker();
  if (type === 'materials') return materialsPane();
  if (type === 'text') {
    const [, , , max, parts] = def;
    const input = el('input', { type: 'text', id: 'c-' + k, className: 'txt', maxLength: max, autocomplete: 'off', spellcheck: false });
    input.addEventListener('input', () => setParam(k, input.value, parts));
    sync.push(() => { if (document.activeElement !== input) input.value = P[k]; });
    return el('div', { className: 'ctl' }, [el('div', { className: 'ctl-h' }, [el('label', { htmlFor: input.id, text: label })]), input]);
  }
  if (type === 'toggles') {
    return el('div', { className: 'ctl row2' }, def[1].map(([key, text, parts]) => {
      const input = el('input', { type: 'checkbox', id: 'c-' + key });
      input.addEventListener('change', () => setParam(key, input.checked, parts));
      sync.push(() => { input.checked = P[key]; });
      return el('label', { className: 'tog' }, [input, el('span', { text })]);
    }));
  }
  // buttons
  return el('div', { className: 'ctl row2' }, def[1].map(([id, text]) => el('button', { className: 'btn', type: 'button', id, text })));
}

// ---- rim style picker: a row of thumbnails drawn from the same window shapes the 3D rim uses ----
function drawRimThumb(cv, key, def) {
  const Pp = { ...DEFAULTS, rimStyle: key, ...def, twist: 0, concavity: 0, lipDepth: 0, rimBolts: false }, Lp = layout(Pp);
  const ctx = cv.getContext('2d'), S = cv.width, R = Lp.Rlip + 0.014, k = (S / 2 - 1) / R;
  ctx.translate(S / 2, S / 2); ctx.scale(k, -k);
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  const cut = (poly) => { ctx.beginPath(); poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); };
  if (key === 'wire') {
    ctx.beginPath(); ctx.arc(0, 0, Lp.Rlip - 0.004, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = '#000'; ctx.lineWidth = 0.0045;
    for (const [a, b] of wireSegments(Lp, Pp)) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, Lp.hubR, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
  } else for (const w of rimWindows(Lp, Pp)) cut(w);
  ctx.beginPath(); ctx.arc(0, 0, 0.024, 0, TAU); ctx.fill();
}

function rimStylePicker() {
  const row = el('div', { className: 'rs-row', role: 'group' }); row.setAttribute('aria-label', 'Face style');
  const out = el('output', { id: 'o-rimStyle' });
  const btns = RIM_STYLES.map(([key, label, def]) => {
    const cv = el('canvas', { width: 104, height: 104 });
    drawRimThumb(cv, key, def);
    const b = el('button', { type: 'button', className: 'rs', id: 'c-rimStyle-' + key }, [cv, el('span', { text: label })]);
    b.addEventListener('click', () => {
      if (P.rimStyle === key) return;
      P.spokes = def.spokes; setParam('rimStyle', key, 'rim');
      for (const s of sync) s();
    });
    return [b, key, label];
  });
  sync.push(() => {
    for (const [b, key, label] of btns) {
      const on = P.rimStyle === key; b.setAttribute('aria-pressed', String(on));
      if (on) { out.textContent = label; row.scrollLeft = Math.max(0, b.offsetLeft - row.offsetLeft - 76); }
    }
  });
  for (const [b] of btns) row.append(b);
  return el('div', { className: 'ctl wide' }, [el('div', { className: 'ctl-h' }, [el('span', { className: 'lab', text: `Face style (${RIM_STYLES.length})` }), out]), row]);
}

// ---- Material Manager library ----
const QUICK = ['car.alloy', 'metal.chrome', 'metal.black_chrome', 'metal.gunmetal', 'metal.anodized', 'metal.titanium', 'metal.titanium_anodized', 'metal.heat_tint',
  'metal.stainless_satin', 'metal.cast_aluminium', 'metal.brass_brushed', 'metal.bronze_oiled', 'metal.gold', 'metal.rose_gold', 'metal.damascus', 'metal.hammered_copper',
  'plastic.carbon', 'plastic.forged_carbon', 'plastic.kevlar', 'paint.car', 'paint.candy', 'paint.pearlescent', 'paint.chameleon', 'paint.powder_coat', 'paint.matte_wrap',
  'paint.wrinkle', 'paint.hammered', 'car.white_pearl', 'car.racing_green', 'car.burnt_orange', 'car.caliper', 'layer.candy_blue'].filter((id) => byId.has(id));
let matTarget = 'matFace';

function materialsPane() {
  const cur = el('output', { id: 'o-mat' });
  const clear = el('button', { className: 'btn small', type: 'button', id: 'btn-mat-clear', text: 'Use built-in finish' });
  const targets = el('div', { className: 'seg', role: 'group' }); targets.setAttribute('aria-label', 'Part to change');
  const quick = el('div', { className: 'mq' }), results = el('div', { className: 'mlist', id: 'mat-results' });
  const box = el('input', { type: 'search', id: 'c-matSearch', className: 'txt plain', placeholder: `Search all ${LIB.length} materials`, autocomplete: 'off', spellcheck: false });
  const choose = (id) => { setParam(matTarget, id, matTarget === 'matCaliper' ? 'calpaint' : 'mat'); refresh(); };
  const chip = (m, cls) => {
    const b = el('button', { type: 'button', className: cls, id: `c-mat-${cls}-${m.id.replace(/\W/g, '-')}` }, [el('i', {}), el('span', { text: m.name }), ...(cls === 'mrow' ? [el('small', { text: m.group })] : [])]);
    b.firstChild.style.background = m.color; b.dataset.id = m.id;
    b.addEventListener('click', () => choose(m.id));
    return b;
  };
  const tbtns = LIB_TARGETS.map(([k, label]) => {
    const b = el('button', { type: 'button', id: 'c-matTarget-' + k, text: label });
    b.addEventListener('click', () => { matTarget = k; refresh(); });
    targets.append(b); return [b, k];
  });
  for (const id of QUICK) quick.append(chip(byId.get(id), 'mchip'));
  const refresh = () => {
    for (const [b, k] of tbtns) b.setAttribute('aria-pressed', String(k === matTarget));
    const m = byId.get(P[matTarget]);
    cur.textContent = m ? m.name : 'Built-in finish';
    clear.disabled = !m;
    for (const b of [...quick.children, ...results.children]) b.setAttribute('aria-pressed', String(b.dataset.id === P[matTarget]));
  };
  clear.addEventListener('click', () => choose(''));
  box.addEventListener('input', () => {
    const q = box.value.trim();
    results.replaceChildren(...(q.length < 2 ? [] : search(q).map((m) => chip(m, 'mrow'))));
    if (q.length >= 2 && !results.children.length) results.append(el('p', { className: 'note', text: 'Nothing in the library matches that.' }));
    refresh();
  });
  sync.push(refresh);
  return el('div', { className: 'ctl wide mats' }, [
    el('p', { className: 'note', text: 'Materials from your Material Manager library. Pick the part, then a material.' }),
    targets,
    el('div', { className: 'ctl-h' }, [el('span', { className: 'lab', text: 'Now wearing' }), cur]),
    clear, quick, box, results,
  ]);
}

function loadParams(next, presetName = null) {
  for (const k of KEEP) next[k] = presetName ? P[k] : next[k];
  P = sanitize(next); activePreset = presetName; markPreset();
  for (const s of sync) s();
  applyMaterials(); schedule('all');
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b, step = 1) => Math.round((a + Math.random() * (b - a)) / step) * step;
function randomize() {
  const off = Math.random() < 0.25, dia = off ? rnd(15, 18) : rnd(16, 22), width = off ? 235 + 10 * rnd(0, 8) : 205 + 10 * rnd(0, 13);
  const [style, , styleDef] = pick(RIM_STYLES.filter(([k]) => (off ? ['star', 'steel', 'split', 'mesh', 'holes', 'slot', 'web', 'alt'] : RIM_STYLES.map((r) => r[0]).filter((x) => x !== 'disc')).includes(k)));
  const fixed = !off && Math.random() < 0.8;
  loadParams({
    ...DEFAULTS,
    tireWidth: width, aspect: off ? rnd(60, 80, 5) : rnd(30, 50, 5), tread: off ? pick(['allTerrain', 'mud']) : pick(['sport', 'sport', 'touring', 'semi', 'winter', 'slick']),
    treadDepth: off ? rnd(11, 18) : rnd(5, 9), pitches: off ? rnd(30, 50, 2) : rnd(60, 92, 2), shoulder: rnd(0.2, 1, 0.05), letters: pick(['none', 'raised', 'raised', 'white', 'white', 'whitewall', 'redline']),
    rimDia: dia, rimWidth: clamp(Math.round((width / 25.4 - 1) * 2) / 2, 5, 13), rimStyle: style,
    spokes: Math.max(3, styleDef.spokes + rnd(-1, 2)), dishCurve: Math.random() < 0.4 ? rnd(-0.5, 0.8, 0.05) : 0, rimMachined: Math.random() < 0.25, beadlock: off && Math.random() < 0.5,
    capStyle: pick(['dome', 'dome', 'flat', 'spinner']), lugFinish: pick(['chrome', 'chrome', 'black', 'gold', 'red']),
    spokeWidth: rnd(0.35, 0.9, 0.05), taper: rnd(0, 0.9, 0.05), twist: Math.random() < 0.35 ? rnd(-25, 25) : 0, concavity: rnd(0, 60), lipDepth: Math.random() < 0.5 ? rnd(0, 20) : rnd(20, 90),
    lugs: off ? pick([5, 6]) : pick([4, 5, 5, 5]), rimFinish: pick(Object.keys(FINISH)), lipPolished: Math.random() < 0.3, rimBolts: Math.random() < 0.25,
    rotorDia: rnd(280, 420, 5), rotorThick: rnd(24, 38), rotorVent: Math.random() < 0.85 ? 'vented' : 'solid', rotorFace: pick(['plain', 'drilled', 'slotted', 'both']),
    rotorWave: Math.random() < 0.12, rotorHat: Math.random() < 0.35 ? 'two' : 'one', rotorMat: !off && Math.random() < 0.2 ? 'ceramic' : 'iron', heat: 0,
    calType: fixed ? 'fixed' : 'floating', pistons: fixed ? rnd(1, 4) : rnd(1, 2), calSize: 1, calPos: pick([150, 30, 200, 340]), calColor: pick(Object.keys(CAL)),
  }, 'random');
  activePreset = null; markPreset();
}

// ---------------- persistence ----------------
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem('wheel-systems-v1', JSON.stringify(P)); } catch (e) { /* private mode */ } }, 300);
}

// ---------------- export ----------------
let toastTimer = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200); }

async function exportModel(downloads) {
  const btn = $('btn-export'); btn.disabled = true; toast('Packing the model…');
  const keepE = P.explode, keepR = spin.rotation.z;
  try {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    P.explode = 0; spin.rotation.z = 0; applyTransforms(); assembly.updateMatrixWorld(true);
    const glb = await new Promise((res, rej) => new GLTFExporter().parse(assembly, res, rej, { binary: true, onlyVisible: true }));
    const name = `wheel-${P.tireWidth}-${L.aspect}-r${P.rimDia}`;
    const spec = JSON.stringify({ generator: 'Wheel Systems', units: 'metres, axle along +Z', spec: specLine(P, L), params: P }, null, 2);
    const zip = zipStore([{ name: name + '.glb', data: new Uint8Array(glb) }, { name: name + '.json', data: new TextEncoder().encode(spec) }]);
    if (downloads) {
      await downloads.save({ filename: name + '.zip', data: zip });
      toast('Saved. The zip holds the .glb model and its settings.');
    } else {
      const a = el('a', { href: URL.createObjectURL(zip), download: name + '.zip' }); document.body.append(a); a.click(); a.remove();
      toast('Export started.');
    }
  } catch (e) {
    const code = e && e.code;
    toast(code === 'declined' ? 'Export cancelled.' : code === 'host_unavailable' ? 'This app cannot save files. Open the page in a browser to export.' : 'Export failed. Try again.');
  } finally {
    P.explode = keepE; spin.rotation.z = keepR; applyTransforms(); btn.disabled = false;
  }
}

// ---------------- boot ----------------
function start(hot) {
  let saved = hot && Object.keys(hot).length ? hot : null;
  if (!saved) { try { saved = JSON.parse(localStorage.getItem('wheel-systems-v1') || 'null'); } catch (e) { saved = null; } }
  if (saved) { P = sanitize(saved); activePreset = null; }
  window.claude?.hot?.snapshot?.(() => P);
  L = layout(P);
  buildUI();
  for (const s of sync) s();
  applyMaterials();
  pending.clear(); schedule('all'); flush();
  resize(); frameCamera();

  $('btn-random').addEventListener('click', randomize);
  $('btn-view').addEventListener('click', () => frameCamera());
  $('btn-v-front').addEventListener('click', () => frameCamera([0, 0.04, 1]));
  $('btn-v-side').addEventListener('click', () => frameCamera([-1, 0.14, 0.04]));
  $('btn-v-back').addEventListener('click', () => frameCamera([0.6, 0.2, -0.78]));
  $('btn-reset').addEventListener('click', () => { loadParams({ ...DEFAULTS }); activePreset = 'Street sport'; markPreset(); spin.rotation.z = 0; frameCamera(); });
  new ResizeObserver(resize).observe(stage);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTransforms);
  new MutationObserver(applyTransforms).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.fonts?.ready?.then(() => { schedule('tire'); schedule('caliper'); });

  const exp = $('btn-export');
  if (window.claude?.use) {
    window.claude.use('downloads').then((d) => { if (d) { exp.hidden = false; exp.addEventListener('click', () => exportModel(d)); } }).catch(() => {});
  } else { exp.hidden = false; exp.addEventListener('click', () => exportModel(null)); }

  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (pending.size) flush();
    if (P.spin > 0) { spin.rotation.z -= ((P.spin * TAU) / 60) * dt; dirty = true; }
    if (controls.update()) dirty = true;
    if (dirty) { renderer.render(scene, camera); dirty = false; }
  };
  requestAnimationFrame(frame);
  window.__wheel = { get P() { return P; }, get L() { return L; }, loadParams, PRESETS, DEFAULTS, camera, controls, frameCamera };
}

if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});

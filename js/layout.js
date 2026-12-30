// Turns the user parameters into one consistent set of dimensions (metres) that every builder shares.
import { clamp } from './geo.js';

const PCD = { 4: 0.05, 5: 0.05715, 6: 0.06985 };

export function layout(P) {
  const L = {};
  // ---- tire + rim envelope ----
  L.Rr = (P.rimDia * 0.0254) / 2;                 // bead seat radius
  L.rimW = P.rimWidth * 0.0254;                   // bead to bead
  L.W = P.tireWidth / 1000;                       // section width
  L.H = Math.max((L.W * P.aspect) / 100, 0.06);   // section height (kept buildable)
  L.aspect = Math.round((L.H / L.W) * 100 / 5) * 5;
  L.Rt = L.Rr + L.H;
  L.zf = L.rimW / 2 + 0.011;                      // front edge of the rim flange
  L.flangeR = L.Rr + 0.0175;

  // ---- wheel face ----
  L.tS = 0.018 + (P.rimDia - 13) * 0.0012;        // spoke thickness
  L.lugs = P.lugs;
  L.rP = PCD[P.lugs] || PCD[5];
  L.hubR = L.rP + 0.026;
  L.ring = P.rimBolts ? 0.014 : 0.007;            // outer ring of the face
  L.Rlip = L.Rr - 0.010;                          // barrel inner radius in front of the face
  L.Rw = L.Rlip - L.ring;                         // outer radius of the windows
  L.Rb = L.Rr - 0.027;                            // barrel inner radius behind the face
  L.b1 = Math.min(0.075, L.rimW * 0.36);          // back shoulder of the drop well
  const faceMin = -L.rimW / 2 + L.b1 + 0.03 + L.tS;
  L.zFace = Math.max(L.zf - 0.008 - P.lipDepth / 1000, faceMin);
  L.lipDepth = L.zf - 0.008 - L.zFace;
  const concMax = Math.max(0, L.zFace - L.tS - 0.012 - (-L.rimW / 2 + 0.008));
  L.conc = Math.min(P.concavity / 1000, concMax);
  L.zHub = L.zFace - L.conc;                      // front of the hub pad
  L.zM = L.zHub - L.tS - 0.012;                   // mounting plane
  L.Rf = L.Rlip + 0.004;                          // outer edge of the face, where the dish ends (no crease before it)
  // Dish profile: a straight cone at 0; positive curve stays flat near the hub and plunges at the rim, negative does the reverse.
  const dc = P.dishCurve || 0;
  L.bend = (r) => {
    const rho = clamp((r - L.hubR) / (L.Rf - L.hubR), 0, 1);
    return -L.conc * (dc >= 0 ? 1 - Math.pow(rho, 1 + 1.6 * dc) : Math.pow(1 - rho, 1 + 1.6 * -dc));
  };
  L.wellStart = Math.min(L.rimW / 2 - 0.034, L.zFace - L.tS - 0.004);

  // ---- brakes ----
  const sc = P.calSize;
  L.calScale = sc;
  L.fixed = P.calType === 'fixed';
  L.bridgeT = 0.018 * sc;
  L.rotorMax = L.Rb - L.bridgeT - 0.004;
  L.Rrot = clamp(P.rotorDia / 2000, 0.1, L.rotorMax);
  L.band = Math.max(0.028, Math.min(L.Rrot * 0.38, 0.078, L.Rrot - (L.rP + 0.021)));
  L.ri = L.Rrot - L.band;
  L.vented = P.rotorVent === 'vented';
  L.T = L.vented ? clamp(P.rotorThick / 1000, 0.018, 0.04) : clamp(P.rotorThick / 1000, 0.008, 0.016);
  L.tp = L.vented ? clamp(L.T * 0.26, 0.005, 0.009) : 0.0016;
  L.padT = 0.013 * sc;
  L.bodyOut = (L.fixed ? 0.034 : 0.015) * sc;     // caliper depth outboard of the pad
  L.bodyIn = (L.fixed ? 0.034 : 0.018) * sc;
  const half = L.T / 2 + L.padT + 0.002 + L.bodyOut;
  const rCheck = Math.max(L.hubR, L.ri - 0.012);
  const spokeBack = L.zFace - L.tS + L.bend(rCheck);
  L.zR = Math.min(spokeBack - 0.005 - half, L.zM - 0.014 - L.T / 2);   // rotor centre plane
  L.rh = Math.min(L.hubR - 0.002, L.ri - 0.010);  // hat radius

  // caliper envelope
  const perSide = L.fixed ? clamp(P.pistons, 1, 4) : clamp(P.pistons, 1, 2);
  L.perSide = perSide;
  L.pistons = L.fixed ? perSide * 2 : perSide;
  L.pr = clamp(L.band * 0.36, 0.013, 0.022) * (L.fixed ? [1, 0.95, 0.85, 0.78][perSide - 1] : 1.25);
  L.rc = L.Rrot - L.band * 0.5;
  const arc = perSide * (2 * L.pr + 0.008) + 0.034 * sc;
  L.alpha = clamp(arc / L.rc, 0.5, 1.75);
  L.rOut = L.Rrot + L.bridgeT;
  L.rIn = L.Rrot - L.band * 0.94;
  return L;
}

export function specLine(P, L) {
  const face = { plain: 'plain', drilled: 'drilled', slotted: 'slotted', both: 'drilled + slotted' }[P.rotorFace];
  return [
    `${P.tireWidth}/${L.aspect} R${P.rimDia}`,
    `${P.rimDia}×${P.rimWidth}J`,
    `${Math.round(L.Rrot * 2000)} mm ${face}`,
    `${L.pistons}-piston ${L.fixed ? 'fixed' : 'floating'}`,
  ];
}

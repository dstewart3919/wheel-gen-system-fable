# Wheel Gen System Fable

Wheel Systems: a 3D generator for car wheels and brakes that runs in the browser.

Live: https://dstewart3919.github.io/wheel-gen-system-fable/

## What it does

- **Tire**: seven tread patterns cut into the mesh, section width, aspect ratio, tread depth, block count, shoulder shape, sidewall lettering with the real size, whitewall or red line.
- **Rim**: 21 face styles (Star, Split Y, Twin, Trident, V-spoke, Alternating, Hollow spoke, Turbine, Sawblade, Petal, Mesh, Lattice, Web, Wire, Big holes, Steel, Slot mag, Honeycomb, Arc slots, Aero, Moon disc), spoke count, width, taper, twist, concavity, dish curve, lip depth, lug count, finishes, machined face, three-piece bolts, beadlock ring, centre caps.
- **Rotor**: diameter, thickness, vented or solid, plain / drilled / slotted, wave edge, one- or two-piece hat, cast iron or carbon ceramic, heat glow.
- **Caliper**: fixed monoblock (2 to 8 pistons) or floating (1 to 2), size, clock position, paint, lettering.
- **Materials**: the 946 materials of the Material Manager library on the rim face, barrel and caliper. Each uses the library's own values; the surface patterns are simpler ones drawn here, not the Material Manager's baked textures.
- **View**: spin, exploded view, per-part visibility, turntable, mesh detail, backdrop, camera views.
- Presets, Randomize, and Export (a zip with the `.glb` model and its settings).

## Files

| Path | What |
| --- | --- |
| `index.html` | The page and its styles. |
| `js/app.js` | Scene, materials, controls, presets, export. |
| `js/layout.js` | Turns the settings into one set of shared dimensions. |
| `js/tire.js`, `js/rim.js`, `js/brakes.js` | The part generators. |
| `js/geo.js` | Geometry helpers. |
| `js/materials.js`, `js/matlib.js` | The material library rows (from `material-manager`, kit version 222) and how they are applied. |
| `js/zip.js` | Minimal zip writer for the export. |

No build step. three.js 0.170.0 loads from jsDelivr.

## Status

Tested in a headless desktop browser at phone and desktop size. Not yet tried on a real phone.

// Phase 1.6 light-cell culling check. Asserts the shipped wiring in main.js:
// street-light Points and window-light instanced meshes live in 500 m cells with
// frustum + distance culling, night gating preserved, and per-cell first-N caps.
import { readFileSync } from 'fs';
const src = readFileSync('main.js', 'utf8');
const need = [
  "let lightCells = []; // Phase 1.6: one THREE.Points per 500 m cell, so far cells skip render",
  "let winCells = []; // Phase 1.6: one InstancedMesh per 500 m cell, so far cells skip render",
  "const kx = Math.floor(r2[0] / CH), ky = Math.floor(r2[1] / CH), key = kx + ',' + ky;",
  "const kx = Math.floor(u[0] / CH), ky = Math.floor(-u[2] / CH), key = kx + ',' + ky;",
  "g.computeBoundingSphere();",
  "if (mesh.computeBoundingSphere) mesh.computeBoundingSphere();",
  "const vis = litN && d < Q.cull + 500;",
  "c.pts.geometry.setDrawRange(0, Math.max(0, Math.min(c.total, Q.lights - c.base)));",
  "const vis = litW && c.total > 0 && d < Q.cull + 500;",
  "c.mesh.count = Math.max(0, Math.min(c.total, Q.wins - c.base));",
  "// same global first-N cap as before, per cell",
  "lightCells: lightCells.length, winCells: winCells.length,",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// No stale single-cloud references left.
for (const bad of ["lightPts.frustumCulled = false", "winMesh = mesh", "winMesh.count", "lightPts.visible"])
  if (src.includes(bad)) { console.error("STALE " + bad); process.exit(1); }
// Per-cell first-N cap math, replicated from the shipped formula: with a global
// cap of 10 and cells of sizes [4, 4, 4] in list order, cell 0 keeps 4, cell 1
// keeps 4, cell 2 keeps 2; the total is still 10 in the original order.
const sizes = [4, 4, 4]; const kept = []; let base = 0;
for (const total of sizes) { kept.push(Math.max(0, Math.min(total, 10 - base))); base += total; }
if (JSON.stringify(kept) !== JSON.stringify([4, 4, 2])) { console.error("FAIL cap math " + JSON.stringify(kept)); process.exit(1); }
console.log("LIGHT_CELLS_OK");

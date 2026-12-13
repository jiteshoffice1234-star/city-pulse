// Wiring checks for the Phase 1.6 tree LOD in main.js: far tree cells (beyond
// 2,200 m) swap to a one-canopy geometry (one icosahedron, 20 triangles) instead
// of the full trunk + three canopies (80 triangles). Near cells keep the detailed
// geometry; the swap runs in the same frame-loop pass that toggles visibility and
// shadow casting, and is guarded until the LOD geometries exist.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
let fail = 0;
const has = (needle, why) => { if (!src.includes(needle)) { console.log('MISS: ' + why); fail++; } };
has('let treeGeoNear = null, treeGeoFar = null', 'module-level LOD geometry slots');
has('function makeTreeGeometryFar()', 'far-LOD geometry builder exists');
has('paintGeom(c1, 0x4f8a3c, 1)', 'far canopy painted like the detailed first canopy');
has('return mergeGeoms([c1]);', 'far geometry is a single merged canopy');
has('treeGeoNear = geo; treeGeoFar = makeTreeGeometryFar();', 'LOD geometries assigned when trees build');
has('if (treeGeoNear && treeGeoFar)', 'LOD swap guarded until geometries exist');
has('const lodGeo = d > 2200 ? treeGeoFar : treeGeoNear;', 'distance tier picks the geometry');
has('if (c.mesh.geometry !== lodGeo) c.mesh.geometry = lodGeo;', 'swap only when the tier changes');
if ((src.match(/treeGeoFar/g) || []).length < 4) { console.log('MISS: expected at least 4 treeGeoFar references'); fail++; }
console.log(fail ? 'FAIL=' + fail : 'TREE_LOD_OK');
process.exit(fail ? 1 : 0);

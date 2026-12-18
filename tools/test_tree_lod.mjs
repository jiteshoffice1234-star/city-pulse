// Wiring checks for the Phase 1.6 tree LOD, extended in Phase 3: far tree cells
// (beyond 2,200 m) swap to a cheap one-piece geometry per archetype instead of
// the detailed near geometry. Near cells keep the detailed geometry; the swap
// runs in the same frame-loop pass that toggles visibility and shadow casting,
// and each cell carries its own near/far geometry pair for its archetype.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
let fail = 0;
const has = (needle, why) => { if (!src.includes(needle)) { console.log('MISS: ' + why); fail++; } };
has('let treeGeoNear = null, treeGeoFar = null', 'module-level default-archetype LOD geometry slots');
has('function makeTreeGeometryFar()', 'default far-LOD geometry builder exists');
has('function makePalmGeometry()', 'palm near-LOD geometry builder exists');
has('function makePalmGeometryFar()', 'palm far-LOD geometry builder exists');
has('function makeCanopyTreeGeometry()', 'wide-canopy near-LOD geometry builder exists');
has('function makeCanopyTreeGeometryFar()', 'wide-canopy far-LOD geometry builder exists');
has('const archR = rng(87);', 'archetype draw runs on its own rng stream');
has('u < 0.12 ? 1 : u < 0.26 ? 2 : u < 0.34 ? 3 : 0', 'archetype shares: 12% palm, 14% wide canopy, 8% gulmohar flame, rest default');
has("nearGeo: treeGeos[a][0], farGeo: treeGeos[a][1]", 'each cell carries its archetype near/far geometry pair');
has('treeGeoNear = geo; treeGeoFar = makeTreeGeometryFar();', 'default LOD geometries still assigned when trees build');
has('c.mesh = new THREE.InstancedMesh(c.nearGeo, mat, c.mats.length);', 'cell mesh built on its own near geometry');
has('if (c.nearGeo && c.farGeo)', 'LOD swap guarded until the cell geometries exist');
has('const lodGeo = d > 2200 ? c.farGeo : c.nearGeo;', 'distance tier picks the cell archetype geometry');
has('if (c.mesh.geometry !== lodGeo) c.mesh.geometry = lodGeo;', 'swap only when the tier changes');
console.log(fail ? 'FAIL=' + fail : 'TREE_LOD_OK');
process.exit(fail ? 1 : 0);

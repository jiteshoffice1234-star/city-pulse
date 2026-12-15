// Wiring checks for the Phase 3 street-furniture bins: public dustbins are a
// fourth furniture type, placed deterministically beside market zones and park
// edges, built procedurally (no GLB dependency) onto the same instancing path,
// so quality caps and the Real-data-only hide toggle apply through the same code.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let fail = 0;
const has = (needle, why) => { if (!src.includes(needle)) { console.log('MISS: ' + why); fail++; } };
has("import { mergeGeoms, paintGeom } from './city.js?v=4.31';", 'geometry helpers imported from city.js');
has('const bins = [];', 'bins placement array exists');
has('bins.length < 20', 'market-zone bins capped');
has('bins.length >= 26) break;', 'park bins capped');
has('return { lights, benches, stalls, bins, trees, bushes };', 'placements returned with bins');
has('bins: furnPlacements.bins.length', 'furnMax carries bins');
has('const binBody = new THREE.CylinderGeometry(0.42, 0.36, 0.78, 8);', 'procedural bin body');
has('const binGeo = mergeGeoms([binBody, binLid, binRing]);', 'bin parts merged into one geometry');
has('furnMeshes.bins = binMesh;', 'bin mesh registered on the furniture path');
has('fillFurniture(binMesh, furnPlacements.bins, 1, binGeo.boundingBox);', 'bins placed through the shared filler');
has("['lights', 'benches', 'stalls', 'bins']", 'quality caps cover bins');
has('bins: 5 }, med: { lights: 100, benches: 22, stalls: 8, bins: 11', 'per-tier bin caps');
if ((src.match(/bins/g) || []).length < 10) { console.log('MISS: expected at least 10 bins references'); fail++; }
console.log(fail ? 'FAIL=' + fail : 'FURN_BINS_OK');
process.exit(fail ? 1 : 0);

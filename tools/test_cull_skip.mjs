// Wiring checks for the Phase 1.6 culled-actor skip in living_city.js: culled
// pedestrians, animals and vehicles rewrote their full set of zero matrices every
// frame even though nothing changed. Now the zero block runs once on the
// transition into the culled state, tracked by a wasCulled flag per actor, and
// the pedestrian eye/pupil locals are preallocated instead of 4 Matrix4
// allocations per visible pedestrian per frame.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let fail = 0;
const has = (needle, why) => { if (!src.includes(needle)) { console.log('MISS: ' + why); fail++; } };
has('const EYE_LOCAL=[', 'reusable eye locals defined');
has('PUP_LOCAL=[new THREE.Matrix4().makeTranslation(-0.055,0,.155)', 'reusable pupil locals defined');
has('TMP_M=new THREE.Matrix4();', 'reusable temp matrix defined');
has('TMP_M.multiplyMatrices(dummy.matrix,EYE_LOCAL[e])', 'eye matrix composed without allocation');
has('TMP_M.multiplyMatrices(dummy.matrix,PUP_LOCAL[e])', 'pupil matrix composed without allocation');
has('if(!n.wasCulled){', 'pedestrian zero block gated on the wasCulled flag');
has('n.wasCulled=true;', 'pedestrian flag set on cull');
has('n.wasCulled=false;', 'pedestrian flag cleared on the visible path');
has('if(!a.wasCulled){', 'animal zero block gated on the wasCulled flag');
has('a.wasCulled=true;', 'animal flag set on cull');
has('a.wasCulled=false;', 'animal flag cleared on the visible path');
has('if(!v.wasCulled){', 'vehicle zero block gated on the wasCulled flag');
has('v.wasCulled=true;', 'vehicle flag set on cull');
has('v.wasCulled=false;', 'vehicle flag cleared on the visible path');
if (src.includes('dummy.matrix.clone().multiply')) { console.log('MISS: per-frame clone allocation still present'); fail++; }
if (src.includes('new THREE.Matrix4().makeTranslation(e?0.055')) { console.log('MISS: per-frame eye local allocation still present'); fail++; }
const skips = (src.match(/wasCulled=true/g) || []).length;
const clears = (src.match(/wasCulled=false/g) || []).length;
if (skips !== 3 || clears !== 3) { console.log('MISS: expected 3 flags set and 3 cleared, got ' + skips + '/' + clears); fail++; }
console.log(fail ? 'FAIL=' + fail : 'CULL_SKIP_OK');
process.exit(fail ? 1 : 0);

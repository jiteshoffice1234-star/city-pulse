// Wiring checks for the Phase 3 weather wet-ground response in main.js:
// ground, terrain and land-cover materials darken with the env wet value,
// water gets choppier through a uWet uniform, and the road darkening from the
// earlier wet step is untouched.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };
const line = (needle) => s.split('\n').find(l => l.includes(needle)) || '';

// 1) the wet material registry exists and every member stores its base colour
has(s.includes('const wetMats = []; // Phase 3 weather'), 'wetMats registry exists');
has((s.match(/userData\.wetBase = .*\.color\.clone\(\)/g) || []).length === 4, 'all four wet materials store a wetBase colour');
has((s.match(/wetMats\.push\(/g) || []).length === 4, 'ground, terrain, LU and WT materials join wetMats');
has(s.includes('wetMats.push(groundMat)'), 'flat ground material in the wet set');
has(s.split('\n').some(l => l.includes('wetMats.push(mat)')), 'terrain material in the wet set');
has(s.includes('wetMats.push(luMesh.material)'), 'land-cover material in the wet set');
has(s.includes('wetMats.push(wtMesh.material)'), 'water-body outline material in the wet set');

// 2) the frame loop darkens the wet set and leaves the road rule alone
const wetLine = line('m.color.copy(m.userData.wetBase).multiplyScalar(wetK)');
has(wetLine.includes('1 - e.wet * 0.22'), 'ground darkening scales from the env wet value');
has(line('window.__roadMat) window.__roadMat.color.setScalar').includes('1 - e.wet * 0.35'), 'existing road wet darkening untouched');
has(!!line('satFade.push(luMesh)'), 'land-cover mesh still feeds satFade in order');

// 3) water: uWet uniform wired from the loop into the wave shader
has(s.includes('waterMat.userData.uWet = { value: 0 };'), 'water carries a uWet uniform slot');
has(s.includes('sh.uniforms.uWet = waterMat.userData.uWet;'), 'water shader receives uWet');
has(s.includes('uniform float uWet;'), 'wave shader declares uWet');
has(!!line('float wetK = 1.0 + uWet * 0.9;'), 'wave amplitude scales with wet');
has(!!line('waterMat.userData.uWet.value = e.wet'), 'main loop drives uWet from the env wet value');

// 4) cache bumped
has(idx.includes('main.js?v=4.72'), 'index.html serves main.js v=4.72');
has(!idx.includes('main.js?v=4.71'), 'old cache tag gone');

console.log(fail === 0 ? 'WET_GROUND_OK' : 'FAIL=' + fail);
process.exit(fail === 0 ? 0 : 1);

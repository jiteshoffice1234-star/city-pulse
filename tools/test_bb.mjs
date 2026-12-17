// Wiring checks for the Phase 3 rooftop hoardings in city.js: flat mid-rise
// roofs (not gabled) along their longest facade get a steel-framed billboard
// panel (front/back/top/bottom faces) on steel posts, all lit=0, real normals.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!s.includes(needle)) throw new Error('missing: ' + what); };

has('const bbSeed = Math.abs(Math.sin((cx + 5.19) * 33.719 + (cy + 2.61) * 19.283) * 43758.5453) % 1;', 'deterministic hoarding seed');
has('if (!gable && ty <= 1 && h >= 12 && h <= 22 && ar0 >= 120 && chlLen >= 9 && bbSeed < 0.14) {', 'eligibility: flat mid-rise roofs, gabled excluded');
has("if (bnx * ((bp.x + bq.x) / 2 - cx) + bny * ((bp.y + bq.y) / 2 - cy) < 0) { bnx = -bnx; bny = -bny; } // outward normal", 'panel faces away from the centroid');
has('// panel front', 'panel front face');
has('// panel back', 'panel back face');
has('// panel top', 'panel top face');
has('// panel bottom', 'panel bottom face');
has('const bNP = bl > 6 ? 3 : 2, phx = 0.06;', 'steel posts, third post on long panels');
has('bbPush([bbC(-phx, phx, 0.12), bbC(phx, phx, 0.12), bbC(phx, phx, bY0), bbC(-phx, phx, bY0)], [bnx, 0, -bny], bPostC);', 'post outer face with real normal');
has('const bSkinC = new THREE.Color([0xd9cfae, 0xb04a3e, 0x3f6ea6][Math.floor(bbSeed * 37) % 3]);', 'faded skin palette');
has('c.col.push(colr.r, colr.g, colr.b); c.lit.push(0); }', 'all hoarding quads unlit');
if (!main.includes("city.js?v=4.31'")) throw new Error('main.js not importing city.js 4.30');
if (!idx.includes('main.js?v=4.110')) throw new Error('index.html not serving main.js v=4.86');
console.log('BB_OK');

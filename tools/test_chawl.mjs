// Wiring checks for the Phase 3 chawl verandas in city.js: long low walk-up
// rows (not huts, not stilt buildings) get a shared covered walkway with a
// colonnade along their longest facade - slab top/underside/outer fascia,
// plinth top and kerb, and columns every ~3.2 m, all lit=0 with real normals.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!s.includes(needle)) throw new Error('missing: ' + what); };

has('const chlSeed = Math.abs(Math.sin((cx + 3.17) * 26.147 + (cy + 7.31) * 51.719) * 43758.5453) % 1;', 'deterministic chawl seed');
has('if (!stilt && !isHut && ty <= 1 && h >= 7 && h <= 11 && ar0 >= 90 && chlLen >= 14 && chlDepth >= 4 && chlDepth <= 10 && chlSeed < 0.6) {', 'eligibility: long low rows, stilt and huts excluded');
has("if (cnx * ((cp.x + cq.x) / 2 - cx) + cny * ((cp.y + cq.y) / 2 - cy) < 0) { cnx = -cnx; cny = -cny; } // outward normal", 'facade normal points away from the centroid');
has('// slab top', 'slab top face');
has('// slab underside', 'slab underside face');
has('// outer fascia', 'slab outer fascia');
has('// plinth top', 'plinth top face');
has('// plinth kerb', 'plinth kerb face');
has('const chlN = Math.max(2, Math.round(chlLen / 3.2));', 'column spacing ~3.2 m');
has('chlPush([chlC(-hx, hx, yb + 0.22), chlC(hx, hx, yb + 0.22), chlC(hx, hx, yb + chlBot), chlC(-hx, hx, yb + chlBot)], [cnx, 0, -cny], chlColC);', 'column outer face with real normal');
has('c.col.push(colr.r, colr.g, colr.b); c.lit.push(0); }', 'all veranda quads unlit');
if (!main.includes("city.js?v=4.31'")) throw new Error('main.js not importing city.js 4.29');
if (!idx.includes('main.js?v=4.127')) throw new Error('index.html not serving main.js v=4.85');
console.log('CHAWL_OK');

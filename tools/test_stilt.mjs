// Wiring checks for the Phase 3 stilt-floor building archetype in city.js:
// eligible buildings raise their walls onto parking columns, the shader keeps
// its shopfront band off the columns via the lit=2 sentinel, and the shared rng
// stream is untouched.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const env = readFileSync(new URL('../env.js', import.meta.url), 'utf8');
const living = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };
const line = (needle) => s.split('\n').find(l => l.includes(needle)) || '';

// 1) the stilt decision exists with the right guards and never calls rand()
const stiltLine = line('const stilt =');
has(stiltLine.includes('const stilt ='), 'stilt decision exists');
has(stiltLine.includes('!isHut'), 'stilt excludes huts');
has(stiltLine.includes("ty <= 1"), 'stilt only on regular (ty<=1) buildings');
has(stiltLine.includes("arch === 'midrise' || arch === 'walkup'"), 'stilt only for midrise/walkup archetypes');
has(stiltLine.includes('h >= 10'), 'stilt needs h >= 10');
has(stiltLine.includes('ar0 >= 55'), 'stilt needs a footprint of at least 55 m2');
has(stiltLine.includes('stiltSeed < 0.32'), 'stilt takes about a third of eligible buildings');
has(!stiltLine.includes('rand()'), 'stilt decision must not draw from the shared rng stream');
has(line('const stiltSeed').includes('Math.sin(cx * 12.9898 + cy * 78.233)'), 'stiltSeed is a deterministic centroid hash');

// 2) walls raise onto the stilt height, ground columns + floor plate exist
has(line('const stiltH').includes('stiltH = 3.0'), 'stilt floor is 3 m');
has((s.match(/yb \+ \(stilt \? stiltH : 0\)/g) || []).length === 2, 'wall bottom corners raise on stilt');
has(line('const colBox').includes('const colBox'), 'column builder exists');
has((s.match(/quad\(\[/g) || []).length >= 4, 'column box pushes its four side quads');
has(s.includes('c.lit.push(2);'), 'columns carry the lit=2 shader sentinel');
has(s.includes('if (len > 4.2) colBox('), 'long edges get an intermediate column');
has(s.includes('floor plate: slab band over the stilt line'), 'floor plate band exists');

// 3) shader keeps shopfronts off the columns and off the stilt opening
has(s.includes('float shop = gf * step(sh3, 0.5) * step(vLit, 1.5);'), 'shopfront band gated on lit < 1.5');

// 4) cache bumps are consistent
has(main.includes("city.js?v=4.31"), 'main.js imports city.js 4.23');
has(env.includes("city.js?v=4.31"), 'env.js imports city.js 4.23');
has(living.includes("city.js?v=4.31"), 'living_city.js imports city.js 4.23');
has(idx.includes('main.js?v=4.140'), 'index.html serves main.js 4.76');
console.log(fail ? 'FAIL=' + fail : 'STILT_OK');

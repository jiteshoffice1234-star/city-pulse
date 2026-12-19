// Wiring checks for the Phase 3 depth zebra crossings beside bus shelters in main.js.
import { readFileSync } from 'fs';
const main = readFileSync('main.js', 'utf8');
const idx = readFileSync('index.html', 'utf8');
let bad = 0;
const has = (needle, what) => { if (!main.includes(needle)) { console.error('MISSING ' + what + ': ' + needle); bad++; } };
has('function makeZebraCrossings()', 'makeZebraCrossings defined');
has('makeZebraCrossings(); // Phase 3 depth: zebra crossings beside bus shelters', 'called after speed bumps');
has('const rz = rng(103)', 'dedicated rng stream');
has('for (const [x, y] of BUSSTOPS)', 'anchored to real bus stops');
has('if (k > 4) continue; const p = makePath(f); if (p.len >= 20) paths.push({ p, k })', 'nearest road sample per stop');
has('if (!best || best.d > 70 * 70) continue', 'distance cap 70 m');
has('const roadW = ROAD_W[best.k]', 'stripe span follows road class');
has('best.x + best.dx * sgn * 7', 'crossing 7 m from the shelter');
has('i % 2 ? WORN : WHITE', 'worn stripe alternation');
has('(hAt0 ? hAt0(sx, sy) : 0) + 0.03', 'terrain-following stripe height');
has('window.__cityZebra = placed', 'placed count exposed');
if (!idx.includes('v=4.131')) { console.error('MISSING index version 4.99'); bad++; }
if (bad) { console.error('SWEEP ' + (11 - bad) + '/11'); process.exit(1); }
console.log('ZEBRA_OK SWEEP 11/11');

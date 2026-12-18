// Wiring checks for the Phase 3 depth parked two-wheeler rows in main.js.
import { readFileSync } from 'fs';
const main = readFileSync('main.js', 'utf8');
let bad = 0;
const has = (needle, what) => { if (!main.includes(needle)) { console.error('MISSING ' + what + ': ' + needle); bad++; } };
has('function makeParking()', 'makeParking defined');
has('tag(makeParking);', 'makeParking called after hawkers');
has('rng(777)', 'dedicated rng stream');
has('p[1] === \'station\'', 'anchored to station POIs');
has('if (k > 2) continue;', 'wide roads only (k <= 2)');
has('c[5] / 2 + 1.1', 'roadside offset past the kerb');
has('put(x, y, 0, 0.45, 0.40, 0.50, 1.30, dx, dy, body);', 'scooter body slab');
has('put(x, y, 0.5, 0.30, 0.05, 0.56, 0.56, dx, dy, TIRE);', 'bicycle wheel card');
has('Math.hypot(c[0] - last[0], c[1] - last[1]) < 2.4', 'min spacing between parked vehicles');
has('vertexColors: true', 'merged vertex-colored mesh');
const idx = readFileSync('index.html', 'utf8');
if (!idx.includes('v=4.116')) { console.error('MISSING index version 4.99'); bad++; }
if (bad) { console.error('SWEEP ' + (11 - bad) + '/11'); process.exit(1); }
console.log('PARKING_OK SWEEP 11/11');

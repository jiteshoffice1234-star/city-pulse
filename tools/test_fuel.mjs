// Wiring checks for the petrol pumps at mapped fuel POIs feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makePetrolPumps defined', /function makePetrolPumps\(\)/.test(main));
check('dedicated rng stream', /const r = rng\(117\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('fuel anchor includes pois2', /\[\.\.\.DATA\.pois, \.\.\.\(DATA\.pois2 \|\| \[\]\)\]\.filter\(\(p\) => p\[1\] === 'fuel'\)/.test(main));
check('roadside setback', /side \* 11/.test(main));
check('spacing check', /Math\.hypot\(px - x, py - y\) < 60/.test(main));
check('canopy slab', /put\(x, y, 0, 0, 4\.6, 13, 0\.45, 9, fx, fy, SLAB\)/.test(main));
check('red fascia bands', /put\(x, y, 0, 4\.5, 4\.28, 13, 0\.3, 0\.14, fx, fy, FASCIA\)/.test(main));
check('canopy columns', /for \(const l of \[-5\.5, 0, 5\.5\]\) for \(const fw of \[-3\.5, 3\.5\]\) put\(x, y, l, fw, 2\.17, 0\.35, 4\.35, 0\.35, fx, fy, COL\)/.test(main));
check('pump islands + dispensers', /put\(x, y, l, fw, 0\.87, 0\.55, 1\.25, 0\.45, fx, fy, pc\)/.test(main));
check('price totem', /put\(x, y, -6\.8, 3\.5, 1\.6, 0\.45, 3\.2, 0\.25, fx, fy, TOT\)/.test(main));
check('office kiosk behind canopy', /put\(x, y, 0, -6, 1\.4, 6, 2\.8, 4, fx, fy, KIOSK\)/.test(main));
check('count exposed', /window\.__cityFuel = count/.test(main));
check('registered after park props', /tag\(makeParkProps\);[\s\S]*?tag\(makePetrolPumps\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.122', vm && vm[1] === '4.122');

console.log(fails === 0 ? 'FUEL_OK' : 'FUEL_FAILS ' + fails);
process.exit(fails ? 1 : 0);

// Wiring checks for the public water taps feature (pyaau).
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeWaterTaps defined', /function makeWaterTaps\(\)/.test(main));
check('dedicated rng stream 121', /const r = rng\(121\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('anchors to marketplace, park, place_of_worship', /'marketplace', 'park', 'place_of_worship'/.test(main));
check('anchors to pois2 temples and worship', /p\[1\] === 'temple' \|\| p\[1\] === 'worship'/.test(main));
check('major roads only k<=3', /if \(k > 3\) continue; const p = makePath\(f\); if \(p\.len >= 60\) paths\.push\(p\);/.test(main));
check('roadside offset 6.5 m', /nx \* side \* 6\.5/.test(main));
check('spacing check 25 m', /Math\.hypot\(px - x, py - y\) < 25/.test(main) && /Math\.hypot\(px - sx, py - sy\) < 25/.test(main));
check('cap 60 taps', /count >= 60\) break/.test(main));
check('concrete platform slab', /1\.3, 0\.14, 1\.0, hx, hy, SLAB/.test(main));
check('standpipe with blue band', /0\.2, 0\.3, 0\.2, hx, hy, BAND/.test(main));
check('spout protrudes toward road', /0\.1, 0\.09, 0\.4, hx, hy, PIPE/.test(main));
check('drain grate', /0\.9, 0\.04, 0\.5, hx, hy, GRATE/.test(main));
check('bucket beside some taps', /r\(\) < 0\.55\) vbox\(pos, col, nrm, x \+ rx \* 0\.5/.test(main));
check('count exposed', /window\.__cityTap = count/.test(main));
check('registered after construction sites', /tag\(makeConstructionSites\);[\s\S]*?tag\(makeWaterTaps\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.133', vm && vm[1] === '4.133');

console.log(fails === 0 ? 'WATERTAP_OK' : 'WATERTAP_FAILS ' + fails);
process.exit(fails ? 1 : 0);

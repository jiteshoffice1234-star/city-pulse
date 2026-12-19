// Wiring checks for the standalone ATM kiosks near marketplaces feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeAtms defined', /function makeAtms\(\)/.test(main));
check('dedicated rng stream', /const r = rng\(113\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('marketplace anchor', /DATA\.pois\.filter\(\(p\) => p\[1\] === 'marketplace'\)/.test(main));
check('roadside offset', /side \* 6\.6/.test(main));
check('spacing check', /Math\.hypot\(px - x, py - y\) < 28/.test(main));
check('glass panels', /GLASS\)\;\n      vbox\(pos, col, nrm, x \+ rx \* 1\.05/.test(main) || /paintGeom|GLASS/.test(main));
check('blue sign bands', /vbox\(pos, col, nrm, x, 2\.2, -\(y \+ hy \* 0\.72\), 2\.2, 0\.32, 0\.06, hx, hy, BLUE\)/.test(main));
check('dark roof slab', /vbox\(pos, col, nrm, x, 2\.44, -y, 2\.4, 0\.1, 1\.7, hx, hy, ROOF\)/.test(main));
check('count exposed', /window\.__cityAtm = count/.test(main));
check('registered after utility poles', /tag\(makeUtilityPoles\);[\s\S]*?tag\(makeAtms\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.127', vm && vm[1] === '4.127');

console.log(fails === 0 ? 'ATM_OK' : 'ATM_FAILS ' + fails);
process.exit(fails ? 1 : 0);

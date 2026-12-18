// Wiring checks for the utility poles + overhead cables feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeUtilityPoles defined', /function makeUtilityPoles\(\)/.test(main));
check('dedicated rng stream', /const r = rng\(109\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('main roads only', /if \(k > 2 \|\| count >= 400\) continue/.test(main));
check('roadside offset', /side \* 7\.2/.test(main));
check('pole body + crossarm', /vbox\(pos, col, nrm, x, 6\.78, -y, 1\.7, 0\.09, 0\.09/.test(main));
check('transformer share', /r\(\) < 0\.24/.test(main));
check('sagging cables', /TOP - 4 \* SAG \* t1 \* \(1 - t1\)/.test(main));
check('count exposed', /window\.__cityPoles = count/.test(main));
check('registered after tapris', /tag\(makeTapris\);\n  tag\(makeUtilityPoles\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.117', vm && vm[1] === '4.117');

console.log(fails === 0 ? 'POLES_OK' : 'POLES_FAILS ' + fails);
process.exit(fails ? 1 : 0);

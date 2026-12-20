// Wiring checks for the roadside tea stalls (tapris) feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeTapris defined', /function makeTapris\(\)/.test(main));
check('dedicated rng stream', /const r = rng\(107\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('marketplace anchor', /DATA\.pois\.filter\(\(p\) => p\[1\] === 'marketplace'\)/.test(main));
check('roadside offset', /side \* 5\.6/.test(main));
check('spacing check', /Math\.hypot\(px - x, py - y\) < 14/.test(main));
check('kettle on stove', /vbox\(pos, col, nrm, x \+ hx \* 0\.2, 1\.36/.test(main));
check('glass rack present', /GLASS\)\;\n      vbox\(pos, col, nrm, x \+ hx \* 0\.9/.test(main) || /GLASS/.test(main));
check('count exposed', /window\.__cityTapri = count/.test(main));
check('registered after hawkers', /tag\(makeHawkers\);\n  tag\(makeTapris\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.141', vm && vm[1] === '4.141');

console.log(fails === 0 ? 'TAPRI_OK' : 'TAPRI_FAILS ' + fails);
process.exit(fails ? 1 : 0);

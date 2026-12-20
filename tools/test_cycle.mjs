// Wiring checks for the cycle stands at schools feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeCycleStands defined', /function makeCycleStands\(\)/.test(main));
check('dedicated rng stream 125', /const r = rng\(125\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('anchors to pois2 school and college', /p\[1\] === 'school' \|\| p\[1\] === 'college'/.test(main));
check('30 percent take', /r\(\) >= 0\.3\) continue;/.test(main));
check('cap 70 stands', /count >= 70\) break/.test(main));
check('nearest road within 130 m', /d < 130\) cands\.push/.test(main));
check('roadside offset 6.5 m', /nx \* side \* 6\.5/.test(main));
check('spacing check 20 m', /Math\.hypot\(px - x, py - y\) < 20/.test(main));
check('rail stand with legs', /5\.0, 0\.06, 0\.06, hx, hy, RAIL/.test(main));
check('shade roof on 40 percent', /r\(\) < 0\.4\) \{/.test(main) && /5\.2, 0\.07, 1\.7, hx, hy, ROOF/.test(main));
check('cycles 4-6 per stand', /const nc = 4 \+ \(\(r\(\) \* 3\) \| 0\);/.test(main));
check('cycle wheels as thin vertical slabs', /0\.035, 0\.62, 0\.62, fx2, fy2, WHEEL/.test(main));
check('frame, seat, handlebar boxes', /0\.78, 0\.05, 0\.04, fx2, fy2, fc/.test(main) && /0\.13, 0\.04, 0\.09, fx2, fy2, DARK/.test(main) && /0\.05, 0\.04, 0\.44, fx2, fy2, DARK/.test(main));
check('4-colour frame palette', /const FRAMES = \[\[0\.55, 0\.16, 0\.14\], \[0\.16, 0\.35, 0\.55\], \[0\.2, 0\.4, 0\.22\], \[0\.2, 0\.2, 0\.22\]\]/.test(main));
check('terrain anchored', /TERR \? terrainHAt\(x, y\) : 0/.test(main));
check('count exposed', /window\.__cityCycle = count/.test(main));
check('registered after hoardings', /tag\(makeHoardings\);[\s\S]*?tag\(makeCycleStands\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.139', vm && vm[1] === '4.139');

console.log(fails === 0 ? 'CYCLE_OK' : 'CYCLE_FAILS ' + fails);
process.exit(fails ? 1 : 0);

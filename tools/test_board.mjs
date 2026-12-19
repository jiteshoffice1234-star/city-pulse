// Wiring checks for the hoardings feature (rooftop billboards + street-pole boards).
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeHoardings defined', /function makeHoardings\(\)/.test(main));
check('dedicated rng stream 123', /const r = rng\(123\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('rooftop gate h>=8 area>=160', /b\[3\] === 4 \|\| h < 8 \|\| a < 160/.test(main));
check('rooftop share 4 percent', /r\(\) >= 0\.04\) continue;/.test(main));
check('rooftop cap 60', /bCount >= 60\) break/.test(main));
check('H-frame posts', /0\.28, 2\.6, 0\.28, fx, fy, FRAME/.test(main));
check('crossbar', /6\.2, 0\.14, 0\.14, fx, fy, FRAME/.test(main));
check('billboard panel', /7, 2\.7, 0\.16, fx, fy, pc/.test(main));
check('abstract stripe bands', /7, 0\.45, 0\.05, fx, fy, STRIPE/.test(main));
check('street boards on k<=2 roads', /if \(k > 2\) continue; const p = makePath\(f\); if \(p\.len >= 60\) paths\.push\(p\);/.test(main));
check('street board spacing 140 m', /Math\.hypot\(px - x, py - y\) < 140/.test(main));
check('street board cap 55', /pCount >= 55\) break/.test(main));
check('street pole + board geometry', /0\.16, 4\.6, 0\.16, fx, fy, FRAME/.test(main) && /2\.6, 1\.5, 0\.1, fx, fy, pc/.test(main));
check('generic colours, no text or logos in geometry', (() => { const i = main.indexOf('function makeHoardings'); const sl = main.slice(i, main.indexOf('\nfunction ', i + 10)); const words = (sl.match(/["'][A-Za-z]{3,}["']/g) || []).filter((w) => !/^'(position|color|normal)'$/.test(w)); return words.length === 0; })());
check('terrain anchored for street boards', /TERR \? terrainHAt\(x, y\) : 0/.test(main));
check('count exposed', /window\.__cityBoard = bCount \+ pCount/.test(main));
check('registered after water taps', /tag\(makeWaterTaps\);[\s\S]*?tag\(makeHoardings\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.134', vm && vm[1] === '4.134');

console.log(fails === 0 ? 'BOARD_OK' : 'BOARD_FAILS ' + fails);
process.exit(fails ? 1 : 0);

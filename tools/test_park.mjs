// Wiring checks for the park benches + play equipment feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeParkProps defined', /function makeParkProps\(\)/.test(main));
check('dedicated rng stream', /const r = rng\(115\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('park anchor', /DATA\.pois\.filter\(\(p\) => p\[1\] === 'park'\)/.test(main));
check('nearby park dedupe', /Math\.hypot\(cx - sx, cy - sy\) < 60/.test(main));
check('road clearance check', /Math\.hypot\(rx - x, ry - y\) >= d/.test(main));
check('terrain height per item', /terrainHAt\(px, py\)/.test(main));
check('bench seat slats', /put\(px, py, y0, 0, 0\.22, 0\.46, 1\.7, 0\.05, 0\.16, fx, fy, WOOD\)/.test(main));
check('bench backrest', /put\(px, py, y0, 0, 0\.34, 0\.86, 1\.7, 0\.16, 0\.05, fx, fy, WOOD\)/.test(main));
check('swing top bar', /put\(px, py, y0, 0, 0, 2\.32, 2\.3, 0\.09, 0\.09, fx, fy, FRAME\)/.test(main));
check('swing chains + seats', /put\(px, py, y0, l, 0, 0\.62, 0\.5, 0\.05, 0\.26, fx, fy, RED\)/.test(main));
check('slide chute segments', /put\(px, py, y0, 0, 1\.0 \+ i \* 0\.8, 1\.4 - i \* 0\.35, 0\.6, 0\.06, 0\.8, fx, fy, CHUTE\)/.test(main));
check('seesaw plank', /put\(px, py, y0, 0, 0, 0\.52, 3\.2, 0\.07, 0\.5, fx, fy, WOOD\)/.test(main));
check('counts exposed', /window\.__cityPark = benches; window\.__cityPlay = play/.test(main));
check('registered after ATMs', /tag\(makeAtms\);[\s\S]*?tag\(makeParkProps\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.140', vm && vm[1] === '4.140');

console.log(fails === 0 ? 'PARK_OK' : 'PARK_FAILS ' + fails);
process.exit(fails ? 1 : 0);

// Wiring checks for the rooftop cell towers feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('TWR stream declared', /rw = rng\(105\)/.test(main));
check('TWR array declared', /DISH = \[\], TWR = \[\]/.test(main));
check('tall-building gate', /h >= 15 && a > 220 && ip\.d >= 2\.6 && rw\(\) < 0\.09/.test(main));
check('TWR push', /TWR\.push\(\[tx, h, -ty2,/.test(main));
check('tower geometry merged', /twrGeo = mergeGeoms\(twrPieces\)/.test(main));
check('tower cells', /roofCells\.tower = mkRoofCells\(TWR\.slice\(0, isTouch \? 200 : 500\)/.test(main));
check('cull loop covers tower', /roofCells\.tower, roofCells\.kit\.A/.test(main));
check('stats count tower', /tower\.length/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.138', vm && vm[1] === '4.138');

console.log(fails === 0 ? 'TOWER_OK' : 'TOWER_FAILS ' + fails);
process.exit(fails ? 1 : 0);

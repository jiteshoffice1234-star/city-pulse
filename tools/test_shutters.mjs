// Wiring checks for the shop shutters + awnings near marketplaces feature.
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('dedicated rng stream', /rs = rng\(111\)/.test(main));
check('SHUT array declared', /TWR = \[\], SHUT = \[\]/.test(main));
check('marketplace anchor list', /MKT = DATA\.pois\.filter\(\(p\) => p\[1\] === 'marketplace'\)/.test(main));
check('ground floor gate', /h >= 3 && a >= 45 && rs\(\) < 0\.62/.test(main));
check('proximity radius', /< 140\)/.test(main));
check('facade offset', /mxS \+ nxS \* 0\.09/.test(main));
check('shutter geometry baked', /BoxGeometry\(4\.0, 2\.5, 0\.09\)\.translate\(0, 1\.25, 0\)/.test(main));
check('ribs baked', /0\.055\); paintGeom\(shRib/.test(main));
check('awning + signboard band', /paintGeom\(shAwn, 0xe8e4dc\)/.test(main) && /paintGeom\(shSign, 0x22262b\)/.test(main));
check('per-shop tint palette', /SHUTCOLS = \[0xb3402f, 0x2e6b45, 0x2f5a8c, 0xc2912e, 0x7a3b52, 0x37787d\]/.test(main));
check('cells registered', /roofCells\.shut = mkRoofCells\(SHUT\.slice\(0, isTouch \? 1200 : 3500\)/.test(main));
check('cull loop covers shut', /roofCells\.dish, roofCells\.shut, roofCells\.tower/.test(main));
check('stats counts shut', /roofCells\.dish\.length \+ roofCells\.shut\.length \+/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.112', vm && vm[1] === '4.112');

console.log(fails === 0 ? 'SHUTTERS_OK' : 'SHUTTERS_FAILS ' + fails);
process.exit(fails ? 1 : 0);

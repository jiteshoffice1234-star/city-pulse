// Wiring checks for the construction sites feature (scaffold, net, material piles).
import { readFileSync } from 'fs';
let fails = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

const main = readFileSync('main.js', 'utf8');
check('makeConstructionSites defined', /function makeConstructionSites\(\)/.test(main));
check('dedicated rng stream 119', /const r = rng\(119\), o = \{\}, pos = \[\], col = \[\], nrm = \[\]/.test(main));
check('height and area gate', /b\[3\] === 4 \|\| h < 5 \|\| h > 18 \|\| a < 90/.test(main));
check('archetype share 1.5 percent', /r\(\) >= 0\.015/.test(main));
check('site cap 80', /count >= 80\) break/.test(main));
check('major-road proximity via 20 m grid', /const cell = new Map\(\)/.test(main) && /nearRoad\(ip\.x, ip\.y, 80\)/.test(main));
check('bamboo poles along facade', /0\.09, top, 0\.09, nx, ny, BAM/.test(main));
check('horizontal ledgers', /best\.L \+ 0\.4, 0\.07, 0\.07, nx, ny, BAM/.test(main));
check('green net lattice', /0\.035, top, 0\.035, nx, ny, NET/.test(main) && /best\.L, 0\.035, 0\.035, nx, ny, NET/.test(main));
check('sand pile', /2\.2, 0\.5, 1\.8, nx, ny, SAND/.test(main));
check('brick stacks', /0\.9, 0\.2, 0\.5, nx, ny, BRICK/.test(main));
check('cement bags', /0\.75, 0\.24, 0\.45, nx, ny, CEM/.test(main));
check('piles clear of roads', /nearRoad\(gx, gy, 3\.5\)/.test(main));
check('terrain anchored', /TERR \? terrainHAt\(mx, my\) : 0/.test(main));
check('count exposed', /window\.__citySite = count/.test(main));
check('registered after petrol pumps', /tag\(makePetrolPumps\);[\s\S]*?tag\(makeConstructionSites\);/.test(main));

const idx = readFileSync('index.html', 'utf8');
const vm = idx.match(/main\.js\?v=([\d.]+)/);
check('index version bumped to 4.116', vm && vm[1] === '4.116');

console.log(fails === 0 ? 'SITE_OK' : 'SITE_FAILS ' + fails);
process.exit(fails ? 1 : 0);

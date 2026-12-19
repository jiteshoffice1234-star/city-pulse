// Wiring checks for the Phase 3 shopfront awnings in city.js: every shop with a
// signboard gets a sloped fabric awning (top, underside, front strip, two sides,
// hanging valance) in the same pushQuad pipeline, lit=0 so it does not glow.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!s.includes(needle)) throw new Error('missing: ' + what); };

has('// awning over the shopfront: sloped fabric slab with a hanging valance,', 'awning feature comment');
has("const awnC = new THREE.Color([0xd94f3d, 0x2f7f4f, 0xd9a441, 0x3f6ea8][gsel]).multiplyScalar(0.95);", 'awning colour keyed to the goods palette');
has('const AW = 1.45, AB0 = 1.09, AB1 = 2.05, AY0 = 2.36, AY1 = 2.02, ATH = 0.06;', 'awning sits above the signboard, slopes down to the street');
has('pushQuad(Q4(-AW, AB0, AY0, AW, AB1, AY1), [0, 1, 0], awnC, 0);', 'top face pushed with lit=0');
has('[wx, 0, wy], awnD, 0);    // hanging valance', 'valance hangs from the front edge');
has('const pushQuad = (vs, nn, colr, litV = 2) => {', 'pushQuad default stays lit=2 for the interior');
const body = s.slice(s.indexOf('const shopSeed'), s.indexOf('// roof'));
const awnQuads = (body.match(/pushQuad\(/g) || []).length;
if (awnQuads < 11) throw new Error('expected interior quads plus the 6 awning faces, got ' + awnQuads);
if (!main.includes("city.js?v=4.31")) throw new Error('main.js not importing city.js 4.25');
const envs = readFileSync(new URL('../env.js', import.meta.url), 'utf8');
if (!envs.includes('city.js?v=4.31')) throw new Error('env.js not importing city.js 4.25');
const liv = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
if (!liv.includes('city.js?v=4.31')) throw new Error('living_city.js not importing city.js 4.25');
if (!idx.includes('main.js?v=4.130')) throw new Error('index.html not serving main.js v=4.80');
console.log('AWNINGS_OK');

// Wiring checks for the Phase 3 electric poles in city.js: concrete poles with
// crossarms and three sagging conductor spans along major roads (k <= 2, bridges
// skipped), baked into chunked geometry with real per-face normals, DoubleSide
// wires, rendered after the road chunks in main.js.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!s.includes(needle)) throw new Error('missing: ' + what); };
const mhas = (needle, what) => { if (!main.includes(needle)) throw new Error('main missing: ' + what); };

has('export function buildPoles(roads, hAt) {', 'buildPoles export');
has('if (k > 2 || br) continue;', 'major roads only, bridges skipped');
has('const side = Math.abs(Math.sin(f[0] * 12.9898 + f[1] * 78.233)) > 0.5 ? 1 : -1; // deterministic side per road', 'deterministic roadside');
has('const off = side * (w / 2 + 2.4);', 'pole offset past the sidewalk edge');
has('box(c, px, base, -py, 0.09, 8.2, 0.09, pc);', 'concrete pole body');
has('boxO(c, px, py, base + 7.45, dxn, dyn, 0.05, 0.95, 0.14, armC);', 'crossarm across the road at 7.45 m');
has('const txPhase = Math.floor(Math.abs(Math.sin(f[0] * 5.13 + f[1] * 2.77)) * 5) % 5;', 'deterministic transformer phase per road');
has('boxO(tc, txp, typ, tb, tdx, tdy, 0.7, 0.5, 1.15, tcol);', 'transformer body beside the pole');
has('boxO(tc, txp, typ, tb + 1.15, tdx, tdy, 0.74, 0.54, 0.09, tlidC);', 'transformer lid');
has('for (const lo of [-0.7, 0, 0.7]) {', 'three conductor offsets');
has('const wh = ah + (bh - ah) * t - 4 * sag * t * (1 - t);', 'parabolic sag');
has('quad(cc, [[prev[0], prev[2], -prev[1]], [wx, wh, -wy], [wx, wh - 0.05, -wy], [prev[0], prev[2] - 0.05, -prev[1]]], -dyw / dww, 0, dxw / dww, wireC);', 'vertical wire ribbon with span-perpendicular normal');
mhas('buildRoads, buildPoles, buildLines', 'main imports buildPoles');
mhas('const poleChunks = buildPoles(DATA.r, TERR ? terrainHAt : null); // Phase 3: electric poles + sagging spans on major roads', 'main builds pole chunks');
mhas('const poleMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });', 'DoubleSide wire material');
mhas('layers.roads.push({ m: m2, cx: c.cx, cz: c.cz });', 'poles join the road layer for culling');
mhas("city.js?v=4.31'", 'main imports city.js 4.27');
if (!idx.includes('main.js?v=4.100')) throw new Error('index.html not serving main.js v=4.83');
console.log('POLES_OK');

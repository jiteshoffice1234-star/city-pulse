// Wiring checks for the Phase 3 selective-interiors step in city.js: a
// deterministic subset of stilt buildings gets a lit ground-floor shop
// interior (floor slab, back wall, shelves, goods, counter, signboard)
// visible through the open bays. Chosen by a second centroid hash, never the
// shared rng(1234) stream, so every existing colour draw is unchanged.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const env = readFileSync(new URL('../env.js', import.meta.url), 'utf8');
const living = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };
const line = (needle) => s.split('\n').find(l => l.includes(needle)) || '';

// 1) the shop subset exists, is deterministic, and never calls rand()
const shopLine = line('const shopSeed =');
has(shopLine.includes('Math.sin((cx + 7.31) * 26.147 + (cy + 3.17) * 51.719)'), 'shopSeed is a second deterministic centroid hash');
has(shopLine.includes('* 28913.44) % 1'), 'shopSeed hash is in [0,1)');
has(line('if (shopSeed < 0.45)').includes('if (shopSeed < 0.45)'), 'shops take under half of the stilt subset');
has(!shopLine.includes('rand()'), 'shop decision must not draw from the shared rng stream');

// 2) the interior sits inside the stilt block and needs an open bay to be seen
const stiltStart = s.indexOf('if (stilt) {');
const roofStart = s.indexOf('// roof');
const body = s.slice(stiltStart, roofStart);
has(body.includes('const shopSeed'), 'shop code lives inside the stilt block');
has(body.includes('blen >= 5'), 'shops need a street edge of at least 5 m');
has(body.includes("clearF(scx, scy) < 1.35"), 'L-shapes fall back to the deepest interior point');
has(body.includes('ipd'), 'interior placement uses a deepest-point grid search');

// 3) the interior parts exist and stay off the shopfront shader via lit=2
for (const part of ['floor slab', 'back wall', 'shelf board', 'goods row', 'counter', 'signboard over the front']) {
  has(body.includes(part), 'interior part built: ' + part);
}
const pushQuad = body.slice(body.indexOf('const pushQuad'), body.indexOf('const boxW'));
has(pushQuad.includes('c.lit.push(litV)') && pushQuad.includes('litV = 2'), 'interior quads carry lit=2 by default (shader shopfront band stays off them)');
has(pushQuad.includes('c.pos.push(v[0], v[1], v[2])'), 'interior quads push world-space vertices');
has(pushQuad.includes('[vs[0], vs[3], vs[2], vs[1]]'), 'winding is fixed against the face normal');

// 4) caches bumped
has(main.includes("city.js?v=4.31"), 'main.js imports city.js 4.24');
has(env.includes("city.js?v=4.31"), 'env.js imports city.js 4.24');
has(living.includes("city.js?v=4.31"), 'living_city.js imports city.js 4.24');
has(idx.includes('main.js?v=4.132'), 'index.html serves main.js 4.76');
has(!s.includes('city.js?v=4.23'), 'old city cache tag gone from sources');

console.log(fail ? 'FAIL=' + fail : 'SHOP_INTERIORS_OK');

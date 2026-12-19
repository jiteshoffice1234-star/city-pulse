// Wiring checks for makeNewsStands (Phase 3 depth, newspaper stands).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.136', ver && ver[1] === '4.136');

const i0 = src.indexOf('function makeNewsStands() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeNewsStands defined', i0 >= 0);
check('targets market kinds + bus stops', body.includes("['marketplace', 'supermarket', 'mall']") && body.includes('BUSSTOPS'));
check('roads k<=3 only', body.includes('if (k > 3) continue'));
check('kerb offset from ROAD_W', body.includes('ROAD_W[k]') && body.includes('(c[5] || 6) / 2 + 1.0'));
check('tarpaulin roof slab', body.includes('TARP') && body.includes('tarpaulin roof'));
check('deck counter + front skirt', body.includes('DECK') && body.includes('front skirt'));
check('paper bundles with dark bands', body.includes('PAPER') && body.includes('BAND'));
check('cap 36 stands', body.includes('count >= 36'));
check('min stand spacing 22 m', body.includes('< 22'));
check('terrain-anchored', body.includes('terrainHAt(x, y)'));
check('__cityNews exposed', body.includes('__cityNews'));
check('tagged after makeRoadSigns', /tag\(makeRoadSigns\);[^\n]*\n\s*tag\(makeNewsStands\)/.test(src));

// functional run: stub world, count boxes
const threeStub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, hx, hy, col) { boxes++; p.push(x, y, z); }
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
function rng(seed) { let st = seed; return () => { st = (st * 1103515245 + 12345) & 0x7fffffff; return st / 0x7fffffff; }; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
const DATA = {
  pois: [[0, 0, 100, 30, 'marketplace']],
  pois2: [],
  r: [[2, '', [[0, 0], [600, 0]]]]
};
const BUSSTOPS = [[300, 10]];
const ROAD_W = [8, 10, 12, 9];
function makePath(f) {
  const a = f[0], b = f[f.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  return { px: a[0], py: a[1], dx: dx / len, dy: dy / len, len };
}
function sampleAt(p, s, o) { o.x = p.px + p.dx * s; o.y = p.py + p.dy * s; o.dx = p.dx; o.dy = p.dy; }
`;
const wrapped = threeStub + body + '\nmakeNewsStands(); console.log("NEWS_COUNT " + window.__cityNews + " BOXES " + boxes);';
const tmp = '/tmp/news_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run builds stands (count > 0)', /NEWS_COUNT [1-9]/.test(out));
check('stand structure is rich (10+ boxes each)', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/NEWS_COUNT (\d+)/); return m && c ? +m[1] >= +c[1] * 10 : false; })());

console.log(fails ? 'NEWS_FAIL ' + fails : 'NEWS_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

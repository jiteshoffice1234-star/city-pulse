// Wiring checks for makeMarketParking (Phase 3 depth, parked two-wheelers).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.119', ver && ver[1] === '4.119');

const i0 = src.indexOf('function makeMarketParking() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeMarketParking defined', i0 >= 0);
check('targets market kinds + bus stops', body.includes("['marketplace', 'mall', 'cinema', 'supermarket']") && body.includes('BUSSTOPS'));
check('kerb offset from ROAD_W', body.includes('ROAD_W[k]') && body.includes('(c[5] || 6) / 2 + 1.0'));
check('scooter + bicycle silhouettes like makeParking', body.includes('front apron, seat, handlebar') && body.includes('bicycle: two wheels'));
check('terrain-anchored', body.includes('terrainHAt(x, y)'));
check('cluster cap 40', body.includes('count >= 40'));
check('min cluster spacing 24 m', body.includes('< 24'));
check('__cityMkPark exposed', body.includes('__cityMkPark'));
check('tagged after makeThelaCarts', /tag\(makeThelaCarts\);[^\n]*\n\s*tag\(makeMarketParking\)/.test(src));

// functional run: stub world, count boxes per cluster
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
  r: [[2, '', [[0, 0], [600, 0]]]],
  t: []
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
const wrapped = threeStub + body.replace('const placed = [];\n  let count = 0;', 'const placed = [];\n  let count = 0;\n  console.error("SPOTS " + spots.length + " PATHS " + paths.length);').replace('if (!cands.length) continue;', 'if (!cands.length) { console.error("NO CANDS at " + sx + "," + sy + " kind " + kind); continue; }').replace('if (!pos.length) { window.__cityMkPark = 0; return; }', 'if (!pos.length) { console.error("POS EMPTY placed=" + placed.length + " count=" + count); window.__cityMkPark = 0; return; }') + '\nmakeMarketParking(); console.log("SCOOT_COUNT " + window.__cityMkPark + " BOXES " + boxes);';
const tmp = '/tmp/mkpark_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-3).join('\n'));
check('functional run parks vehicles (count > 0)', /SCOOT_COUNT [1-9]/.test(out));
check('scooter cluster is 6 boxes each (boxes >= 6 per vehicle)', !/BOXES 0/.test(out) && (() => { const m = out.match(/BOXES (\d+)/); return m ? +m[1] >= 18 : false; })());

console.log(fails ? 'MKPARK_FAIL ' + fails : 'MKPARK_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

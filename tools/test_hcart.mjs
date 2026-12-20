// Wiring checks for makeHandcarts (Phase 3 depth, wooden handcarts).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.146', ver && ver[1] === '4.146');

const i0 = src.indexOf('function makeHandcarts() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeHandcarts defined', i0 >= 0);
check('targets marketplace kinds + bus stops', body.includes("['marketplace', 'supermarket', 'mall']") && body.includes('BUSSTOPS'));
check('roads k<=3 only', body.includes('if (k > 3) continue'));
check('kerb offset from ROAD_W', body.includes('ROAD_W[k]') && body.includes('(c[5] || 6) / 2 + 1.1'));
check('two big wheels + hub caps', body.includes('HUB') && body.includes('for (const s of [-1, 1])'));
check('deck + side rails + handles', body.includes('deck + side rails') && body.includes('angled handles'));
check('sacks or crates cargo', body.includes('SACK') && body.includes('CRATE'));
check('terrain-anchored', body.includes('terrainHAt(x, y)'));
check('cap 40 carts', body.includes('count >= 40'));
check('min cart spacing 20 m', body.includes('< 20'));
check('__cityHcart exposed', body.includes('__cityHcart'));
check('tagged after makeGuardrails', /tag\(makeGuardrails\);[^\n]*\n\s*tag\(makeHandcarts\)/.test(src));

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
const wrapped = threeStub + body.replace('if (!pos.length) { window.__cityHcart = 0; return; }', 'if (!pos.length) { console.error("POS EMPTY placed=" + placed.length + " count=" + count); window.__cityHcart = 0; return; }') + '\nmakeHandcarts(); console.log("HCART_COUNT " + window.__cityHcart + " BOXES " + boxes);';
const tmp = '/tmp/hcart_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-3).join('\n'));
check('functional run builds carts (count > 0)', /HCART_COUNT [1-9]/.test(out));
check('cart is 6+ boxes minimum (wheels, axle, deck, rails, handles)', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/HCART_COUNT (\d+)/); return m && c ? +m[1] >= +c[1] * 7 : false; })());

console.log(fails ? 'HCART_FAIL ' + fails : 'HCART_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

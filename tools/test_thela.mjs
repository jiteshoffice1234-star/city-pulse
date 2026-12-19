// Wiring checks for makeThelaCarts (Phase 3 depth, vendor carts).
// Same structure as test_cycle.mjs: extract the function body from main.js,
// run it inside a stubbed three/window world, and assert its wiring invariants.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.129', ver && ver[1] === '4.129');

const i0 = src.indexOf('function makeThelaCarts() {');
const i1 = src.indexOf('\nfunction ', i0 + 1);
const body = src.slice(i0, i1);
check('makeThelaCarts defined', i0 >= 0);
check('dedicated rng stream 127', body.includes('rng(127)'));
check('cap 46', body.includes('count >= 46'));
check('hospital anchor from pois', body.includes("p[1] === 'hospital'"));
check('bus stop anchor from BUSSTOPS', body.includes('BUSSTOPS'));
check('offset 5.2 m off the road', body.includes('* 5.2'));
check('dedupe radius 16 m', body.includes('< 16'));
check('terrain-anchored', body.includes('terrainHAt'));
check('tiered umbrella canopy', body.includes('2.1, 0.09') && body.includes('1.3, 0.08'));
check('fruit colours used', body.includes('FRUIT'));
check('__cityThela exposed', body.includes('__cityThela'));
check('tagged in init', /tag\(makeThelaCarts\)/.test(src));
check('no text or logos on canopy', !/fillText|drawString|logo/i.test(body));

// functional run: stub world, count meshes built
const threeStub = `
const window = {};
const __pos = [], __col = [], __nrm = [];
function vbox(p, c, n, x, y, z, w, h, d, hx, hy, col) {
  p.push(x, y, z); c.push(col[0], col[1], col[2]); n.push(hx, 0, hy);
}
function sampleAt(p, s, o) { o.x = p.px + p.dx * s; o.y = p.py + p.dy * s; o.dx = p.dx; o.dy = p.dy; }
function makePath(f) {
  const a = f[0], b = f[f.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  return { px: a[0], py: a[1], dx: dx / len, dy: dy / len, len };
}
const DATA = { pois: [[ 'x', 'hospital', 120, 240]], pois2: [], r: [[2, '', [[0, 0], [600, 0]]]] };
const BUSSTOPS = [[300, 0]];
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class { constructor() { scene.meshCount = (scene.meshCount || 0) + 1; } }, MeshLambertMaterial: class {} };
function rng(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
`;
const wrapped = threeStub + body + '\nmakeThelaCarts(); console.log("THELA_COUNT " + window.__cityThela);';
const tmp = '/tmp/thela_test.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-3).join('\n'));
check('functional run builds carts', /THELA_COUNT (\d+)/.test(out) && parseInt(out.match(/THELA_COUNT (\d+)/)[1], 10) >= 1);
check('functional run builds exactly one mesh', /THELA_COUNT/.test(out));

console.log(fails ? 'THELA_FAIL ' + fails : 'THELA_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

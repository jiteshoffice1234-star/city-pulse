// MANHOLES: RCC cover wiring - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.141', ver && ver[1] === '4.141');

const i0 = src.indexOf('function makeManholes() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeManholes defined', i0 >= 0);
check('small roads only (k <= 3)', body.includes('k > 3 || count >= 60'));
check('spacing 55 m, take 45%, cap 60', body.includes('s += 55') && body.includes('r() > 0.45') && body.includes('count < 60'));
check('cover slab + inner panel', body.includes('DARK') && body.includes('PANEL'));
check('kerb drain slabs on 25% with slit strips', body.includes('r() < 0.25') && body.includes('SLIT'));
check('own rng seed 151', body.includes('rng(151)'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt(x, y)'));
check('__cityManhole exposed', body.includes('__cityManhole'));
check('tagged after makeTrafficSignals', /tag\(makeTrafficSignals\);[^\n]*\n\s*tag\(makeManholes\)/.test(src));

// functional run: stub world, count covers and boxes
const threeStub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function terrainHAt() { return 0; }
const TERR = 0;
const scene = { add() {} };
function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.05 : 0.3; }; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
function makePath() { return { len: 500 }; }
function sampleAt(p, st, o) { o.x = 0; o.y = 0; o.dx = 1; o.dy = 0; }
const ROAD_W = { 1: 7, 2: 6, 3: 5 };
const DATA = { r: [[1, null, [0, 0, 10, 0]], [2, null, [0, 0, 10, 0]], [3, null, [0, 0, 10, 0]]] };
`;
const wrapped = threeStub + body + '\nmakeManholes(); console.log("MANHOLE_COUNT " + window.__cityManhole + " BOXES " + boxes);';
const tmp = '/tmp/manhole_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run places covers (count > 0)', /MANHOLE_COUNT [1-9]/.test(out));
check('stub rng: cover only = 2 boxes each', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/MANHOLE_COUNT (\d+)/); return m && c ? +m[1] === +c[1] * 2 : false; })());

// second functional run with an rng that also passes the 25% slab gate: every
// site then carries a cover (2 boxes) plus a drain slab (3 boxes)
const rng2 = 'function rng(seed) { return () => 0.2; }\n';
const wrapped2 = threeStub.replace('function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.05 : 0.3; }; }', rng2) + body + '\nmakeManholes(); console.log("MANHOLE2_COUNT " + window.__cityManhole + " BOXES2 " + boxes);';
const tmp2 = '/tmp/manhole_dbg2.mjs';
fs.writeFileSync(tmp2, wrapped2);
let out2 = '';
try { out2 = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out2 = (e.stdout || '') + (e.stderr || ''); }
console.log(out2.trim().split('\n').slice(-2).join('\n'));
check('slab rng: cover + slab = 5 boxes per 2 counts', (() => { const m = out2.match(/BOXES2 (\d+)/); const c = out2.match(/MANHOLE2_COUNT (\d+)/); return m && c ? +c[1] > 0 && +m[1] === Math.round(+c[1] * 2.5) : false; })());

console.log(fails ? 'MANHOLE_FAIL ' + fails : 'MANHOLE_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

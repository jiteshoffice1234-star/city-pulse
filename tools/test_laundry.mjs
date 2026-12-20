// LAUNDRY: street laundry-press carts - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.139', ver && ver[1] === '4.139');

const i0 = src.indexOf('function makeLaundryCarts() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeLaundryCarts defined', i0 >= 0 && i1 > i0);
check('facade-edge anchoring with winding fix', body.includes('sgn') && body.includes('const nx = dy / L * sgn'));
check('take rate 0.012 per edge', body.includes('r() > 0.012'));
check('skips short edges (< 5 m)', body.includes('L < 5'));
check('skips kind-4 and low buildings', body.includes('ty === 4') && body.includes('h < 3'));
check('cap 18', body.includes('stalls >= 18'));
check('own rng seed 173', body.includes('rng(173)'));
check('cart anatomy: press, folded bundles, charcoal iron, hanging shirts', body.includes('press') && body.includes('bundles') && body.includes('charcoal iron') && body.includes('hanging shirts'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityLaundry exposed', body.includes('__cityLaundry'));
check('tagged after makePunctureStalls', /tag\(makePunctureStalls\);[^\n]*\n\s*tag\(makeLaundryCarts\)/.test(src));
check('renders with shadows, renderOrder 6', body.includes('renderOrder = 6') && body.includes('castShadow = true'));

const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function rng(seed) { return () => 0.005; }
const DATA = { r: [], b: Array.from({ length: 60 }, (_, i) => [10, '', [i * 50, 0, i * 50 + 10, 0, i * 50 + 10, 10, i * 50, 10], 1]) };
const ROAD_W = { 1: 8, 2: 8, 3: 5 };
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class { constructor() { this.position = { set() {} }; this.rotation = {}; } }, MeshLambertMaterial: class {} };
`;
const { execSync } = await import('child_process');
const tmp = '/tmp/laundry_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeLaundryCarts(); console.log("LAUNDRY_COUNT " + window.__cityLaundry + " BOXES " + boxes);');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('functional run places carts on facades', /LAUNDRY_COUNT \d+ BOXES [1-9]/.test(out));

const stub2 = stub.replace(', 1])', ', 4])');
const tmp2 = '/tmp/laundry_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakeLaundryCarts(); console.log("LAUNDRY2 " + window.__cityLaundry);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('kind-4 buildings get none', /LAUNDRY2 0/.test(out));

console.log(fails ? 'LAUNDRY_FAIL ' + fails : 'LAUNDRY_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

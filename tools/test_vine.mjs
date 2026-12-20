// VINE: climbing creepers on building facades - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.142', ver && ver[1] === '4.142');

const i0 = src.indexOf('function makeVines() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeVines defined', i0 >= 0 && i1 > i0);
check('facade-edge anchoring with winding fix', body.includes('sgn') && body.includes('const nx = dy / L * sgn'));
check('take rate 0.12 per edge', body.includes('r() > 0.12'));
check('skips short edges (< 3 m)', body.includes('L < 3'));
check('skips kind-4 and low buildings', body.includes('ty === 4') && body.includes('h < 3.2'));
check('cap 120', body.includes('vines >= 120'));
check('own rng seed 165', body.includes('rng(165)'));
check('green leaf palette, no text or canvas', body.includes('LEAF') && !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityVines exposed', body.includes('__cityVines'));
check('tagged after makeWaterTankers', /tag\(makeWaterTankers\);[^\n]*\n\s*tag\(makeVines\)/.test(src));
check('renders with shadows, renderOrder 6', body.includes('renderOrder = 6') && body.includes('castShadow = true'));

// functional run: stub world, 30 buildings h=10 ty=1 -> vines from facade edges
const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function rng(seed) { return () => 0.01; }
const DATA = { r: [], b: Array.from({ length: 30 }, (_, i) => [10, '', [i * 50, 0, i * 50 + 10, 0, i * 50 + 10, 10, i * 50, 10], 1]) };
const ROAD_W = { 1: 8, 2: 8, 3: 5 };
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class { constructor() { this.position = { set() {} }; this.rotation = {}; } }, MeshLambertMaterial: class {} };
`;
const tmp = '/tmp/vine_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeVines(); console.log("VINE_COUNT " + window.__cityVines + " BOXES " + boxes);');
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('functional run places vines on facades', /VINE_COUNT \d+ BOXES [1-9]/.test(out));

// kind-4 buildings are skipped entirely
const stub2 = stub.replace(', 1])', ', 4])');
const tmp2 = '/tmp/vine_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakeVines(); console.log("VINE2 " + window.__cityVines);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('kind-4 buildings get none', /VINE2 0/.test(out));

console.log(fails ? 'VINE_FAIL ' + fails : 'VINE_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

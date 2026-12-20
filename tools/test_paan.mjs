// PAAN: roadside paan (beeda) stalls - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.142', ver && ver[1] === '4.142');

const i0 = src.indexOf('function makePaanStalls() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makePaanStalls defined', i0 >= 0 && i1 > i0);
check('facade-edge anchoring with winding fix', body.includes('sgn') && body.includes('const nx = dy / L * sgn'));
check('take rate 0.008 per edge', body.includes('r() > 0.008'));
check('skips short edges (< 5 m)', body.includes('L < 5'));
check('skips kind-4 and low buildings', body.includes('ty === 4') && body.includes('h < 3'));
check('cap 16', body.includes('stalls >= 16'));
check('own rng seed 183', body.includes('rng(183)'));
check('stall anatomy: counter, glass cabinet, paans, snack packets, jar, stool', body.includes('counter base') && body.includes('glass display cabinet') && body.includes('rows of paans') && body.includes('snack packets') && body.includes('jar on the counter') && body.includes('small stool'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('no sparks or emissive', !body.includes('emissive') && !body.includes('PointLight'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityPaan exposed', body.includes('__cityPaan'));
check('tagged after makeCoconutCarts', /tag\(makeCoconutCarts\);[^\n]*\n\s*tag\(makePaanStalls\)/.test(src));
check('renders with shadows, renderOrder 6', body.includes('renderOrder = 6') && body.includes('castShadow = true'));

const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function rng(seed) { return () => 0.002; }
const DATA = { r: [], b: Array.from({ length: 60 }, (_, i) => [10, '', [i * 50, 0, i * 50 + 10, 0, i * 50 + 10, 10, i * 50, 10], 1]) };
const ROAD_W = { 1: 8, 2: 8, 3: 5 };
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class { constructor() { this.position = { set() {} }; this.rotation = {}; } }, MeshLambertMaterial: class {} };
`;
const { execSync } = await import('child_process');
const tmp = '/tmp/paan_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakePaanStalls(); console.log("PAAN_COUNT " + window.__cityPaan + " BOXES " + boxes);');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('functional run places stalls on facades', /PAAN_COUNT \d+ BOXES [1-9]/.test(out));

const stub2 = stub.replace(', 1])', ', 4])');
const tmp2 = '/tmp/paan_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakePaanStalls(); console.log("PAAN2 " + window.__cityPaan);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('kind-4 buildings get none', /PAAN2 0/.test(out));

console.log(fails ? 'PAAN_FAIL ' + fails : 'PAAN_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

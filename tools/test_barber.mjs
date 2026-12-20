// BARBER: street-side barber stalls against building walls - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.144', ver && ver[1] === '4.144');

const i0 = src.indexOf('function makeBarbers() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeBarbers defined', i0 >= 0 && i1 > i0);
check('facade-edge anchoring with winding fix', body.includes('sgn') && body.includes('const nx = dy / L * sgn'));
check('take rate 0.02 per edge', body.includes('r() > 0.02'));
check('skips short edges (< 5 m)', body.includes('L < 5'));
check('skips kind-4 and low buildings', body.includes('ty === 4') && body.includes('h < 3'));
check('cap 25', body.includes('stalls >= 25'));
check('own rng seed 167', body.includes('rng(167)'));
check('stall anatomy: tin back panel, side walls, awning, mirror, chair, shelf', body.includes('back panel') && body.includes('awning') && body.includes('mirror') && body.includes('chair') && body.includes('shelf'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityBarbers exposed', body.includes('__cityBarbers'));
check('tagged after makeVines', /tag\(makeVines\);[^\n]*\n\s*tag\(makeBarbers\)/.test(src));
check('renders with shadows, renderOrder 6', body.includes('renderOrder = 6') && body.includes('castShadow = true'));

// functional run: stub world, 60 buildings h=10 ty=1 -> stalls on facade edges
const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function rng(seed) { return () => 0.01; }
const DATA = { r: [], b: Array.from({ length: 60 }, (_, i) => [10, '', [i * 50, 0, i * 50 + 10, 0, i * 50 + 10, 10, i * 50, 10], 1]) };
const ROAD_W = { 1: 8, 2: 8, 3: 5 };
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class { constructor() { this.position = { set() {} }; this.rotation = {}; } }, MeshLambertMaterial: class {} };
`;
const tmp = '/tmp/barber_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeBarbers(); console.log("BARBER_COUNT " + window.__cityBarbers + " BOXES " + boxes);');
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('functional run places stalls on facades', /BARBER_COUNT \d+ BOXES [1-9]/.test(out));

// kind-4 buildings are skipped entirely
const stub2 = stub.replace(', 1])', ', 4])');
const tmp2 = '/tmp/barber_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakeBarbers(); console.log("BARBER2 " + window.__cityBarbers);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('kind-4 buildings get none', /BARBER2 0/.test(out));

console.log(fails ? 'BARBER_FAIL ' + fails : 'BARBER_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

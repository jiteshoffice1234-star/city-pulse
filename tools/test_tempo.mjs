// TEMPO: parked goods tempo trucks - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.140', ver && ver[1] === '4.140');

const i0 = src.indexOf('function makeTempos() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeTempos defined', i0 >= 0 && i1 > i0);
check('anchored to marketplace/mall/supermarket POIs and bus stops', body.includes("'marketplace'") && body.includes("'mall'") && body.includes("'supermarket'") && body.includes('BUSSTOPS'));
check('cap 22', body.includes('count >= 22'));
check('kerb offset ROAD_W/2 + 1.5', body.includes('/ 2 + 1.5'));
check('dedupe spacing 30 m', body.includes('< 30'));
check('own rng seed 161', body.includes('rng(161)'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityTempos exposed', body.includes('__cityTempos'));
check('tagged after makeClotheslines', /tag\(makeClotheslines\);[^\n]*\n\s*tag\(makeTempos\)/.test(src));
check('renders with shadows, renderOrder 7', body.includes('renderOrder = 7') && body.includes('castShadow = true'));

// functional run: stub world with 4 marketplace POIs and 2 bus stops on one road
const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
let s0 = 12345;
function rng(seed) { return () => { s0 = (s0 * 9301 + 49297) % 233280; return s0 / 233280; }; }
const DATA = { pois: [[0, 'marketplace', 60, 0], [0, 'mall', 120, 0], [0, 'supermarket', 180, 0], [0, 'hospital', 240, 0]], pois2: [], r: [[2, '', 'x']] };
const BUSSTOPS = [[30, 0], [150, 0]];
const ROAD_W = { 1: 8, 2: 7, 3: 5 };
const TERR = 0;
function makePath() { return { len: 5000 }; }
function sampleAt(p, st, o) { o.x = st; o.y = 0; o.dx = 1; o.dy = 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
`;
const tmp = '/tmp/tempo_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeTempos(); console.log("TEMPO_COUNT " + window.__cityTempos + " BOXES " + boxes);');
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));

// cap check: 60 candidate spots -> 22 tempos
const stub2 = stub.replace('[[0, \'marketplace\', 60, 0], [0, \'mall\', 120, 0], [0, \'supermarket\', 180, 0], [0, \'hospital\', 240, 0]]', 'Array.from({ length: 180 }, (_, i) => [0, \'marketplace\', 30 + i * 8, 0])');
const tmp2 = '/tmp/tempo_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakeTempos(); console.log("TEMPO2 " + window.__cityTempos);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('cap holds at 22 with many POIs', /TEMPO2 22/.test(out));

console.log(fails ? 'TEMPO_FAIL ' + fails : 'TEMPO_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

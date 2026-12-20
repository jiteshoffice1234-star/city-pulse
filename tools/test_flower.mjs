// FLOWER: roadside flower-garland stalls near temples - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.144', ver && ver[1] === '4.144');

const i0 = src.indexOf('function makeFlowerStalls() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeFlowerStalls defined', i0 >= 0 && i1 > i0);
check('facade-edge anchoring with winding fix', body.includes('sgn') && body.includes('const nx = dy / L * sgn'));
check('skips short edges (< 5 m)', body.includes('L < 5'));
check('skips kind-4 and low buildings', body.includes('ty === 4') && body.includes('h < 3'));
check('only near mapped worship POIs (90 m)', body.includes('place_of_worship') && body.includes('worship') && body.includes('< 90'));
check('cap 10', body.includes('stalls >= 10'));
check('own rng seed 187', body.includes('rng(187)'));
check('stall anatomy: frame, awning, hanging garlands, coils, flower baskets', body.includes('wooden frame') && body.includes('cloth awning') && body.includes('hanging marigold garlands') && body.includes('garland coils') && body.includes('flower baskets'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('no sparks or emissive', !body.includes('emissive') && !body.includes('PointLight'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityFlower exposed', body.includes('__cityFlower'));
check('tagged after makeCobblerStalls', /tag\(makeCobblerStalls\);[^\n]*\n\s*tag\(makeFlowerStalls\)/.test(src));
check('renders with shadows, renderOrder 6', body.includes('renderOrder = 6') && body.includes('castShadow = true'));

const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function rng(seed) { return () => 0.002; }
const DATA = { r: [], b: Array.from({ length: 60 }, (_, i) => [10, '', [i * 50, 0, i * 50 + 10, 0, i * 50 + 10, 10, i * 50, 10], 1]), pois: Array.from({ length: 60 }, (_, i) => [i * 50, 'place_of_worship', i * 50, 5]), pois2: [] };
const ROAD_W = { 1: 8, 2: 8, 3: 5 };
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class { constructor() { this.position = { set() {} }; this.rotation = {}; } }, MeshLambertMaterial: class {} };
`;
const { execSync } = await import('child_process');
const tmp = '/tmp/flower_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeFlowerStalls(); console.log("FLOWER_COUNT " + window.__cityFlower + " BOXES " + boxes);');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('functional run places stalls near worship POIs', /FLOWER_COUNT \d+ BOXES [1-9]/.test(out));

const stubNoWorship = stub.replace("pois: Array.from({ length: 60 }, (_, i) => [i * 50, 'place_of_worship', i * 50, 5]), pois2: []", 'pois: [], pois2: []');
const tmp2 = '/tmp/flower_dbg2.mjs';
fs.writeFileSync(tmp2, stubNoWorship + body + '\nmakeFlowerStalls(); console.log("FLOWER2 " + window.__cityFlower);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('no worship POIs means no stalls', /FLOWER2 0/.test(out));

const stub3 = stub.replace(', 1]), pois:', ', 4]), pois:');
const tmp3 = '/tmp/flower_dbg3.mjs';
fs.writeFileSync(tmp3, stub3 + body + '\nmakeFlowerStalls(); console.log("FLOWER3 " + window.__cityFlower);');
try { out = execSync('node ' + tmp3, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('kind-4 buildings get none', /FLOWER3 0/.test(out));

console.log(fails ? 'FLOWER_FAIL ' + fails : 'FLOWER_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

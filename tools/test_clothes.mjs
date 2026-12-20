// CLOTHES: facade clotheslines wiring - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.140', ver && ver[1] === '4.140');

const i0 = src.indexOf('function makeClotheslines() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeClotheslines defined', i0 >= 0);
check('anchored to building facades (DATA.b) with winding fix', body.includes('for (const [h, , f, ty] of DATA.b)') && body.includes('sgn'));
check('22% take per edge, cap 90', body.includes('r() > 0.22') && body.includes('lines >= 90'));
check('line hangs 0.42 m off the wall', body.includes('0.42'));
check('garments 3-6 per line', body.includes('3 + ((r() * 4) | 0)'));
check('seven-colour garment palette', body.includes('CLOTH = [') && body.includes('[0.48, 0.66, 0.34]') && body.includes('CLOTH.length'));
check('own rng seed 159', body.includes('rng(159)'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityClothes exposed', body.includes('__cityClothes'));
check('tagged after makeTransformers', /tag\(makeTransformers\);[^\n]*\n\s*tag\(makeClotheslines\)/.test(src));
check('renders with shadows, renderOrder 6', body.includes('renderOrder = 6') && body.includes('castShadow = true'));

// functional run: square building 10x10, h=8 -> 4 edges x (line + 3 garments) = 16 boxes
const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
const TERR = 0;
const scene = { add() {} };
function rng(seed) { return () => 0.1; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
const DATA = { b: [[8, 0, [0,0, 10,0, 10,10, 0,10], 1]] };
`;
const tmp = '/tmp/clothes_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeClotheslines(); console.log("CLOTHES_LINES " + window.__cityClothes + " BOXES " + boxes);');
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run: 4 lines, 16 boxes', /CLOTHES_LINES 4 BOXES 16/.test(out));

// cap check: 40 buildings -> 90 lines max
const stub2 = stub.replace('b: [[8, 0, [0,0, 10,0, 10,10, 0,10], 1]]', 'b: Array.from({ length: 40 }, () => [8, 0, [0,0, 10,0, 10,10, 0,10], 1])');
const tmp2 = '/tmp/clothes_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakeClotheslines(); console.log("CLOTHES2 " + window.__cityClothes);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
check('cap holds at 90 lines', /CLOTHES2 90/.test(out));

console.log(fails ? 'CLOTHES_FAIL ' + fails : 'CLOTHES_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

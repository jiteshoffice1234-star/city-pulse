// TRAFO: pole-mounted transformer wiring - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.130', ver && ver[1] === '4.130');

const i0 = src.indexOf('function makeTransformers() {');
let i1 = src.indexOf('function makeClotheslines() {');
if (i1 < 0) i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeTransformers defined', i0 >= 0);
check('anchored to lightRows poles, every 9th from index 2', body.includes('i = 2; i < lightRows.length; i += 9'));
check('cap 26', body.includes('count >= 26'));
check('finned body (3 fins per side)', (body.match(/for \(let f2 = -1; f2 <= 1; f2\+\+\)/) || []).length === 1);
check('two ceramic insulators on top', (body.match(/for \(const io of \[-0.2, 0.2\]\)/) || []).length === 1);
check('cable stub', body.includes('WIRE'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityTrafo exposed', body.includes('__cityTrafo'));
check('tagged after makeCricket', /tag\(makeCricket\);[^\n]*\n\s*tag\(makeTransformers\)/.test(src));
check('renderOrder 7, no shadow cast', body.includes('renderOrder = 7') && !body.includes('castShadow'));

// functional run: stub world, 27 light poles -> indices 2,11,20 = 3 trafos x 10 boxes = 30
const stub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
const lightRows = Array.from({ length: 27 }, (_, i) => [0, 0, i * 30, 7, 0]);
const TERR = 0;
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
`;
const tmp = '/tmp/trafo_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeTransformers(); console.log("TRAFO_COUNT " + window.__cityTrafo + " BOXES " + boxes);');
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run: 3 trafos, 30 boxes', /TRAFO_COUNT 3 BOXES 30/.test(out));

// cap check: 300 poles -> 26 trafos
const stub2 = stub.replace('length: 27', 'length: 300');
const tmp2 = '/tmp/trafo_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakeTransformers(); console.log("TRAFO2 " + window.__cityTrafo);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
check('cap holds at 26 with many poles', /TRAFO2 26/.test(out));

console.log(fails ? 'TRAFO_FAIL ' + fails : 'TRAFO_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

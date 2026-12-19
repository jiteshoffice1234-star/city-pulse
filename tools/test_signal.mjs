// SIGNAL: traffic signal pole wiring - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.135', ver && ver[1] === '4.135');

const i0 = src.indexOf('function makeTrafficSignals() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeTrafficSignals defined', i0 >= 0);
check('major roads only (k <= 2)', body.includes('if (k > 2 || count >= 40) continue'));
check('spacing 140 m, cap 40', body.includes('s += 140') && body.includes('count < 40'));
check('kerb offset ROAD_W based', body.includes('ROAD_W[k] || 6'));
check('pole + arm + housing geometry', body.includes('POLE') && body.includes('ARM') && body.includes('BOX'));
check('three lights red amber green', body.includes('RED') && body.includes('AMBER') && body.includes('GREEN'));
check('housing faces back up the road', body.includes('const hx = -o.dx, hy = -o.dy;'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt(x, y)'));
check('__citySignal exposed', body.includes('__citySignal'));
check('own rng seed 149', body.includes('rng(149)'));
check('tagged after makeDustbins', /tag\(makeDustbins\);[^\n]*\n\s*tag\(makeTrafficSignals\)/.test(src));

// functional run: stub world, count poles and boxes
const threeStub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function terrainHAt() { return 0; }
const TERR = 0;
const scene = { add() {} };
function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.05 : 0.3; }; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
function makePath() { return { len: 400 }; }
function sampleAt(p, st, o) { o.x = 0; o.y = 0; o.dx = 1; o.dy = 0; }
const ROAD_W = { 1: 7, 2: 6 };
const DATA = { r: [[1, null, [0, 0, 10, 0]], [2, null, [0, 0, 10, 0]]] };
let livingCity = null;
`;
const wrapped = threeStub + body + '\nmakeTrafficSignals(); console.log("SIGNAL_COUNT " + window.__citySignal + " BOXES " + boxes);';
const tmp = '/tmp/signal_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run builds signals (count > 0)', /SIGNAL_COUNT [1-9]/.test(out));
check('each signal is 6 boxes', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/SIGNAL_COUNT (\d+)/); return m && c ? +m[1] === +c[1] * 6 : false; })());

console.log(fails ? 'SIGNAL_FAIL ' + fails : 'SIGNAL_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

// CRICKET: gully-cricket pitch wiring - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.141', ver && ver[1] === '4.141');

const i0 = src.indexOf('function makeCricket() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeCricket defined', i0 >= 0);
check('anchored to park POIs with 60 m dedupe', body.includes("p[1] === 'park'") && body.includes('< 60'));
check('40% take, cap 14', body.includes('r() > 0.4') && body.includes('count >= 14'));
check('pitch strip 7 x 1.35', body.includes('7, 0.04, 1.35'));
check('stumps at both ends, second end on 55%', body.includes('[1, -1]') && body.includes('r() < 0.45'));
check('three stumps + two bails per end', (body.match(/for \(const lo of \[-0.1, 0, 0.1\]\)/) || []).length === 1 && (body.match(/for \(const bo of \[-0.05, 0.05\]\)/) || []).length === 1);
check('taped ball resting nearby', body.includes('BALL'));
check('own rng seed 153', body.includes('rng(153)'));
check('road clearance check', body.includes('!clear(px, py, 6.5)'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityCricket exposed', body.includes('__cityCricket'));
check('tagged after makeManholes', /tag\(makeManholes\);[^\n]*\n\s*tag\(makeCricket\)/.test(src));

// functional run: stub world, count sites and boxes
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
const DATA = { r: [], pois: [['p', 'park', 10, 10]] };
`;
const wrapped = threeStub + body + '\nmakeCricket(); console.log("CRICKET_COUNT " + window.__cityCricket + " BOXES " + boxes);';
const tmp = '/tmp/cricket_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run builds a pitch (count > 0)', /CRICKET_COUNT [1-9]/.test(out));
check('boxes match stub rng pattern (1 end = pitch + 5 + ball)', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/CRICKET_COUNT (\d+)/); if (!m || !c) return false; const b = +m[1], n = +c[1]; return n === 1 && b === 7; })());

// second functional run with an rng that passes the second-end gate: both ends get stumps
const wrapped2 = threeStub.replace('function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.05 : 0.3; }; }', 'function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.05 : (n === 5 ? 0.6 : 0.3); }; }') + body + '\nmakeCricket(); console.log("CRICKET2_COUNT " + window.__cityCricket + " BOXES2 " + boxes);';
const tmp2 = '/tmp/cricket_dbg2.mjs';
fs.writeFileSync(tmp2, wrapped2);
let out2 = '';
try { out2 = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out2 = (e.stdout || '') + (e.stderr || ''); }
console.log(out2.trim().split('\n').slice(-2).join('\n'));
check('both-ends run = pitch + 2 ends + ball = 12 boxes', (() => { const m = out2.match(/BOXES2 (\d+)/); const c = out2.match(/CRICKET2_COUNT (\d+)/); return m && c ? +c[1] === 1 && +m[1] === 12 : false; })());

console.log(fails ? 'CRICKET_FAIL ' + fails : 'CRICKET_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

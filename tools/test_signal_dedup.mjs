// SIGNAL DEDUP: static signal poles never land within 30 m of a living-city junction signal.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const lc = fs.readFileSync('living_city.js', 'utf8');
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('living_city exposes junctionPts', lc.includes('junctionPts:()=>junctions.map(j=>({x:j.x,y:j.y}))'));
const i0 = src.indexOf('function makeTrafficSignals() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeTrafficSignals queries junction points', body.includes('livingCity.junctionPts'));
check('junction dedup radius 30 m', body.includes('dx2 * dx2 + dy2 * dy2 < 900'));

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
`;
async function run(livingStub) {
  const wrapped = threeStub + livingStub + body + '\nmakeTrafficSignals(); console.log("SIGNAL_COUNT " + window.__citySignal);';
  const tmp = '/tmp/sig_dedup_dbg.mjs';
  fs.writeFileSync(tmp, wrapped);
  const { execSync } = await import('child_process');
  try { return execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); }
}
const withJ = await run('let livingCity = { junctionPts: () => [{ x: 0, y: 0 }] };\n');
check('no static signal inside a junction zone', /SIGNAL_COUNT 0/.test(withJ));
const noJ = await run('let livingCity = null;\n');
check('signals still placed away from junctions', /SIGNAL_COUNT [1-9]/.test(noJ));

console.log(fails ? 'DEDUP_FAIL ' + fails : 'DEDUP_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

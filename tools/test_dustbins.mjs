// Wiring checks for makeDustbins (Phase 3 depth, municipal dustbins).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.144', ver && ver[1] === '4.144');

const i0 = src.indexOf('function makeDustbins() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeDustbins defined', i0 >= 0);
check('kerbside beside roads via sampleAt', body.includes('sampleAt(p, st, o)') && body.includes('nx * side * off'));
check('poi + bus stop spots', body.includes('DATA.pois') && body.includes('BUSSTOPS'));
check('cap 40 clusters', body.includes('count >= 40'));
check('sample rate 35%', body.includes('r() >= 0.35'));
check('clusters of 2-3 bins', body.includes('nB = 2 + (r() < 0.4 ? 1 : 0)'));
check('green or blue bins with lighter lid', body.includes('GREEN') && body.includes('BLUE') && body.includes('LID'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt(x, y)'));
check('__cityDustbins exposed', body.includes('__cityDustbins'));
check('own rng seed 147', body.includes('rng(147)'));
check('tagged after makeWaterTanks', /tag\(makeWaterTanks\);[^\n]*\n\s*tag\(makeDustbins\)/.test(src));

// functional run: stub world, count boxes and clusters
const threeStub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
function terrainHAt() { return 0; }
const TERR = 0;
const scene = { add() {} };
function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.05 : n === 2 ? 0.4 : 0.2; }; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
function makePath() { return { len: 50 }; }
function sampleAt(p, st, o) { o.x = 0; o.y = 0; o.dx = 0; o.dy = 1; }
const ROAD_W = { 1: 6, 2: 6, 3: 6 };
const DATA = {
  r: [[1, null, [0, 0, 10, 0]]],
  pois: [[null, 'marketplace', 0, 0]],
  pois2: []
};
const BUSSTOPS = [];
`;
const wrapped = threeStub + body + '\nmakeDustbins(); console.log("CLUSTERS " + window.__cityDustbins + " BOXES " + boxes);';
const tmp = '/tmp/bins_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run builds clusters (count > 0)', /CLUSTERS [1-9]/.test(out));
check('each cluster has 4 boxes per bin', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/CLUSTERS (\d+)/); return m && c ? +m[1] % 4 === 0 && +m[1] / 4 >= +c[1] * 2 : false; })());

console.log(fails ? 'BINS_FAIL ' + fails : 'BINS_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

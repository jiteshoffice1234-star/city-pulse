// Wiring checks for makeCones (Phase 3 depth, traffic cones at construction sites).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.134', ver && ver[1] === '4.134');

const i0 = src.indexOf('function makeCones() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeCones defined', i0 >= 0);
check('same construction-site criteria (kind 4, h 5-18, area>=90)', body.includes('b[3] !== 4 || h < 5 || h > 18 || a < 90'));
check('nearRoad 80 m check', body.includes('nearRoad(ip.x, ip.y, 80)'));
check('3 cones per site along facade', body.includes('const nC = 3'));
check('cone base plate + stacked tapering body + white band', body.includes('ORANGE') && body.includes('WHITE') && body.includes('base plate'));
check('offset further out than scaffold line (1.6 m)', body.includes('OFF = 1.6'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('cap 90 cones', body.includes('cones >= 90'));
check('terrain-anchored', body.includes('terrainHAt(mx, my)'));
check('__cityCones exposed', body.includes('__cityCones'));
check('own rng seed 143', body.includes('rng(143)'));
check('tagged after makePostBoxes', /tag\(makePostBoxes\);[^\n]*\n\s*tag\(makeCones\)/.test(src));

// functional run: stub world, count boxes and cones
const threeStub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.005 : 0.4 + (n % 3) * 0.1; }; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
function interiorPt(f) { let sx = 0, sy = 0, n = f.length / 2; for (let i = 0; i < n; i++) { sx += f[i * 2]; sy += f[i * 2 + 1]; } return { x: sx / n, y: sy / n, d: 5 }; }
const DATA = {
  b: [[10, null, [0, 0, 20, 0, 20, 15, 0, 15], 4]],
  r: [[2, '', [[0, -5], [600, -5]]]]
};
const ROAD_W = [8, 10, 12, 9];
function makePath(f) {
  const a = f[0], b = f[f.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  return { px: a[0], py: a[1], dx: dx / len, dy: dy / len, len };
}
function sampleAt(p, s, o) { o.x = p.px + p.dx * s; o.y = p.py + p.dy * s; o.dx = p.dx; o.dy = p.dy; }
`;
const wrapped = threeStub + body + '\nmakeCones(); console.log("CONE_COUNT " + window.__cityCones + " BOXES " + boxes);';
const tmp = '/tmp/cones_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run builds cones (count > 0)', /CONE_COUNT [1-9]/.test(out));
check('each cone is 5 boxes', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/CONE_COUNT (\d+)/); return m && c ? +m[1] === +c[1] * 5 : false; })());

console.log(fails ? 'CONE_FAIL ' + fails : 'CONE_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

// Wiring checks for makeRoadSigns (Phase 3 depth, generic road signage).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.125', ver && ver[1] === '4.125');

const i0 = src.indexOf('function makeRoadSigns() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeRoadSigns defined', i0 >= 0);
check('stop boards at XINGS approaches', body.includes('XINGS') && body.includes("'stop'"));
check('warn triangles at schools/colleges + hospitals', body.includes("'school' || p[1] === 'college'") && body.includes("'hospital'") && body.includes("'warn'"));
check('chevron boards at sharp bends', body.includes("'chev'") && body.includes('0.35'));
check('left-side-of-travel offset for approaches', body.includes('nx * s * off'));
check('roads k<=3 only', body.includes('if (k > 3) continue'));
check('min spacing 14 m', body.includes('free(x, y, 14)'));
check('bend cap 14', body.includes('bends >= 14'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('hAt ? hAt('));
check('__citySigns exposed', body.includes('__citySigns'));
check('tagged after makePhoneBooths', /tag\(makePhoneBooths\);[^\n]*\n\s*tag\(makeRoadSigns\)/.test(src));

// functional run: stub world, count boxes
const threeStub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, hx, hy, col) { boxes++; p.push(x, y, z); }
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
function rng(seed) { let st = seed; return () => { st = (st * 1103515245 + 12345) & 0x7fffffff; return st / 0x7fffffff; }; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
const XINGS = [[200, 0, 0, 0, 'crossing', 8]];
const DATA = {
  pois: [[0, 0, 500, 30, 'hospital']],
  pois2: [[0, 0, 700, 40, 'school']],
  r: [
    [2, '', [[0, 0], [600, 0]]],
    [3, '', [[0, 0], [0, 500], [300, 500]]]
  ]
};
const ROAD_W = [8, 10, 12, 9];
function makePath(f) {
  let len = 0, dx = 0, dy = 0;
  const segs = [];
  for (let i = 0; i + 1 < f.length; i++) {
    const a = f[i], b = f[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push([a, b, d]);
    len += d;
  }
  const first = segs[0];
  dx = (first[1][0] - first[0][0]) / (first[2] || 1);
  dy = (first[1][1] - first[0][1]) / (first[2] || 1);
  return { px: f[0][0], py: f[0][1], dx, dy, len };
}
function sampleAt(p, s, o) {
  // walk the polyline seg by seg (two segments here: horizontal then vertical)
  let rem = s;
  const pts = p.pts || null;
  o.x = p.px + p.dx * s; o.y = p.py + p.dy * s; o.dx = p.dx; o.dy = p.dy;
}
`;
const wrapped = threeStub + body + '\nmakeRoadSigns(); console.log("SIGNS_COUNT " + window.__citySigns + " BOXES " + boxes);';
const tmp = '/tmp/signs_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run places signs (count > 0)', /SIGNS_COUNT [1-9]/.test(out));
check('each sign is at least 2 boxes (pole + plate)', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/SIGNS_COUNT (\d+)/); return m && c ? +m[1] >= +c[1] * 2 : false; })());

console.log(fails ? 'SIGNS_FAIL ' + fails : 'SIGNS_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

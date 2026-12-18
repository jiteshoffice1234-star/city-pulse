// Wiring checks for makePhoneBooths (Phase 3 depth, PCO booths).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.116', ver && ver[1] === '4.116');

const i0 = src.indexOf('function makePhoneBooths() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makePhoneBooths defined', i0 >= 0);
check('targets market kinds, hospitals + bus stops', body.includes("['marketplace', 'supermarket', 'mall']") && body.includes('hospital') && body.includes('BUSSTOPS'));
check('roads k<=3 only', body.includes('if (k > 3) continue'));
check('kerb offset from ROAD_W', body.includes('ROAD_W[k]') && body.includes('(c[5] || 6) / 2 + 1.0'));
check('corner posts + glass panels', body.includes('corner posts') && body.includes('glass panels'));
check('yellow band + roof slab + phone unit', body.includes('BAND') && body.includes('roof slab') && body.includes('UNIT'));
check('no text or canvas rendering in booth', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt(x, y)'));
check('cap 40 booths', body.includes('count >= 40'));
check('min booth spacing 25 m', body.includes('< 25'));
check('__cityPco exposed', body.includes('__cityPco'));
check('tagged after makeHandcarts', /tag\(makeHandcarts\);[^\n]*\n\s*tag\(makePhoneBooths\)/.test(src));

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
const DATA = {
  pois: [[0, 0, 100, 30, 'marketplace']],
  pois2: [],
  r: [[2, '', [[0, 0], [600, 0]]]],
  t: []
};
const BUSSTOPS = [[300, 10]];
const ROAD_W = [8, 10, 12, 9];
function makePath(f) {
  const a = f[0], b = f[f.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  return { px: a[0], py: a[1], dx: dx / len, dy: dy / len, len };
}
function sampleAt(p, s, o) { o.x = p.px + p.dx * s; o.y = p.py + p.dy * s; o.dx = p.dx; o.dy = p.dy; }
`;
const wrapped = threeStub + body.replace('if (!pos.length) { window.__cityPco = 0; return; }', 'if (!pos.length) { console.error("POS EMPTY placed=" + placed.length + " count=" + count); window.__cityPco = 0; return; }') + '\nmakePhoneBooths(); console.log("PCO_COUNT " + window.__cityPco + " BOXES " + boxes);';
const tmp = '/tmp/pco_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-3).join('\n'));
check('functional run builds booths (count > 0)', /PCO_COUNT [1-9]/.test(out));
check('booth is 12 boxes (slab, 4 posts, 3 glass, 2 bands, roof, unit)', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/PCO_COUNT (\d+)/); return m && c ? +m[1] >= +c[1] * 12 : false; })());

console.log(fails ? 'PCO_FAIL ' + fails : 'PCO_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

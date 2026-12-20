// Wiring checks for makeLightPoles (Phase 3 depth, physical poles under glows).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.142', ver && ver[1] === '4.142');

const i0 = src.indexOf('function makeLightPoles() {');
const i1 = src.indexOf('\nfunction ', i0 + 1);
const body = src.slice(i0, i1);
check('makeLightPoles defined', i0 >= 0);
check('reads lightRows (no drift from glows)', body.includes('lightRows.length') && body.includes('for (const [rx, ry, px, h, pz] of lightRows)'));
check('grey post + dark housing colours', body.includes('POST = [0.35, 0.36, 0.38]') && body.includes('HEAD = [0.2, 0.2, 0.22]'));
check('terrain-anchored', body.includes('terrainHAt(px, -pz)'));
check('no shadow cast on 16k poles', /m\.renderOrder = 7; scene\.add\(m\); \/\/ no shadow cast/.test(body));
check('__cityPole exposed', body.includes('__cityPole'));
check('tagged right after makeStreetLights', /tag\(makeStreetLights\);\s*\n\s*tag\(makeLightPoles\)/.test(src));
check('makeStreetLights stores lightRows', src.includes('lightRows = rows; // Phase 3 depth: keep positions for the physical poles'));
check('module var declared', src.includes('let lightRows = [];'));

// functional run: stub world, poles = rows
const threeStub = `
const window = {};
function vbox(p, c, n, x, y, z, w, h, d, hx, hy, col) { p.push(x, y, z); }
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
const lightRows = [
  [10, 20, 12, 8, -18],
  [30, 40, 33, 6, -38],
  [50, 60, 54, 8, -58]
];
`;
const wrapped = threeStub + body + '\nmakeLightPoles(); console.log("POLE_COUNT " + window.__cityPole);';
const tmp = '/tmp/pole_test.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-3).join('\n'));
check('functional run builds one pole per light row', /POLE_COUNT 3/.test(out));

console.log(fails ? 'POLE_FAIL ' + fails : 'POLE_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

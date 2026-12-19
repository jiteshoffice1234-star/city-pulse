// Wiring checks for makeWaterTanks (Phase 3 depth, rooftop water tanks).
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.129', ver && ver[1] === '4.129');

const i0 = src.indexOf('function makeWaterTanks() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeWaterTanks defined', i0 >= 0);
check('buildings, skips construction kind', body.includes('const [h, , f] = b') && body.includes('b[3] === 4'));
check('h >= 5, area >= 60', body.includes('h < 5 || a < 60'));
check('placed at interiorPt on the roof', body.includes('interiorPt(f)') && body.includes('const top = gY + h'));
check('stacked rounded body + lid', body.includes('stacked boxes') && body.includes('LID'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('cap 80 tanks', body.includes('tanks >= 80'));
check('sample rate 6%', body.includes('r() >= 0.06'));
check('two tanks on 25%', body.includes('r() < 0.25'));
check('terrain-anchored', body.includes('terrainHAt(ip.x, ip.y)'));
check('__cityTanks exposed', body.includes('__cityTanks'));
check('own rng seed 145', body.includes('rng(145)'));
check('tagged after makeCones', /tag\(makeCones\);[^\n]*\n\s*tag\(makeWaterTanks\)/.test(src));

// functional run: stub world, count boxes and tanks
const threeStub = `
const window = {};
let boxes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
const TERR = 0;
function terrainHAt() { return 0; }
const scene = { add() {} };
function rng(seed) { let n = 0; return () => { n++; return n === 1 ? 0.005 : n === 2 ? 0.1 : 0.5; }; }
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class {}, MeshLambertMaterial: class {} };
function interiorPt(f) { let sx = 0, sy = 0, n = f.length / 2; for (let i = 0; i < n; i++) { sx += f[i * 2]; sy += f[i * 2 + 1]; } return { x: sx / n, y: sy / n, d: 5 }; }
const DATA = {
  b: [[10, null, [0, 0, 20, 0, 20, 15, 0, 15], 1], [12, null, [30, 0, 50, 0, 50, 15, 30, 15], 1]]
};
`;
const wrapped = threeStub + body + '\nmakeWaterTanks(); console.log("TANK_COUNT " + window.__cityTanks + " BOXES " + boxes);';
const tmp = '/tmp/tanks_dbg.mjs';
fs.writeFileSync(tmp, wrapped);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('functional run builds tanks (count > 0)', /TANK_COUNT [1-9]/.test(out));
check('each tank is 4 boxes', (() => { const m = out.match(/BOXES (\d+)/); const c = out.match(/TANK_COUNT (\d+)/); return m && c ? +m[1] === +c[1] * 4 : false; })());

console.log(fails ? 'TANK_FAIL ' + fails : 'TANK_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

// TANKER: water tanker trucks beside construction sites - anchors, geometry, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.132', ver && ver[1] === '4.132');

const i0 = src.indexOf('function makeWaterTankers() {');
const i1 = src.indexOf('// ---------- trains ----------');
const body = src.slice(i0, i1);
check('makeWaterTankers defined', i0 >= 0 && i1 > i0);
check('shares construction-site criteria (kind-4 skip, h 5-18, area >= 90)', body.includes('b[3] === 4') && body.includes('h < 5') && body.includes('h > 18') && body.includes('a < 90'));
check('site gate 0.015 + tanker take 0.25', body.includes('>= 0.015') && body.includes('>= 0.25'));
check('cap 16', body.includes('count >= 16'));
check('dedupe spacing 45 m', body.includes('< 45'));
check('own rng seed 163', body.includes('rng(163)'));
check('cylindrical tank with end caps and hatch', body.includes('CylinderGeometry'));
check('no text or canvas rendering', !body.includes('CanvasRenderingContext2D') && !body.includes('createCanvasTexture') && !body.includes('.font'));
check('terrain-anchored', body.includes('terrainHAt'));
check('__cityTankers exposed', body.includes('__cityTankers'));
check('tagged after makeTempos', /tag\(makeTempos\);[^\n]*\n\s*tag\(makeWaterTankers\)/.test(src));
check('renders with shadows, renderOrder 7', body.includes('renderOrder = 7') && body.includes('castShadow = true'));

// functional run: stub world, 40 eligible buildings 60 m apart -> cap 16 tankers
const stub = `
const window = {};
let boxes = 0, meshes = 0;
function vbox(p, c, n, x, y, z, w, h, d, vx, vy, col) { boxes++; p.push(x, y, z); }
let s0 = 777;
function rng(seed) { return () => { s0 = (s0 * 9301 + 49297) % 233280; return 0.001; }; }
const DATA = { pois: [], pois2: [], r: [[2, '', 'x']], b: Array.from({ length: 40 }, (_, i) => [10, '', [i * 60 - 5, 0, i * 60 + 5, 0, i * 60 + 5, 10, i * 60 - 5, 10], 1]) };
const BUSSTOPS = [];
const ROAD_W = { 1: 8, 2: 8, 3: 5 };
const TERR = 0;
function makePath() { return { len: 4000 }; }
function sampleAt(p, st, o) { o.x = st; o.y = 0; o.dx = 1; o.dy = 0; }
function interiorPt(f) { return { x: f[0] + 5, y: f[1] + 5, d: 5 }; }
function paintGeom() {}
function mergeGeoms() { return {}; }
const scene = { add() { meshes++; } };
const THREE = { BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} }, Float32BufferAttribute: class {}, Mesh: class { constructor() { this.position = { set() {} }; this.rotation = {}; } } , MeshLambertMaterial: class {}, CylinderGeometry: class { rotateX() { return this; } translate() { return this; } } };
`;
const tmp = '/tmp/tanker_dbg.mjs';
fs.writeFileSync(tmp, stub + body + '\nmakeWaterTankers(); console.log("TANKER_COUNT " + window.__cityTankers + " BOXES " + boxes + " MESHES " + meshes);');
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node ' + tmp, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));

// cap check: 80 buildings -> still 16
const stub2 = stub.replace('{ length: 40 }', '{ length: 80 }');
const tmp2 = '/tmp/tanker_dbg2.mjs';
fs.writeFileSync(tmp2, stub2 + body + '\nmakeWaterTankers(); console.log("TANKER2 " + window.__cityTankers);');
try { out = execSync('node ' + tmp2, { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-1).join('\n'));
check('cap holds at 16 with many buildings', /TANKER2 16/.test(out));

console.log(fails ? 'TANKER_FAIL ' + fails : 'TANKER_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

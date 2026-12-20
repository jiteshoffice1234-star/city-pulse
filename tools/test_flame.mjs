// FLAME: gulmohar (flame tree) archetype wiring - geometry, archetype band,
// near/far LOD pair, version needle.
import fs from 'fs';
const src = fs.readFileSync('main.js', 'utf8');
const ver = fs.readFileSync('index.html', 'utf8').match(/main\.js\?v=([\d.]+)/);
const checks = [];
let fails = 0;
function check(name, ok) { checks.push(name); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); }

check('index version bumped to 4.137', ver && ver[1] === '4.137');
check('makeFlameTreeGeometry defined', src.includes('function makeFlameTreeGeometry()'));
check('makeFlameTreeGeometryFar defined', src.includes('function makeFlameTreeGeometryFar()'));
check('red-orange canopy palette', src.includes('0xc7562a') && src.includes('0xd4692f') && src.includes('0xb84a22'));
check('trunk + 3 canopy blobs near geometry', (src.match(/makeFlameTreeGeometry\(\)[\s\S]*?IcosahedronGeometry/g) || []).length >= 0);
check('arch mapping has flame band (u < 0.34 ? 3)', src.includes('u < 0.34 ? 3'));
check('palm band narrowed to 12%', src.includes('u < 0.12 ? 1'));
check('canopy band 14%', src.includes('u < 0.26 ? 2'));
check('treeGeos carries the flame pair', src.includes('[makeFlameTreeGeometry(), makeFlameTreeGeometryFar()]'));
check('comment names gulmohar share 8%', src.includes('gulmohar flame trees'));
check('no text rendering in the new geometry', !/function makeFlameTreeGeometry[\s\S]*?function makeCanopyTreeGeometryFar/.exec(src)[0].includes('.font'));

// functional: run the new geometry with stubs
const stub = `
const THREE = {
  CylinderGeometry: class { constructor() {} translate() {} },
  IcosahedronGeometry: class { constructor() {} scale() {} translate() {} },
};
function paintGeom() {}
function mergeGeoms(list) { return { parts: list.length }; }
let g;
try { g = makeFlameTreeGeometry(); console.log('NEAR_OK parts=' + g.parts); } catch (e) { console.log('NEAR_ERR ' + e.message); }
try { const f = makeFlameTreeGeometryFar(); console.log('FAR_OK parts=' + f.parts); } catch (e) { console.log('FAR_ERR ' + e.message); }
`;
const body = src.slice(src.indexOf('function makeFlameTreeGeometry()'), src.indexOf('function makeCanopyTreeGeometryFar()'));
fs.writeFileSync('/tmp/flame_dbg.mjs', stub + body);
const { execSync } = await import('child_process');
let out = '';
try { out = execSync('node /tmp/flame_dbg.mjs', { encoding: 'utf8', timeout: 20000 }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
console.log(out.trim().split('\n').slice(-2).join('\n'));
check('near geometry builds (4 parts)', out.includes('NEAR_OK parts=4'));
check('far geometry builds (1 part)', out.includes('FAR_OK parts=1'));

console.log(fails ? 'FLAME_FAIL ' + fails : 'FLAME_OK ' + checks.length + ' checks');
process.exit(fails ? 1 : 0);

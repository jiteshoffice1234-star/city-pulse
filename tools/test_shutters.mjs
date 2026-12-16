// Wiring checks for the Phase 3 rolling shutters in city.js: every lit shopfront
// gets a corrugated rolling shutter (alternating metal strips, both faces, a
// bottom rail) raised to a varied opening so the lit interior still reads.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!s.includes(needle)) throw new Error('missing: ' + what); };

has('// rolling shutter across the shopfront: corrugation faked with', 'shutter feature comment');
has("const met = new THREE.Color(0x9aa2a8).multiplyScalar(0.78 + 0.5 * Math.abs(Math.sin(shopSeed * 71.3)));", 'per-shop metal brightness from the shop hash');
has('const shTop = 2.06, shBot = 0.95 + 0.45 * Math.abs(Math.sin(shopSeed * 37.7));', 'shutter sits under the signboard with a varied opening');
has('const sc = met.clone().multiplyScalar(k % 2 ? 0.82 : 1.0);', 'alternating strip brightness fakes corrugation');
has('pushQuad([P(1.45, 1.05, y0), P(-1.45, 1.05, y0), P(-1.45, 1.05, y1), P(1.45, 1.05, y1)], [-wx, 0, -wy], sc, 0); // inner face', 'inner face pushed so the shutter reads from inside too');
has('met.clone().multiplyScalar(0.6), 0); // bottom rail', 'darker bottom rail');
if (!main.includes('city.js?v=4.31')) throw new Error('main.js not importing city.js 4.26');
if (!idx.includes('main.js?v=4.101')) throw new Error('index.html not serving main.js v=4.82');
console.log('SHUTTERS_OK');

// Wiring checks for the Phase 3 depth street name boards in main.js:
// MBMC-style blue name plates on named major roads (real roadnames.json names).
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const has = (s, what) => { if (!s.includes(what)) throw new Error('missing: ' + what); };

has(index, 'main.js?v=4.115');
has(main, "ROAD_W, makeGroundMaterial");                       // ROAD_W imported from city.js
has(main, 'function makeNamePlate(name)');                     // canvas texture factory
has(main, "x.fillStyle = '#1d4e9e'");                          // MBMC blue plate
has(main, 'function makeNamePlates(hAt)');                     // placement pass
has(main, 'if (k > 2 || seen.has(n)) continue;');              // only major roads, one board pass per unique name
has(main, '/flyover|bridge|creek/i.test(n)');                  // no signposts under elevated structures
has(main, 's += 300');                                         // 300 m spacing along the road
has(main, 'side * (w / 2 + 2.2)');                             // roadside offset like the poles
has(main, 'Math.abs(Math.sin(f[0] * 12.9898 + f[1] * 78.233)) > 0.5 ? 1 : -1'); // same deterministic side rule as the poles
has(main, 'window.__cityNameplates = placed;');                // placement count exposed for live checks
has(main, 'makeNamePlates(TERR ? terrainHAt : null);');        // wired into the init after the pole chunks

console.log('NAMEPLATES_OK');

// Wiring test: a ballast bed with sleepers under the rail corridor (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const SLEEPER_STEP = 2.5;'), 'sleeper spacing constant declared');
need(s.includes('for (const rp of rails) sleeperCount += Math.max(2, Math.floor(rp.len / SLEEPER_STEP));'), 'sleeper count follows the rail corridor lengths');
need(s.includes('const railBallastMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 0.1, SLEEPER_STEP + 0.4), new THREE.MeshLambertMaterial({ color: 0x565049 }), sleeperCount);'), 'ballast bed instanced mesh declared (dark grey gravel band)');
need(s.includes('const railSleeperMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.7, 0.09, 0.24), new THREE.MeshLambertMaterial({ color: 0x4a4238 }), sleeperCount);'), 'sleeper instanced mesh declared (brown-grey ties 2.7 m across)');
need(s.includes('railBallastMesh.receiveShadow = true;'), 'ballast receives shadows');
need(s.includes('railSleeperMesh.receiveShadow = true;'), 'sleepers receive shadows');
need(s.includes('scene.add(railBallastMesh, railSleeperMesh);'), 'ballast and sleepers added to the scene');
need(s.includes('for (const rp of rails) {'), 'sleepers laid per rail path');
need(s.includes('const yaw = Math.atan2(q.dx, -q.dy);'), 'sleeper yaw follows the track direction');
need(s.includes('sd.position.set(q.x, groundY(q.x, q.y) - 0.02, -q.y);'), 'ballast sits on the terrain');
need(s.includes('sd.position.y = groundY(q.x, q.y);'), 'sleeper centre sits on the terrain (top flush under the wheel bottoms)');
need(s.includes('railBallastMesh.count = railSleeperMesh.count = si;'), 'instance counts clamped to what was laid');
if (ok) console.log('RAIL_SLEEPERS_OK');
else { console.error('RAIL_SLEEPERS_FAIL'); process.exit(1); }

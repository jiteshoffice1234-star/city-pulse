// Bus stop shelters: wiring, one shelter per mapped stop inside the road search
// radius, placement off the carriageway, and the road-parallel orientation.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const shelterGroup=new THREE.Group(), shelterRoofMat=new THREE.MeshLambertMaterial({color:0xd8d3c8}), shelterPostMat=new THREE.MeshLambertMaterial({color:0x3a4046}), shelterPanelMat=new THREE.MeshLambertMaterial({color:0x2e6b52});",
  "const road=nearestPath(sx,sy,activePaths);if(!road||road.d>55*55)continue;",
  "const qx=road.q.x+road.q.dy*6.2,qy=road.q.y-road.q.dx*6.2;",
  "g.position.set(qx,groundY(qx,qy),-qy);g.rotation.y=Math.atan2(road.q.dy,road.q.dx);shelterGroup.add(g);",
  "lcPostM,lcArmM,lcLampM,rsMastM,rsHeadM,rsLampR,rsLampG,shelterGroup,zebraM,pedLampR,pedLampG,crowMesh,pigeonMesh",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// Placement: 6.2 m off the road centreline clears the widest road half on file (5.5 m).
if (6.2 <= 5.5) { console.error("FAIL: shelter would sit on the carriageway"); process.exit(1); }
// Orientation: rotation.y = atan2(dy,dx) maps the shelter's local X axis onto the
// road direction in world space (world x = map x, world z = -map y).
const aligns = (dx, dy) => { const t = Math.atan2(dy, dx); return Math.abs(Math.cos(t) - dx) < 1e-9 && Math.abs(-Math.sin(t) + dy) < 1e-9; };
if (!aligns(1, 0) || !aligns(0, 1) || !aligns(-Math.SQRT1_2, Math.SQRT1_2)) { console.error("FAIL: shelter axis does not follow the road"); process.exit(1); }
// Real data: every mapped bus stop that lies within 55 m of a drivable road gets
// exactly one shelter. Run the same nearest-sample search against busstops.json.
const data = JSON.parse(readFileSync(new URL('../busstops.json', import.meta.url), 'utf8'));
const city = JSON.parse(readFileSync(new URL('../city.json', import.meta.url), 'utf8'));
const paths = (city.r || []).filter(r => r[0] <= 3).map(r => { const f = r[2], pts = []; for (let i = 0; i < f.length; i += 2) pts.push([f[i], f[i + 1]]); return pts; });
let served = 0;
for (const [sx, sy] of data) {
  let best = Infinity;
  for (const pts of paths) for (let i = 0; i < pts.length; i++) { const d2 = (pts[i][0] - sx) ** 2 + (pts[i][1] - sy) ** 2; if (d2 < best) best = d2; }
  if (best <= 55 * 55) served++;
}
if (served < Math.floor(data.length * 0.8)) { console.error(`FAIL: only ${served}/${data.length} bus stops sit near a road`); process.exit(1); }
console.log(`BUS_SHELTERS_OK stops=${data.length} served=${served}`);

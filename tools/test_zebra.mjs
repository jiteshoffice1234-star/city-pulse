// Zebra-crossing regression test: extracts the same signal/junction block as
// test_signals and checks the white crossing bands on real city.json data:
// placement between signal head and stop line, both axes, per-class road
// widths, stripe pitch, and no stripes on axes that carry no cross road.
// Run: node tools/test_zebra.mjs
import { readFileSync } from 'fs';

const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const A = src.indexOf('// ---- Phase 2: traffic signals');
const B = src.indexOf('// Trains: nine-coach suburban sets');
if (A < 0 || B < 0 || B <= A) { console.error('FAIL: extraction markers not found'); process.exit(1); }
const block = src.slice(A, B);
if (!block.includes('zebraM')) { console.error('FAIL: zebra build not inside the junction block'); process.exit(1); }

const DATA = JSON.parse(readFileSync(new URL('../city.json', import.meta.url), 'utf8'));

class V3 { constructor() { this.x = 0; this.y = 0; this.z = 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setScalar(s) { return this.set(s, s, s); } }
class M4 { constructor() { this.p = [0, 0, 0]; this.r = 0; this.s = [1, 1, 1]; } }
class Obj3 { constructor() { this.position = new V3(); this.rotation = new V3(); this.scale = new V3(); this.matrix = new M4(); }
  updateMatrix() { this.matrix = new M4(); this.matrix.p = [this.position.x, this.position.y, this.position.z]; this.matrix.r = this.rotation.y; this.matrix.s = [this.scale.x, this.scale.y, this.scale.z]; } }
class Geo { translate() { return this; } rotateX() { return this; } }
class InstancedMesh { constructor(_g, _m, count) { this.count = count; this.mats = new Array(count).fill(null); this.instanceMatrix = { needsUpdate: false }; this.frustumCulled = true; this.renderOrder = 0; this.visible = true; }
  setMatrixAt(i, m) { this.mats[i] = m; } }
const THREE = { Object3D: Obj3, PlaneGeometry: Geo, CylinderGeometry: Geo, BoxGeometry: Geo, SphereGeometry: Geo, MeshLambertMaterial: class {}, MeshBasicMaterial: class {}, InstancedMesh };
const scene = { add() {} };
const groundY = () => 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const paths = [];

const factory = new Function('THREE', 'DATA', 'paths', 'scene', 'groundY', 'clamp',
  block + '\n;return { junctions, sigState, zebraM };');
const S = factory(THREE, DATA, paths, scene, groundY, clamp);
let fails = 0; const ok = (c, msg) => { if (!c) { fails++; console.error('FAIL:', msg); } };

ok(S.zebraM.count > 1000, 'stripe count > 1000, got ' + S.zebraM.count);
ok(S.zebraM.count <= S.junctions.length * 4 * 5, 'count within allocation');
ok(S.zebraM.mats[S.zebraM.count] === null && S.zebraM.count < S.junctions.length * 4 * 5 + 1, 'allocation fully trimmed to the real count');

// Collect the stripes that belong to the busiest junction.
const j0 = S.junctions[0];
const near = S.zebraM.mats.slice(0, S.zebraM.count).filter(m => {
  const wx = m.p[0], wy = -m.p[2];
  return Math.hypot(wx - j0.x, wy - j0.y) < 14;
});
ok(near.length >= 10, 'busy junction carries a full set of legs, got ' + near.length);
ok(near.length % 5 === 0, 'stripes arrive in bands of five, got ' + near.length);

// Per leg: five stripes at 0.92 m pitch along the approach, band 8.4 to 12.6 m out.
let nsLegs = 0, ewLegs = 0;
for (const m of near) {
  const wx = m.p[0], wy = -m.p[2];
  const alongNS = Math.abs(wx - j0.x) < 0.01, alongEW = Math.abs(wy - j0.y) < 0.01;
  ok(alongNS !== alongEW, 'stripe sits on exactly one approach axis');
  const d = alongNS ? Math.abs(wy - j0.y) : Math.abs(wx - j0.x);
  ok(d > 8.39 && d < 12.61, 'stripe between 8.4 and 12.6 m from centre, got ' + d.toFixed(2));
  ok(Math.abs(m.s[1] - 1) < 1e-6 && Math.abs(m.s[2] - 0.5) < 1e-6, 'stripe depth is 0.5 m');
  if (alongNS) { nsLegs++; ok(Math.abs(m.r) < 1e-6, 'ns stripe long axis along the road cross direction'); }
  else { ewLegs++; ok(Math.abs(m.r - Math.PI / 2) < 1e-6, 'ew stripe rotated a quarter turn'); }
}
ok(nsLegs > 0 && ewLegs > 0, 'both junction axes carry stripes');
ok(near.length === (j0.hasB ? 20 : 10), 'leg count matches hasB, got ' + near.length);

// Widths: ns stripes span the approach road class width minus a 1.5 m margin.
const widthsSeen = new Set(near.filter(m => Math.abs(m.p[0] - j0.x) < 0.01).map(m => Math.round((m.s[0] + 1.5) * 10) / 10));
ok([...widthsSeen].every(w => [18, 15, 12].includes(w)), 'ns stripe widths come from the road class table, got ' + [...widthsSeen]);

// Pitch: sort one leg's stripes along its axis and check the 0.92 m spacing.
const legA = near.filter(m => Math.abs(m.p[0] - j0.x) < 0.01 && m.p[2] < -(j0.y));
if (legA.length === 5) {
  const offs = legA.map(m => -m.p[2] - j0.y).sort((a, b) => a - b);
  for (let i = 1; i < offs.length; i++) ok(Math.abs(offs[i] - offs[i - 1] - 0.92) < 0.01, 'stripe pitch 0.92 m, got ' + (offs[i] - offs[i - 1]).toFixed(3));
} else ok(legA.length === 0, 'ns south leg complete or absent, got ' + legA.length);

// Drape: every stripe sits at groundY(4) + road surface offset, never floating.
for (const m of near) {
  const k = Math.abs(m.p[1] - 4.53) < 0.02 ? 0 : (Math.abs(m.p[1] - 4.50) < 0.02 ? 1 : 2);
  ok(Math.abs(m.p[1] - (4 + 0.3 + (6 - k) * 0.03 + 0.05)) < 0.02, 'stripe draped on the relief just above the road, got ' + m.p[1].toFixed(3));
}

// Sanity across the whole town: junctions with a cross road get both axes covered somewhere.
let bothAxes = 0;
for (const j of S.junctions.slice(0, 40)) {
  const legs = S.zebraM.mats.slice(0, S.zebraM.count).filter(m => Math.hypot(m.p[0] - j.x, -m.p[2] - j.y) < 14);
  if (j.hasB && legs.length === 20) bothAxes++;
}
ok(bothAxes > 0, 'four-legged junctions exist in the first 40, got ' + bothAxes);

if (fails) { console.error('FAIL test_zebra (' + fails + ')'); process.exit(1); }
console.log('ZEBRA_OK stripes=' + S.zebraM.count + ' junctions=' + S.junctions.length);

// Zebra-crossing triggers: extracts buildCrossTriggers (plus the shared at() sampler)
// from living_city.js and runs it against the real city.json road data, verifying every
// trigger lands on the matching road path inside its zebra band, on the aligned axis.
import { readFileSync } from 'fs';

const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const A1 = src.indexOf('function at(path,s)'), B1 = src.indexOf('function nearestPath');
const A2 = src.indexOf('function buildCrossTriggers'), B2 = src.indexOf('const crossTriggers=buildCrossTriggers');
if (A1 < 0 || B1 <= A1 || A2 < 0 || B2 <= A2) { console.error('FAIL: extraction markers not found'); process.exit(1); }

const DATA = JSON.parse(readFileSync(new URL('../city.json', import.meta.url), 'utf8'));
const paths = (DATA.r || []).filter(r => r[0] <= 4).map(r => {
  const f = r[2], pts = []; for (let i = 0; i < f.length; i += 2) pts.push([f[i], f[i + 1]]);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { pts, len, kind: r[0] };
}).filter(p => p.len > 45);
const activePaths = paths.filter(p => p.kind <= 3);

const atFactory = new Function(src.slice(A1, B1) + '\n;return at;');
const at = atFactory();
const buildFactory = new Function(src.slice(A2, B2) + '\n;return buildCrossTriggers;');
const buildCrossTriggers = buildFactory();

// Real junctions: reuse the signal block's own junction builder via its test extraction.
const SA = src.indexOf('// ---- Phase 2: traffic signals'), SB = src.indexOf('// Trains: nine-coach suburban sets');
const block = src.slice(SA, SB);
class V3 { constructor() { this.x = 0; this.y = 0; this.z = 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setScalar(s) { return this.set(s, s, s); } }
class M4 { constructor() { this.p = [0, 0, 0]; this.r = 0; this.s = [1, 1, 1]; this.t = null; } clone() { return this; } multiply() { return this; } makeTranslation() { return this; } }
class Obj3 { constructor() { this.position = new V3(); this.rotation = new V3(); this.scale = new V3(); this.matrix = new M4(); } updateMatrix() {} }
class Geo { translate() { return this; } rotateX() { return this; } }
class IM { constructor() { this.count = 0; this.mats = []; this.instanceMatrix = { needsUpdate: false }; this.frustumCulled = true; this.renderOrder = 0; } setMatrixAt(i, m) { this.mats[i] = m; } }
const THREE = { Object3D: Obj3, Matrix4: M4, CylinderGeometry: Geo, BoxGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo, MeshLambertMaterial: class {}, MeshBasicMaterial: class {}, InstancedMesh: IM };
const scene = { add() {} };
const groundY = () => 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sigFactory = new Function('THREE', 'DATA', 'paths', 'scene', 'groundY', 'clamp', block + '\n;return { junctions };');
const S = sigFactory(THREE, DATA, paths, scene, groundY, clamp);

const map = buildCrossTriggers(S.junctions, activePaths, at, [10.3, 8.8, 7.3, 4], 44);
let total = 0, bad = 0, fails = 0; const ok = (c, m) => { if (!c) { fails++; console.error('FAIL:', m); } };
ok(map.size >= 30, 'trigger paths >= 30, got ' + map.size);
for (const [p, list] of map) {
  ok(list.every((t, i) => i === 0 || list[i - 1].s <= t.s), 'path triggers sorted, len ' + list.length);
  for (const t of list) {
    total++;
    const j = t.j, q = at(p, t.s);
    const inRange = t.s >= 0 && t.s < p.len;
    const axis = t.axis === 'ns';
    const band = axis ? Math.abs(q.y - j.y) : Math.abs(q.x - j.x);
    const lat = axis ? Math.abs(q.x - j.x) : Math.abs(q.y - j.y);
    const aligned = axis ? Math.abs(q.dy) > 0.9 : Math.abs(q.dx) > 0.9;
    const rs = t.redStart >= 0 && t.redStart < 44;
    if (!(inRange && band > 8 && band < 13 && lat < 5 && aligned && (t.axis === 'ns' || t.axis === 'ew') && rs)) { bad++; if (bad < 4) console.error('BAD', JSON.stringify({ s: t.s, axis: t.axis, band, lat, aligned, inRange, rs })); }
  }
}
ok(total >= 60, 'total triggers >= 60, got ' + total);
ok(bad === 0, 'bad triggers = 0, got ' + bad);
for (const w of ['crossTriggers.get(n.path)', 'n.cross={tx:', 'crossingsWalked:crossCount', 'buildCrossTriggers(junctions,activePaths,at,SIDEW,SIG_CYCLE)', 'n.wait={trig}', "n.mode==='walk'&&!n.wait", 'n.waitT>25']) ok(src.includes(w), 'wiring: ' + w);
if (!fails) console.log('CROSSINGS_OK triggers=' + total + ' paths=' + map.size); else process.exit(1);

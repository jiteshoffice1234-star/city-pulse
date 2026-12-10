// Signal-block regression test: extracts the traffic-signal section of living_city.js
// (junction detection, pole/head/lamp placement, sigState, refreshSignals) and runs it
// against a minimal THREE stub with the real city.json road data. Catches out-of-scope
// references and logic drift that a syntax check cannot. Run: node tools/test_signals.mjs
import { readFileSync } from 'fs';

const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const A = src.indexOf('// ---- Phase 2: traffic signals');
const B = src.indexOf('// Trains: nine-coach suburban sets');
if (A < 0 || B < 0 || B <= A) { console.error('FAIL: extraction markers not found'); process.exit(1); }
const block = src.slice(A, B);

const DATA = JSON.parse(readFileSync(new URL('../city.json', import.meta.url), 'utf8'));

class V3 { constructor() { this.x = 0; this.y = 0; this.z = 0; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { return this.set(s, s, s); } }
class M4 { constructor() { this.p = [0, 0, 0]; this.r = 0; this.s = [1, 1, 1]; this.t = null; }
  clone() { const c = new M4(); c.p = [...this.p]; c.r = this.r; c.s = [...this.s]; c.t = this.t; return c; }
  multiply(o) { const c = this.clone(); if (o && o.t) c.t = [...o.t]; return c; }
  makeTranslation(x, y, z) { this.t = [x, y, z]; return this; } }
class Obj3 { constructor() { this.position = new V3(); this.rotation = new V3(); this.scale = new V3(); this.matrix = new M4(); }
  updateMatrix() { const m = new M4(); m.p = [this.position.x, this.position.y, this.position.z]; m.r = this.rotation.y; m.s = [this.scale.x, this.scale.y, this.scale.z]; this.matrix = m; } }
class Geo { translate() { return this; } rotateX() { return this; } }
class InstancedMesh { constructor(_g, _m, count) { this.count = count; this.mats = new Array(count).fill(null); this.instanceMatrix = { needsUpdate: false }; this.frustumCulled = true; this.renderOrder = 0; this.visible = true; }
  setMatrixAt(i, m) { this.mats[i] = m; } }
const THREE = { Object3D: Obj3, Matrix4: M4, CylinderGeometry: Geo, BoxGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo, MeshLambertMaterial: class { constructor(_) {} }, MeshBasicMaterial: class { constructor(_) {} }, InstancedMesh };
const scene = { add() {} };
const groundY = () => 4; // constant fake relief so terrain draping is observable everywhere
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const paths = [];

const factory = new Function('THREE', 'DATA', 'paths', 'scene', 'groundY', 'clamp',
  block + '\n;return { junctions, sigState, refreshSignals, sigPoleM, sigHeadM, sigLampR, sigLampA, sigLampGr, zebraM, pedLampR, pedLampG };');
const S = factory(THREE, DATA, paths, scene, groundY, clamp);
let fails = 0; const ok = (c, msg) => { if (!c) { fails++; console.error('FAIL:', msg); } };

ok(S.junctions.length >= 100, 'junction count >= 100, got ' + S.junctions.length);
ok(S.sigPoleM.count === S.junctions.length * 2, 'pole instances = junctions*2');
ok(S.sigHeadM.count === S.junctions.length * 2, 'head instances = junctions*2');
ok(S.zebraM.count > 800, 'zebra stripes placed, got ' + S.zebraM.count);
ok(S.zebraM.count <= S.junctions.length * 4 * 5, 'zebra count within allocation');
const zFirst = S.zebraM.mats[0];
ok(zFirst && Math.abs(zFirst.p[1] - (4 + 0.3 + 0.05 + (6 - (S.junctions[0].kA === undefined ? 2 : S.junctions[0].kA)) * 0.03)) < 0.02, 'zebra stripe draped just above the road surface');

const OUT = 7;
const j0 = S.junctions[0];
const p0 = S.sigPoleM.mats[0], p1 = S.sigPoleM.mats[1];
ok(p0 && Math.abs(p0.p[0] - j0.x) < 1e-6 && Math.abs(p0.p[2] - (-j0.y + OUT)) < 1e-6, 'ns pole sits OUT m south of centre');
ok(p1 && Math.abs(p1.p[0] - (j0.x + OUT)) < 1e-6 && Math.abs(p1.p[2] - (-j0.y)) < 1e-6, 'ew pole sits OUT m east of centre');
ok(p0 && Math.abs(p0.p[1] - 4) < 1e-6, 'pole draped on the relief sampler');
const h0 = S.sigHeadM.mats[0];
ok(h0 && Math.abs(h0.p[1] - (4 + 4.7)) < 1e-6, 'head draped at groundY+4.7');

for (let T = 0; T < 88; T++) S.refreshSignals(T);
ok(true, 'refreshSignals ran 88 simulated seconds without throwing');
// Pedestrian lamps: walk green exactly while the vehicle approach is red.
let pedOK = 0, pedChecked = 0;
for (let T = 0; T < 44; T++) {
  S.refreshSignals(T);
  const st = S.sigState(j0, 'ns', T);
  const pr = S.pedLampR.mats[0], pg = S.pedLampG.mats[0];
  pedChecked++;
  if (st === 'red') { if (pg && pg.s[0] === 1 && pr && pr.s[0] === 0) pedOK++; }
  else { if (pr && pr.s[0] === 1 && pg && pg.s[0] === 0) pedOK++; }
}
ok(pedOK === pedChecked, 'ped lamps inverse of the vehicle phase every second, ' + pedOK + '/' + pedChecked);

let redSeen = 0, greenSeen = 0, checked = 0;
for (let T = 0; T < 44; T++) {
  S.refreshSignals(T);
  const st = S.sigState(j0, 'ns', T);
  const r = S.sigLampR.mats[0], g = S.sigLampGr.mats[0];
  if (st === 'red') { redSeen++; checked++; ok(r && r.s[0] === 1 && g && g.s[0] === 0, 'red lamp lit, green dark (T=' + T + ')'); }
  if (st === 'green') { greenSeen++; checked++; ok(g && g.s[0] === 1 && r && r.s[0] === 0, 'green lamp lit, red dark (T=' + T + ')'); }
  if (redSeen > 2 && greenSeen > 2) break;
}
ok(redSeen > 0 && greenSeen > 0, 'both phases observed at junction 0 (red=' + redSeen + ', green=' + greenSeen + ')');

if (fails) { console.error('signal-block test: ' + fails + ' failure(s)'); process.exit(1); }
console.log('SIGNALS_OK junctions=' + S.junctions.length);

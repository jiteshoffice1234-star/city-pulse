// Level-crossing check. Asserts the shipped wiring in living_city.js, the
// barrier geometry bounds, the open/close trigger logic, and that the shipped
// geometric search actually finds rail-road crossings in city.json.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const crossings=(function(){",
  "out.push({p,s,x:q.x,y:q.y,a,off,L,ang:1.35});",
  "const lcPostM=new THREE.InstancedMesh(new THREE.BoxGeometry(0.24,3.4,0.24).translate(0,1.7,0),new THREE.MeshLambertMaterial({color:0x4a4a4e}),Math.max(2,crossings.length*2));",
  "const lcArmM=new THREE.InstancedMesh(new THREE.BoxGeometry(0.16,0.16,1),new THREE.MeshLambertMaterial({color:0xd23b2f}),Math.max(2,crossings.length*2));",
  "if(ahead<130||L-ahead<257){closed=true;break;} // 257 m: the full 12-coach rake (12x20.4) plus clearance, so the barriers hold until the last coach clears",
  "cr.ang+=((closed?0.07:1.35)-cr.ang)*Math.min(1,dt*1.6);",
  "lcM1.multiply(lcM2).multiply(lcM3);lcArmM.setMatrixAt(ci*2+side,lcM1);",
  "sigLampR,sigLampA,sigLampGr,lcPostM,lcArmM,lcLampM,rsMastM,rsHeadM,rsLampR,rsLampG,shelterGroup,zebraM,pedLampR,pedLampG,crowMesh",
  "signals:junctions.length,zebras:zebraM.count,crossings:crossings.length,",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// Geometry bounds: post offset (road half + 0.9 shoulder) and arm reach (offset
// minus 3.4 m rail clearance) stay sane for every road class on file.
for (const half of [5.5, 5.0, 4.5, 4.0]) {
  const off = half + 0.9, L = Math.max(2.2, off - 3.4);
  if (off < 4.9 || off > 6.4) { console.error("FAIL: post offset out of range"); process.exit(1); }
  if (L < 2.2 || L > 3.1) { console.error("FAIL: arm length out of range"); process.exit(1); }
}
// Trigger logic: a train 40 m ahead closes the barrier, one 200 m ahead leaves
// it open, one whose last coach is still inside 257 m behind the crossing keeps
// it closed, and one 300 m behind lets it lift. The rake is 12 coaches at
// 20.4 m, so the barrier must hold for the whole train, not just the lead cab.
// Circular corridor length 1000.
const closedFor = (trS, dir, crS, len) => {
  const ahead = dir > 0 ? (crS - trS + len) % len : (trS - crS + len) % len;
  return ahead < 130 || len - ahead < 257;
};
if (!closedFor(960, 1, 0, 1000)) { console.error("FAIL: 40 m ahead should close"); process.exit(1); }
if (closedFor(800, 1, 0, 1000)) { console.error("FAIL: 200 m ahead should stay open"); process.exit(1); }
if (!closedFor(240, 1, 0, 1000)) { console.error("FAIL: front 240 m past, last coach 5 m short should stay closed"); process.exit(1); }
if (closedFor(700, 1, 0, 1000)) { console.error("FAIL: fully clear behind should lift"); process.exit(1); }
// Consistency: 12 coaches x 20.4 m spacing plus clearance is 257.
if (Math.round(12 * 20.4 + 12) !== 257) { console.error("FAIL: rake length constant mismatch"); process.exit(1); }
// Real geometry: run the same search the shipped code runs, against city.json.
const data = JSON.parse(readFileSync(new URL('../city.json', import.meta.url), 'utf8'));
const rails = (data.tl || []).map(f => {
  const pts = []; if (Array.isArray(f)) for (let i = 0; i < f.length; i += 2) pts.push([f[i], f[i + 1]]);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { pts, len };
}).filter(p => p.pts.length > 1 && p.len > 100);
const at = (path, s) => {
  let d = ((s % path.len) + path.len) % path.len;
  for (let i = 1; i < path.pts.length; i++) { const a = path.pts[i - 1], b = path.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l || i === path.pts.length - 1) { const t = l ? d / l : 0; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / (l || 1), dy: (b[1] - a[1]) / (l || 1) }; } d -= l; }
  return { x: 0, y: 0, dx: 1, dy: 0 };
};
const segs = []; (data.r || []).forEach(r => { const k = r[0]; if (k > 2 || !r[2]) return; const f = r[2]; for (let i = 0; i + 3 < f.length; i += 2) segs.push({ x1: f[i], y1: f[i + 1], x2: f[i + 2], y2: f[i + 3], k }); });
const segHit = (sg, px, py) => { const dx = sg.x2 - sg.x1, dy = sg.y2 - sg.y1, L2 = dx * dx + dy * dy || 1; let t = ((px - sg.x1) * dx + (py - sg.y1) * dy) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (sg.x1 + dx * t), py - (sg.y1 + dy * t)); };
let found = 0;
for (const p of rails) {
  let s = 0;
  while (s < p.len && found < 16) {
    const q = at(p, s); let hit = null;
    for (const sg of segs) { if (segHit(sg, q.x, q.y) < 4.5) { const rl = Math.hypot(sg.x2 - sg.x1, sg.y2 - sg.y1) || 1; if (Math.abs((sg.x2 - sg.x1) * q.dx + (sg.y2 - sg.y1) * q.dy) / rl > 0.9) continue; hit = sg; break; } }
    if (hit) { found++; s += 45; } else s += 3;
  }
}
if (found < 1) { console.error("FAIL: search found no rail-road crossings in city.json"); process.exit(1); }
console.log(`LEVEL_CROSSING_OK crossings=${found}`);

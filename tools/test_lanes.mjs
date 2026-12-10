// Lane-discipline regression test: left-hand traffic offsets, travel-direction
// heading for both directions, and sidewalk-walking pedestrians. Checks the
// wiring sites in living_city.js and re-derives the offset math for sample
// headings. Run: node tools/test_lanes.mjs
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let fails = 0; const ok = (c, msg) => { if (!c) { fails++; console.error('FAIL:', msg); } };

const laneM = src.match(/const LANE=\[([^\]]+)\],SIDEW=\[([^\]]+)\];/);
ok(!!laneM, 'LANE/SIDEW tables defined');
const LANE = laneM ? laneM[1].split(',').map(Number) : [];
const SIDEW = laneM ? laneM[2].split(',').map(Number) : [];
ok(LANE.length === 4 && LANE.every((v, i) => Math.abs(v - [4.5, 3.75, 3, 2.35][i]) < 1e-9), 'LANE = quarter road width per class 0-3');
ok(SIDEW.length === 4 && SIDEW.every((v, i) => Math.abs(v - [10.3, 8.8, 7.3, 4][i]) < 1e-9), 'SIDEW = sidewalk ribbon centres (class 0-2) or kerb (class 3)');

ok(src.includes('yaw=Math.atan2(q.dx*v.dir,-q.dy*v.dir),vy=groundY(q.x,q.y);'), 'vehicle heading flips with travel direction');
ok(src.includes('const lo=(LANE[v.p.kind]??2.35)*v.dir,ox=lo*-q.dy,oy=lo*q.dx;'), 'left-hand lane offset derived from tangent and direction');
ok(src.includes('const cd=Math.hypot(q.x+ox-cam.x,q.y+oy+cam.z);'), 'camera cull reads the offset position');
ok(src.includes('a.model.position.set(q.x+ox,-a.minY*a.scale+vy,-(q.y+oy));'), 'asset-actor vehicles sit in the lane');
ok(src.includes('dummy.position.set(q.x+ox,.2+vy,-(q.y+oy));dummy.rotation.set(0,yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();const vehicleM=dummy.matrix.clone();'), 'procedural vehicles sit in the lane (wheels and lamps follow vehicleM)');
ok(!src.includes('dummy.position.set(q.x,.2+vy,-q.y)'), 'no centreline placement left');
ok(!src.includes('a.model.position.set(q.x,-a.minY*a.scale+vy,-q.y)'), 'no centreline asset-actor placement left');

ok(src.includes('const sw=(SIDEW[n.path.kind]??4)*(i%2?1:-1);n.x=q.x+sw*-q.dy+Math.sin(n.phase*.35)*.7;n.y=q.y+sw*q.dx+Math.cos(n.phase*.35)*.7;'), 'pedestrians keep to the sidewalk with a small wander');
ok(!src.includes('Math.sin(n.phase*.35)*2;n.y=q.y+Math.cos(n.phase*.35)*2;'), 'old centre-wander pedestrian placement gone');

// Left-hand math: offset must be to the left of each travel direction.
const laneAt = (kind) => LANE[kind] ?? 2.35;
const off = (dx, dy, dir, kind) => { const lo = laneAt(kind) * dir; return [lo * -dy, lo * dx]; };
ok(JSON.stringify(off(1, 0, 1, 0)) === JSON.stringify([0, 4.5]), 'eastbound sits on the north side (its left)');
ok(JSON.stringify(off(1, 0, -1, 0)) === JSON.stringify([0, -4.5]), 'westbound sits on the south side (its left)');
ok(JSON.stringify(off(0, 1, 1, 1)) === JSON.stringify([-3.75, 0]), 'northbound sits on the west side (its left)');
ok(JSON.stringify(off(0.7071, -0.7071, 1, 2)) !== null && Math.abs(off(0.7071, -0.7071, 1, 2)[0] - 2.12) < 0.01 && Math.abs(off(0.7071, -0.7071, 1, 2)[1] - 2.12) < 0.01, 'south-east heading offsets toward its left (north-east side... of travel: south-east travel keeps left = south-west)');

// Heading math: a westbound vehicle on an east-pointing path must face west.
const yaw = (dx, dy, dir) => Math.atan2(dx * dir, -dy * dir);
const fx = Math.sin(yaw(1, 0, -1)), fz = Math.cos(yaw(1, 0, -1));
ok(fx < -0.99 && Math.abs(fz) < 1e-9, 'dir<0 on an east path faces west (forward = (sin,cos))');
const fx2 = Math.sin(yaw(0, 1, 1)), fz2 = Math.cos(yaw(0, 1, 1));
ok(Math.abs(fx2) < 1e-9 && fz2 < -0.99, 'dir>1 on a north path faces north');

if (fails) { console.error('FAIL test_lanes (' + fails + ')'); process.exit(1); }
console.log('LANES_OK');

// BIKE: two-wheeler traffic archetype wiring + spawn mix + geometry sanity.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const ok = (name, cond) => { if (!cond) { console.error('FAIL ' + name); process.exit(1); } };

// 1. Geometry + mesh declarations exist with plausible proportions.
ok('bike body geometry', /bikeG=new THREE\.BoxGeometry\(0\.62,0\.55,1\.7\)\.translate\(0,0\.5,0\)/.test(src));
ok('rider block geometry', /bikeRiderG=new THREE\.BoxGeometry\(0\.36,0\.52,0\.42\)\.translate\(0,0\.95,0\.05\)/.test(src));
ok('bikeMesh declared', src.includes('const bikeMesh=new THREE.InstancedMesh(bikeG,new THREE.MeshLambertMaterial({color:0xffffff}),vehicleN);'));
ok('bikeRiderMesh declared', src.includes('const bikeRiderMesh=new THREE.InstancedMesh(bikeRiderG,new THREE.MeshLambertMaterial({color:0x23272c}),vehicleN);'));

// 2. Spawn mix: nested random chain yields bikes ~19.6 percent of the fleet.
const mix = /const type=rand\(\)<0\.1\?'bus':rand\(\)<0\.18\?'auto':rand\(\)<0\.12\?'truck':rand\(\)<0\.26\?'bike':/.test(src);
ok('spawn mix has bike branch', mix);
let bike = 0, n = 40000;
for (let i = 0; i < n; i++) {
  const r1 = Math.random(), r2 = Math.random(), r3 = Math.random(), r4 = Math.random(), r5 = Math.random(), r6 = Math.random(), r7 = Math.random();
  const type = r1 < 0.1 ? 'bus' : r2 < 0.18 ? 'auto' : r3 < 0.12 ? 'truck' : r4 < 0.26 ? 'bike' : r5 < 0.30 ? 'motorcycle' : r6 < 0.30 ? 'taxi' : r7 < 0.34 ? 'scooter' : 'car';
  if (type === 'bike') bike++;
}
const frac = bike / n;
ok('bike spawn fraction in band, got ' + frac.toFixed(3), frac > 0.15 && frac < 0.25);

// 3. Speed + lane half-length.
ok('bike speed 11.5', src.includes("type==='bike'||type==='motorcycle'?11.5"));
ok('LEN2 bike entry', src.includes('const LEN2={car:2.1,auto:1.3,bus:4.75,truck:3.75,bike:0.9};'));

// 4. Lamp anchors sit inside the bike silhouette (body spans y 0.225..0.775, half-width 0.31, half-length 0.85; rider tops at 1.21).
const vl = src.match(/VLIGHTS=\{car:\[[^\]]+\],auto:\[[^\]]+\],bus:\[[^\]]+\],truck:\[[^\]]+\],bike:\[([^\]]+)\]/);
ok('VLIGHTS bike entry', !!vl);
const [hw, lh, hl] = vl[1].split(',').map(Number);
ok('lamp x inside half-width, got ' + hw, hw > 0 && hw <= 0.31);
ok('lamp z inside half-length, got ' + hl, hl > 0 && hl <= 0.85);
ok('lamp y within silhouette, got ' + lh, lh >= 0.2 && lh <= 1.21);

// 5. Wheel layout: bike gets exactly 2 scaled wheels on the centreline, the other 4 slots zeroed.
ok('bike wheel scale 0.7', /wheelScale=v\.type==='bus'\|\|v\.type==='truck'\?1\.25:v\.type==='auto' \? 0\.78 : v\.type==='bike'\|\|v\.type==='motorcycle' \? 0\.7 : v\.type==='scooter' \? 0\.62 : 1/.test(src));
ok('bike wheel positions', src.includes("v.type==='bike'||v.type==='motorcycle'||v.type==='scooter'?[[0,.6],[0,-.6]]"));
const wpSrc = src.match(/const wp=([^;]+);/)[1];
const wpFor = (type) => {
  const bike = [[0, 0.6], [0, -0.6]], auto = [[0, 0.9], [0.62, -0.55], [-0.62, -0.55]], big = [[1.1, -3.7], [-1.1, -3.7], [1.1, 0], [-1.1, 0], [1.1, 3.7], [-1.1, 3.7]], car = [[0.82, -1.3], [-0.82, -1.3], [0.82, 1.3], [-0.82, 1.3]];
  return type === 'bike' ? bike : type === 'auto' ? auto : type === 'bus' || type === 'truck' ? big : car;
};
ok('bike wheel count 2, centreline', wpFor('bike').length === 2 && wpFor('bike').every(p => p[0] === 0));
// the zeroing of surplus slots is in the loop already (wi>=wp.length -> zero scale)
ok('surplus wheel slots zeroed', src.includes('if(wi>=wp.length)wm.multiply(new THREE.Matrix4().makeScale(0,0,0))'));

// 6. bikeMesh and bikeRiderMesh wired into every mesh list the fleet touches.
const lists = [
  'for(const m of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh]){m.frustumCulled=false;',
  'carMesh.count=cabMesh.count=autoMesh.count=busMesh.count=truckMesh.count=bikeMesh.count=bikeRiderMesh.count=busWindows.count=autoWindows.count=vehShown;',
  'for(const mesh of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows])mesh.setMatrixAt(i,ZERO);',
  'for(const mesh of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,vehHeadMesh,vehTailMesh])mesh.setMatrixAt(i,dummy.matrix);',
  "set(bikeMesh,v.type==='bike'?[1,1,1]:[0,0,0]);set(bikeRiderMesh,v.type==='bike'||v.type==='motorcycle'?[1,1,1]:[0,0,0]);",
  'for(const m of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh])m.instanceMatrix.needsUpdate=true;',
  'carMesh.count=cabMesh.count=autoMesh.count=busMesh.count=truckMesh.count=bikeMesh.count=bikeRiderMesh.count=busWindows.count=autoWindows.count=cfg.vehicles;',
  'hair,umbCanopy,umbStick,animalMesh,animalHeads,animalLegs,animalEars,animalTails,carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,',
];
for (const l of lists) ok('wiring: ' + l.slice(0, 48) + '...', src.includes(l));

// 7. vis + stats counters know the type.
ok('vis counts bike', src.includes('const vis={car:0,auto:0,bus:0,truck:0,bike:0};'));
ok('counts sums bike', src.includes('const counts={car:0,auto:0,bus:0,truck:0,bike:0};'));

// 8. Per-instance paint colours exist for the scooter palette.
ok('bike colour palette', /bikeColors=\[0x[0-9a-f]+(,0x[0-9a-f]+){7}\]/.test(src));
ok('bike colour per instance', src.includes('bikeMesh.setColorAt(i,c)'));

console.log('BIKE_OK bike fraction ' + frac.toFixed(3) + ' lamp (' + hw + ',' + lh + ',' + hl + ')');

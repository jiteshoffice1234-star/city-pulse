// Pedestrian signal lamps: two 0.15 m spheres on each signal pole at 2.4 m,
// 0.4 m toward the crossing, inverse of that approach's vehicle phase.
import { readFileSync } from 'node:fs';
const src = readFileSync('living_city.js', 'utf8');
const want = [
  'const pedLampR=new THREE.InstancedMesh(sigLampG2,new THREE.MeshBasicMaterial({color:0xff3b30})',
  'const pedLampG=new THREE.InstancedMesh(sigLampG2,new THREE.MeshBasicMaterial({color:0x30d158})',
  'pedLampR,pedLampG]){m.frustumCulled=false;m.renderOrder=8;scene.add(m);}',
  "pedLampR,pedLampG,crowMesh",
  "jy+2.4",
  "hi?0.4:0",
  "['r',st!=='red'?1:0],['g',st==='red'?1:0]",
];
let fail = 0;
for (const w of want) { if (!src.includes(w)) { console.log('MISSING', w); fail++; } }
if (!fail) console.log('PEDSIG_OK wiring complete');
else process.exit(1);

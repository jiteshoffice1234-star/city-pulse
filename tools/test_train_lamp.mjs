// Train headlamp check. Asserts the shipped wiring in living_city.js and that
// the lamp anchors sit on the lead coach's front face (front is +z, the
// direction of travel).
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const trainLampMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.16,7,5),new THREE.MeshBasicMaterial({color:0xffefc0,transparent:true,opacity:0,depthWrite:false}),Math.max(2,coachCount/12*2)); // headlamp pair on each rake's lead coach",
  "trainLampMesh.count=activeTrainCount*2;trainLampMesh.material.opacity=1-dayF;",
  "if(ci===0){trainGlow.setMatrixAt(tr.base+ci,dummy.matrix);trainLampMesh.setMatrixAt(ti*2,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(-0.85,-1.4,9.78)));trainLampMesh.setMatrixAt(ti*2+1,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(0.85,-1.4,9.78)));}",
  "trainStrips,trainLampMesh], passengerMeshes=",
  "trainStrips,trainLampMesh]){m.frustumCulled=false;",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// Anchor sanity: coach body spans z -9.75..9.75, so 9.78 sits just proud of the
// front face; x +-0.85 is inside the 3.0 m body width; y -1.4 is within the wall band.
const [lx, ly, lz] = [-0.85, -1.4, 9.78];
if (Math.abs(lz) <= 9.75) { console.error("FAIL: lamp inside the coach body"); process.exit(1); }
if (Math.abs(lx) >= 1.5) { console.error("FAIL: lamp outside body width"); process.exit(1); }
if (ly < -1.725 || ly > 1.71) { console.error("FAIL: lamp outside wall band"); process.exit(1); }
// ci===0 leads: coach s = tr.s - ci*20.4*tr.dir, so coach 0 is furthest along the travel direction for both dir values.
console.log("TRAIN_LAMP_OK");

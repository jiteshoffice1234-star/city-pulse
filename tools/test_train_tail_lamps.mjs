// Wiring test: a red tail lamp pair glows on the last coach of every rake (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const trainTailMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.14,7,5)'), 'red tail lamp instanced mesh declared');
need(s.includes('trainTailMesh.frustumCulled=false;trainTailMesh.renderOrder=8;trainTailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(trainTailMesh);'), 'tail mesh wired with its own setup line after the rake meshes');
need(s.includes('if(ci===11){trainTailMesh.setMatrixAt(ti*2,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(-0.85,-1.4,-9.78)));trainTailMesh.setMatrixAt(ti*2+1,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(0.85,-1.4,-9.78)));}'), 'tail lamp pair placed on the last coach rear face');
need(s.includes('trainTailMesh.count=activeTrainCount*2;trainTailMesh.material.opacity=1;'), 'tail lamps always lit on active rakes');
need(s.includes('trainLampMesh.instanceMatrix.needsUpdate=true;trainTailMesh.instanceMatrix.needsUpdate=true;'), 'tail matrices refresh with the train render pass');
need(s.includes('trainTailMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.14,7,5),new THREE.MeshBasicMaterial({color:0xff2a1e'), 'red colour 0xff2a1e');
need(s.includes("makeTranslation(0.85,-1.4,9.78)));}"), 'front headlamps untouched');
if (ok) console.log('TRAIN_TAIL_LAMPS_OK');
else { console.error('TRAIN_TAIL_LAMPS_FAIL'); process.exit(1); }

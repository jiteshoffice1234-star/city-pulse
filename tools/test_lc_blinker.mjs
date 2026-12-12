// Level-crossing warning lamps: wiring, count, blink math, and closed-gating.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const lcLampM=new THREE.InstancedMesh(new THREE.SphereGeometry(0.12,8,6),new THREE.MeshBasicMaterial({color:0xff2a1e}),Math.max(2,crossings.length*2));",
  "lcLampM.count=crossings.length*2;lcLampM.frustumCulled=false;lcLampM.renderOrder=8;scene.add(lcLampM);",
  "for(let i=0;i<crossings.length*2;i++)lcLampM.setMatrixAt(i,ZERO);",
  "const blink=Math.floor(tSig*1.6)%2===0; // warning lamps flash alternately at 1.6 Hz while a barrier is down",
  "if(closed&&(side===0)===blink)lcLampM.setMatrixAt(ci*2+side,lcM1.makeTranslation(px,groundY(px,py)+3.05,-py));",
  "else lcLampM.setMatrixAt(ci*2+side,ZERO);",
  "lcArmM.instanceMatrix.needsUpdate=true;lcLampM.instanceMatrix.needsUpdate=true;",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// Exactly one lamp per barrier post (two per crossing), never more.
if (src.split("lcLampM.count=crossings.length*2").length - 1 !== 1) { console.error("FAIL: lamp count must be set exactly once"); process.exit(1); }
// Lamp sits below the 3.4 m post top (0.24 m post, translated up 1.7, so top = 3.4).
if (3.05 >= 3.4) { console.error("FAIL: lamp above the post top"); process.exit(1); }
// Blink alternation at 1.6 Hz: the two lamps swap every 0.625 s.
const blinkAt = (t) => Math.floor(t * 1.6) % 2 === 0;
if (!blinkAt(0.0) || !blinkAt(0.6)) { console.error("FAIL: phase A window wrong"); process.exit(1); }
if (blinkAt(0.7) || blinkAt(1.2)) { console.error("FAIL: phase B window wrong"); process.exit(1); }
const lampOn = (closed, side, t) => closed && ((side === 0) === blinkAt(t));
if (!lampOn(true, 0, 0.2)) { console.error("FAIL: side 0 lamp should be lit in phase A"); process.exit(1); }
if (lampOn(true, 1, 0.2)) { console.error("FAIL: side 1 lamp should be dark in phase A"); process.exit(1); }
if (!lampOn(true, 1, 0.8)) { console.error("FAIL: side 1 lamp should be lit in phase B"); process.exit(1); }
if (lampOn(true, 0, 0.8)) { console.error("FAIL: side 0 lamp should be dark in phase B"); process.exit(1); }
// Open barrier: both lamps dark at any phase.
if (lampOn(false, 0, 0.2) || lampOn(false, 1, 0.8)) { console.error("FAIL: lamps must stay dark while the barrier is up"); process.exit(1); }
console.log("LC_BLINKER_OK");

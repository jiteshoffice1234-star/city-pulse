// Wiring test: railway colour-light signals guarding each station approach (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const railSignals=(function(){'), 'railSignals built from the station stops');
need(s.includes('for(const st of stops)for(const d of [1,-1]){'), 'one signal per travel direction per station stop');
need(s.includes('const px=q.x+d*(-q.dy)*3.2,py=q.y+d*(q.dx)*3.2;'), 'mast offset 3.2 m to the driver\'s left of the track');
need(s.includes('const lx=px-q.dx*d*0.2,ly=py-q.dy*d*0.2;'), 'lamp pair nudged toward the approaching driver');
need(s.includes('new THREE.CylinderGeometry(0.09,0.13,4.6,6).translate(0,2.3,0)'), 'signal mast instanced mesh (4.6 m post)');
need(s.includes('new THREE.BoxGeometry(0.52,1.15,0.3)'), 'signal head instanced mesh');
need(s.includes('new THREE.MeshBasicMaterial({color:0xff2a1e}),railSignals.length)'), 'red lamp instanced mesh');
need(s.includes('new THREE.MeshBasicMaterial({color:0x2ee06a}),railSignals.length)'), 'green lamp instanced mesh');
need(s.includes('scene.add(rsMastM,rsHeadM,rsLampR,rsLampG);'), 'signal meshes added to the scene');
need(s.includes('Math.atan2(q.dx*sg.dir,-q.dy*sg.dir)'), 'head yaw faces the travel direction');
need(s.includes('rsLampR.setMatrixAt(i,ZERO);rsLampG.setMatrixAt(i,ZERO);'), 'lamps start hidden until the first refresh');
need(s.includes('if(railSignals.length){'), 'per-frame signal refresh gated on signals existing');
need(s.includes('const ahead=sg.dir>0?(sg.s-tr.s+L)%L:(tr.s-sg.s+L)%L;'), 'distance-to-signal follows the travel direction');
need(s.includes('if(ahead<240||ahead>L-90){red=true;break;}'), 'red while a train approaches within 240 m or sits in the block up to the station');
need(s.includes('rsLampR.setMatrixAt(i,rsM1.makeTranslation(sg.lx,sg.gy+5.4,-sg.ly));rsLampG.setMatrixAt(i,ZERO);'), 'red aspect lights the top lamp and hides the green');
need(s.includes('rsLampR.setMatrixAt(i,ZERO);rsLampG.setMatrixAt(i,rsM1.makeTranslation(sg.lx,sg.gy+4.8,-sg.ly));'), 'green aspect lights the lower lamp and hides the red');
need(s.includes('rsLampR.instanceMatrix.needsUpdate=true;rsLampG.instanceMatrix.needsUpdate=true;'), 'lamp matrices refreshed after each pass');
need(s.includes('rsMastM,rsHeadM,rsLampR,rsLampG,shelterGroup'), 'signal meshes join the layer visibility toggles');
need(s.includes('railSignals:railSignals.length'), 'signal count exposed in stats');
if (ok) console.log('RAIL_SIGNALS_OK');
else { console.error('RAIL_SIGNALS_FAIL'); process.exit(1); }

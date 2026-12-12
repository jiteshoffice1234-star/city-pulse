// Wiring test: a warm lantern glows above each market stall after dark (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const furnStallGlow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6)'), 'stall lantern instanced mesh declared');
need(s.includes('function fillStallLanterns() {'), 'lantern fill function exists');
need(s.includes('furnStallGlow.count = Math.min(furnMeshes.stalls ? furnMeshes.stalls.count : 0'), 'lantern count follows stall quality');
need(s.includes('furnPoolMesh.instanceMatrix.needsUpdate = furnStallGlow.instanceMatrix.needsUpdate = true;'), 'lantern matrices refresh with the lamp glow chain');
need(s.includes('if (furnMeshes.stalls) {\n        furnStallGlow.visible = layerVisible;\n        scene.add(furnStallGlow);\n        fillStallLanterns();\n      }'), 'lanterns added to the scene when the stall GLB loads');
need(s.includes('furnPoolMesh.material.opacity = glow * 0.12; furnStallGlow.material.opacity = glow * 0.85; }'), 'lantern opacity rides the night factor with the lamp glow');
need(s.includes('n.yaw=Math.atan2(st.x-n.x,-(st.y-n.y));'), 'stall keepers untouched');
need(s.includes('furnPoolMesh.material.opacity = glow * 0.12; furnStallGlow.material.opacity'), 'lamp pools unchanged');
if (ok) console.log('STALL_LANTERNS_OK');
else { console.error('STALL_LANTERNS_FAIL'); process.exit(1); }

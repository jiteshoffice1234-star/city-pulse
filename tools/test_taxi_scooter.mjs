// Wiring test: taxi and scooter vehicle meshes declared and wired (living_city.js).
// Jitesh's traffic loop already calls set(taxiMesh,..)/set(scooterMesh,..); these meshes
// must exist so the per-frame loop cannot throw a ReferenceError.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const taxiMesh=new THREE.InstancedMesh('), 'taxi mesh declared');
need(s.includes('const scooterMesh=new THREE.InstancedMesh('), 'scooter mesh declared');
need(s.includes("set(taxiMesh,v.type==='taxi'?[1,1,1]:[0,0,0]);"), 'traffic loop places the taxi mesh');
need(s.includes("set(scooterMesh,v.type==='scooter'?[1,1,1]:[0,0,0]);"), 'traffic loop places the scooter mesh');
need(s.includes('bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh]'), 'taxi+scooter join the scene.add and needsUpdate mesh lists');
need(s.includes('bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows])'), 'cull path zeroes the taxi and scooter instances');
need(s.includes('bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,vehHeadMesh,vehTailMesh])'), 'assetActor path zeroes the taxi and scooter instances');
need(s.includes('bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh,sigPoleM'), 'taxi and scooter join the layer visibility toggles');
need(s.includes('taxiMesh.count=scooterMesh.count=cfg.vehicles;'), 'quality counts cover the taxi and scooter meshes');
if (ok) console.log('TAXI_SCOOTER_OK');
else { console.error('TAXI_SCOOTER_FAIL'); process.exit(1); }

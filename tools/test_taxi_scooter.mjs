// Wiring test: taxi and scooter vehicle meshes declared, wired and assigned in traffic (living_city.js).
// Jitesh's traffic loop calls set(taxiMesh,..)/set(scooterMesh,..); these meshes must exist so the
// per-frame loop cannot throw a ReferenceError, and the traffic mix must actually assign the types.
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
need(s.includes("rand()<0.26?'bike':rand()<0.30?'motorcycle':rand()<0.30?'taxi':rand()<0.34?'scooter':'car'"), 'traffic mix assigns bike, motorcycle, taxi and scooter shares');
need(s.includes("type==='bike'||type==='motorcycle'?11.5:type==='scooter'?10.5:10"), 'new archetypes get speeds (two-wheelers 10.5-11.5 m/s, taxi car speed)');
need(s.includes('motorcycle:[.25,.78,.8],taxi:[.6,.55,2.06],scooter:[.16,.62,.72]'), 'head/tail lamp anchors cover the new archetypes');
need(s.includes("set(bikeRiderMesh,v.type==='bike'||v.type==='motorcycle'?[1,1,1]:[0,0,0]);"), 'motorcycles carry a rider like bicycles');
need(s.includes("v.type==='bike'||v.type==='motorcycle' ? 0.7 : v.type==='scooter' ? 0.62 : 1"), 'wheel scale covers the new archetypes');
need(s.includes("v.type==='bike'||v.type==='motorcycle'||v.type==='scooter'?[[0,.6],[0,-.6]]"), 'two-wheel wheel layout covers the new archetypes');
if (ok) console.log('TAXI_SCOOTER_OK');
else { console.error('TAXI_SCOOTER_FAIL'); process.exit(1); }

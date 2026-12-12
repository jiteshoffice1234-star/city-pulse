// Vehicle night-lighting check. Asserts the shipped headlight/tail-lamp wiring
// in living_city.js and sanity-checks the light anchors against each
// archetype's body box.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const VLIGHTS={car:[.6,.6,2.06],auto:[.5,1.05,1.28],bus:[.9,1.05,5.18],truck:[.85,1.1,3.52],bike:[.25,.78,.8],motorcycle:[.25,.78,.8],taxi:[.6,.55,2.06],scooter:[.16,.62,.72]};",
  "const vehHeadMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.1,7,5),new THREE.MeshBasicMaterial({color:0xfff3c4,transparent:true,opacity:0,depthWrite:false}),vehicleN*2);",
  "const vehTailMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.085,7,5),new THREE.MeshBasicMaterial({color:0xff4d38,transparent:true,opacity:0,depthWrite:false}),vehicleN*2);",
  "vehHeadMesh.count=vehTailMesh.count=vehShown*2;vehHeadMesh.material.opacity=vehTailMesh.material.opacity=1-dayF;",
  "const lp=VLIGHTS[v.type]||VLIGHTS.car;",
  "for(let li=0;li<2;li++){vehHeadMesh.setMatrixAt(i*2+li,vehicleM.clone().multiply(new THREE.Matrix4().makeTranslation(li?lp[0]:-lp[0],lp[1],lp[2])));vehTailMesh.setMatrixAt(i*2+li,vehicleM.clone().multiply(new THREE.Matrix4().makeTranslation(li?lp[0]:-lp[0],lp[1],-lp[2])));}",
  "vehHeadMesh.setMatrixAt(i*2+li,ZERO);vehTailMesh.setMatrixAt(i*2+li,ZERO);",
  "for(const m of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh]){m.frustumCulled=false;m.renderOrder=7;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);}",
  "for(const m of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh])m.instanceMatrix.needsUpdate=true;",
  "roadWheels,vehHeadMesh,vehTailMesh,sigPoleM,",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// Light anchors sit inside each archetype's body box (halfWidth, topY, halfLength).
const bodies = { car: [0.95, 1.125, 2.125], auto: [0.775, 1.55, 1.325], bus: [1.275, 3.1, 5.25], truck: [1.25, 2.2, 3.6] };
for (const [t, [hw, topY, hl]] of Object.entries(bodies)) {
  const [x, y, z] = src.match(/VLIGHTS=\{[^}]*?(\{[^}]*\})/) ? null : [null];
  const m = src.match(new RegExp("VLIGHTS=\\{[^}]*" + t + ":\\[([^\\]]+)\\]"));
  if (!m) { console.error("MISSING VLIGHTS " + t); process.exit(1); }
  const [lx, ly, lz] = m[1].split(",").map(Number);
  if (Math.abs(lx) >= hw) { console.error("FAIL: " + t + " lamp x " + lx + " outside body width " + hw); process.exit(1); }
  if (ly >= topY || ly <= 0) { console.error("FAIL: " + t + " lamp y " + ly + " outside body height " + topY); process.exit(1); }
  if (lz >= hl) { console.error("FAIL: " + t + " lamp z " + lz + " outside body length " + hl); process.exit(1); }
}
// Front is +z (direction of travel): heads at +z, tails at -z (asserted by the set line above).
console.log("VEHICLE_LIGHTS_OK");

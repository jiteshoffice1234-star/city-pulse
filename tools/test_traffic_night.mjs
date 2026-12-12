// Vehicle night-thinning check. Asserts the shipped formulas in
// living_city.js (traffic curve, shown count, count wiring) and simulates
// the curve across a full day.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const trafF=(dayTime<4.5||dayTime>=22.5)?0.25:(dayTime<7?0.25+(dayTime-4.5)/2.5*0.75:(dayTime<21.5?1:1-(dayTime-21.5)*0.75));",
  "const vehShown=Math.max(2,Math.round((qualityVehicles||vehicleN)*trafF));",
  "carMesh.count=cabMesh.count=autoMesh.count=busMesh.count=truckMesh.count=bikeMesh.count=bikeRiderMesh.count=busWindows.count=autoWindows.count=vehShown;roadWheels.count=vehShown*6;",
  "qualityVehicles=cfg.vehicles;",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
const trafF = t => (t<4.5||t>=22.5) ? 0.25 : (t<7 ? 0.25+(t-4.5)/2.5*0.75 : (t<21.5 ? 1 : 1-(t-21.5)*0.75));
// Day and evening: full fleet.
for (const t of [8, 12, 15, 19, 21.4]) if (Math.abs(trafF(t)-1) > 1e-9) { console.error("FAIL: trafF " + t + " = " + trafF(t)); process.exit(1); }
// Deep night: a quarter of the fleet.
for (const t of [0, 2, 4.4, 23.5, 23.9]) if (Math.abs(trafF(t)-0.25) > 1e-9) { console.error("FAIL: trafF " + t + " = " + trafF(t)); process.exit(1); }
// Continuity at the four knots.
for (const t of [4.5, 7, 21.5, 22.5]) { const a = trafF(t-1e-6), b = trafF(t+1e-6); if (Math.abs(a-b) > 1e-3) { console.error("FAIL: discontinuity at " + t + ": " + a + " vs " + b); process.exit(1); } }
// Shown counts: desktop 180 and touch 70 fleets.
const shown = (base, t) => Math.max(2, Math.round(base*trafF(t)));
if (shown(180, 12) !== 180) { console.error("FAIL: desktop day shown " + shown(180, 12)); process.exit(1); }
if (shown(180, 1) !== 45) { console.error("FAIL: desktop night shown " + shown(180, 1)); process.exit(1); }
if (shown(70, 1) !== 18) { console.error("FAIL: touch night shown " + shown(70, 1)); process.exit(1); }
console.log("TRAFFIC_NIGHT_OK");

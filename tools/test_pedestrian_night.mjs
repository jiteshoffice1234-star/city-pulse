// Pedestrian night-thinning check. Asserts the shipped formulas in
// living_city.js (pedestrian activity curve, station guard, shown count) and
// simulates the curve across a full day.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const pedF=(dayTime<4.5||dayTime>=22.5)?0.15:(dayTime<7?0.15+(dayTime-4.5)/2.5*0.85:(dayTime<21.5?1:1-(dayTime-21.5)*0.85));",
  "const stationGuard=Math.ceil(npcCount*0.2);",
  "const shown=Math.max(6,stationGuard,Math.round(qualityPeople*shelterMul*pedF));",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
const pedF = t => (t<4.5||t>=22.5) ? 0.15 : (t<7 ? 0.15+(t-4.5)/2.5*0.85 : (t<21.5 ? 1 : 1-(t-21.5)*0.85));
// Day and evening: full crowds.
for (const t of [8, 12, 15, 19, 21.4]) if (Math.abs(pedF(t)-1) > 1e-9) { console.error("FAIL: pedF " + t + " = " + pedF(t)); process.exit(1); }
// Deep night: 0.15.
for (const t of [0, 2, 4.4, 23, 23.9]) if (Math.abs(pedF(t)-0.15) > 1e-9) { console.error("FAIL: pedF " + t + " = " + pedF(t)); process.exit(1); }
// Continuity at the four knots.
for (const t of [4.5, 7, 21.5, 22.5]) { const a = pedF(t-1e-6), b = pedF(t+1e-6); if (Math.abs(a-b) > 1e-3) { console.error("FAIL: discontinuity at " + t + ": " + a + " vs " + b); process.exit(1); } }
// Shown count: night floor protects the station block, day is full.
const npcCount = 420, qualityPeople = 420, shelterMul = 1, guard = Math.ceil(npcCount*0.2);
const shown = t => Math.max(6, guard, Math.round(qualityPeople*shelterMul*pedF(t)));
if (shown(12) !== 420) { console.error("FAIL: day shown " + shown(12)); process.exit(1); }
if (shown(1) !== guard) { console.error("FAIL: night shown " + shown(1) + " want " + guard); process.exit(1); }
// Riders come from the station-index block (indices < npcCount*0.2), so the
// guard must always cover them.
const platformPeopleMax = 36;
if (guard < platformPeopleMax) { console.error("FAIL: guard " + guard + " < platform people " + platformPeopleMax); process.exit(1); }
// Touch profile: npcCount 180, high quality 180 -> night thins to 36.
const tGuard = Math.ceil(180*0.2), tShown = Math.max(6, tGuard, Math.round(180*pedF(1)));
if (tShown !== 36) { console.error("FAIL: touch night shown " + tShown); process.exit(1); }
console.log("PEDESTRIAN_NIGHT_OK");

// Road traffic at level crossings: asserts the shipped wiring (per-path lcs
// precompute + vehicle hold block) and the hold math itself.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "for(const cr of out){",
  "if(best&&best.d2<81)(p.lcs=p.lcs||[]).push({cr,s:best.s});}",
  "for(const p of paths) if(p.lcs) p.lcs.sort((a,b)=>a.s-b.s);",
  "let lcF=1; // level crossings: hold for a dropped barrier; clear through if already at the tracks",
  "if(best&&best.lc.cr.ang<0.7){const d=best.dist;if(d<4.5)lcF=1;else if(d<13)lcF=0;else lcF=Math.min(1,(d-13)/13);}",
  "v.speed*dt*sigF*lcF",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// The movement multiplier replaced the signal-only factor in BOTH movement sites
// and left exactly two of them.
// Dec 12 rain slow-down scales the base speed (rainDrive) at the same two sites
const moves = (src.match(/v\.speed(\*rainDrive)?\*dt\*sigF\*lcF(\*rainDrive)?/g) || []).length;
if (moves !== 2) { console.error("FAIL: expected 2 movement sites multiplied by lcF, found " + moves); process.exit(1); }
// Hold math mirror: barrier closed (ang 0.07) vs open (ang 1.35).
const lcF = (dist, ang) => {
  if (ang >= 0.7) return 1;
  if (dist < 4.5) return 1;
  if (dist < 13) return 0;
  return Math.min(1, (dist - 13) / 13);
};
const close = (a, b) => Math.abs(a - b) < 1e-9;
if (lcF(30, 1.35) !== 1) { console.error("FAIL: open barrier must not hold"); process.exit(1); }
if (lcF(30, 0.07) !== 1) { console.error("FAIL: closed but beyond 26 m window must not hold"); process.exit(1); }
if (!close(lcF(20, 0.07), 7 / 13)) { console.error("FAIL: 20 m out should ease to 7/13"); process.exit(1); }
if (lcF(10, 0.07) !== 0) { console.error("FAIL: 10 m out should hold hard"); process.exit(1); }
if (lcF(5, 0.07) !== 0) { console.error("FAIL: 5 m out should hold"); process.exit(1); }
if (lcF(3, 0.07) !== 1) { console.error("FAIL: already at the tracks should clear through"); process.exit(1); }
// Modulo distance works in both travel directions: crossing at s=100 on a 1000 m
// loop, vehicle at s=940 heading up is 160 m away; heading down it is 840 m away.
const dist = (vS, dir, lcS, L) => dir > 0 ? (lcS - vS + L) % L : (vS - lcS + L) % L;
if (dist(940, 1, 100, 1000) !== 160) { console.error("FAIL: forward distance wrong"); process.exit(1); }
if (dist(940, -1, 100, 1000) !== 840) { console.error("FAIL: reverse distance wrong"); process.exit(1); }
// Vehicles read the barrier angle from the previous frame's crossing update:
// ang eases toward the target at dt*1.6, so from 1.35 it passes 0.7 within one
// second of the drop command (open-to-closed is fast; the reverse is gradual).
let ang = 1.35, dt = 1 / 60;
for (let f = 0; f < 60 && ang >= 0.7; f++) ang += ((0.07 - ang)) * Math.min(1, dt * 1.6);
if (ang >= 0.7) { console.error("FAIL: barrier state does not register as closed within 1 s of the drop"); process.exit(1); }
console.log("LC_TRAFFIC_OK");

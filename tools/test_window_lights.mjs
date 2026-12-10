// Night window-lights check. Asserts the shipped wiring in main.js and
// verifies the facade normal formula points outward for both windings.
import { readFileSync } from 'fs';
const src = readFileSync('main.js', 'utf8');
const need = [
  "makeWindowLights(); // Phase 3: scattered lit windows after dark",
  "const sgn = a2 >= 0 ? 1 : -1; // fixes the outward normal for either winding",
  "const nx = dy / L * sgn, ny = -dx / L * sgn;",
  "cand.push([px + nx * 0.07, wy, -(py + ny * 0.07), Math.atan2(nx, -ny), r() < 0.78 ? 0xffd28a : 0xbfd4ff]);",
  "winMesh.count = Math.min(winMesh.userData.total, Q.wins);",
  "if (h < 2.6 || ty === 4) continue;",
  "low: { pr: Math.min(devicePixelRatio, 1.25), cull: 3600, cars: 250, lights: 3500, wins: 700,",
  "med: { pr: Math.min(devicePixelRatio, 1.5), cull: 7500, cars: 650, lights: 9000, wins: 1800,",
  "high: { pr: Math.min(devicePixelRatio, 2), cull: 1e9, cars: 1100, lights: 16000, wins: 3400,",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
// Outward-normal check on a unit square, replicated from the shipped formula.
const outward = (f) => {
  let a2 = 0;
  const n = f.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
  const sgn = a2 >= 0 ? 1 : -1;
  const i = 0, j = 1;
  const xi = f[0], yi = f[1], dx = f[2] - xi, dy = f[3] - yi;
  const L = Math.hypot(dx, dy) || 1;
  return [dy / L * sgn, -dx / L * sgn];
};
const ccw = [0, 0, 1, 0, 1, 1, 0, 1];
const cw = [0, 0, 0, 1, 1, 1, 1, 0];
const [nx1, ny1] = outward(ccw);
const [nx2, ny2] = outward(cw);
// CCW square: edge (0,0)->(1,0) is the bottom; outward is (0,-1).
if (Math.abs(nx1 - 0) > 1e-9 || Math.abs(ny1 + 1) > 1e-9) { console.error("FAIL: CCW normal " + nx1 + "," + ny1); process.exit(1); }
// Same square wound CW: edge 0 is now the left side (0,0)->(0,1), outward (-1,0).
if (Math.abs(nx2 + 1) > 1e-9 || Math.abs(ny2 - 0) > 1e-9) { console.error("FAIL: CW normal " + nx2 + "," + ny2); process.exit(1); }
// Rotation face check: atan2(nx, -ny) for outward (0,-1) gives 0, so the quad keeps its +z normal and the three-space outward (nx,0,-ny) = (0,0,1). Match.
if (Math.abs(Math.atan2(nx1, -ny1)) > 1e-9) { console.error("FAIL: rotation"); process.exit(1); }
console.log("WINDOW_LIGHTS_OK");

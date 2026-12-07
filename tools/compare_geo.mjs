#!/usr/bin/env node
// Phase 1.3 geographic comparison tooling: find overlapping / duplicated
// building footprints in city.json and measure how far near-duplicates are
// offset from each other. The map's buildings were merged from OpenStreetMap
// and (via Overture) Google Open Buildings + Microsoft ML Buildings, so a
// near-identical pair is most likely the same real building ingested twice,
// and a heavily-overlapping but offset pair is cross-source misalignment.
//
// This tool does NOT decide which copy is right; it reports candidates.
//
// Usage: node tools/compare_geo.mjs [city.json] [--out report.json]
//   --out writes the full worst-offender list as JSON (gitignored by default).

import { readFileSync, writeFileSync } from 'node:fs';
import { setOrigin, toLatLon } from '../geo.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--')) || 'city.json';
const outIdx = args.indexOf('--out');
const outFile = outIdx >= 0 ? args[outIdx + 1] : null;

const data = JSON.parse(readFileSync(new URL(file, `file://${process.cwd()}/`), 'utf8'));
if (!Array.isArray(data.b) || !data.origin) {
  console.error('compare_geo: expected city.json with .b and .origin');
  process.exit(1);
}
setOrigin(data.origin[0], data.origin[1]); // geo.js is the one source of truth; the tool anchors on city.json's origin

const buildings = data.b
  .map(([h, known, flat], i) => {
    let area = 0, minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, cx = 0, cy = 0;
    const n = flat.length / 2;
    for (let k = 0; k < n; k++) {
      const x = flat[2 * k], y = flat[2 * k + 1];
      const x2 = flat[2 * ((k + 1) % n)], y2 = flat[2 * ((k + 1) % n) + 1];
      area += x * y2 - x2 * y;
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
      cx += x; cy += y;
    }
    return { i, h, known, flat, n, area: Math.abs(area) / 2, minx, miny, maxx, maxy, cx: cx / n, cy: cy / n };
  })
  .filter((b) => b.n >= 3 && b.area > 0);

// ---------- spatial grid to find candidate pairs ----------
const CELL = 64; // metres; buildings are far smaller than this
const grid = new Map();
const key = (cx, cy) => cx + ',' + cy;
for (const b of buildings) {
  for (let gx = Math.floor(b.minx / CELL); gx <= Math.floor(b.maxx / CELL); gx++)
    for (let gy = Math.floor(b.miny / CELL); gy <= Math.floor(b.maxy / CELL); gy++) {
      const k = key(gx, gy);
      let list = grid.get(k);
      if (!list) grid.set(k, (list = []));
      list.push(b);
    }
}

const seen = new Set();
const candidates = [];
for (const list of grid.values()) {
  for (let a = 0; a < list.length; a++)
    for (let c = a + 1; c < list.length; c++) {
      const A = list[a], B = list[c];
      const id = A.i < B.i ? A.i + ':' + B.i : B.i + ':' + A.i;
      if (seen.has(id)) continue;
      seen.add(id);
      if (A.minx > B.maxx || B.minx > A.maxx || A.miny > B.maxy || B.miny > A.maxy) continue;
      if (A.area <= B.area * 0.05 || B.area <= A.area * 0.05) continue; // a sliver touching a big roof
      candidates.push([A, B]);
    }
}

// ---------- overlap area by scanline rasterisation of the shared bbox ----------
const STEP = 2; // metres per test cell
function pip(flat, n, x, y) {
  let inside = false;
  for (let k = 0, j = n - 1; k < n; j = k++) {
    const xi = flat[2 * k], yi = flat[2 * k + 1], xj = flat[2 * j], yj = flat[2 * j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function overlapArea(A, B, step) {
  const x0 = Math.max(A.minx, B.minx), x1 = Math.min(A.maxx, B.maxx);
  const y0 = Math.max(A.miny, B.miny), y1 = Math.min(A.maxy, B.maxy);
  if (x1 <= x0 || y1 <= y0) return 0;
  let hits = 0;
  for (let y = y0 + step / 2; y < y1; y += step)
    for (let x = x0 + step / 2; x < x1; x += step)
      if (pip(A.flat, A.n, x, y) && pip(B.flat, B.n, x, y)) hits++;
  return hits * step * step;
}

const results = [];
for (const [A, B] of candidates) {
  let inter = overlapArea(A, B, STEP);
  if (inter <= 0) continue;
  let ratio = inter / Math.min(A.area, B.area);
  if (ratio < 0.2) continue;
  if (ratio > 0.8) {
    // rasterisation at 2 m can overestimate a near-identical pair by a few
    // percent; re-measure at 0.5 m before calling anything a duplicate
    const fine = overlapArea(A, B, 0.5);
    if (fine > 0) { inter = fine; ratio = fine / Math.min(A.area, B.area); }
  }
  const off = Math.hypot(A.cx - B.cx, A.cy - B.cy);
  results.push({ a: A.i, b: B.i, ratio: +ratio.toFixed(3), inter: Math.round(inter), offM: +off.toFixed(1), hA: A.h, hB: B.h });
}
results.sort((p, q) => q.ratio - p.ratio || q.offM - p.offM);

const dup = results.filter((r) => r.ratio >= 0.85);
const heavy = results.filter((r) => r.ratio >= 0.5 && r.ratio < 0.85);
const partial = results.filter((r) => r.ratio < 0.5);
const offsets = dup.concat(heavy).map((r) => r.offM).sort((x, y) => x - y);
const pct = (p) => (offsets.length ? offsets[Math.min(offsets.length - 1, Math.floor((p / 100) * offsets.length))] : 0);

console.log(`buildings indexed: ${buildings.length}`);
console.log(`candidate pairs with bbox overlap: ${candidates.length}`);
console.log(`pairs with >=20% overlap of the smaller footprint: ${results.length}`);
console.log(`  near-duplicates (>=85%): ${dup.length}`);
console.log(`  heavy overlap (50-85%): ${heavy.length}`);
console.log(`  partial overlap (20-50%): ${partial.length}`);
console.log(`duplicate/offset centroid distance p50=${pct(50)} m, p90=${pct(90)} m, max=${offsets.length ? offsets[offsets.length - 1] : 0} m`);
console.log('worst 15 (ratio, offset m, heights, lat/lon of pair midpoint):');
for (const r of results.slice(0, 15)) {
  const A = buildings[r.a], B = buildings[r.b];
  const [lat, lon] = toLatLon((A.cx + B.cx) / 2, (A.cy + B.cy) / 2);
  console.log(`  #${r.a}+${r.b} ratio=${r.ratio} off=${r.offM}m h=${r.hA}/${r.hB} ${lat.toFixed(5)},${lon.toFixed(5)}`);
}
const dupArea = dup.reduce((s, r) => s + r.inter, 0);
console.log(`footprint area double-counted by near-duplicates: ~${Math.round(dupArea)} m2`);

if (outFile) {
  writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), counts: { buildings: buildings.length, candidates: candidates.length, pairs: results.length, dup: dup.length, heavy: heavy.length, partial: partial.length }, dupOffsets: { p50: pct(50), p90: pct(90), max: offsets[offsets.length - 1] || 0 }, pairs: results }, null, 1));
  console.log(`wrote ${outFile}`);
}

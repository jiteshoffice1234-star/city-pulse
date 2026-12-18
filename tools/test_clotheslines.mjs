// Wiring checks for the Phase 3 rooftop clotheslines in main.js: low-rise roofs
// get two poles, a sagging double line and hung cloth, instanced per 500 m cell
// like the other roof props, culled in the same frame loop, counted in stats.
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!src.includes(needle)) throw new Error('missing: ' + what); };

has('Phase 3 depth: rooftop clotheslines', 'clothesline feature comment');
has('cLines.push({ p: [lx, h, -ly, L, ang], c: cs });', 'per-rig cloth records');
has('h <= 12 && h >= 2.5 && r() < 0.5', 'low-rise roofs only, deterministic half');
has('ip.d > L * 0.55 && ok(lx, ly, 1.2)', 'poles must fit inside the roof polygon');
has('const rigGeo = mergeGeoms(rigPieces), rigMat = new THREE.MeshLambertMaterial({ vertexColors: true });', 'merged rig geometry, baked vertex colours');
has('const y0 = 1.5 - 0.32 * (1 - (t0 / 4.2) * (t0 / 4.2))', 'sagging line curve baked into segments');
has('roofCells.lines = mkRoofCells(CL, rigGeo, rigMat,', 'rigs instanced per cell');
has('roofCells.cloth = mkRoofCells(CC.slice(0, isTouch ? 1800 : 4800), clothGeo, clothMat,', 'cloth instanced per cell, capped');
has('d.scale.set(L / 4.2, 1, 1); d.rotation.set(0, ang, 0);', 'rig span scaled, yaw aligned to the roof');
has('clothCols[Math.floor(r() * clothCols.length)]', 'cloth palette');
if (!src.includes('roofCells.lines, roofCells.cloth, roofCells.balc, roofCells.walls, roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A')) throw new Error('lines/cloth missing from frame-loop culling');
if (!src.includes('roofCells.lines.length + roofCells.cloth.length + roofCells.balc.length + roofCells.walls.length + roofCells.acs.length + roofCells.can.length + roofCells.clut.length + roofCells.dish.length + roofCells.shut.length + roofCells.tower.length + roofCells.kit.A.length')) throw new Error('lines/cloth missing from stats');
if (!idx.includes('main.js?v=4.116')) throw new Error('index.html not serving main.js v=4.78');
if (src.includes('roofProps')) throw new Error('stale roofProps reference remains');
console.log('CLOTHESLINES_OK');

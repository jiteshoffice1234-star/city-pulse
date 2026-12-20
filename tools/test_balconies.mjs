// Wiring checks for the Phase 3 facade balconies in main.js: mid-rise buildings
// get stacked balconies (slab, rails, posts) on their longest facade edge,
// instanced per 500 m cell like the other roof props, culled in the same loop.
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!src.includes(needle)) throw new Error('missing: ' + what); };

has('Phase 3 depth: balconies on mid-rise facades', 'balcony feature comment');
has('h > 7 && a > 60 && r() < 0.55', 'mid-rise buildings only, deterministic share');
has('if (nx * (mx - cxs / n) + ny * (my - cys / n) < 0) { nx = -nx; ny = -ny; dx = -dx; dy = -dy; }', 'outward normal faces away from the centroid');
has('for (let k = 1, nf = Math.min(6, Math.floor((h - 1.5) / 3)); k <= nf; k++) if (r() < 0.85) balc.push([bx, 3 * k, -by2, w, ry]);', 'stacked per floor, some floors skipped');
has('const balcGeo = mergeGeoms(balcPieces), balcMat = new THREE.MeshLambertMaterial({ vertexColors: true });', 'merged slab/rail/post geometry');
has('roofCells.balc = mkRoofCells(balc.slice(0, isTouch ? 3500 : 9000), balcGeo, balcMat,', 'balconies instanced per cell, capped');
has('d.scale.set(w / 2.6, 1, 1); d.rotation.set(0, ry, 0);', 'width scaled, yaw aligned to the facade');
if (!src.includes('roofCells.lines, roofCells.cloth, roofCells.balc, roofCells.walls, roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A')) throw new Error('balconies missing from frame-loop culling');
if (!src.includes('roofCells.lines.length + roofCells.cloth.length + roofCells.balc.length + roofCells.walls.length + roofCells.acs.length + roofCells.can.length + roofCells.clut.length + roofCells.dish.length + roofCells.shut.length + roofCells.tower.length + roofCells.kit.A.length')) throw new Error('balconies missing from stats');
if (!idx.includes('main.js?v=4.145')) throw new Error('index.html not serving main.js v=4.79');
console.log('BALCONIES_OK');

// Wiring checks for the Phase 3 compound walls in main.js: low-rise plots get a
// plaster wall ring 2 m out from the footprint, with a gate gap facing the
// longest edge, instanced per 500 m cell like the other props.
import { readFileSync } from 'fs';
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!main.includes(needle)) throw new Error('missing: ' + what); };

has('cLines = [], balc = [], walls = [], Pg = [], AC = [], CAN = [], CLT = [], DISH = [], TWR = [], SHUT = [];', 'wall instance list declared in the rng(77) stream');
has('// Phase 3 depth: compound walls around low-rise plots - a plaster wall ring', 'wall feature comment');
has('if (h < 7 && a > 100 && a < 500 && ip.d >= 3 && r() < 0.38) {', 'walls only on roomy low-rise plots, deterministic draw');
has('polyClear(f, bx0, by0) >= 2.4', 'wall corners stay clear of the footprint');
has("const gy = dS < dN ? by0 : by1, gx = Math.max(bx0 + 1.8, Math.min(bx1 - 1.8, bmx2));", 'gate gap centred on the street-facing edge midpoint');
has('const wallGeo = new THREE.BoxGeometry(1, 1.55, 0.14).translate(0, 0.775, 0), wallMat = new THREE.MeshLambertMaterial({ color: 0xffffff });', 'unit wall slab geometry');
has('roofCells.walls = mkRoofCells(walls.slice(0, isTouch ? 3500 : 9000), wallGeo, wallMat,', 'walls instanced per 500 m cell with touch cap');
has('col.set(WALLC[cidx]); }, true);', 'per-instance plaster colour');
if (!main.includes('roofCells.balc, roofCells.walls, roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A')) throw new Error('walls missing from the frame-loop cull list');
if (!main.includes('roofCells.walls.length + roofCells.acs.length + roofCells.can.length + roofCells.clut.length + roofCells.dish.length + roofCells.shut.length + roofCells.tower.length + roofCells.kit.A.length')) throw new Error('walls missing from stats');
if (!idx.includes('main.js?v=4.107')) throw new Error('index.html not serving main.js v=4.81');
console.log('WALLS_OK');

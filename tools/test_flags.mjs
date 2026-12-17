// Wiring checks for the Phase 3 depth temple flags in main.js: mapped temples
// (ty === 4) already carried instanced spires; each now also gets a pole and a
// saffron pennant rising from the spire tip, instanced in the same 500 m cells.
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const has = (s, what) => { if (!src.includes(s)) throw new Error('missing: ' + what); };

has('const r = rng(77), rac = rng(91), rp = rng(93), rt = rng(95), rk = rng(101), rw = rng(105), rs = rng(111), tanks = [], stairs = [], spires = [], flags = [],', 'flags array declared in makeRoofProps');
has('spires.push([ip.x, h, -ip.y, ts]); flags.push([ip.x, h + 3.3 * ts - 0.12, -ip.y, ts]);', 'one flag per mapped temple spire, anchored at the tip');
has('roofCells.flags = mkRoofCells(flags, flagGeo, flagMat,', 'flag instances in the same 500 m cells');
has("const flagGeo = mergeGeoms(flagPieces), flagMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });", 'pole + pennant merged, double-sided');
has('paintGeom(fpenn, 0xe8621c);', 'saffron pennant colour');
has('roofCells.flags, roofCells.coops, roofCells.lines,', 'flags join the cull loop');
has('roofCells.spires.length + roofCells.flags.length + roofCells.coops.length + roofCells.lines.length', 'flags counted in the stats getter');
console.log('FLAGS_OK');

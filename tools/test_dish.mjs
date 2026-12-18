// Wiring checks for the Phase 3 depth rooftop DTH dish antennas in main.js.
import { readFileSync } from 'fs';
const main = readFileSync('main.js', 'utf8');
const idx = readFileSync('index.html', 'utf8');
let bad = 0;
const has = (needle, what) => { if (!main.includes(needle)) { console.error('MISSING ' + what + ': ' + needle); bad++; } };
has('rk = rng(101), rw = rng(105), rs = rng(111), tanks = []', 'dedicated rng stream in roof-prop decl');
has('DISH = []', 'DISH list declared');
has('rk() < 0.22', 'dish share gate');
has('h >= 2.5 && h <= 20', 'height window low-rise to mid-rise');
has('ok(cxp, cyp, 0.8)', 'footprint clearance check');
has('DISH.push([cxp, h, -cyp, rk() * 6.28])', 'dish instance with random yaw');
has('const dBowl = new THREE.CylinderGeometry(0.46, 0.36, 0.13, 12).rotateX(Math.PI / 2).rotateX(-0.55)', 'tilted dish bowl');
has('const dLnb = new THREE.BoxGeometry(0.09, 0.09, 0.14).translate(0, 0.98, 0.72)', 'LNB in front of bowl');
has('const dishGeo = mergeGeoms(dishPieces)', 'dish geometry merged');
has('roofCells.dish = mkRoofCells(DISH.slice(0, isTouch ? 1200 : 3200)', 'dish cells wired');
has('col.set(DISHCOLS[Math.floor(rk() * DISHCOLS.length)])', 'per-instance dish color');
has('dish: [], shut: []', 'roofCells init includes dish and shut');
has('roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A', 'cull loop includes dish cells');
has('roofCells.clut.length + roofCells.dish.length + roofCells.shut.length', 'stats count includes dish and shut');
if (!idx.includes('v=4.118')) { console.error('MISSING index version 4.99'); bad++; }
if (bad) { console.error('SWEEP ' + (14 - bad) + '/14'); process.exit(1); }
console.log('DISH_OK SWEEP 14/14');

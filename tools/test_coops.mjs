// Wiring checks for the Phase 3 depth rooftop pigeon coops in main.js:
// wooden hutches near the parapet of mid-rise terraces, instanced per 500 m cell.
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const has = (s, what) => { if (!s.includes(what)) throw new Error('missing: ' + what); };

has(index, 'main.js?v=4.143');
has(main, 'Pg = [], AC = [], CAN = [], CLT = [], DISH = [], TWR = [], SHUT = [];');                                                  // coop list in makeRoofProps
has(main, 'rooftop pigeon coops');                                      // the push site is labelled
has(main, 'h >= 4 && h <= 15 && a > 60 && r() < 0.09');                 // eligibility: mid-rise terraces, deterministic share
has(main, 'const ang = r() * 6.28, d2 = Math.min(ip.d - 1.2, 3.2)');                      // near the parapet, inside the footprint
has(main, 'coops: [], lines: []');                                       // cells declared
has(main, 'roofCells.coops = mkRoofCells(Pg, coopGeo, coopMat');        // cell build
has(main, 'const coopGeo = mergeGeoms(coopPieces)');                    // hutch geometry merged
has(main, "paintGeom(cbody, 0xa08355)");                                // plywood body
has(main, "paintGeom(croof, 0x5d4326)");                                // slanted roof
has(main, "paintGeom(cdoor, 0x1e1e22)");                                // dark doorway
has(main, 'roofCells.flags, roofCells.coops, roofCells.lines');         // cull loop covers coops
has(main, 'roofCells.flags.length + roofCells.coops.length');           // stats getter counts coops

console.log('COOPS_OK');

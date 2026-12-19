// Wiring checks for the Phase 3 depth entrance canopies in main.js: porch slab,
// front fascia, two slim posts and two concrete steps over the main entrance of
// mid-rise buildings, instanced per 500 m cell on a dedicated stream.
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const has = (s, what) => { if (!s.includes(what)) throw new Error('missing: ' + what); };

has(index, 'main.js?v=4.127');
has(main, 'const r = rng(77), rac = rng(91), rp = rng(93)');            // dedicated canopy stream
has(main, 'entrance canopies');                                         // the push site is labelled
has(main, 'h >= 6 && a > 80 && rp() < 0.5');                            // eligibility: mid-rise buildings, deterministic share
has(main, 'CAN.push([mxC + nxC * 0.55, -(myC + nyC * 0.55), ryC])');    // on the longest facade, facing the street
has(main, 'can: [], clut: [], dish: [], shut: [], kit:');                                             // cells declared
has(main, 'roofCells.can = mkRoofCells(CAN.slice(0, isTouch ? 1500 : 4000), canGeo, canMat'); // cell build with touch cap
has(main, 'const canGeo = mergeGeoms(canPieces)');                      // slab + posts + steps merged
has(main, "paintGeom(canSlab, 0xcfc9bd)");                              // concrete slab
has(main, "paintGeom(canPostL, 0x3a3d40)");                             // slim steel post
has(main, "paintGeom(canStep2, 0xbdb6a9)");                             // concrete steps
has(main, 'roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A');             // cull loop covers can
has(main, 'roofCells.acs.length + roofCells.can.length + roofCells.clut.length');               // stats getter counts can

console.log('CANOPIES_OK');

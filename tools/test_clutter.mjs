// Wiring checks for the Phase 3 depth rooftop terrace clutter in main.js: red
// LPG cylinders and a blue plastic water drum gathered on low-rise roofs,
// instanced per 500 m cell on a dedicated stream.
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const has = (s, what) => { if (!s.includes(what)) throw new Error('missing: ' + what); };

has(index, 'main.js?v=4.117');
has(main, 'const r = rng(77), rac = rng(91), rp = rng(93), rt = rng(95)');           // dedicated clutter stream
has(main, 'rooftop terrace clutter');                                                // the push site is labelled
has(main, 'h >= 2.5 && h <= 12 && rt() < 0.42');                                     // eligibility: low-rise roofs, deterministic share
has(main, 'ok(cxT, cyT, 0.7)');                                                      // clear-space check on the roof
has(main, 'clut: [], dish: [], shut: [], kit:');                                                         // cells declared
has(main, 'roofCells.clut = mkRoofCells(CLT.slice(0, isTouch ? 2000 : 6000), clutGeo, clutMat'); // cell build with touch cap
has(main, 'const clutGeo = mergeGeoms(clutPieces)');                                 // cluster merged
has(main, 'paintGeom(lp1, 0xb3352c)');                                               // red LPG cylinder
has(main, 'paintGeom(wdDrum, 0x2b5e8e)');                                            // blue water drum
has(main, 'roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A');          // cull loop covers clut
has(main, 'roofCells.acs.length + roofCells.can.length + roofCells.clut.length');    // stats getter counts clut
has(main, 'd.scale.set(1, 1, 1); d.rotation.set(0, ry, 0); col.set(ACCOLS');         // stale-scale fix on acs fill
has(main, 'd.position.set(x, 0, z); d.scale.set(1, 1, 1); d.rotation.set(0, ry, 0)'); // stale-scale fix on can fill

console.log('CLUTTER_OK');

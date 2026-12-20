// Wiring checks for the Phase 3 depth window AC compressor boxes in main.js:
// off-white boxes with dark grille plates jutting from mid-rise facades,
// instanced per 500 m cell, placed on a dedicated deterministic stream.
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const has = (s, what) => { if (!s.includes(what)) throw new Error('missing: ' + what); };

has(index, 'main.js?v=4.143');
has(main, 'const r = rng(77), rac = rng(91)');                          // dedicated AC stream, main stream untouched
has(main, 'window AC compressor boxes');                                // the push site is labelled
has(main, 'h >= 7 && a > 60 && rac() < 0.45');                          // eligibility: mid-rise facades, deterministic share
has(main, 'const sideA = (rac() < 0.5 ? 1 : -1) * elA * (0.2 + rac() * 0.2)'); // spread along the facade, clear of the balcony stack
has(main, 'AC.push([ax, 3 * k, -ay, ryA])');                            // per-floor placement on the longest facade
has(main, 'acs: [], can: [], clut: [], dish: [], shut: [], kit:');                                             // cells declared
has(main, 'roofCells.acs = mkRoofCells(AC.slice(0, isTouch ? 2500 : 7000), acGeo, acMat'); // cell build with touch cap
has(main, 'const acGeo = mergeGeoms(acPieces)');                        // body + grille merged
has(main, "paintGeom(acBody, 0xd8d5cf)");                               // off-white body
has(main, "paintGeom(acGrill, 0x565a5e)");                              // dark front grille
has(main, 'roofCells.walls, roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A');           // cull loop covers acs
has(main, 'roofCells.walls.length + roofCells.acs.length');             // stats getter counts acs

console.log('ACS_OK');

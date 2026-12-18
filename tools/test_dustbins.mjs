// Wiring checks for the Phase 3 depth street dustbins in main.js: MBMC-style
// green bins with darker lids beside every mapped bus shelter, a second bin at
// the far end on a deterministic share.
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const has = (s, what) => { if (!s.includes(what)) throw new Error('missing: ' + what); };

has(index, 'main.js?v=4.120');
has(main, 'MBMC-style green street dustbins');                                        // the feature is labelled
has(main, 'const BIN = [0.16, 0.42, 0.22], BINLID = [0.12, 0.32, 0.17];');            // green body, darker lid
has(main, 'const r = rng(97);');                                                      // dedicated deterministic stream
has(main, 'x + dx * 3.4, 0.4, -(y + dy * 3.4), 0.5, 0.8, 0.5, dx, dy, BIN');          // bin body past the sign pole
has(main, 'x + dx * 3.4, 0.83, -(y + dy * 3.4), 0.58, 0.07, 0.58, dx, dy, BINLID');   // bin lid
has(main, 'if (r() < 0.55)');                                                          // far-end second bin share
has(main, 'x - dx * 3.9, 0.4, -(y - dy * 3.9), 0.5, 0.8, 0.5, dx, dy, BIN');          // second bin body

console.log('DUSTBINS_OK');

// Wiring checks for the Phase 3 mobile pass part 2: the auto quality drop
// waits out a 20 s warmup, needs two consecutive slow windows, and tells the
// user what it did; a manual quality pick still turns auto off.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };

has(s.includes('let T = 0, frame = 0, fpsAcc = 0, fpsN = 0, fps = 60, lastQ = 20, lowStreak = 0;'), '20 s warmup on lastQ and lowStreak declared');
has(s.includes('// adaptive quality: 20 s warmup, then two consecutive slow windows drop a tier'), 'comment describes the new behaviour');
has(s.includes('lowStreak = fps < 26 ? lowStreak + 1 : 0;'), 'low-streak counter resets on a healthy window');
has(s.includes('if (autoQ && lowStreak >= 2 && T - lastQ > 4 && stepDown[quality])'), 'drop needs two slow windows and the 4 s spacing');
has(s.includes("const stepDown = { ultra: ['high', 'High'], high: ['med', 'Medium'], med: ['low', 'Low'] };"), 'step-down map covers ultra, high and med');
has(s.includes("toast('Dropped to ' + label + ' quality to keep the frame rate up. You can change it in the panel.');"), 'auto drop tells the user');
has(s.includes('qSel.onchange = () => { autoQ = false; applyQuality(qSel.value); };'), 'a manual quality pick still disables auto');
has(s.includes('const [next, label] = stepDown[quality];'), 'next tier and its label read from the map');
has(idx.includes('main.js?v=4.146'), 'index.html serves main.js v=4.77');
has(!idx.includes('main.js?v=4.76'), 'old main cache tag gone');

console.log(fail === 0 ? 'MOBILE_FPS_OK' : 'FAIL=' + fail);
process.exit(fail === 0 ? 0 : 1);

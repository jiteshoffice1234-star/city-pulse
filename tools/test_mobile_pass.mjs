// Wiring checks for the Phase 3 mobile/desktop pass (part 1): touch-aware
// mode hints, a touch exit for Follow (dock toggle + hint), double-tap zoom
// on touch, and a help card that documents the touch gestures.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };

// 1) touch-aware hints in setMode
has(s.includes("explore: 'Drag to move. Pinch to zoom, two fingers to rotate. Double-tap zooms in. Tap ? in the dock for shortcuts.'"), 'touch explore hint present');
has(s.includes("follow: 'Follow mode: the camera rides with a local. Tap Explore to leave.'"), 'touch follow hint names the tap exit');
has(s.includes("follow: 'Follow mode: the camera rides with a local. Press Esc to leave.'"), 'desktop follow hint keeps the Esc exit');
has(/#hint'\)\.textContent = \(isTouch \? \{/.test(s), 'hint map branches on isTouch');
has(s.includes("fly: 'Fly: drag to look, use the arrows to move.'"), 'touch fly hint drops keyboard keys');

// 2) Follow exits on touch: the dock button toggles it off
has(s.includes("setMode(mode === 'follow' && b.dataset.mode === 'follow' ? 'explore' : b.dataset.mode)"), 'Follow dock button toggles off');
has(s.includes("if (e.key === 'Escape' && (mode === 'follow' || mode === 'drone')) { setMode('explore'); return; }"), 'Esc exit unchanged');

// 3) double-tap zoom on touch
has(s.includes('function zoomTowardPoint(clientX, clientY)'), 'zoomTowardPoint extracted');
has(s.includes("renderer.domElement.addEventListener('dblclick', (e) => zoomTowardPoint(e.clientX, e.clientY));"), 'desktop dblclick routes through zoomTowardPoint');
has(s.includes('const isDoubleTap = isTouch && nowMs - lastTap < 400 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 48;'), 'double-tap detection in the quick-tap path');
has(s.includes("if (isDoubleTap) { lastTap = 0; $('#card').hidden = true; zoomTowardPoint(e.clientX, e.clientY); return; }"), 'double-tap closes the card and zooms');
has(s.includes('let lastTap = 0, lastTapX = 0, lastTapY = 0;'), 'tap tracking state declared');

// 4) help card documents the touch gestures
has(idx.includes('<li><b>Double-click / double-tap</b> zoom into a spot</li>'), 'help card mentions double-tap');
has(idx.includes('leaves Drone or Follow, on touch tap <b>Explore</b>'), 'help card names the touch exit');
has(idx.includes('On touch: pinch zooms, two fingers rotate, double-tap zooms, tap Explore leaves Follow, tap ? in the dock opens this list.'), 'help card touch summary present');

// 5) cache bump
has(idx.includes('main.js?v=4.101'), 'index.html serves main.js v=4.76');
has(!idx.includes('main.js?v=4.75'), 'old main cache tag gone');

console.log(fail === 0 ? 'MOBILE_PASS_OK' : 'FAIL=' + fail);
process.exit(fail === 0 ? 0 : 1);

// Wiring test: station nameboards in main.js (canvas-rendered, double-sided).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('function makeStationBoard'), 'makeStationBoard helper');
need((s.match(/function makeStationBoard/g) || []).length === 1, 'exactly one helper');
need(s.includes('new THREE.CanvasTexture(c)'), 'canvas texture');
need(s.includes("#f6c500"), 'yellow board background');
need(s.includes("x.measureText(name).width > 460"), 'auto-shrink long names');
need(s.includes('makeStationBoard(nm)'), 'board texture named per station');
need((s.match(/makeStationBoard\(/g) || []).length === 2, 'helper called once');
need(s.includes('for (const [nm, , sx, sy] of spots)'), 'station loop binds the name');
need((s.match(/new THREE.PlaneGeometry\(3\.4, 1\.05\)/g) || []).length === 2, 'two board faces (double-sided)');
need(s.includes('face2.rotation.y = th + Math.PI'), 'back face opposed');
need(s.includes('cxp - nx * 6'), 'boards offset toward the track edge of the platform');
need(s.includes('BoxGeometry(0.14, 1.8, 0.14)'), 'board pole on platform');
need(s.includes('for (const sB of [-60, 60])'), 'two boards per station');
need(s.includes('th = Math.atan2(nx, -ny)'), 'faces oriented along the platform normal');
// boards live inside makeStations only
const st = s.slice(s.indexOf('function makeStations'), s.indexOf('function makeBoats'));
need(st.includes('boardTex') && st.includes('face1'), 'boards built inside makeStations');
if (ok) console.log('STATION_BOARDS_OK');
else { console.error('STATION_BOARDS_FAIL'); process.exit(1); }

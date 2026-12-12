// Wiring test: next-train indicator boards on station platforms (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const trainBoards=[];'), 'board list declared per station');
need(s.includes("mesh.position.set(q.x,4.6,-(q.y+12));mesh.rotation.y=Math.atan2(-q.dy,-q.dx);"), 'board mounted on the platform side, facing the track normal');
need(s.includes('new THREE.PlaneGeometry(9,3.4),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide})'), 'double-sided canvas plane');
need(s.includes('function drawTrainBoards(){'), 'redraw routine defined');
need(s.includes('const tt=timetable();'), 'board text driven by the live simulated timetable');
need(s.includes("const eta=a.boarding?'now boarding':(Math.ceil(a.eta/60)+' min');"), 'arrival line shows now boarding or whole minutes');
need(s.includes("x.fillText('SIMULATED',494,158);"), 'board itself carries the SIMULATED label');
need(s.includes("boardTtl-=dt;if(boardTtl<=0){boardTtl=2;drawTrainBoards();}"), 'boards refresh every 2 s of sim time');
need(s.includes('trainBoards:trainBoards.length,'), 'board count exposed in stats');
need(s.includes('Simulated: not a real-world schedule.'), 'timetable honesty comment intact');
if (ok) console.log('TRAIN_BOARDS_OK');
else { console.error('TRAIN_BOARDS_FAIL'); process.exit(1); }

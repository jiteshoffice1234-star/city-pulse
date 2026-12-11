// Wiring test: bus boarding and alighting (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('let busDwellers=[];'), 'dweller list declared');
need(s.includes('      busDwellers=[];'), 'dweller list cleared each frame before the vehicle loop');
need(s.includes("if(v.type==='bus'&&v.stopTimer>0)busDwellers.push(v);"), 'dwelling buses collected');
need(s.includes('else if(n.rideBus){const b=n.rideBus,q=at(b.p,b.s);n.x=q.x;n.y=q.y;}'), 'riders follow their bus');
need(s.includes('n.rideBus=b;n.boardS=b.lastStop;n.boardSign=(i%2?1:-1)'), 'shelter waiters board a dwelling bus within 15 m');
need(s.includes("n.mode='sit';break;}}}}"), 'riders hold a still pose inside the bus');
need(s.includes('pn.rideBus===v&&pn.boardS!==v.lastStop'), 'riders alight at the next different stop');
need(s.includes('pn.rideBus=null;pn.path=v.p;'), 'alighting returns the ped to the bus road');
need(s.includes('pn.cross={tx:q0.x-swa*q0.dy,ty:q0.y+swa*q0.dx}'), 'alighting walks out to the same-side sidewalk');
need(s.includes('pn.stopCd=25'), 'alighted peds do not immediately re-wait');
need(s.includes('n.wait.bus'), 'shelter waits still present');
need(s.includes('n.rideTrain'), 'train riding untouched');
need((s.match(/else if\(n\.rideBus\)/g) || []).length === 1, 'exactly one bus-ride branch');
if (ok) console.log('BUS_BOARDING_OK');
else { console.error('BUS_BOARDING_FAIL'); process.exit(1); }

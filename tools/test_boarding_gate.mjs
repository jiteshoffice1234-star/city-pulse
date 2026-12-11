// Wiring test: boarding direction gate, shelter-side alighting, far-side jaywalk to shelters.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('(Math.sign((bq.x-q0.x)*-q0.dy+(bq.y-q0.y)*q0.dx)||1)===n.wait.bus.side'), 'peds board only buses on the shelter side of the road');
need(s.includes('const q0=at(n.path,n.wait.bus.s)'), 'road centre at the stop computed once for the side gate');
need(s.includes('al=(busStops.get(v.p)||[]).find(o=>Math.abs(o.s-v.lastStop)<1)'), 'alighting stop entry looked up on the bus path');
need(s.includes('swa=(SIDEW[v.p.kind]??4)*(al?al.side:(pn.boardSign||1))'), 'riders alight toward the shelter side when known');
need(s.includes('if(st.side===(sw>0?1:-1)){n.wait={bus:st}'), 'same-side shelter wait unchanged');
need(s.includes('if(rand()<0.12&&!n.wait)'), 'far-side peds sometimes jaywalk to the shelter');
need(s.includes('vv.p!==n.path||(vv.type===\'bus\'&&vv.stopTimer>0)'), 'dwelling buses and other roads excluded from the traffic check');
need(s.includes("d=vv.dir>0?((st.s-vv.s+L)%L):((vv.s-st.s+L)%L)"), 'approaching vehicles on both directions checked');
need(s.includes('n.cross={tx:q.x-sd*mag*q.dy,ty:q.y+sd*mag*q.dx}'), 'jaywalk target is the shelter-side sidewalk at the stop');
need(s.includes('n.s=st.s;n.cross='), 'jaywalker aligns with the stop before crossing');
need((s.match(/busDwellers/g) || []).length >= 4, 'dweller plumbing intact');
if (ok) console.log('BOARDING_GATE_OK');
else { console.error('BOARDING_GATE_FAIL'); process.exit(1); }

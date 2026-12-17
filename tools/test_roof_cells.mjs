// Wiring checks for the Phase 1.6 roof-prop cell culling in main.js: tanks,
// stairs, spires and the detail-kit AC/solar/dish sets were single InstancedMeshes
// with frustum culling off (up to ~21k instances with Detail on), all rendered
// every frame wherever the camera looked. Each set is now split into the same
// 500 m cells as the buildings and trees, so off-screen and far cells skip render.
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const has = (s, what) => { if (!src.includes(s)) throw new Error('missing: ' + what); };

has('let roofCells = { tanks: [], stairs: [], spires: [], flags: [], coops: [], lines: [], cloth: [], balc: [], walls: [], acs: [], can: [], clut: [], dish: [], shut: [], kit: { A: [], So: [], Di: [] } };', 'roofCells declared');
has('ky = Math.floor(-it[2] / CH), key = kx +', 'cell key uses the same 500 m grid');
has('c = { mats: [], cols: [], cx: (kx + 0.5) * CH, cz: -(ky + 0.5) * CH, geo, mat, mesh: null }; cells.set(key, c);', 'cell centre per roof-prop cell');
has('c.mesh = new THREE.InstancedMesh(c.geo, c.mat, c.mats.length);', 'one InstancedMesh per cell');
has('c.mesh.renderOrder = 8; c.mesh.frustumCulled = true;', 'cells keep renderOrder and now frustum-cull');
has('roofCells.tanks = mkRoofCells(T, tankGeo, tankMat,', 'tanks split into cells');
has('roofCells.stairs = mkRoofCells(S, stairGeo, stairMat,', 'stairs split into cells');
has('roofCells.spires = mkRoofCells(spires, spireGeo, spireMat,', 'spires split into cells');
has("roofCells.kit[key].push(c);", 'kit AC/solar/dish cells registered');
has('for (const k of [\'A\', \'So\', \'Di\']) for (const c of roofCells.kit[k]) c.on = on;', 'applyDetail toggles kit cells');
has('for (const c of roofCells.tanks) { c.mesh.geometry = on ? kitMeshes.geo.tank : origGeo.tm; c.mesh.material = on ? kitMeshes.vc : origGeo.tmm; }', 'applyDetail swaps tank geometry per cell');
has('for (const c of roofCells.stairs) { c.mesh.geometry = on ? kitMeshes.geo.stair : origGeo.sm; c.mesh.material = on ? kitMeshes.vc : origGeo.smm; }', 'applyDetail swaps stair geometry per cell');
has('for (const grp of [roofCells.tanks, roofCells.stairs, roofCells.spires, roofCells.flags, roofCells.coops, roofCells.lines, roofCells.cloth, roofCells.balc, roofCells.walls, roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A, roofCells.kit.So, roofCells.kit.Di]) for (const c of grp) { if (!c.mesh) continue; const dR = Math.hypot(c.cx - cp.x, c.cz - cp.z); const vis = (c.on !== false) && dR < Q.cull + 500; if (c.mesh.visible !== vis) c.mesh.visible = vis; }', 'frame-loop distance culling for roof cells');
has('roofCells: roofCells.tanks.length + roofCells.stairs.length + roofCells.spires.length + roofCells.flags.length + roofCells.coops.length + roofCells.lines.length + roofCells.cloth.length + roofCells.balc.length + roofCells.walls.length + roofCells.acs.length + roofCells.can.length + roofCells.clut.length + roofCells.dish.length + roofCells.shut.length + roofCells.tower.length + roofCells.kit.A.length + roofCells.kit.So.length + roofCells.kit.Di.length,', 'stats exposes roofCells');
if (src.includes('roofProps')) throw new Error('stale roofProps reference remains');
console.log('ROOF_CELLS_OK');

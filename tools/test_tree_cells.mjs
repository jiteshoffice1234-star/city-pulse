// Wiring checks for the Phase 1.6 tree-cell culling in main.js: trees were one
// 22k-instance InstancedMesh with frustum culling off; they are now split into
// 500 m cells that skip render off-screen and beyond the quality cull radius and
// only cast shadows nearby, with the global first-N quality cap preserved.
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const has = (s, what) => { if (!src.includes(s)) throw new Error('missing: ' + what); };

has('let treeCells = [];', 'treeCells declared');
has('key = a + \'|\' + kx + \',\' + ky;', 'cell key uses the same 500 m grid as buildings, keyed per tree archetype');
has('c = { mats: [], cols: [], cx: (kx + 0.5) * CH, cz: -(ky + 0.5) * CH, base: i, nearGeo: treeGeos[a][0], farGeo: treeGeos[a][1] }; cells.set(key, c);', 'cell centre + global base index for the quality cap + per-archetype LOD geometry pair');
has('c.mesh = new THREE.InstancedMesh(c.nearGeo, mat, c.mats.length);', 'one InstancedMesh per cell, on that archetype\'s near geometry');
has('c.mesh.renderOrder = 7; c.mesh.castShadow = true; c.mesh.frustumCulled = true;', 'cells keep renderOrder and now frustum-cull');
has('c.mats.forEach((m2, j) => { c.mesh.setMatrixAt(j, m2); c.mesh.setColorAt(j, c.cols[j]); });', 'matrices and colors replayed in order');
has('c.mesh.count = Math.max(0, Math.min(c.mats.length, Q.trees - c.base));', 'quality cap stays a global first-N cap, applied per cell');
has('const vis = d < Q.cull + 500; if (c.mesh.visible !== vis) c.mesh.visible = vis; const sh = d < 1700; if (c.mesh.castShadow !== sh) c.mesh.castShadow = sh;', 'frame-loop distance + shadow culling');
has('treeCells: treeCells.length,', 'stats exposes treeCells');
if (src.includes('treeMesh')) throw new Error('stale treeMesh reference remains');
console.log('TREE_CELLS_OK');

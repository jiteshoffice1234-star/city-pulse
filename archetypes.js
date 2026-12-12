// archetypes.js - Phase 1.4 building accuracy archetypes
//
// Infers a building archetype from geometry only: height, footprint area and
// elongation. This is an inference for rendering and the info card, NOT a data
// field: the source datasets (OSM / Open Buildings / ML Buildings via Overture)
// do not carry a per-building land-use type into city.json. Every place the
// archetype is shown must say "inferred from shape".
//
// Labels follow the building types actually common in Bhayander / Mira Road:
// high-rise and slab towers, mid-rise blocks, walk-ups, small shops/houses and
// very small sheet-roofed structures.

export function classifyBuilding(h, ar, w, d) {
  if (h >= 24) return Math.max(w, d) > 28 ? 'slabtower' : 'tower';
  if (h >= 12) return 'midrise';
  if (h >= 7) return 'walkup';
  if (ar < 25) return 'hut';
  return 'house';
}

export const ARCH_LABEL = {
  tower: 'High-rise tower',
  slabtower: 'High-rise slab block',
  midrise: 'Mid-rise block',
  walkup: 'Walk-up building',
  hut: 'Small sheet-roofed structure',
  house: 'Low-rise building',
};

// corrugated-sheet roof palette for small structures: steel blue, grey, rust
export const HUT_ROOFS = [0x6b7d8c, 0x5c6668, 0x7a4a3a, 0x8c949a];

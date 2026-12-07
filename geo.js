// geo.js - the single source of truth for converting between geographic
// coordinates (WGS84 lat/lon) and local map metres.
//
// The one geographic anchor is city.json's "origin" field. main.js reads it
// and calls setOrigin() before anything is built; every lat/lon <-> map-metre
// conversion in the app (HUD coords readout, building cards, the "you are
// here" locator, the satellite ground shader, the intro globe) goes through
// this module, so a change of origin updates everywhere at once.
//
// Map convention: x is metres east of origin, y is metres north of origin,
// scene z = -y (three.js ground plane). Pass map metres to toLatLon, not
// scene coordinates.

export const METRES_PER_DEG_LAT = 110574;
export const METRES_PER_DEG_LON_EQUATOR = 111320;

let originLL = null; // [latDeg, lonDeg]
let KX = null; // metres per degree longitude at the origin's latitude

export function setOrigin(latDeg, lonDeg) {
  if (typeof latDeg !== 'number' || typeof lonDeg !== 'number' || !isFinite(latDeg) || !isFinite(lonDeg)) {
    throw new Error('geo.setOrigin: origin must be numeric [lat, lon]');
  }
  originLL = [latDeg, lonDeg];
  KX = METRES_PER_DEG_LON_EQUATOR * Math.cos((latDeg * Math.PI) / 180);
}

// [latDeg, lonDeg] of the map origin, or null before setOrigin runs.
export function origin() { return originLL; }

// [metresPerDegLon, metresPerDegLat] for the current origin.
export function scale() {
  if (!originLL) throw new Error('geo.scale: origin not set');
  return [KX, METRES_PER_DEG_LAT];
}

// Map metres (x east, y north) -> [latDeg, lonDeg].
export function toLatLon(x, y) {
  if (!originLL) throw new Error('geo.toLatLon: origin not set');
  return [originLL[0] + y / METRES_PER_DEG_LAT, originLL[1] + x / KX];
}

// [latDeg, lonDeg] -> map metres [x east, y north].
export function toXY(latDeg, lonDeg) {
  if (!originLL) throw new Error('geo.toXY: origin not set');
  return [(lonDeg - originLL[1]) * KX, (latDeg - originLL[0]) * METRES_PER_DEG_LAT];
}

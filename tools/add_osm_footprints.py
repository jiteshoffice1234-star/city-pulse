#!/usr/bin/env python3
"""Phase 1.4 footprint-coverage add: add OSM buildings the city is missing.

The Dec 13 OSM height audit (tools/import_osm_heights.py) found OSM height-tagged
buildings that match no city.json footprint. This tool audits that gap and, with
--apply, appends the safe ones to city.json as new footprints with their OSM
height as a dataset value (known=1).

A gap building is added only when ALL hold:
- it has a parseable height (1-300 m) and a closed ring of >= 3 points;
- its ring lies fully inside the city window (5 m margin);
- its best bounding-box IoU against every existing footprint is < 0.20, so it
  is genuinely missing, not a re-drawn duplicate;
- it is NOT an integer height below 3 m on a footprint larger than 60 m2: the
  height audit showed that pattern reads like storey-counts entered in the
  height field, so those are reported, not applied.

New entries use type 1 (the dominant type; the archetype is inferred from shape
per Phase 1.4) and keep OSM's ODbL provenance. Default mode writes only the
provenance JSON; --apply also writes city.json.

Usage: python3 tools/add_osm_footprints.py [city.json] [overpass.json] [--out provenance.json] [--apply]
"""
import json, math, re, sys

MIN_IOU = 0.20
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON_EQ = 111320.0

def parse_height(s):
    if not isinstance(s, str):
        return None
    s = s.strip().lower().replace(',', '.')
    m = re.match(r'^([0-9]+(?:\.[0-9]+)?)\s*(m|meter|meters|metre|metres|ft|feet)?$', s)
    if not m:
        return None
    v = float(m.group(1))
    if m.group(2) in ('ft', 'feet'):
        v *= 0.3048
    return v if 1.0 <= v <= 300.0 else None

def bbox_iou(a, b):
    ix0, iy0 = max(a[0], b[0]), max(a[1], b[1])
    ix1, iy1 = min(a[2], b[2]), min(a[3], b[3])
    iw, ih = max(0.0, ix1 - ix0), max(0.0, iy1 - iy0)
    inter = iw * ih
    u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / u if u > 0 else 0.0

def main():
    args = sys.argv[1:]
    apply = '--apply' in args
    args = [a for a in args if a != '--apply']
    city_path = args[0] if args else 'city.json'
    osm_path = args[1] if len(args) > 1 else 'data-refresh/osm/overpass_heights_raw.json'
    out_idx = args.index('--out') if '--out' in args else -1
    prov_path = args[out_idx + 1] if out_idx >= 0 else 'data/osm_gap_footprints.json'

    city = json.load(open(city_path))
    lat0, lon0 = city['origin']
    kx = M_PER_DEG_LON_EQ * math.cos(lat0 * math.pi / 180)
    win = city['win']

    b = city['b']
    CELL = 64.0
    grid = {}
    metas = []
    for i, ent in enumerate(b):
        flat = ent[2]
        n = len(flat) // 2
        if n < 3:
            metas.append(None)
            continue
        xs = flat[0::2]; ys = flat[1::2]
        bb = (min(xs), min(ys), max(xs), max(ys))
        metas.append(bb)
        for gx in range(int(bb[0] // CELL), int(bb[2] // CELL) + 1):
            for gy in range(int(bb[1] // CELL), int(bb[3] // CELL) + 1):
                grid.setdefault((gx, gy), []).append(i)

    raw = json.load(open(osm_path))
    els = raw.get('elements', [])

    added = 0
    outside = 0
    duplicate = 0
    suspected_unit = 0
    new_entries = []
    for e in els:
        h = parse_height(e.get('tags', {}).get('height'))
        g = e.get('geometry')
        if h is None or not g or len(g) < 3:
            continue
        pts = [((p['lon'] - lon0) * kx, (p['lat'] - lat0) * M_PER_DEG_LAT) for p in g]
        if len(pts) > 2 and abs(pts[0][0] - pts[-1][0]) < 0.05 and abs(pts[0][1] - pts[-1][1]) < 0.05:
            pts = pts[:-1]  # drop the closing duplicate: city.json rings are open
        if len(pts) < 3:
            continue
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        obb = (min(xs), min(ys), max(xs), max(ys))
        if not (win[0] - 5 <= obb[0] and obb[2] <= win[2] + 5 and win[1] - 5 <= obb[1] and obb[3] <= win[3] + 5):
            outside += 1
            continue
        area = (obb[2] - obb[0]) * (obb[3] - obb[1])
        best = 0.0
        seen = set()
        for gx in range(int(obb[0] // CELL), int(obb[2] // CELL) + 1):
            for gy in range(int(obb[1] // CELL), int(obb[3] // CELL) + 1):
                for i in grid.get((gx, gy), ()):
                    if i in seen:
                        continue
                    seen.add(i)
                    bb = metas[i]
                    if not bb:
                        continue
                    best = max(best, bbox_iou(obb, bb))
        if best >= MIN_IOU:
            duplicate += 1
            continue
        raw_h = e['tags']['height'].strip()
        isint = raw_h.rstrip('mM').strip().isdigit()
        if isint and h < 3.0 and area > 60:
            suspected_unit += 1
            continue
        flat = []
        for x, y in pts:
            flat.append(round(x, 1))
            flat.append(round(y, 1))
        new_entries.append({'osm_id': e.get('id'), 'height_m': round(h, 2), 'vertices': len(pts), 'bbox_area_m2': round(area)})
        b.append([round(h, 2), 1, flat, 1])
        added += 1

    prov = {
        'what': 'OSM buildings missing from city.json added as new footprints with OSM heights (known=1)',
        'source': 'OpenStreetMap via Overpass API (ODbL), maps.mail.ru mirror; same extraction as the Dec 13 height audit',
        'extraction_date': '2026-12-13',
        'query': 'way["building"]["height"](19.25458,72.80452,19.33542,72.90548); out geom;',
        'origin_used': city['origin'],
        'filters': 'height 1-300 m, ring fully inside window, best bbox IoU < %.2f vs existing footprints, and not an integer height < 3 m on a footprint > 60 m2 (storey-count pattern from the height audit)' % MIN_IOU,
        'osm_elements_with_height_tag': len(els),
        'added': added,
        'outside_window_skipped': outside,
        'already_covered_or_duplicate_skipped': duplicate,
        'suspected_storey_in_height_skipped': suspected_unit,
        'type_assigned': 1,
        'sample_added': new_entries[:25],
    }
    json.dump(prov, open(prov_path, 'w'), separators=(',', ':'))
    if apply:
        json.dump(city, open(city_path, 'w'), separators=(',', ':'))
    print('ADD_OK mode=%s added=%d outside=%d duplicate=%d suspected_unit=%d total_now=%d' % (
        'apply' if apply else 'audit', added, outside, duplicate, suspected_unit, len(b)))

if __name__ == '__main__':
    main()

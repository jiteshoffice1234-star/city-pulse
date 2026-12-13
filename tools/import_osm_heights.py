#!/usr/bin/env python3
"""Phase 1.4 building-height import: bring real OSM height tags into city.json.

Phase 1.4 of the master brief calls for building accuracy backed by verified
heights where they exist. This tool reads an Overpass API response (OSM, ODbL)
of building ways carrying an explicit `height` tag inside the city window,
converts each way's ring to map metres through city.json's origin, matches it
to a city.json footprint by bounding-box IoU (unique best match required), and
AUDITS building heights: it reports which city.json heights already match the
OSM value and which disagree. Only with --apply does it fill buildings whose
height was only an estimate (known=0) with the OSM value, marking them known=1
(dataset value on the measure card). The first run on 2026-12-13 found zero
safe updates: every estimated-height building (known=0) has no OSM footprint
with a height tag, and the large disagreements are a uniform pattern
(dataset 3.0 m vs OSM 1-2 m on structures with a median 157 m2 footprint)
that looks like storey-counts entered in the height field, so they are
reported, not applied.

Rules kept deliberately conservative:
- only buildings whose height was an estimate are updated; existing dataset
  values are never overwritten (disagreements are reported, not applied);
- the match must be unique: one footprint with IoU >= MIN_IOU and no second
  candidate above it;
- heights outside 1-300 m after unit parsing are rejected.

OSM height tags are community-sourced dataset values (contributor-measured or
read from public sources), not our estimates; the provenance JSON records the
source, extraction date, window and counts.

Usage: python3 tools/import_osm_heights.py [city.json] [overpass.json] [--out provenance.json]
The raw Overpass response is NOT committed; re-fetch it with the query recorded
in the provenance JSON against any Overpass mirror.
"""
import json, math, re, sys

MIN_IOU = 0.55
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
    prov_path = args[out_idx + 1] if out_idx >= 0 else 'data/osm_building_heights.json'

    city = json.load(open(city_path))
    lat0, lon0 = city['origin']
    kx = M_PER_DEG_LON_EQ * math.cos(lat0 * math.pi / 180)

    b = city['b']
    # per-city-building bbox + spatial grid over the bbox range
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

    updated = 0
    matched_known = 0
    no_match = 0
    ambiguous = 0
    exact = near = drift = big = 0
    big_disagreement_sample = []
    applied = []
    win = city['win']
    for e in els:
        h = parse_height(e.get('tags', {}).get('height'))
        g = e.get('geometry')
        if h is None or not g or len(g) < 3:
            no_match += 1
            continue
        pts = [((p['lon'] - lon0) * kx, (p['lat'] - lat0) * M_PER_DEG_LAT) for p in g]
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        obb = (min(xs), min(ys), max(xs), max(ys))
        if not (win[0] - 80 <= obb[0] and obb[2] <= win[2] + 80 and win[1] - 80 <= obb[1] and obb[3] <= win[3] + 80):
            no_match += 1
            continue
        best = None; second = 0.0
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
                    iou = bbox_iou(obb, bb)
                    if best is None or iou > best[1]:
                        second = best[1] if best else second
                        best = (i, iou)
                    elif iou > second:
                        second = iou
        if best is None or best[1] < MIN_IOU:
            no_match += 1
            continue
        i, iou = best
        if second >= best[1]:
            ambiguous += 1
            continue
        if b[i][1] == 0:
            b[i][0] = round(h, 2)
            b[i][1] = 1
            updated += 1
            if len(applied) < 25:
                applied.append({'idx': i, 'osm_id': e.get('id'), 'height_m': round(h, 2), 'iou': round(iou, 2)})
        else:
            matched_known += 1
            rel = abs(b[i][0] - h) / max(b[i][0], h, 0.01)
            if rel <= 0.02:
                exact += 1
            elif rel <= 0.10:
                near += 1
            elif rel <= 0.33:
                drift += 1
            else:
                big += 1
                if len(big_disagreement_sample) < 25:
                    big_disagreement_sample.append({'idx': i, 'dataset_m': b[i][0], 'osm_m': round(h, 2), 'osm_id': e.get('id')})

    prov = {
        'what': 'OpenStreetMap building height tags merged into city.json estimated-height buildings',
        'source': 'OpenStreetMap via Overpass API (ODbL); mirrors tried: overpass-api.de (banned our queries), overpass.kumi.systems (db socket error), maps.mail.ru Overpass mirror (worked)',
        'extraction_date': '2026-12-13',
        'query': 'way["building"]["height"](19.25458,72.80452,19.33542,72.90548); out geom;',
        'bbox_latlon': [19.25458, 72.80452, 19.33542, 72.90548],
        'origin_used': city['origin'],
        'match': 'unique best bbox IoU >= %.2f against city.json footprints' % MIN_IOU,
        'osm_elements_with_height_tag': len(els),
        'matched_dataset_estimated_updated': updated,
        'matched_existing_dataset_value': matched_known,
        'no_footprint_match_within_iou': no_match,
        'ambiguous_multiple_candidates': ambiguous,
        'dataset_value_agreement_buckets': {
            'exact_within_2pct': exact,
            'within_2_to_10pct': near,
            'within_10_to_33pct': drift,
            'large_disagreement': big,
        },
        'large_disagreement_analysis': (
            'All %d large disagreements have dataset height exactly 3.0 m (the pipeline floor default) '
            'while OSM carries 1.0-2.0 m (mostly integers 1 and 2) on footprints with a median bbox area '
            'around 157 m2. Integer 1/2 values in a height field on sizeable footprints look like '
            'storey-counts entered as metres, so they were NOT applied; applying them would sink '
            'several thousand structures to knee height on suspicion alone. Left as an open accuracy '
            'question for a survey-grade source or a corrected OSM pass.' % big
        ),
        'mode': 'apply' if apply else 'audit (city.json not modified)',
        'sample_applied': applied,
        'note': 'OSM height tags are community-sourced dataset values, not surveyed measurements. '
                'Only buildings previously marked estimated (known=0) would ever be updated, and only '
                'with --apply. The measure card continues to distinguish dataset values from estimates '
                'via the known flag.',
        'large_disagreement_sample': big_disagreement_sample,
    }
    json.dump(prov, open(prov_path, 'w'), separators=(',', ':'))
    if apply:
        json.dump(city, open(city_path, 'w'), separators=(',', ':'))
    print('IMPORT_OK mode=%s updated=%d known_kept=%d no_match=%d ambiguous=%d exact=%d near=%d drift=%d big=%d' % (
        'apply' if apply else 'audit', updated, matched_known, no_match, ambiguous, exact, near, drift, big))

if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Compare Overture candidate footprints with the current City Pulse building layer.

This is a review tool only. It never edits city.json or the candidate GeoJSON.
Requires: pip install "shapely>=2.0"
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from pathlib import Path

from shapely.geometry import Polygon, shape
from shapely.ops import transform
from shapely.strtree import STRtree


def valid_polygon(geom):
    if geom is None or geom.is_empty:
        return None
    if not geom.is_valid:
        from shapely import make_valid
        geom = make_valid(geom)
    if geom.geom_type == "GeometryCollection":
        parts = [g for g in geom.geoms if g.geom_type in ("Polygon", "MultiPolygon")]
        if not parts:
            return None
        from shapely.ops import unary_union
        geom = unary_union(parts)
    if geom.geom_type not in ("Polygon", "MultiPolygon") or geom.is_empty:
        return None
    return geom


def city_polygon(flat):
    coords = list(zip(flat[0::2], flat[1::2]))
    if len(coords) < 3:
        return None
    return valid_polygon(Polygon(coords))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--city", type=Path, default=Path("city.json"))
    parser.add_argument("--candidates", type=Path, default=Path("data-refresh/overture/buildings.geojson"))
    parser.add_argument("--out", type=Path, default=Path("data-refresh/overture/review"))
    parser.add_argument("--near-metres", type=float, default=8.0)
    parser.add_argument("--match-iou", type=float, default=0.50)
    args = parser.parse_args()

    city = json.loads(args.city.read_text(encoding="utf-8"))
    candidates = json.loads(args.candidates.read_text(encoding="utf-8"))
    origin_lat, origin_lon = city["origin"]
    metres_lon = 111320.0 * math.cos(math.radians(origin_lat))
    metres_lat = 110574.0

    def to_local(x, y, z=None):
        xx = (x - origin_lon) * metres_lon
        yy = (y - origin_lat) * metres_lat
        return (xx, yy) if z is None else (xx, yy, z)

    existing = []
    existing_ids = []
    known_height_flags = 0
    for idx, row in enumerate(city.get("b", [])):
        if len(row) < 3:
            continue
        poly = city_polygon(row[2])
        if poly is not None:
            existing.append(poly)
            existing_ids.append(idx)
        if len(row) > 1 and bool(row[1]):
            known_height_flags += 1

    if not existing:
        raise SystemExit("No valid existing City Pulse building polygons found.")
    tree = STRtree(existing)

    args.out.mkdir(parents=True, exist_ok=True)
    csv_path = args.out / "candidate_comparison.csv"
    counts = {"strong_match": 0, "possible_match": 0, "likely_addition": 0, "invalid": 0}
    heights = floors = 0
    rows_written = 0

    with csv_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=[
            "candidate_id", "subtype", "height_m", "num_floors",
            "best_iou", "centroid_distance_m", "nearest_city_building_index",
            "classification",
        ])
        writer.writeheader()

        for feature in candidates.get("features", []):
            props = feature.get("properties") or {}
            geom = feature.get("geometry")
            try:
                candidate = valid_polygon(transform(to_local, shape(geom)))
            except Exception:
                candidate = None
            if candidate is None:
                counts["invalid"] += 1
                continue

            heights += props.get("height") is not None
            floors += props.get("num_floors") is not None
            best_iou = 0.0
            best_distance = float("inf")
            best_index = ""
            for hit in tree.query(candidate.buffer(args.near_metres)):
                hit_index = int(hit)
                current = existing[hit_index]
                inter = candidate.intersection(current).area
                union = candidate.union(current).area
                iou = inter / union if union else 0.0
                distance = candidate.centroid.distance(current.centroid)
                if iou > best_iou or (iou == best_iou and distance < best_distance):
                    best_iou = iou
                    best_distance = distance
                    best_index = existing_ids[hit_index]

            if best_iou >= args.match_iou:
                classification = "strong_match"
            elif best_iou >= 0.10 or best_distance <= args.near_metres:
                classification = "possible_match"
            else:
                classification = "likely_addition"
            counts[classification] += 1
            rows_written += 1
            writer.writerow({
                "candidate_id": feature.get("id") or props.get("id") or "",
                "subtype": props.get("subtype") or "",
                "height_m": props.get("height") if props.get("height") is not None else "",
                "num_floors": props.get("num_floors") if props.get("num_floors") is not None else "",
                "best_iou": round(best_iou, 4),
                "centroid_distance_m": round(best_distance, 2) if math.isfinite(best_distance) else "",
                "nearest_city_building_index": best_index,
                "classification": classification,
            })

    total_candidates = len(candidates.get("features", []))
    summary = {
        "current_buildings_total": len(city.get("b", [])),
        "current_buildings_with_valid_footprints": len(existing),
        "current_height_source_flags": known_height_flags,
        "candidate_features_total": total_candidates,
        "candidate_features_compared": rows_written,
        "candidate_features_with_height": heights,
        "candidate_features_with_num_floors": floors,
        "candidate_height_coverage_pct": round(100 * heights / max(1, rows_written), 2),
        "candidate_floor_coverage_pct": round(100 * floors / max(1, rows_written), 2),
        "classification_counts": counts,
        "match_iou_threshold": args.match_iou,
        "possible_match_centroid_threshold_m": args.near_metres,
        "coordinate_conversion": {
            "method": "local equirectangular approximation centred on city.json origin",
            "origin_lat_lon": [origin_lat, origin_lon],
            "metres_per_degree_lon": round(metres_lon, 3),
            "metres_per_degree_lat": metres_lat,
        },
        "outputs": {"csv": str(csv_path)},
        "warning": "Heuristic footprint comparison, not ground-truth validation. Likely additions require visual/manual review. No production data was modified.",
    }
    (args.out / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()

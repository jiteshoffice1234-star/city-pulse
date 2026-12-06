#!/usr/bin/env python3
"""Export a bounded Overture buildings candidate set for City Pulse review.

This intentionally DOES NOT overwrite city.json. Review and compare the
candidate GeoJSON before merging any footprint or height into production data.
Requires: pip install duckdb
"""
from __future__ import annotations
import json
from pathlib import Path
import duckdb

# City Pulse's existing data window, converted from its local metre offsets.
BOUNDS = {"west": 72.81445, "south": 19.25458, "east": 72.90545, "north": 19.33542}
OUT = Path("data-refresh/overture")
OUT.mkdir(parents=True, exist_ok=True)

con = duckdb.connect()
con.execute("INSTALL spatial; LOAD spatial;")
con.execute("INSTALL httpfs; LOAD httpfs;")
con.execute("SET s3_region='us-west-2';")
con.execute("ATTACH 'https://stac.overturemaps.org/latest.ddb' AS overture (READ_ONLY);")

w, s, e, n = (BOUNDS[k] for k in ("west", "south", "east", "north"))
query = f"""
SELECT
  id,
  ST_AsGeoJSON(geometry) AS geometry_json,
  height, num_floors, num_floors_underground,
  subtype, class, has_parts,
  facade_color, facade_material,
  roof_shape, roof_color, roof_material, roof_height,
  sources
FROM overture.building
WHERE bbox.xmin <= {e} AND bbox.xmax >= {w}
  AND bbox.ymin <= {n} AND bbox.ymax >= {s}
"""
rows = con.execute(query).fetchall()
cols = [d[0] for d in con.description]
features = []
height_count = floors_count = parts_count = 0
for row in rows:
    item = dict(zip(cols, row))
    geom = json.loads(item.pop("geometry_json"))
    props = {}
    for key, value in item.items():
        if value is not None:
            props[key] = value
    height_count += props.get("height") is not None
    floors_count += props.get("num_floors") is not None
    parts_count += bool(props.get("has_parts"))
    features.append({"type": "Feature", "id": props.get("id"), "geometry": geom, "properties": props})

collection = {"type": "FeatureCollection", "features": features}
(OUT / "buildings.geojson").write_text(json.dumps(collection, separators=(",", ":")))
summary = {
    "release": "latest.ddb (resolved at run time; pin a release before production)",
    "bounds_wsen": [w, s, e, n],
    "candidate_buildings": len(features),
    "with_height": height_count,
    "with_num_floors": floors_count,
    "with_building_parts_flag": parts_count,
    "height_coverage_pct": round(100 * height_count / max(1, len(features)), 2),
    "floors_coverage_pct": round(100 * floors_count / max(1, len(features)), 2),
    "warning": "Candidate source data only. Not independently validated. Do not replace city.json automatically.",
}
(OUT / "summary.json").write_text(json.dumps(summary, indent=2))
print(json.dumps(summary, indent=2))

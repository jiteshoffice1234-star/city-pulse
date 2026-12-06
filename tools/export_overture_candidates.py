#!/usr/bin/env python3
"""Export a bounded Overture buildings candidate set for City Pulse review.

This script deliberately DOES NOT overwrite city.json. It discovers the
available Overture schema at runtime, exports only fields that exist, and
preserves source provenance where available.

Requires: pip install duckdb
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import duckdb

# City Pulse's current geographic window (WGS84 longitude/latitude).
BOUNDS = {
    "west": 72.81445,
    "south": 19.25458,
    "east": 72.90545,
    "north": 19.33542,
}
OUT = Path("data-refresh/overture")

# Only these optional scalar attributes are copied when present in the
# currently published Overture schema. This avoids brittle SELECT failures
# when a field is renamed or absent in a release.
OPTIONAL_FIELDS = (
    "height",
    "num_floors",
    "class",
    "subtype",
    "roof_shape",
    "roof_material",
    "roof_color",
    "roof_height",
    "facade_material",
    "facade_color",
    "has_parts",
    "level",
)


def json_safe(value: Any) -> Any:
    """Convert DuckDB values (including nested structs) to JSON-safe values."""
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, (list, tuple)):
        return [json_safe(v) for v in value]
    if isinstance(value, dict):
        return {str(k): json_safe(v) for k, v in value.items()}
    # DuckDB may return Decimal, datetime, or extension-specific scalar types.
    if hasattr(value, "isoformat"):
        return value.isoformat()
    try:
        return float(value)
    except (TypeError, ValueError):
        return str(value)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect()
    try:
        con.execute("INSTALL spatial; LOAD spatial;")
        con.execute("INSTALL httpfs; LOAD httpfs;")
        con.execute("SET s3_region='us-west-2';")
        con.execute(
            "ATTACH 'https://stac.overturemaps.org/latest.ddb' "
            "AS overture (READ_ONLY);"
        )

        # Inspect the live view rather than assuming every release has the
        # exact same optional columns.
        schema_rows = con.execute(
            "DESCRIBE SELECT * FROM overture.building"
        ).fetchall()
        available = {row[0] for row in schema_rows}
        if not {"id", "geometry", "bbox"}.issubset(available):
            raise RuntimeError(
                "Overture building view is missing a required column. "
                f"Available columns: {sorted(available)}"
            )

        select_parts = [
            "id",
            "ST_AsGeoJSON(geometry) AS geometry_json",
        ]
        selected_optional = [f for f in OPTIONAL_FIELDS if f in available]
        select_parts.extend(selected_optional)
        if "names" in available:
            select_parts.append("names.primary AS building_name")
        if "sources" in available:
            select_parts.append("CAST(sources AS JSON) AS sources_json")

        w, s, e, n = (BOUNDS[k] for k in ("west", "south", "east", "north"))
        query = f"""
        SELECT {", ".join(select_parts)}
        FROM overture.building
        WHERE bbox.xmin <= {e} AND bbox.xmax >= {w}
          AND bbox.ymin <= {n} AND bbox.ymax >= {s}
        """
        cursor = con.execute(query)
        columns = [description[0] for description in cursor.description]
        rows = cursor.fetchall()

        features = []
        with_height = with_floors = with_sources = 0
        for row in rows:
            item = dict(zip(columns, row))
            geometry_text = item.pop("geometry_json")
            if not geometry_text:
                continue
            geometry = json.loads(geometry_text)
            props = {}
            for key, value in item.items():
                if key == "sources_json":
                    key = "sources"
                    value = json.loads(value) if isinstance(value, str) else value
                props[key] = json_safe(value)

            with_height += props.get("height") is not None
            with_floors += props.get("num_floors") is not None
            with_sources += bool(props.get("sources"))
            features.append({
                "type": "Feature",
                "id": props.get("id"),
                "geometry": geometry,
                "properties": props,
            })

        collection = {"type": "FeatureCollection", "features": features}
        (OUT / "buildings.geojson").write_text(
            json.dumps(collection, separators=(",", ":"), ensure_ascii=False),
            encoding="utf-8",
        )

        count = len(features)
        summary = {
            "release": "latest.ddb (resolved at run time; pin a release for production)",
            "bounds_wsen": [w, s, e, n],
            "candidate_buildings": count,
            "available_columns": sorted(available),
            "exported_optional_fields": selected_optional,
            "with_height": with_height,
            "with_num_floors": with_floors,
            "with_source_provenance": with_sources,
            "height_coverage_pct": round(100 * with_height / max(1, count), 2),
            "floors_coverage_pct": round(100 * with_floors / max(1, count), 2),
            "provenance_coverage_pct": round(100 * with_sources / max(1, count), 2),
            "warning": (
                "Candidate source data only. Not independently validated. "
                "Do not replace city.json automatically."
            ),
        }
        (OUT / "summary.json").write_text(
            json.dumps(summary, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        print(json.dumps(summary, indent=2, ensure_ascii=False))
    finally:
        con.close()


if __name__ == "__main__":
    main()

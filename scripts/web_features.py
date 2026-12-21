#!/usr/bin/env python3
"""Trims the `web-features` package's data.json into the table `lookup.browser_support` reads.

    npm pack web-features && tar xzf web-features-*.tgz
    python3 scripts/web_features.py package/data.json package/package.json

Writes backend/src/infra/agent/data/web-features.json: one row per feature with its Baseline status, the dates it became
Baseline, and the first release of each major browser that supports it. Run it again when web-features is bumped.
"""
import json
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "backend/src/infra/agent/data/web-features.json"
BROWSERS = ["chrome", "edge", "firefox", "safari"]


def baseline(status):
    return {"high": "widely", "low": "newly"}.get(status, "limited")


def main(data_path, package_path):
    data = json.load(open(data_path))
    version = json.load(open(package_path))["version"]
    rows = []
    for key, feature in sorted(data["features"].items()):
        kind = feature.get("kind", "feature")
        if kind == "moved":
            rows.append({"id": key, "moved_to": feature["redirect_target"]})
            continue
        if kind == "split":
            rows.append({"id": key, "moved_to": feature["redirect_targets"][0]})
            continue
        status = feature.get("status", {})
        support = status.get("support", {})
        row = {
            "id": key,
            "name": feature["name"],
            "baseline": baseline(status.get("baseline")),
            "support": {b: support[b] for b in BROWSERS if b in support},
        }
        if status.get("baseline_low_date"):
            row["low"] = status["baseline_low_date"].lstrip("≤")
        if status.get("baseline_high_date"):
            row["high"] = status["baseline_high_date"].lstrip("≤")
        spec = feature.get("spec")
        if spec:
            row["spec"] = spec[0]
        rows.append(row)
    OUT.write_text(json.dumps({"version": version, "features": rows}, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"{len(rows)} features from web-features {version} -> {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

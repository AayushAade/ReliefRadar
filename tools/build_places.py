"""Build backend/data/places.json from GeoNames (CC BY 4.0) plus the hand-checked list.

Usage: python tools/build_places.py <IN.txt from GeoNames>
"""
import json
import math
import re
import sys
import unicodedata
from pathlib import Path

from curated_places import DISTRICTS, PLACES

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "backend/data/places.json"
KEEP = {"PPL", "PPLL", "PPLX", "PPLQ", "PPLA", "PPLA2", "PPLA3", "PPLC", "LCTY", "ISL", "ADM3"}


def km(a, b):
    r = math.pi / 180
    x = (b[1] - a[1]) * r * math.cos((a[0] + b[0]) / 2 * r)
    return 6371 * math.hypot(x, (b[0] - a[0]) * r)


def ascii_name(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def main(src):
    rows = []
    with open(src, encoding="utf8") as fh:
        for line in fh:
            c = line.rstrip("\n").split("\t")
            if c[10] == "13" and (c[6] == "P" or c[7] in KEEP) and c[11] in DISTRICTS:
                rows.append(dict(name=ascii_name(c[1]), lat=float(c[4]), lon=float(c[5]), code=c[7],
                                 district=DISTRICTS[c[11]][0], pop=int(c[14] or 0),
                                 alt=[a for a in c[3].split(",") if re.search(r"[\u0900-\u097f\u0d00-\u0d7f]", a) or re.fullmatch(r"[A-Z][A-Za-z .'-]{3,}", a)]))
    out, used = [], []
    for name, district, latin, ml, hi, fallback in PLACES:
        spellings = [name, *filter(None, latin.split("|"))]
        found = [r for r in rows if r["district"] == district and r["name"].lower() in {s.lower() for s in spellings}]
        if fallback:
            found = [r for r in found if km((r["lat"], r["lon"]), fallback) < 9]
        best = max(found, key=lambda r: (r["code"].startswith("PPL"), r["pop"]), default=None)
        lat, lon = (best["lat"], best["lon"]) if best and not fallback else fallback or (None, None)
        if lat is None:
            print("no coordinates:", name)
            continue
        used.append((name.lower(), lat, lon))
        out.append(dict(name=name, lat=round(lat, 4), lon=round(lon, 4), district=district, tier=1,
                        pop=max([r["pop"] for r in found], default=0),
                        alt=sorted(set(spellings[1:]) | set(filter(None, ml.split("|"))) | set(filter(None, hi.split("|"))))))
    print(len(out), "curated;", sum(1 for p in PLACES if not p[5]), "located by GeoNames alone")
    seen = set()
    for r in sorted(rows, key=lambda r: -r["pop"]):
        key = (r["name"].lower(), r["district"])
        if key in seen or len(r["name"]) < 4:
            continue
        if any(n == r["name"].lower() and km((la, lo), (r["lat"], r["lon"])) < 12 for n, la, lo in used):
            continue
        seen.add(key)
        out.append(dict(name=r["name"], lat=round(r["lat"], 4), lon=round(r["lon"], 4), district=r["district"],
                        tier=2 if r["pop"] else 3, pop=r["pop"], alt=sorted(set(r["alt"]) - {r["name"]})[:8]))
    districts = {}
    gj = json.loads((ROOT / "backend/data/districts.geojson").read_text())
    for f in gj["features"]:
        pts = [p for poly in (f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]]) for p in poly[0]]
        area = cx = cy = 0
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            k = x0 * y1 - x1 * y0
            area += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k
        districts[f["properties"]["name"]] = (round(cy / 3 / area, 4), round(cx / 3 / area, 4))
    dl = [dict(name=n, lat=districts[n][0], lon=districts[n][1], alt=[*ml.split("|"), *hi.split("|"), *latin.split("|")]) for n, ml, hi, latin in DISTRICTS.values()]
    OUT.write_text(json.dumps(dict(source="GeoNames (CC BY 4.0) and hand-checked names", districts=dl, places=out), ensure_ascii=False, separators=(",", ":")))
    print(len(out), "places,", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1])

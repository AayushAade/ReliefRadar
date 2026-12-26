"""Build the place data for all of India from GeoNames (CC BY 4.0) and geoBoundaries (ODbL 1.0).

    python tools/build_places.py --name-districts <raw dir> <named.geojson>   # then build_boundaries.sh
    python tools/build_places.py <raw dir>

The raw dir holds in/IN.txt, admin1.txt and admin2.txt from GeoNames, adm2.geojson from geoBoundaries,
local_names.json from fetch_local_names.py (Wikidata, CC0),
and words.txt, a list of everyday English words that must not be read as village names.

Output: backend/data/places.json       states, districts and about eight thousand towns, held in memory
        backend/data/villages.sqlite.xz  every other populated place, looked up on disk
"""
import json
import lzma
import re
import sqlite3
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from curated_places import DISTRICTS as KERALA
from curated_places import PLACES
from india_names import DISTRICTS, IN_STATE, MORE, SHORT, STATES, UNNAMED, USUAL, VAGUE
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from reliefradar.geo import COMMON, fold, km  # noqa: E402

DATA = ROOT / "backend/data"
WEST, NORTH, STEP, SIZE = 68.0, 37.6, 0.01, (2980, 3140)
INDIC = re.compile(r"[\u0900-\u0dff]")


def plain(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).replace("’", "'").replace("‘", "'")


def rings(geometry):
    return geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]


def grid_of(features):
    """A picture of India in which each pixel holds the number of its district."""
    img = Image.new("I", SIZE, 0)
    draw = ImageDraw.Draw(img)
    for i, f in enumerate(features, 1):
        for poly in rings(f["geometry"]):
            draw.polygon([((x - WEST) / STEP, (NORTH - y) / STEP) for x, y in poly[0]], fill=i, outline=i)
    return np.asarray(img)


def cell(grid, lat, lon):
    x, y = int((lon - WEST) / STEP), int((NORTH - lat) / STEP)
    if not (6 <= x < SIZE[0] - 6 and 6 <= y < SIZE[1] - 6):
        return 0
    if grid[y, x]:
        return int(grid[y, x])
    near = [v for v in grid[y - 5 : y + 6, x - 5 : x + 6].ravel() if v]  # Harbours and islands just off the drawn coast.
    return int(Counter(near).most_common(1)[0][0]) if near else 0


def geonames(raw):
    with open(raw / "in/IN.txt", encoding="utf8") as fh:
        for line in fh:
            yield line.rstrip("\n").split("\t")


def name_districts(raw, out):
    shapes = json.loads((raw / "adm2.geojson").read_text())
    grid = grid_of(shapes["features"])
    codes = {c[0][3:]: plain(c[1]) for c in (line.split("\t") for line in open(raw / "admin1.txt", encoding="utf8")) if c[0].startswith("IN.")}
    votes = defaultdict(Counter)
    for c in geonames(raw):
        if c[6] == "P" and c[10] in codes and (i := cell(grid, float(c[4]), float(c[5]))):
            votes[i][codes[c[10]]] += 1
    fixed = {"Yanam": "Puducherry", "Mahe": "Puducherry"}
    for i, f in enumerate(shapes["features"], 1):
        old = f["properties"]["shapeName"].strip()
        state = fixed.get(old) or votes[i].most_common(1)[0][0]
        assert state in STATES, state
        name = "" if old == UNNAMED else IN_STATE.get((old, state)) or DISTRICTS.get(old, old)
        f["properties"] = {"name": name, "state": state, "old": old}
    Path(out).write_text(json.dumps(shapes))
    print(len(shapes["features"]), "districts in", len({f["properties"]["state"] for f in shapes["features"]}), "states ->", out)


def spellings(raw_names, name):
    """Other spellings worth keeping: Indian scripts, and Latin names long enough to be safe."""
    latin = {plain(a) for a in raw_names if re.fullmatch(r"[A-Z][A-Za-z .'-]{3,24}", plain(a))} - {name}
    known, keep = {fold(name)}, []
    for a in sorted(latin, key=len):
        if fold(a) not in known:
            known.add(fold(a))
            keep.append(a)
    return keep[:6] + sorted({a for a in raw_names if INDIC.search(a) and len(a) >= 2})[:30]


def middle(geometry):
    ring = max((p[0] for p in rings(geometry)), key=len)
    area = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:], strict=False):
        k = x0 * y1 - x1 * y0
        area, cx, cy = area + k, cx + (x0 + x1) * k, cy + (y0 + y1) * k
    return round(cy / 3 / area, 4), round(cx / 3 / area, 4)


def main(raw):
    shapes = json.loads((DATA / "districts.geojson").read_text())["features"]
    grid = grid_of(shapes)
    where = [(None, None)] + [(f["properties"]["name"], f["properties"]["state"]) for f in shapes]
    rows, admin2, votes = [], {}, defaultdict(Counter)
    local = json.loads((raw / "local_names.json").read_text())
    for c in geonames(raw):
        if c[7] == "ADM2":
            admin2[c[10], c[11]] = (plain(c[1]), c[3].split(",") + local.get(c[0], []))
        if c[6] != "P" or c[7] in ("PPLH", "PPLW", "PPLCH"):
            continue
        lat, lon = float(c[4]), float(c[5])
        if i := cell(grid, lat, lon):
            votes[i][c[10], c[11]] += 1
            rows.append((plain(c[1]).strip(), lat, lon, i, c[7], int(c[14] or 0), (c[3].split(",") if c[3] else []) + local.get(c[0], [])))

    # Districts: one record per name and state, with the spellings GeoNames knows when it is clearly the same district.
    districts, kerala = [], {v[0]: v for v in KERALA.values()}
    for i, f in enumerate(shapes, 1):
        p = f["properties"]
        if not p["name"]:
            continue
        code = votes[i].most_common(1)[0][0] if votes[i] else None
        other, alt = admin2.get(code, ("", []))
        short = re.sub(r"(?i)^district | (district|division)$", "", other)
        alts = [p["old"]] if p["old"] != p["name"] else []
        if fold(short) in (fold(p["name"]), fold(p["old"])) or fold(p["name"]) in {fold(plain(a)) for a in alt}:
            alts += [re.sub(r"(?i) district$| जिला$| ज़िला$| जिल्हा$| জেলা$| জিলা$| જિલ્લો$| જિલ્લા$| జిల్లా$| ಜಿಲ್ಲೆ$| மாவட்டம்$| ജില്ല$| ଜିଲ୍ଲା$| ਜ਼ਿਲ੍ਹਾ$", "", a) for a in spellings(alt, p["name"])]
        if p["name"] in kerala:
            _, ml, hi, latin = kerala[p["name"]]
            alts += [*ml.split("|"), *hi.split("|"), *latin.split("|")]
        lat, lon = middle(f["geometry"])
        districts.append(dict(name=p["name"], state=p["state"], lat=lat, lon=lon, alt=sorted({a for a in alts if a and a.lower() not in VAGUE and a != p["name"]})))

    # Towns checked by hand for the Kerala replay come first, with the coordinates we trust.
    towns, used = [], []
    by_name = defaultdict(list)
    for r in rows:
        if where[r[3]][1] == "Kerala":
            by_name[r[0].lower(), where[r[3]][0]].append(r)
    for name, district, latin, ml, hi, fallback in PLACES:
        words = [name, *filter(None, latin.split("|"))]
        found = [r for w in words for r in by_name.get((w.lower(), district), [])]
        if fallback:
            found = [r for r in found if km((r[1], r[2]), fallback) < 9]
        best = max(found, key=lambda r: r[5], default=None)
        lat, lon = fallback or (best[1], best[2])
        used.append((name.lower(), lat, lon))
        towns.append(dict(name=name, lat=round(lat, 4), lon=round(lon, 4), district=district, state="Kerala", tier=1, pop=max([r[5] for r in found], default=0), alt=sorted({*words[1:], *filter(None, ml.split("|")), *filter(None, hi.split("|"))})))

    seen, villages = set(), []
    for r in sorted(rows, key=lambda r: -r[5]):
        name, lat, lon, i, code, pop, alt = r
        district, state = where[i]
        if name in USUAL:
            name, alt = USUAL[name], [*alt, name]
        elif name != district and fold(district) in {fold(plain(a)) for a in alt if not INDIC.search(a)} and " " not in district:
            name, alt = district, [*alt, name]  # The town a district is named after takes the district's spelling.
        if len(fold(name)) < 3 or any(n == name.lower() and km((a, b), (lat, lon)) < 12 for n, a, b in used):
            continue
        if pop or code in ("PPLA", "PPLA2", "PPLA3", "PPLC"):
            if (name, district, state) in seen:
                continue
            seen.add((name, district, state))
            big = pop >= 20000 or code in ("PPLA", "PPLA2", "PPLC")
            towns.append(dict(name=name, lat=round(lat, 4), lon=round(lon, 4), district=district, state=state, tier=1 if big else 2, pop=pop, alt=spellings(alt, name) + (MORE.get(name, []) if big else [])))
        else:
            villages.append((fold(name), name, round(lat * 1e4), round(lon * 1e4), i))

    # Everyday words that are also place names somewhere in India.
    keys = {v[0] for v in villages} | {fold(n) for t in towns for n in [t["name"], *t["alt"]] if not INDIC.search(n)}
    words = {w for w in (raw / "words.txt").read_text().split() if fold(w) in keys}
    states = []
    for name, alt in STATES.items():
        pts = [middle(f["geometry"]) for f in shapes if f["properties"]["state"] == name]
        states.append(dict(name=name, lat=round(sum(p[0] for p in pts) / len(pts), 3), lon=round(sum(p[1] for p in pts) / len(pts), 3), alt=alt))
    (DATA / "places.json").write_text(json.dumps(dict(source="GeoNames (CC BY 4.0), geoBoundaries (ODbL 1.0), Wikidata (CC0) and hand-checked names", short=SHORT, states=states, districts=districts, places=towns, common=sorted(words - COMMON), checked=len(PLACES), villages=len(villages)), ensure_ascii=False, separators=(",", ":")))

    path = DATA / "villages.sqlite"
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.executescript("pragma page_size=4096; create table area (id integer primary key, district text, state text); create table v (key text, name text, lat int, lon int, area int);")
    db.executemany("insert into area values (?, ?, ?)", [(i, *where[i]) for i in range(1, len(where))])
    db.executemany("insert into v values (?, ?, ?, ?, ?)", sorted(set(villages)))
    db.executescript("create index v_key on v (key); analyze; vacuum;")
    db.close()
    raw_size = path.stat().st_size
    Path(f"{path}.xz").write_bytes(lzma.compress(path.read_bytes(), preset=9))
    path.unlink()
    print(len(states), "states,", len(districts), "districts,", len(towns), "towns,", len(villages), "villages;", len(words), "everyday words")
    print((DATA / "places.json").stat().st_size // 1024, "KB towns,", raw_size >> 20, "MB villages,", Path(f"{path}.xz").stat().st_size >> 20, "MB compressed")


if __name__ == "__main__":
    if sys.argv[1] == "--name-districts":
        name_districts(Path(sys.argv[2]), sys.argv[3])
    else:
        main(Path(sys.argv[1]))

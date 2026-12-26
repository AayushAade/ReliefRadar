"""Turn elevation tiles into one small texture for the 3D model of India on the landing page.

Usage: python tools/build_terrain.py <tile cache from fetch_dem.py> [preview.png]

Output: frontend/public/geo/terrain.webp (lossless), rows and columns evenly spaced in latitude and longitude
  red (low 7 bits), green  elevation in metres + 100, times 2. Above 300 m it is rounded to 4 m, which keeps the file small
  red (top bit)            a state border runs here
  blue                     distance to India's border: 128 on the line, higher inside, lower outside
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
GEO = ROOT / "frontend/public/geo"
W, S, E, N = 67.4, 6.2, 97.9, 37.5
Z, H = 7, 1024


def merc(lat):
    return math.asinh(math.tan(math.radians(lat)))


def edge_distance(mask, reach):
    """Distance in pixels to the nearest pixel of the other kind, by growing outwards one step at a time."""
    out = np.full(mask.shape, reach, float)
    grown = mask.copy()
    for step in range(1, reach):
        g = grown.copy()
        g[1:] |= grown[:-1]
        g[:-1] |= grown[1:]
        g[:, 1:] |= grown[:, :-1]
        g[:, :-1] |= grown[:, 1:]
        out[g & ~grown] = step
        grown = g
    out[mask] = 0
    return out


def polygons(name):
    g = json.loads((GEO / name).read_text())
    for geom in [f["geometry"] for f in g["features"]] if g["type"] == "FeatureCollection" else g["geometries"]:
        yield from geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]


def main(cache, preview=None):
    tiles = {tuple(map(int, p.stem.split("_")[1:])): p for p in Path(cache).glob(f"{Z}_*.png")}
    xs, ys = sorted({k[0] for k in tiles}), sorted({k[1] for k in tiles})
    big = np.zeros((len(ys) * 256, len(xs) * 256), np.float32)
    for (x, y), p in tiles.items():
        a = np.asarray(Image.open(p).convert("RGB"), np.float32)
        big[(y - ys[0]) * 256 : (y - ys[0] + 1) * 256, (x - xs[0]) * 256 : (x - xs[0] + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    n = 2**Z * 256
    width = round(H * (E - W) * math.cos(math.radians((N + S) / 2)) / (N - S))
    left, right = ((lon + 180) / 360 * n - xs[0] * 256 for lon in (W, E))
    top, bottom = ((1 - merc(lat) / math.pi) / 2 * n - ys[0] * 256 for lat in (N, S))
    tall = 1500  # The tiles stretch towards the north, so rows are picked again at even steps of latitude.
    crop = np.asarray(Image.fromarray(big).resize((width, tall), Image.LANCZOS, box=(left, top, right, bottom)), float)
    lats = N - (np.arange(H) + 0.5) / H * (N - S)
    row = (np.array([merc(v) for v in lats]) - merc(N)) / (merc(S) - merc(N)) * tall - 0.5
    lo = np.clip(np.floor(row).astype(int), 0, tall - 2)
    t = np.clip(row - lo, 0, 1)[:, None]
    h = np.clip(crop[lo] * (1 - t) + crop[lo + 1] * t, -90, 8600)

    def draw(name, **look):
        img = Image.new("L", (width, H))
        pen = ImageDraw.Draw(img)
        for poly in polygons(name):
            ring = [((a - W) / (E - W) * width, (N - b) / (N - S) * H) for a, b in poly[0]]
            pen.polygon(ring, **look)
        return np.asarray(img) > 0

    inside, states = draw("india.geojson", fill=255), draw("states.geojson", outline=255)
    d = np.where(inside, edge_distance(~inside, 127), -edge_distance(inside, 127))
    v = np.round((np.where(h > 300, np.round(h / 4) * 4, h) + 100) * 2).astype(int)
    v = np.where(d < -60, 200, v)  # Far from India nothing is drawn, so nothing is stored.
    out = np.dstack([(v >> 8) | np.where(states & (d > 3), 128, 0), v & 255, np.clip(128 + d, 0, 255)]).astype(np.uint8)
    path = GEO / "terrain.webp"
    Image.fromarray(out).save(path, lossless=True, quality=100, method=6)
    meta = {"west": W, "south": S, "east": E, "north": N, "width": width, "height": H, "maxElevation": round(float(h[inside].max()))}
    (GEO / "terrain.json").write_text(json.dumps(meta))
    low = inside & (h < 20)
    print(meta, path.stat().st_size // 1024, "KB; share of India below 20 m: %.1f%%" % (100 * low.sum() / inside.sum()))
    if preview:
        shade = np.clip((np.maximum(h, 0) / 6000) ** 0.5 * 255, 0, 255)
        rgb = [np.where(states, 200, np.where(low, a, np.where(inside, shade, shade / 3))) for a in (40, 140, 255)]
        Image.fromarray(np.dstack(rgb).astype(np.uint8)).save(preview)


main(*sys.argv[1:])

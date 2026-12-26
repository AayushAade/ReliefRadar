"""Turn elevation tiles into one small texture for the 3D model on the landing page.

Usage: python tools/build_terrain.py <tile cache from fetch_dem.py>

Output: frontend/public/geo/terrain.webp (lossless)
  red, green  elevation in metres + 100, times 10, as a 16-bit number
  blue        distance to the Kerala border: 128 on the line, higher inside, lower outside
"""
import json, math, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
W, S, E, N = 74.55, 8.05, 77.75, 12.95
Z, H = 9, 1024


def merc(lat):
    return math.asinh(math.tan(math.radians(lat)))


def edge_distance(mask, reach):
    """Distance in pixels to the nearest pixel of the other kind, by growing outwards one step at a time."""
    out = np.full(mask.shape, reach, float)
    grown = mask.copy()
    for step in range(1, reach):
        g = grown.copy()
        g[1:] |= grown[:-1]; g[:-1] |= grown[1:]; g[:, 1:] |= grown[:, :-1]; g[:, :-1] |= grown[:, 1:]
        out[g & ~grown] = step
        grown = g
    out[mask] = 0
    return out


def main(cache):
    tiles = {tuple(map(int, p.stem.split("_")[1:])): p for p in Path(cache).glob(f"{Z}_*.png")}
    xs, ys = sorted({k[0] for k in tiles}), sorted({k[1] for k in tiles})
    big = np.zeros((len(ys) * 256, len(xs) * 256))
    for (x, y), p in tiles.items():
        a = np.asarray(Image.open(p).convert("RGB"), float)
        big[(y - ys[0]) * 256 : (y - ys[0] + 1) * 256, (x - xs[0]) * 256 : (x - xs[0] + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    n = 2**Z * 256
    px = lambda lon: (lon + 180) / 360 * n - xs[0] * 256
    py = lambda lat: (1 - merc(lat) / math.pi) / 2 * n - ys[0] * 256
    width = round(H * (px(E) - px(W)) / (py(S) - py(N)))
    crop = Image.fromarray(big.astype(np.float32)).resize((width, H), Image.LANCZOS, box=(px(W), py(N), px(E), py(S)))
    h = np.clip(np.asarray(crop, float), -90, 3000)
    img = Image.new("L", (width, H)); draw = ImageDraw.Draw(img)
    sx, sy = width / (px(E) - px(W)), H / (py(S) - py(N))
    g = json.loads((ROOT / "frontend/public/geo/kerala.geojson").read_text())
    geoms = [f["geometry"] for f in g["features"]] if g["type"] == "FeatureCollection" else g.get("geometries", [g])
    for geom in geoms:
        for poly in geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]:
            draw.polygon([((px(a) - px(W)) * sx, (py(b) - py(N)) * sy) for a, b in poly[0]], fill=255)
    inside = np.asarray(img) > 0
    d = np.where(inside, edge_distance(~inside, 127), -edge_distance(inside, 127))
    v = np.round((h + 100) * 10).astype(int)
    out = np.dstack([v >> 8, v & 255, np.clip(128 + d, 0, 255)]).astype(np.uint8)
    path = ROOT / "frontend/public/geo/terrain.webp"
    Image.fromarray(out).save(path, lossless=True, quality=100, method=6)
    meta = {"west": W, "south": S, "east": E, "north": N, "width": width, "height": H, "maxElevation": round(float(h[inside].max()))}
    (ROOT / "frontend/public/geo/terrain.json").write_text(json.dumps(meta))
    low = inside & (h < 10)
    print(meta, path.stat().st_size // 1024, "KB; share of Kerala below 10 m: %.1f%%" % (100 * low.sum() / inside.sum()))
    shade = np.clip((np.maximum(h, 0) / 2200) ** 0.5 * 255, 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([np.where(low, 40, shade), np.where(low, 140, shade), np.where(low, 255, np.where(inside, shade, shade // 3))]).astype(np.uint8)).save(sys.argv[2]) if len(sys.argv) > 2 else None


main(sys.argv[1])

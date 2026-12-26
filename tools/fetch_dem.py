"""Download the elevation tiles that cover Kerala (AWS Terrain Tiles, Terrarium encoding).

Usage: python tools/fetch_dem.py <cache dir>
"""
import concurrent.futures as cf
import math
import sys
import urllib.request
from pathlib import Path

W, S, E, N, Z = 74.6, 8.0, 77.7, 13.0, 9


def tile(lon, lat, z=Z):
    n = 2**z
    r = math.radians(lat)
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(r)) / math.pi) / 2 * n)


def fetch(job):
    x, y, out = job
    path = out / f"{Z}_{x}_{y}.png"
    if not path.exists():
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png"
        path.write_bytes(urllib.request.urlopen(url, timeout=30).read())
    return path


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    x0, y0 = tile(W, N)
    x1, y1 = tile(E, S)
    jobs = [(x, y, out) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    with cf.ThreadPoolExecutor(12) as pool:
        print(len(list(pool.map(fetch, jobs))), "tiles", (x0, y0), (x1, y1))

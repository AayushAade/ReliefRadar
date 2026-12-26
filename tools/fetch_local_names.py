"""Fetch how each Indian town and district is written in eleven Indian languages, from Wikidata (CC0).

GeoNames lacks many of these: it had no Odia spelling of Bhubaneswar. Run before build_places.py.

    python tools/fetch_local_names.py <raw dir>     # writes <raw dir>/local_names.json
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

LANGUAGES = '"hi","mr","ml","ta","te","kn","bn","as","or","gu","pa"'
QUERY = "SELECT ?id ?name WHERE {{ VALUES ?id {{ {ids} }} ?place wdt:P1566 ?id; rdfs:label ?name. FILTER(LANG(?name) IN ({languages})) }}"


def ask(ids: list[str]) -> list[tuple[str, str]]:
    body = urllib.parse.urlencode({"query": QUERY.format(ids=" ".join(f'"{i}"' for i in ids), languages=LANGUAGES)}).encode()
    request = urllib.request.Request("https://query.wikidata.org/sparql", body, {"Accept": "application/sparql-results+json", "User-Agent": "place-names/1.0"})
    for wait in (3, 10, 20, 0):
        try:
            with urllib.request.urlopen(request, timeout=60) as r:  # noqa: S310
                return [(row["id"]["value"], row["name"]["value"]) for row in json.load(r)["results"]["bindings"]]
        except OSError as e:
            if not wait:
                raise
            print("trying again:", e)
            time.sleep(wait)
    return []


def main(raw: Path) -> None:
    ids = []
    with open(raw / "in/IN.txt", encoding="utf8") as rows:
        for c in (line.rstrip("\n").split("\t") for line in rows):
            if c[7] == "ADM2" or (c[6] == "P" and (int(c[14] or 0) or c[7] in ("PPLA", "PPLA2", "PPLA3", "PPLC"))):
                ids.append(c[0])
    names = defaultdict(set)
    with ThreadPoolExecutor(4) as pool:
        for found in pool.map(ask, [ids[i : i + 400] for i in range(0, len(ids), 400)]):
            for i, name in found:
                names[i].add(re.sub(r"\s*[(,].*$", "", name).strip())
    (raw / "local_names.json").write_text(json.dumps({i: sorted(n) for i, n in names.items()}, ensure_ascii=False))
    print(f"{len(ids):,} places asked for, {len(names):,} answered, {sum(map(len, names.values())):,} spellings")


if __name__ == "__main__":
    main(Path(sys.argv[1]))

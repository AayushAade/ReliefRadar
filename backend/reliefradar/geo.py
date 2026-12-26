"""Find where a message is about: map coordinates, then place names, then districts."""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from rapidfuzz import fuzz, process

from .models import Location, Span

DATA = Path(__file__).resolve().parent.parent / "data"
BOUNDS = (8.1, 74.8, 12.9, 77.5)  # south, west, north, east

DECIMAL = re.compile(r"(?<![\d.])(\d{1,2}\.\d{3,8})\s*°?\s*[NnEe]?\s*[,/ ]\s*(\d{2}\.\d{3,8})(?!\d)")
DEGREES = re.compile(r"(\d{1,2})\s*°\s*(\d{2})\s*['′’]?\s*(\d{2}(?:\.\d+)?)\s*[\"″”]?\s*N\W{0,3}(\d{2})\s*°\s*(\d{2})\s*['′’]?\s*(\d{2}(?:\.\d+)?)\s*[\"″”]?\s*E", re.IGNORECASE)
PIN = "[map pin]"

LATIN = re.compile(r"[A-Za-z][A-Za-z']*")
INDIC = re.compile(r"[\u0900-\u097f\u0d00-\u0d7f\u200c\u200d]+")
CUE = re.compile(r"(?:\b(?:in|at|near|from|to|around|of|village|town|area|location|place|via)|[@#,:\-(])\s*$", re.IGNORECASE)

# English and social-media words that are also village names somewhere in Kerala.
COMMON = set(
    """
    after also antony anyone army arun bangalore batteries battery been before bengaluru boat bridge call camp
    central chennai children church city college colony come coorg days delhi district east eloor estate
    everyone family flood floods floor food from garden general give goa group have help hill hills hospital
    hours house india joseph junction just kadavu kalady kalam kara karnataka kerala know kodagu kumar lake
    like madikeri main make mala manali mannar many market mathew menon mohan more most mukkam mumbai mysore
    nadu nagar nair national navy near need north office only ooty over padam pala pamba people place please
    police pump raj ravi reach relief rescue river road room safe save school send share sharing some someone
    south spread state station stay store take taluk tamil team temple that them they this thomas time town
    under urgent varkey very village ward water were west will with women
    """.split()
)


# Broad areas lose to any village named inside them.
REGIONS = {"Kuttanad"}
# Names of relief groups that contain a town name.
GROUPS = re.compile(r"anbodu ?kochi", re.I)
# Malayalam case endings when typed in Latin letters: "Aluvayil" means "in Aluva".
ENDINGS = re.compile(r"(?:yilulla|yileku|yil|yile|ilulla|il|ile|ilu|th|thu|ttu)$")


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    p = math.pi / 180
    h = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def fold(word: str) -> str:
    """Collapse the usual spelling variants of Malayalam names in Latin letters."""
    s = re.sub(r"[^a-z]", "", word.lower())
    for a, b in (("zh", "z"), ("oo", "u"), ("ee", "i"), ("aa", "a"), ("ou", "u"), ("th", "t"), ("dh", "d"), ("bh", "b"), ("ph", "f"), ("ch", "c"), ("sh", "s"), ("ck", "k"), ("w", "v")):
        s = s.replace(a, b)
    s = re.sub(r"(.)\1+", r"\1", s)
    return re.sub(r"y$", "i", s)


CHILLU = str.maketrans({"ർ": "ര", "ൽ": "ല", "ൾ": "ള", "ൺ": "ണ", "ൻ": "ന", "\u200c": None, "\u200d": None, "़": None, "ँ": "ं"})


def stem(name: str) -> str:
    """The unchanging start of an Indic name, so case endings still match."""
    s = name.translate(CHILLU)
    return s[:-1] if s and s[-1] in "്ംु" else s


@dataclass
class Place:
    name: str
    lat: float
    lon: float
    district: str
    tier: int
    pop: int
    alt: list[str] = field(default_factory=list)


@dataclass
class Hit:
    place: Place
    start: int
    end: int
    score: float


class Gazetteer:
    def __init__(self, path: Path = DATA / "places.json", shapes: Path = DATA / "districts.geojson"):
        raw = json.loads(path.read_text(encoding="utf8"))
        self.districts = [Place(d["name"], d["lat"], d["lon"], d["name"], 0, 0, d["alt"]) for d in raw["districts"]]
        self.places = [Place(**p) for p in raw["places"]]
        # Drop a GeoNames record that only repeats a district or a hand-checked town under another spelling.
        taken = {fold(n): (0.0, 0.0) for d in self.districts for n in [d.name, *d.alt] if LATIN.match(n)}
        taken |= {fold(n): (p.lat, p.lon) for p in self.places if p.tier == 1 for n in [p.name, *p.alt] if LATIN.match(n)}
        self.places = [p for p in self.places if p.tier == 1 or not (at := taken.get(fold(p.name))) or (at != (0.0, 0.0) and km(at, (p.lat, p.lon)) > 12)]
        self.latin: dict[str, list[Place]] = {}
        self.indic: dict[str, list[tuple[str, Place]]] = {}
        for p in [*self.districts, *self.places]:
            for name in [p.name, *p.alt]:
                if LATIN.match(name):
                    self.latin.setdefault(fold(name), []).append(p)
                elif name and len(stem(name)) >= 3:
                    self.indic.setdefault(stem(name)[:2], []).append((stem(name), p))
        self.fuzzy = sorted({fold(n) for p in [*self.districts, *self.places] if p.tier <= 1 for n in [p.name, *p.alt] if LATIN.match(n) and len(fold(n)) >= 6})
        self.names = {w.lower() for p in [*self.districts, *self.places] if p.tier <= 2 for n in [p.name, *p.alt] for w in LATIN.findall(n) if len(w) > 3}
        self.shapes = []
        for f in json.loads(shapes.read_text())["features"]:
            g = f["geometry"]
            polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
            self.shapes.append((f["properties"]["name"], [poly[0] for poly in polys]))

    # -- lookups -------------------------------------------------------------

    def district_at(self, lat: float, lon: float) -> str | None:
        for name, rings in self.shapes:
            for ring in rings:
                inside = False
                for (x0, y0), (x1, y1) in zip(ring, ring[1:], strict=False):
                    if (y0 > lat) != (y1 > lat) and lon < (x1 - x0) * (lat - y0) / (y1 - y0) + x0:
                        inside = not inside
                if inside:
                    return name
        return None

    def nearest(self, lat: float, lon: float) -> Place:
        near = [p for p in self.places if p.tier <= 2]
        return min(near, key=lambda p: km((lat, lon), (p.lat, p.lon)))

    def search(self, query: str, limit: int = 8) -> list[Place]:
        """Name search for the operator's "set location" box."""
        q = fold(query)
        if not q:
            s = stem(query.strip())
            return [p for name, p in self.indic.get(s[:2], []) if name.startswith(s)][:limit] if s else []
        found = [(p.tier, -p.pop, p.name, p) for p in self.places if fold(p.name).startswith(q) or any(LATIN.match(a) and fold(a).startswith(q) for a in p.alt)]
        return [f[-1] for f in sorted(found, key=lambda f: f[:3])[:limit]]

    # -- reading a message ----------------------------------------------------

    def _hits(self, text: str) -> list[Hit]:
        hits: list[Hit] = []
        text = GROUPS.sub(lambda m: " " * len(m.group()), text)
        words = [(m.group(), m.start(), m.end()) for m in LATIN.finditer(text)]
        # Hashtags such as #ChengannurNeedsHelp hold several words.
        split = []
        for w, s, _ in words:
            if re.search(r"[a-z][A-Z]", w):
                split += [(m.group(), s + m.start(), s + m.end()) for m in re.finditer(r"[A-Z]?[a-z]+|[A-Z]+(?![a-z])", w)]
            else:
                split.append((w, s, s + len(w)))
        n = len(split)
        for i in range(n):
            for size in (3, 2, 1):
                if i + size > n:
                    continue
                part = split[i : i + size]
                if any(text[a[2] : b[1]].strip(" -.") for a, b in zip(part, part[1:], strict=False)):
                    continue
                phrase, start, end = " ".join(p[0] for p in part), part[0][1], part[-1][2]
                key = fold(phrase)
                if len(key) < 3:
                    continue
                cue = bool(CUE.search(text[max(0, start - 14) : start]))
                capital = phrase[0].isupper()
                for p in self.latin.get(key, []):
                    if phrase.lower() in COMMON and not (p.tier <= 1 and capital and cue):
                        continue
                    base = {0: 60, 1: 80, 2: 48, 3: 20}[p.tier] + min(math.log10(p.pop + 1) * 2, 12) + (8 if size > 1 else 0) + min(len(key), 10)
                    base += (14 if cue else 0) + (8 if capital else -10)
                    hits.append(Hit(p, start, end, base))
                if size == 1 and key not in self.latin and len(phrase) >= 7 and ENDINGS.search(phrase.lower()):
                    base = fold(ENDINGS.sub("", phrase.lower()))
                    ends = [p for p in self.latin.get(base, []) if p.tier <= 1 and len(base) >= 4]
                    hits += [Hit(p, start, end, 84 if p.tier else 60) for p in ends]
                    if ends:
                        continue
                if size == 1 and len(key) >= 6 and key not in self.latin and (cue or capital) and phrase.lower() not in COMMON:
                    best = process.extractOne(key, self.fuzzy, scorer=fuzz.ratio, score_cutoff=88)
                    if best and best[0][0] == key[0]:
                        for p in self.latin[best[0]]:
                            if p.tier <= 1:
                                hits.append(Hit(p, start, end, 58 + (10 if cue else 0) + (6 if capital else 0)))
        for m in INDIC.finditer(text):
            token = m.group().translate(CHILLU)
            for name, p in self.indic.get(token[:2], []):
                if " " in name:
                    whole = text[m.start() :].translate(CHILLU)
                    ok, length = whole.startswith(name), len(name)
                else:
                    ok, length = token.startswith(name) and len(token) - len(name) <= 7, len(m.group())
                if ok:
                    hits.append(Hit(p, m.start(), min(m.start() + max(length, len(m.group())), len(text)), {0: 66, 1: 90, 2: 60, 3: 30}[p.tier] + min(len(name), 10)))
        return hits

    def locate(self, text: str, coordinates: tuple[float, float] | None = None) -> tuple[Location, Span | None]:
        hits = self._hits(text)
        if coordinates:
            lat, lon = coordinates
            near = self.nearest(lat, lon)
            named = max((h for h in hits if h.place.tier > 0 and km((h.place.lat, h.place.lon), coordinates) < 12), key=lambda h: h.score, default=None)
            place = named.place if named else near
            at = text.find(PIN)
            span = Span(start=at, end=at + len(PIN), kind="place") if at >= 0 else None
            return Location(name=place.name, district=self.district_at(lat, lon) or place.district, lat=round(lat, 4), lon=round(lon, 4), precision="gps", radius_km=0.1), span
        # "Idukki" alone is the district, even though a small town shares the name.
        names = {d.name for d in self.districts}
        hits = [h for h in hits if h.place.tier < 2 or h.place.name not in names]
        for h in hits:
            h.score -= 30 if h.place.name in REGIONS else 0
        if not hits:
            return Location(), None
        districts = {h.place.district for h in hits if h.place.tier == 0}
        towns = [h for h in hits if h.place.tier == 1]
        for h in hits:
            if h.place.tier == 0:
                continue
            if districts:
                h.score += 22 if h.place.district in districts else -30
            anchor = [t for t in towns if t.start != h.start]
            if h.place.tier >= 2 and anchor:
                h.score += 26 if min(km((t.place.lat, t.place.lon), (h.place.lat, h.place.lon)) for t in anchor) < 14 else -20
        local = [h for h in hits if h.place.tier > 0 and h.score >= (50 if h.place.name in REGIONS else 62)]
        if local:
            top = max(h.score for h in local)
            # When a small place and its town are both named, the smaller one is the more exact answer.
            best = max((h for h in local if h.score >= top - 12), key=lambda h: (h.place.tier >= 2 and h.score >= 74, h.score))
            p = best.place
            return (
                Location(name=p.name, district=p.district, lat=p.lat, lon=p.lon, precision="place", radius_km=3 if p.tier == 1 else 1.5),
                Span(start=best.start, end=best.end, kind="place"),
            )
        wide = [h for h in hits if h.place.tier == 0]
        if wide:
            best = max(wide, key=lambda h: h.score)
            p = best.place
            return Location(name=p.name, district=p.name, lat=p.lat, lon=p.lon, precision="district", radius_km=25), Span(start=best.start, end=best.end, kind="place")
        return Location(), None


def read_coordinates(text: str) -> tuple[tuple[float, float] | None, str]:
    """Pull coordinates out of the text and replace them with a marker, so exact homes are not displayed."""
    south, west, north, east = BOUNDS
    for pattern in (DEGREES, DECIMAL):
        for m in pattern.finditer(text):
            g = [float(x) for x in m.groups()]
            lat, lon = (g[0] + g[1] / 60 + g[2] / 3600, g[3] + g[4] / 60 + g[5] / 3600) if len(g) == 6 else (g[0], g[1])
            if south <= lat <= north and west <= lon <= east:
                return (lat, lon), text[: m.start()] + PIN + text[m.end() :]
    return None, text


@lru_cache
def gazetteer() -> Gazetteer:
    return Gazetteer()

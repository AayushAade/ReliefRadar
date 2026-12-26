"""Find where in India a message is about: map coordinates, then place names, then districts and states.

India has 986 places called Rampur. A name alone is therefore not a location: the reader looks for a state, a
district or a nearby town in the same message, and says it is unsure when nothing settles the question.
"""

from __future__ import annotations

import json
import lzma
import math
import os
import re
import sqlite3
import threading
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from rapidfuzz import fuzz, process

from .config import settings
from .models import Location, Span
from .scripts import INDIC, latin, script_of, without_endings

DATA = Path(__file__).resolve().parent.parent / "data"
BOUNDS = (6.4, 68.0, 37.2, 97.6)  # south, west, north, east

DECIMAL = re.compile(r"(?<![\d.])(\d{1,2}\.\d{3,8})\s*°?\s*[NnEe]?\s*[,/ ]\s*(\d{2}\.\d{3,8})(?!\d)")
DEGREES = re.compile(r"(\d{1,2})\s*°\s*(\d{2})\s*['′’]?\s*(\d{2}(?:\.\d+)?)\s*[\"″”]?\s*N\W{0,3}(\d{2})\s*°\s*(\d{2})\s*['′’]?\s*(\d{2}(?:\.\d+)?)\s*[\"″”]?\s*E", re.IGNORECASE)
PIN = "[map pin]"

LATIN = re.compile(r"[A-Za-z][A-Za-z']*")
CUE = re.compile(r"(?:\b(?:in|at|near|from|to|around|of|village|town|area|location|place|via|taluk[a]?|tehsil|block|mein|me)|[@#,:\-(])\s*$", re.IGNORECASE)
AFTER = re.compile(r"^\s*,?\s*(?:village|town|taluk[a]?|tehsil|block|mandal|mein|me|gaon|gram|ke paas)\b", re.IGNORECASE)
DISTRICT_WORD = re.compile(r"^\s*(?:dist(?:rict|t)?\b|zilla\b|zila\b|jila\b|जिल|ज़िल|जिल्ह|ജില്ല|জেলা|জিলা|જિલ્લ|ಜಿಲ್ಲ|జిల్లా|மாவட்ட|ଜିଲ୍ଲା|ਜ਼ਿਲ੍ਹ)", re.IGNORECASE)
# Words that follow a place name in Hindi, Marathi and Punjabi. Other languages join the ending to the name.
POSTPOSITION = re.compile(r"^\s*(?:में|मे|के पास|के निकट|से|जिल|ज़िल|शहर|गांव|गाँव|ग्राम|कस्बे|इलाके|मध्ये|येथे|जवळ|ਵਿੱਚ|ਵਿਚ|ਦੇ ਨੇੜੇ|ਪਿੰਡ)")
VILLAGE_WORD = re.compile(r"(?:गांव|गाँव|ग्राम|पंचायत|ਪਿੰਡ|গ্রাম|গাঁও|ગામ|గ్రామం|ಗ್ರಾಮ|கிராம|ଗ୍ରାମ)")

# English and social-media words that are also place names somewhere in India.
COMMON = set(
    """
    after also antony anyone army arun bangalore batteries battery been before bengaluru boat bridge call camp
    central chennai children church city college colony come coorg days delhi district east eloor estate
    everyone family flood gali gaya floods floor food from garden general give goa group have help hill hills hospital
    hours house india joseph junction just kadavu kalady kalam kara karnataka kerala know kodagu kumar lake
    like madikeri main make mala manali mandi mannar many market mathew menon mohan more most mukkam mumbai mysore
    nadi nadu nagar nair national navy near need north office only ooty over padam pala pamba people place please
    police pump pura puri raj ravi reach relief rescue river road room safe sagar save school send share sharing some someone
    south spread state station stay store take taluk tamil team temple that them they this thomas time town
    under urgent varkey very village ward water were west will with women
    """.split()
)
# Real cities that must not be lost to the list above.
CITIES = {"bangalore", "bengaluru", "chennai", "delhi", "goa", "mumbai", "mysore", "manali", "ooty", "coorg", "madikeri", "pala", "mala", "mannar", "eloor", "kalady", "mukkam", "pamba", "gaya", "puri", "mandi", "sagar"}
# Hindi, Marathi and Bengali words that sound like a town: "gaya" is also "went", "puri" is also "whole".
SOUNDS_LIKE = set("संभल गया गयी गई पूरी पूरा पुरी सागर मंडी बड़ी बाली राम दमन पाली नाव घर पानी लोग मदद बाढ़ दवा खाना बच्चे छत सड़क नदी पुल रात दिन कल आज अब यहाँ यहां वहां वहाँ हम मेरे मेरी हमारे कोई कुछ बहुत जल्दी तुरंत कृपया भेजो भेजें करो करें चाहिए बंद है हैं था थे गांव गाँव जिला शहर पास मरीज दादी दादा माता पिता नानी परिवार पहली दूसरी मंजिल मंज़िल पर से में के का की को और भी तक नहीं".split())
# Common words of eleven languages that sound like some town: Bengali "send" is spelt almost like Patan in Gujarat.
EVERYDAY = frozenset(w for w in (DATA / "everyday_words.txt").read_text(encoding="utf8").splitlines() if not w.startswith("#")) if (DATA / "everyday_words.txt").exists() else frozenset()
# "Near", in the languages that write it as its own word after a place name.
NEARBY = re.compile(r"^\s*(?:কাছে|নিকট|ওচৰ|પાસે|નજીક|ପାଖ|ନିକଟ|அருக|பக்க|దగ్గర|సమీప|ಬಳಿ|ಹತ್ತಿರ|അടുത്ത|സമീപ)")
# Where each script is the everyday one on signs and phones.
HOME = {
    "beng": {"West Bengal", "Assam", "Tripura", "Manipur"},
    "gujr": {"Gujarat", "Dadra and Nagar Haveli and Daman and Diu"},
    "orya": {"Odisha"},
    "taml": {"Tamil Nadu", "Puducherry"},
    "telu": {"Andhra Pradesh", "Telangana", "Puducherry"},
    "knda": {"Karnataka"},
    "mlym": {"Kerala", "Lakshadweep", "Puducherry"},
}

CITY_STATES = {"Delhi", "Chandigarh", "Puducherry"}
# Broad areas lose to any village named inside them.
REGIONS = {"Kuttanad"}
# Names of relief groups that contain a town name.
GROUPS = re.compile(r"anbodu ?kochi", re.I)
# Malayalam case endings when typed in Latin letters: "Aluvayil" means "in Aluva".
ENDINGS = re.compile(r"(?:yilulla|yileku|yil|yile|ilulla|il|ile|ilu|th|thu|ttu)$")
TAGGED = r"(?:flood|rain|cyclone|landslide|sos|need|help|relief|rescue|weather|storm|monsoon)"
# Given names and surnames that are also towns. Hiding a person's name matters more than reading a place.
PEOPLE = set(
    """
    abdul abhishek aditya ajay akash akbar alok amar amit anand anil anita anjali ankit arjun arun arya asha ashok babu balaji bala bharat bose
    chandra chandan das deepak dev devi dinesh ganesh ganga gauri geeta gita gopal gopi govind gupta hari harish indra ishwar jagdish jai jay jaya
    joseph joshi kailash kamal kannan karthik khan kiran kishan kishore krishna kumar lakshmi lal laxmi madan madhav mahesh mani manish manoj mary
    meena menon mohan mukesh murali nair naresh narayan nath naveen nayak neha nisha pandey pankaj patel pavan pradeep prakash prasad pratap priya
    radha raghu rahul raj raja rajan rajesh raju ram rama raman ramesh rani ravi reddy rohit roy sachin sagar sahu sai salman sandeep sanjay santosh
    sarala saraswati satish shankar sharma shiva shyam singh sita sonia sree sri subhash sudhir sunil sunita suraj suresh surya tara uday uma vijay
    vikas vinay vinod vishnu yadav
    """.split()
)


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    p = math.pi / 180
    h = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def fold(word: str) -> str:
    """Collapse the usual spelling variants of Indian names in Latin letters."""
    s = re.sub(r"[^a-z]", "", word.lower())
    for a, b in (("zh", "z"), ("oo", "u"), ("ee", "i"), ("aa", "a"), ("ou", "u"), ("th", "t"), ("dh", "d"), ("bh", "b"), ("ph", "f"), ("ch", "c"), ("sh", "s"), ("ck", "k"), ("w", "v")):
        s = s.replace(a, b)
    s = re.sub(r"(.)\1+", r"\1", s)
    return re.sub(r"y$", "i", s)


CHILLU = str.maketrans({"ർ": "ര", "ൽ": "ല", "ൾ": "ള", "ൺ": "ണ", "ൻ": "ന", "\u200c": None, "\u200d": None, "ँ": "ं", "ঁ": None, "ৰ": "র", "ৱ": "ব", **{chr(b + 0x3C): None for b in range(0x0900, 0x0D00, 0x80)}, **{chr(b + long): chr(b + short) for b in range(0x0900, 0x0D80, 0x80) for long, short in ((0x40, 0x3F), (0x42, 0x41))}})
FINAL = {chr(b + s) for b in range(0x0900, 0x0D80, 0x80) for s in (0x4D, 0x02, 0x41)}


def stem(name: str) -> str:
    """The unchanging start of a name in an Indian script, so case endings still match."""
    s = name.translate(CHILLU)
    return s[:-1] if len(s) > 3 and s[-1] in FINAL else s


@dataclass
class Place:
    name: str
    lat: float
    lon: float
    district: str
    state: str
    tier: int  # 0 district, 1 town, 2 small town, 3 village
    pop: int
    alt: list[str] = field(default_factory=list)
    city: str = ""  # Set for a village name that is really a neighbourhood of a large city.

    @property
    def weight(self) -> int:
        """A rough count of the people who would mean this place by its name."""
        size = max(self.pop, 20_000 if self.tier == 1 else 15_000 if self.city else 5_000 if self.tier == 2 else 1_000)
        return size * 3 if self.tier < 3 and self.name == self.district else size


@dataclass
class Hit:
    place: Place
    start: int
    end: int
    score: float
    explicit: bool = False  # "Patna district", not just "Patna"
    backed: bool = False  # Its district or a nearby town is named too.
    reach: int = 0  # Letters matched, for names in Indian scripts.


class Villages:
    """550,000 villages, too many to hold in memory on a small server, looked up on disk by folded name."""

    def __init__(self, cities: list[Place], packed: Path = DATA / "villages.sqlite.xz"):
        self.cities = cities
        path = settings().data_dir / f"villages-{packed.stat().st_size}.sqlite"
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            for old in path.parent.glob("villages-*.sqlite"):
                old.unlink(missing_ok=True)
            part = path.with_suffix(f".{os.getpid()}.part")
            part.write_bytes(lzma.decompress(packed.read_bytes()))
            part.replace(path)
        self.db = sqlite3.connect(f"file:{path}?mode=ro&immutable=1", uri=True, check_same_thread=False)
        self.lock = threading.Lock()
        self.areas = {i: (d, s) for i, d, s in self.db.execute("select id, district, state from area")}
        self.named = lru_cache(8192)(self._named)

    def _rows(self, where: str, args: tuple, limit: int) -> list[Place]:
        with self.lock:
            rows = self.db.execute(f"select name, lat, lon, area from v where {where} limit {limit}", args).fetchall()  # noqa: S608
        found = [Place(n, a / 1e4, b / 1e4, *self.areas[i], 3, 0) for n, a, b, i in rows]
        for p in found:
            p.city = next((c.name for c in self.cities if abs(c.lat - p.lat) < 0.2 and km((c.lat, c.lon), (p.lat, p.lon)) < (18 if c.pop > 4e6 else 10)), "")
        return found

    def _named(self, key: str) -> list[Place]:
        return self._rows("key = ?", (key,), 1200)

    def starting(self, key: str, limit: int) -> list[Place]:
        return self._rows("key >= ? and key < ?", (key, key + "{"), limit)


class Gazetteer:
    def __init__(self, path: Path = DATA / "places.json", shapes: Path = DATA / "districts.geojson"):
        raw = json.loads(path.read_text(encoding="utf8"))
        self.states = {s["name"]: s for s in raw["states"]}
        self.short = raw["short"]
        self.districts = [Place(d["name"], d["lat"], d["lon"], d["name"], d["state"], 0, 0, d["alt"]) for d in raw["districts"]]
        self.places = [Place(**p) for p in raw["places"]]
        self.count = len(self.places) + raw["villages"]
        self.common = COMMON | set(raw["common"])
        # Drop a GeoNames record that only repeats a hand-checked town under another spelling.
        checked, rest = self.places[: raw["checked"]], self.places[raw["checked"] :]
        taken = {fold(n): (p.lat, p.lon) for p in checked for n in [p.name, *p.alt] if LATIN.match(n)}
        self.places = checked + [p for p in rest if not any((at := taken.get(fold(n))) and km(at, (p.lat, p.lon)) < 12 for n in [p.name, *p.alt] if LATIN.match(n))]
        # A district and the town it is named after share their spellings: only one of the two may be listed in Marathi.
        seats = {(p.district, p.state, fold(p.name)): p for p in reversed(self.places) if p.tier <= 2}
        for d in self.districts:
            if town := seats.get((d.name, d.state, fold(d.name))):
                town.alt = d.alt = list(dict.fromkeys([*town.alt, *d.alt]))
        self.latin: dict[str, list[Place]] = {}
        self.indic: dict[str, list[tuple[str, Place]]] = {}
        for p in [*self.districts, *self.places]:
            for key in {fold(n) for n in [p.name, *p.alt] if LATIN.match(n)}:
                self.latin.setdefault(key, []).append(p)
            for name in {stem(n) for n in p.alt if INDIC.match(n)}:
                if len(name) >= 3:
                    self.indic.setdefault(name[:2], []).append((name, p))
        # A district is usually named after its main town, and people mean the town.
        big = {(fold(n), p.district, p.state) for p in self.places if p.tier == 1 for n in [p.name, *p.alt] if LATIN.match(n)}
        self.has_town = {(d.name, d.state) for d in self.districts if any((fold(n), d.name, d.state) in big for n in [d.name, *d.alt] if LATIN.match(n))}
        self.fuzzy = sorted({fold(n) for p in [*self.districts, *self.places] if p.tier <= 1 for n in [p.name, *p.alt] if LATIN.match(n) and len(fold(n)) >= 6})
        self.names = {p.name.lower() for p in [*self.districts, *self.places] if p.tier <= 1 and " " not in p.name and len(p.name) > 3} - PEOPLE - self.common | CITIES
        self.names |= {a.lower() for p in self.places if p.tier == 1 and p.state == "Kerala" for a in [p.name, *p.alt] if a.isascii() and len(a) > 3} - PEOPLE
        self.villages = Villages(sorted((p for p in self.places if p.pop >= 900_000), key=lambda p: -p.pop))
        self._read_states()
        self.shapes = []
        for f in json.loads(shapes.read_text())["features"]:
            g = f["geometry"]
            for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
                xs, ys = [p[0] for p in poly[0]], [p[1] for p in poly[0]]
                self.shapes.append(((min(xs), min(ys), max(xs), max(ys)), f["properties"]["name"], f["properties"]["state"], poly))

    def _read_states(self) -> None:
        spelt = {n: s for s, row in self.states.items() for n in [s, *row["alt"]]}
        self.state_spelt = {re.sub(r"\s+", " ", n.lower()): s for n, s in spelt.items() if LATIN.match(n)}
        words = "|".join(re.escape(n).replace(r"\ ", r"\s+") for n in sorted(self.state_spelt, key=len, reverse=True))
        self.state_latin = re.compile(rf"(?<![A-Za-z])({words})(?![A-Za-z])", re.IGNORECASE)
        joined = {n.replace(" ", ""): s for n, s in self.state_spelt.items() if n.replace(" ", "").isalpha() and len(n) > 3}
        self.state_joined = joined
        self.state_tag = re.compile(rf"#({'|'.join(sorted(joined, key=len, reverse=True))})(?=[A-Z_\d]|{TAGGED}|\b)", re.IGNORECASE)
        self.state_short = re.compile(rf",\s*({'|'.join(self.short)})\b")
        self.state_indic = [(stem(n), s) for n, s in spelt.items() if INDIC.match(n)]

    # -- lookups -------------------------------------------------------------

    def district_at(self, lat: float, lon: float) -> tuple[str, str] | None:
        """The district and state that contain a point, or None outside India."""
        for (west, south, east, north), name, state, poly in self.shapes:
            if not (west <= lon <= east and south <= lat <= north):
                continue
            inside = False
            for ring in poly:  # Later rings are holes.
                for (x0, y0), (x1, y1) in zip(ring, ring[1:], strict=False):
                    if (y0 > lat) != (y1 > lat) and lon < (x1 - x0) * (lat - y0) / (y1 - y0) + x0:
                        inside = not inside
            if inside:
                return name, state
        return None

    def nearest(self, lat: float, lon: float) -> Place:
        return min(self.places, key=lambda p: km((lat, lon), (p.lat, p.lon)))

    def in_india(self, lat: float, lon: float) -> bool:
        """Inside the border, or close enough to the coast to be a boat or a harbour."""
        if self.district_at(lat, lon):
            return True
        near = self.nearest(lat, lon)
        return any(self.district_at(lat + dy, lon + dx) for dy in (-0.09, 0, 0.09) for dx in (-0.09, 0, 0.09)) and km((lat, lon), (near.lat, near.lon)) < 40

    def states_in(self, text: str) -> list[tuple[str, int, int]]:
        found = [(self.state_spelt[re.sub(r"\s+", " ", m.group(1).lower())], m.start(1), m.end(1)) for m in self.state_latin.finditer(text)]
        found += [(self.state_joined[m.group(1).lower()], m.start(1), m.end(1)) for m in self.state_tag.finditer(text)]
        found += [(self.short[m.group(1)], m.start(1), m.end(1)) for m in self.state_short.finditer(text)]
        plain = text.translate(CHILLU)
        same = len(plain) == len(text)
        for name, state in self.state_indic:
            at = plain.find(name)
            if at >= 0 and (at == 0 or not INDIC.match(plain[at - 1])):
                found.append((state, at if same else 0, at + len(name) if same else 0))
        return found

    def search(self, query: str, limit: int = 8, focus: str | None = None) -> list[Place]:
        """Name search for the operator's "set place" box. "Rampur, Bihar" narrows it to a state or district."""
        head, _, tail = query.partition(",")
        q, near = fold(head), fold(tail)
        found: list[Place] = []
        if q:
            found = [p for p in self.places if any(LATIN.match(n) and fold(n).startswith(q) for n in [p.name, *p.alt])]
            if len(q) >= 3:
                found += self.villages.named(q) + (self.villages.starting(q, 1500) if len(q) >= 4 else [])
        elif s := stem(head.strip()):
            found = [p for name, p in self.indic.get(s[:2], []) if name.startswith(s) and p.tier]
            for spelt in latin(head.strip()):
                found += [p for p in self.latin.get(fold(spelt), []) if p.tier] + self.villages.named(fold(spelt))
        if near:
            found = [p for p in found if fold(p.state).startswith(near) or fold(p.district).startswith(near)]
        unique = {(p.name, p.district, p.state): p for p in sorted(found, key=lambda p: (-p.tier, p.pop))}.values()
        if not unique and len(q) >= 5 and not near:
            spelt = {fold(n): p for p in self.places if p.tier <= 1 for n in [p.name, *p.alt] if LATIN.match(n)}
            unique = {p.name: p for p in (spelt[n] for n, _, _ in process.extract(q, spelt.keys(), scorer=fuzz.ratio, score_cutoff=80, limit=limit))}.values()
        same = {id(p) for p in unique if q in map(fold, [p.name, *p.alt])}  # An old name such as Gurgaon counts as well as Gurugram.
        return sorted(unique, key=lambda p: (p.state != focus if focus else False, id(p) not in same, p.tier, -p.pop, p.name, p.state))[:limit]

    # -- reading a message ----------------------------------------------------

    def _hits(self, text: str) -> list[Hit]:
        hits: list[Hit] = []
        text = GROUPS.sub(lambda m: " " * len(m.group()), text)
        states = {s for s, _, _ in self.states_in(text)}
        spoken = bool(states)
        words = [(m.group(), m.start(), m.end()) for m in LATIN.finditer(text)]
        # Hashtags such as #ChengannurNeedsHelp or #chennairains hold several words.
        split = []
        for w, s, e in words:
            if re.search(r"[a-z][A-Z]", w):
                split += [(m.group(), s + m.start(), s + m.end()) for m in re.finditer(r"[A-Z]?[a-z]+|[A-Z]+(?![a-z])", w)]
            elif text[s - 1 : s] == "#" and (m := re.match(rf"([a-z]{{4,}}?)(?={TAGGED})", w, re.IGNORECASE)):
                split.append((m.group(1).title(), s, s + m.end(1)))
            else:
                split.append((w, s, e))
        for i in range(len(split)):
            for size in (5, 4, 3, 2, 1):
                part = split[i : i + size]
                if len(part) < size or any(text[a[2] : b[1]].strip(" -.") for a, b in zip(part, part[1:], strict=False)):
                    continue
                phrase, start, end = " ".join(p[0] for p in part), part[0][1], part[-1][2]
                if len(key := fold(phrase)) >= 3:
                    hits += self._latin_hits(text, phrase, key, start, end, size, spoken)
        for m in INDIC.finditer(text):
            word = m.group().rstrip("।॥")  # The full stop of Hindi and Bengali.
            hits += self._indic_hits(text, word, m.start(), m.start() + len(word), states) if word else []
        # With a state, a district or a town to check them against, plain capitalised words may be villages too.
        if spoken or any(h.place.tier <= 1 and h.score >= 62 for h in hits):
            taken = {h.start for h in hits}
            for w, start, end in split:
                key = fold(w)
                if start not in taken and w[0].isupper() and len(key) >= 5 and w.lower() not in self.common and w.lower() not in PEOPLE:
                    hits += [Hit(p, start, end, 28 + min(len(key), 10) + (18 if p.city else 0)) for p in self.villages.named(key)]
        return hits

    def _latin_hits(self, text: str, phrase: str, key: str, start: int, end: int, size: int, spoken: bool) -> list[Hit]:
        low, hits = phrase.lower(), []
        # "with a" run together sounds like the town of Vita. Small ordinary words side by side are not a name.
        parts = low.split()
        if size > 1 and any(len(w) <= 2 for w in parts) and all(len(w) <= 2 or w in self.common for w in parts) and not all(w[0].isupper() for w in phrase.split()):
            return hits
        after = text[end : end + 14]
        cue = bool(CUE.search(text[max(0, start - 14) : start])) or bool(AFTER.search(after))
        capital, explicit = phrase[0].isupper(), bool(DISTRICT_WORD.search(after))
        everyday = low in self.common and not (capital and low in CITIES)
        if size == 1 and low in PEOPLE and not (cue or explicit or spoken):
            return hits
        bonus = (8 if size > 1 else 0) + min(len(key), 10) + (14 if cue else 0) + (8 if capital else -10)
        known = self.latin.get(key, [])
        for p in known:
            if everyday and not (p.tier <= 1 and capital and cue):
                continue
            # "Kochi" is also an old name for Ernakulam, but it is Kochi's own. A sound-alike gains little from its size.
            own = 10 if p.name.lower() == low else 5 if low in map(str.lower, p.alt) else 0
            size_bonus = min(math.log10(p.pop + 1) * 2, 14) * (1 if own else 0.4)
            hits.append(Hit(p, start, end, {0: 60, 1: 80, 2: 48}[p.tier] + size_bonus + bonus + own, explicit))
        if everyday or (low in PEOPLE and not cue):
            return hits
        if cue and (capital or AFTER.search(after)) and len(key) >= 4:
            rows = [v for v in self.villages.named(key) if not any(p.tier and km((p.lat, p.lon), (v.lat, v.lon)) < 12 for p in known)]
            alone = 14 if len(rows) == 1 and not known and len(key) >= 7 else 0
            hits += [Hit(p, start, end, 20 + bonus + (20 if p.city else alone)) for p in rows]
            known = known or rows
        if size == 1 and not known and len(phrase) >= 7 and ENDINGS.search(low):
            base = fold(ENDINGS.sub("", low))
            ends = [p for p in self.latin.get(base, []) if p.tier <= 1 and len(base) >= 4]
            if ends:
                return hits + [Hit(p, start, end, 84 if p.tier else 60) for p in ends]
        if size == 1 and not known and len(key) >= 6 and (cue or capital) and (best := process.extractOne(key, self.fuzzy, scorer=fuzz.ratio, score_cutoff=88)) and best[0][0] == key[0]:
            hits += [Hit(p, start, end, 58 + (10 if cue else 0) + (6 if capital else 0)) for p in self.latin[best[0]] if p.tier <= 1]
        return hits

    def _indic_hits(self, text: str, word: str, start: int, end: int, states: Iterable[str] = ()) -> list[Hit]:
        """The same letters name Jaipur in Hindi and Jeypore in Odia, so towns where the script is at home come first."""
        home, hits = HOME.get(script_of(word) or "", ()), self._indic_any(text, word, start, end, states)
        for h in hits:
            h.score += 13 if h.place.state in home else 0
        return hits

    def _indic_any(self, text: str, word: str, start: int, end: int, states: Iterable[str]) -> list[Hit]:
        hits: list[Hit] = []
        after = text[end : end + 12]
        explicit, follows = bool(DISTRICT_WORD.search(after)), bool(POSTPOSITION.search(after))
        spaced = script_of(word) in ("deva", "guru")  # Hindi and Punjabi keep "in" as its own word.
        if word in SOUNDS_LIKE and not (follows and word in ("गया", "पुरी", "सागर", "मंडी", "दमन", "पाली", "संभल")):
            return hits
        if DISTRICT_WORD.match(word):
            return hits
        everyday = word in EVERYDAY and word not in SOUNDS_LIKE  # Those that got this far are followed by "in".
        token, rest = word.translate(CHILLU), text[start:].translate(CHILLU).replace("-", " ")
        for name, p in self.indic.get(token[:2], []):
            if " " in name:
                ok, length = rest.startswith(name), len(name)
            else:
                extra = len(token) - len(name)
                ok, length = token.startswith(name) and extra <= ((3 if len(name) >= 4 else 1) if spaced else 7), len(word)
            if ok:
                closeness = min(len(name), 10) + min(math.log10(p.pop + 1), 7) - (max(0, len(token) - len(name)) * 2 if spaced else 0)
                hits.append(Hit(p, start, min(start + max(length, len(word)), len(text)), {0: 66, 1: 84, 2: 56}[p.tier] + closeness + (6 if follows else 0), explicit, reach=len(name)))
        beside = bool(VILLAGE_WORD.search(text[max(0, start - 10) : start])) or bool(VILLAGE_WORD.search(after)) or bool(NEARBY.search(after))
        if everyday:  # Joy or Anand, fort or Durg: only "district", "village" or its state makes it the town.
            forms = {stem(f) for f in without_endings(word)}
            return [h for h in hits if (explicit or beside or h.place.state in states) and any(stem(n) in forms for n in h.place.alt if INDIC.match(n))]
        if hits:  # "Silchar" in Bengali also begins with the letters of "Shillong": the longest match is the word meant.
            most = max(h.reach for h in hits)
            return [h for h in hits if h.reach == most]
        forms = without_endings(word)
        if any(f in EVERYDAY for f in forms):  # "In the flood" is no more a place than "flood" is.
            return hits
        for n, form in enumerate(forms):
            joined = n > 0
            # A name known only by its sound needs something that says "place": an ending, a word such as "village", or a comma.
            # Without one, only a town whose own state writes in this script will do.
            sure = follows or joined or explicit or beside or after.startswith(",")
            if len(form) < 3 or (spaced and not sure):
                continue
            for key in dict.fromkeys(fold(s) for s in latin(form)):
                if len(key) < 4 or (key in self.common and not (key in CITIES and (follows or joined))):
                    continue
                hits += [Hit(p, start, end, {0: 58, 1: 74, 2: 44}[p.tier] + min(len(key), 10) + min(math.log10(p.pop + 1), 7) + (6 if follows or joined else 0), explicit) for p in self.latin.get(key, []) if sure or p.state in HOME.get(script_of(word) or "", ())]
                if (follows or joined or beside or after.startswith(",")) and len(key) >= 5:
                    hits += [Hit(p, start, end, (42 if beside else 28) + min(len(key), 10) + (28 if p.city else 0)) for p in self.villages.named(key)]
            if hits:
                break
        return hits

    def locate(self, text: str, coordinates: tuple[float, float] | None = None, focus: str | None = None) -> tuple[Location, Span | None]:
        """Read the place. `focus` is the state this board covers: a hint, which the message itself can overrule."""
        hits, spoken = self._hits(text), self.states_in(text)
        states = {s for s, _, _ in spoken}
        if coordinates:
            return self._pinned(text, hits, coordinates)
        # "Bihar" is the state here, not the town of Bihar Sharif. Delhi is both, but any other place named with it is more exact.
        in_state = [h for h in hits if any(s <= h.start and h.end <= e for _, s, e in spoken)]
        rest = [h for h in hits if h not in in_state]
        hits = rest or [h for h in in_state if h.place.state in CITY_STATES and h.place.name in h.place.state]
        state = next(iter(states)) if len(states) == 1 else None
        nowhere = Location(state=state), Span(start=spoken[0][1], end=spoken[0][2], kind="place") if state and spoken[0][2] else None
        if not hits:
            return nowhere
        named = [h for h in hits if h.place.tier == 0 and (not states or h.place.state in states)]
        areas = {(h.place.district, h.place.state) for h in named}
        towns = [h for h in hits if h.place.tier == 1]
        ours: dict[int, int] = {}  # Where a name in the text fits a town in the state this board covers.
        for h in hits:
            if focus and not states and h.place.state == focus and h.place.tier <= 2:
                ours[h.start] = max(ours.get(h.start, 0), h.place.weight)
        for h in hits:
            p = h.place
            h.score -= 30 if p.name in REGIONS and any(o.start != h.start and o.place.tier for o in hits) else 0
            if states:
                h.score += 14 if p.state in states else -40
            elif focus:
                h.score += 12 if p.state == focus else -40 if p.weight < 8 * ours.get(h.start, 0) else -4
            if p.tier == 0:
                continue
            # The name of its own district adds nothing: "Patna" does not confirm that Patna is in Patna.
            others = {(d.place.district, d.place.state) for d in named if d.start != h.start}
            anchors = [t.place for t in towns if t.start != h.start]
            gap = min((km((a.lat, a.lon), (p.lat, p.lon)) for a in anchors), default=None)
            within, close = (p.district, p.state) in others, gap is not None and p.tier >= 2 and gap < (14 if p.tier == 2 else 40)
            h.backed = within or close
            if h.backed:
                h.score += (22 if within else 0) + (26 if close else 0)
            elif p.tier >= 2:
                h.score -= (30 if others else 0) + (20 if anchors else 0)
            elif others:
                h.score -= 10
        local = [h for h in hits if h.place.tier > 0 and h.score >= (50 if h.place.name in REGIONS else 62)]
        # Prefer a village inside the district over the district's own town: "Hayaghat, Darbhanga".
        inner = [h for h in local if (h.place.name, h.place.state) not in areas or not any(o.start != h.start and (o.place.district, o.place.state) == (h.place.name, h.place.state) for o in local if o.place.tier)]
        local = [h for h in inner if not (h.explicit and (h.place.name, h.place.state) in areas)]
        unsure: Hit | None = None
        while local:
            top = max(h.score for h in local)
            # When a small place and its town are both named, the smaller one is the more exact answer.
            exact = [h for h in local if h.place.tier >= 2 and h.score >= 74 and (h.backed or h.score >= top - 12)]
            best = max(exact or local, key=lambda h: (h.score, h.place.weight))
            p = best.place
            twins = [h for h in local if h.start == best.start and h.place is not p and h.score >= best.score - 12 and h.backed >= best.backed and km((p.lat, p.lon), (h.place.lat, h.place.lon)) > 25]
            called = [*self.latin.get(fold(p.name), []), *self.villages.named(fold(p.name)), *(h.place for h in hits if h.start == best.start)]
            word = text[best.start : best.end]
            heard = {fold(s) for form in without_endings(word) for s in latin(form)} if INDIC.match(word) else set()
            if heard and fold(p.name) not in heard:  # Ramnagar in Hindi is an old name of Closepet, and the name of many other towns.
                called += [q for key in heard for q in [*self.latin.get(key, []), *self.villages.named(key)]]
            meant = {id(h.place) for h in hits if heard and h.start == best.start and h.score >= best.score - 12}
            same = [q for q in {id(q): q for q in called}.values() if q.tier and km((q.lat, q.lon), (p.lat, p.lon)) > 25]
            home = HOME.get(script_of(text[best.start : best.end]) or "", set())
            where = states or ({focus} if focus == p.state else home if p.state in home else set())
            rivals = [h.place for h in twins] if best.backed else [q for q in same if not where or q.state in where]
            # "Ranni" is one town. The hundred villages spelt "Rani" sound alike but count for less.
            typed = text[best.start : best.end].lower() if text[best.start].isascii() else p.name.lower()
            mine, others = (sum(q.weight * (1 if typed in (q.name.lower(), *map(str.lower, q.alt)) or fold(q.name) in heard or id(q) in meant else 0.2) for q in group) for group in ([p], rivals))
            if mine / (mine + others) >= (0.5 if where or best.backed else 0.6):
                also = sum(q.tier == 1 for q in same)
                return self._place(p, also), Span(start=best.start, end=best.end, kind="place")
            unsure = unsure or best
            local = [h for h in local if h.start != best.start]
        wide = [h for h in hits if h.place.tier == 0 and h.score >= 40 and (h.explicit or not unsure or h.start != unsure.start)]
        best = max(wide, key=lambda h: h.score, default=None)
        if best and not any(o.place.state != best.place.state and o.score >= best.score - 6 for o in wide if o.start == best.start):
            p = best.place
            return Location(name=p.name, district=p.name, state=p.state, lat=p.lat, lon=p.lon, precision="district", radius_km=30), Span(start=best.start, end=best.end, kind="place")
        # A name was given, but it could be several places. Say so rather than choose.
        guess = unsure or max((h for h in hits if h.place.tier and h.score >= 40 and text[h.start : h.end].lower() not in self.common), key=lambda h: h.score, default=None)
        if guess:
            same = [h for h in hits if h.start == guess.start and h.place.tier and (not states or h.place.state in states)]
            if len(same) > 1 or not states:
                called = Counter(h.place.name for h in same) if INDIC.match(text[guess.start : guess.end]) else None
                name = called.most_common(1)[0][0] if called else guess.place.name
                key = fold(name)
                known = [p for p in [*self.latin.get(key, []), *self.villages.named(key)] if p.tier and (not states or p.state in states)]
                return Location(state=state, unsure=name, choices=len({(p.lat, p.lon) for p in known})), Span(start=guess.start, end=guess.end, kind="place")
        return nowhere

    @staticmethod
    def _place(p: Place, also: int = 0) -> Location:
        radius = 1.5 if p.tier > 1 else round(max(3.0, 3 * (p.pop / 50_000) ** 0.3), 1)
        return Location(name=p.name, district=p.district, state=p.state, lat=p.lat, lon=p.lon, precision="place", radius_km=radius, also=also)

    def _pinned(self, text: str, hits: list[Hit], at: tuple[float, float]) -> tuple[Location, Span | None]:
        near = self.nearest(*at)
        named = max((h for h in hits if h.place.tier > 0 and km((h.place.lat, h.place.lon), at) < 12), key=lambda h: h.score, default=None)
        area = self.district_at(*at)
        named = named or next((h for h in hits if h.place.tier == 0 and (h.place.district, h.place.state) == area), None)
        place = named.place if named else near
        mark = text.find(PIN)
        span = Span(start=mark, end=mark + len(PIN), kind="place") if mark >= 0 else None
        district, state = area or (place.district, place.state)
        return Location(name=place.name, district=district or None, state=state, lat=round(at[0], 4), lon=round(at[1], 4), precision="gps", radius_km=0.1), span


def read_coordinates(text: str) -> tuple[tuple[float, float] | None, str]:
    """Pull coordinates out of the text and replace them with a marker, so exact homes are not displayed."""
    south, west, north, east = BOUNDS
    for pattern in (DEGREES, DECIMAL):
        for m in pattern.finditer(text):
            g = [float(x) for x in m.groups()]
            lat, lon = (g[0] + g[1] / 60 + g[2] / 3600, g[3] + g[4] / 60 + g[5] / 3600) if len(g) == 6 else (g[0], g[1])
            if south <= lat <= north and west <= lon <= east and gazetteer().in_india(lat, lon):
                return (lat, lon), text[: m.start()] + PIN + text[m.end() :]
    return None, text


@lru_cache
def gazetteer() -> Gazetteer:
    return Gazetteer()

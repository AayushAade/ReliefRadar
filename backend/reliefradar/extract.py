"""Read a message with rules: what is needed, how many people, where, and who is at risk."""

from __future__ import annotations

import re

from . import lexicon as lx
from .geo import gazetteer
from .languages import HEADS, PEOPLE, YOUNG
from .models import Extraction, Location, Span
from .text import PHONE_MARK

NUM = r"(\d{1,3}(?:,\d{3})+|\d{1,6})"
WORD = "|".join(sorted((re.escape(w) for w in lx.NUMBER_WORDS), key=len, reverse=True))
PERSON = (
    r"(?:people|persons?|pple|ppl|members?|adults?|students?|patients?|kids|children|child|babies|women|men|elderly|elders|villagers|inmates|residents|others|souls|"
    r"പേ[രർ]\S*|ആളുക\S*|കുട്ടിക\S*|കുട്ടിയ\S*|രോഗിക\S*|അംഗങ്ങ\S*|"
    rf"{PEOPLE}|{YOUNG}|"
    r"लोग\S*|जन|सदस्य\S*|बच्च\S*|मरीज\S*|बुजुर्ग\S*|perku?|per|aalukal|log|bacche)"
)
QUALIFIER = r"(?:(?:\+|plus|or more|more|old|elderly|small|little|young|sick|of my|of our|of us|other|stranded|bed ?ridden|പ്രായമായ|ചെറിയ|छोटे|बुजुर्ग)\s+){0,3}"
COUNTS = [
    re.compile(rf"(?<![\d/:-])(?<!\d\.){NUM}\s*\+?\s*{QUALIFIER}{PERSON}", re.IGNORECASE),
    re.compile(rf"(?<![\w\u0900-\u0d7f])({WORD})[\u0d00-\u0d7f]*\s+{QUALIFIER}{PERSON}", re.IGNORECASE),
    re.compile(rf"(?<![\w\u0900-\u0d7f])({WORD})(?:জন|জণ|ଜଣ|જણ|जण)(?:\S*)"),  # Written as one word: "পাঁচজন".
]
HEAD = re.compile("|".join(sorted(HEADS, key=len, reverse=True)))
WHOLE = re.compile(rf"people|persons?|pple|ppl|members|villagers|residents|പേ[രർ]|ആളുക|അംഗങ്ങ|लोग|जन|सदस्य|\bper|aalukal|\blog\b|{PEOPLE}", re.IGNORECASE)
FAMILY_OF = re.compile(rf"\b(?:family|group|team) of (?:{NUM}|({WORD}))\b", re.IGNORECASE)
OF_US = re.compile(rf"(?<![\d/:-])(?<!\d\.)\b({NUM[1:-1]}|{WORD}) of us\b", re.IGNORECASE)
WE_ARE = re.compile(rf"\bwe(?: are|'re) ({NUM}|{WORD})(?! ?(?:km|hours|days))\b", re.IGNORECASE)
SMALL_GROUP = re.compile(r"(?<![\d/:-])(?<!\d\.)(\d{1,2}) of (?:my|our) (?:\w+ ){0,3}(?:friends?|family|relatives|members)", re.IGNORECASE)
ALONE = re.compile(r"\b(?:alone|by (?:himself|herself))\b|ഒറ്റയ്ക്ക|തനിച്ച|अकेल|\botta\w+k\b|\bakel\w+", re.IGNORECASE)
PAIR = re.compile(r"\b(?:grandparents|(?:old|elderly|aged) (?:parents|couple)|my parents|couple)\b|ദമ്പതി|നും ഭാര്യയും|दंपति|दंपत्ति|पति-?पत्नी", re.IGNORECASE)
SINGLE = re.compile(r"\b(?:a |the |an )?(?:pregnant (?:woman|lady)|(?:diabetic|heart|dialysis|kidney) patient|old (?:man|woman|lady)|my (?:mother|father|mom|mum|dad|uncle|aunt|grandmother|grandfather))\b(?! and\b)|ഗർഭിണിയായ സ്ത്രീ|गर्भवती महिला|(?:गरोदर|गर्भवती) महिले|গর্ভবতী মহিলা|ગર્ભવતી મહિલા|ਗਰਭਵਤੀ ਔਰਤ|கர்ப்பிணிப் பெண்|గర్భిణి మహిళ|ಗರ್ಭಿಣಿ ಮಹಿಳೆ|ଗର୍ଭବତୀ ମହିଳା", re.IGNORECASE)
FAMILIES = re.compile(rf"(?<![\d/:-])(?<!\d\.){NUM}\s*\+?\s*(?:\w+ )?(?:families|കുടുംബങ്ങ\S*|परिवार\S*)", re.IGNORECASE)

LANDMARK_NAME = re.compile(r"((?:[A-Z][\w.’']*\s+){1,4})$")
LANDMARK_STOP = {"Near", "At", "In", "The", "To", "From", "By", "Opposite", "Behind", "People", "Need", "Please", "Rescue", "Urgent", "Help", "Location", "Stuck", "On", "Opp"}

NEED_TEXT = {"rescue": "rescue", "medical": "medical help", "water": "drinking water", "food": "food", "shelter": "shelter", "supplies": "relief supplies"}


def _number(raw: str) -> int | None:
    raw = raw.replace(",", "").strip().lower()
    if raw.isdigit():
        return int(raw)
    return next((n for w, n in lx.NUMBER_WORDS.items() if raw == w or raw.startswith(w) and not w.isascii()), None)


def read_people(text: str) -> tuple[int | None, Span | None]:
    """Count people without double counting: "12 people, 3 children" is 12, "2 adults and 3 children" is 5."""
    found: list[tuple[int, int, int, bool]] = []
    for pattern in COUNTS:
        for m in pattern.finditer(text):
            n = _number(m.group(1))
            if n and n < 200_000:
                found.append((n, m.start(), m.end(), bool(WHOLE.search(m.group()))))
    if m := HEAD.search(text):
        found.append((HEADS[m.group()], m.start(), m.end(), True))
    if m := FAMILY_OF.search(text):
        found.append((_number(m.group(1) or m.group(2)) or 0, m.start(), m.end(), True))
    for pattern in (SMALL_GROUP, WE_ARE):
        if m := pattern.search(text):
            found.append((_number(m.group(1)) or 0, m.start(), m.end(), True))
    if (m := OF_US.search(text)) and (n := _number(m.group(1)) or 0) > 1:  # "One of us is hurt" counts nobody.
        found.append((n, m.start(), m.end(), True))
    found = [f for f in found if f[0]]
    if found:
        totals = [f for f in found if f[3]]
        n = max(f[0] for f in totals) if totals else sum(f[0] for f in {f[1]: f for f in found}.values())
        first = min(totals or found, key=lambda f: -f[0])
        return n, Span(start=first[1], end=first[2], kind="people")
    for pattern, n in ((PAIR, 2), (SINGLE, 1), (ALONE, 1)):
        if m := pattern.search(text):
            return n, Span(start=m.start(), end=m.end(), kind="people")
    return None, None


def read_families(text: str) -> tuple[int | None, Span | None]:
    """Families are reported as families. Guessing how many people that means would be inventing a number."""
    m = FAMILIES.search(text)
    n = _number(m.group(1)) if m else None
    return (n, Span(start=m.start(), end=m.end(), kind="people")) if m and n else (None, None)


def read_landmark(text: str) -> tuple[str | None, str | None, Span | None]:
    for kind, pattern in lx.LANDMARKS.items():
        for m in pattern.finditer(text):
            if kind == "relief camp" and re.search(r"\b(?:camps|camp in need|any camps?)\b", text[max(0, m.start() - 5) : m.end() + 9], re.IGNORECASE):
                continue
            before = LANDMARK_NAME.search(text[: m.start()])
            words = before.group(1).split() if before else []
            # Keep only the name itself: "Vinayak Near Subramanya Temple" is Subramanya Temple.
            stops = [n for n, w in enumerate(words) if w in LANDMARK_STOP or re.search(r"[a-z][A-Z]", w)]
            words = words[stops[-1] + 1 :] if stops else words
            start = m.start() - (len(before.group(1)) if before and words else 0)
            if before and words:
                start = text.index(words[0], start)
            label = " ".join([*words, m.group().strip() if m.group().isascii() and words else kind]).strip()
            return label, kind, Span(start=start, end=m.end(), kind="landmark")
    return None, None, None


def extract(text: str, coordinates: tuple[float, float] | None = None, focus: str | None = None) -> Extraction:
    """Text must already be masked. `focus` is the state this board covers, if it covers one."""
    spans: list[Span] = []

    def collect(table: dict[str, re.Pattern[str]], kind: str) -> list[str]:
        out = []
        for key, pattern in table.items():
            if m := pattern.search(text):
                out.append(key)
                spans.append(Span(start=m.start(), end=m.end(), kind=kind))
        return out

    needs = collect(lx.NEEDS, "need")
    danger = collect(lx.DANGER, "danger")
    vulnerable = collect(lx.VULNERABLE, "vulnerable")
    if danger and "rescue" not in needs and {"Trapped", "On a roof or upper floor", "Water rising"} & set(danger):
        needs.insert(0, "rescue")
    location, place_span = gazetteer().locate(text, coordinates, focus)
    people, people_span = read_people(text)
    families, families_span = (None, None) if people else read_families(text)
    landmark, landmark_kind, landmark_span = read_landmark(text)
    spans += [s for s in (place_span, people_span, families_span, landmark_span) if s]
    out = Extraction(
        needs=needs,
        people=people,
        families=families,
        area_report=bool(people and people >= 500) or bool(re.search(r"\b(?:thousands|hundreds|lakhs|millions)\b|ആയിരക്കണക്കിന|हजारों|हज़ारों|सैकड़ों", text, re.IGNORECASE)),
        vulnerable=vulnerable,
        danger=danger,
        landmark=landmark,
        landmark_kind=landmark_kind,
        location=location,
        has_contact=PHONE_MARK in text,
        spans=_tidy(spans),
    )
    out.summary = summarise(out)
    return out


def _tidy(spans: list[Span]) -> list[Span]:
    """Keep spans in reading order without overlaps; the more specific kinds win."""
    rank = {"place": 0, "people": 1, "danger": 2, "need": 3, "vulnerable": 4, "landmark": 5}
    kept: list[Span] = []
    for s in sorted(spans, key=lambda s: (rank[s.kind], s.start)):
        if s.end > s.start and all(s.end <= k.start or s.start >= k.end for k in kept):
            kept.append(s)
    return sorted(kept, key=lambda s: s.start)


def join(words: list[str]) -> str:
    return " and ".join([", ".join(words[:-1]), words[-1]]) if len(words) > 1 else "".join(words)


def summarise(x: Extraction) -> str:
    """One plain English line built only from fields that were actually found."""
    if x.families:
        who = f"{x.families:,} families"
    elif x.area_report and x.people is None:
        who = "Many people"
    elif x.people is None:
        who = "People"
    else:
        who = "1 person" if x.people == 1 else f"{x.people:,} people"
    if "rescue" in x.needs:
        state = "on a roof or upper floor" if "On a roof or upper floor" in x.danger else "trapped" if "Trapped" in x.danger else "waiting for rescue"
        line = f"{who} {state}"
    elif x.needs:
        line = f"{who} in need of {join([NEED_TEXT[n] for n in x.needs[:3]])}"
    else:
        line = f"{who} asking for help"
    where = place_text(x.location, x.landmark)
    if where:
        line += f" {where}"
    extras = []
    if "Water rising" in x.danger:
        extras.append("Water is rising")
    if "Landslide or collapse" in x.danger:
        extras.append("Landslide or collapse reported")
    if "rescue" in x.needs and len(x.needs) > 1:
        extras.append(f"Also needs {join([NEED_TEXT[n] for n in x.needs if n != 'rescue'][:3])}")
    if x.vulnerable:
        extras.append(f"At risk: {join([v.lower() for v in x.vulnerable])}")
    return ". ".join([line, *extras]) + "."


def place_text(location: Location, landmark: str | None) -> str:
    if location.precision == "district":
        spot = f"somewhere in {location.name} district"
    elif location.name:
        # "Rampur" alone would not tell a reader which one was meant.
        spot = f"in {location.name}" + (f", {location.state}" if location.also and location.state != location.name else "")
    elif location.unsure:
        spot = f"in {location.unsure}{f', {location.state}' if location.state else ''} (exact place not confirmed)"
    elif location.state:
        spot = f"somewhere in {location.state}"
    else:
        spot = ""
    if landmark:
        article = "an" if landmark[0] in "aeiou" else "a"
        mark = landmark if landmark[:1].isupper() else f"{article} {landmark}"
        return f"near {mark}{' ' + spot if spot else ''}"
    return spot

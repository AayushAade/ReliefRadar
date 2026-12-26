"""Language detection and privacy masking. Runs before anything is stored."""

from __future__ import annotations

import hashlib
import hmac
import html
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from .languages import DIGITS, by_script

# People often type Malayalam and Hindi in Latin letters.
ROMAN_ML = set(
    ["vellam", "kayari", "sahayam", "venam", "rakshikkanam", "veedu", "veettil", "perund", "aalukal", "kuttikal", "vallam", "bhakshanam", "kudivellam", "marunnu", "ammayum", "achanum", "kudungi", "pettannu", "ividey", "evide", "undu", "illa", "njangal", "ente", "enne", "kudungiyirikkunnu", "prarthana"]
)
ROMAN_HI = set(
    ["paani", "pani", "bhar", "gaya", "madad", "chahiye", "bachao", "ghar", "mein", "hain", "phanse", "phase", "log", "bacche", "khana", "dawai", "jaldi", "hum", "mere", "bujurg", "nahi", "naav", "bhejo", "kripya", "chhat"]
)

PHONE = re.compile(r"(?<![\d.])(?:\+?91[\s-]*|0)?(?:[6-9]\d{4}[\s-]?\d{5}|[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4}|\d{3,4}[\s-]\d{6,7})(?![\d])")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
URL = re.compile(r"https?://\S+|www\.\S+")
HANDLE = re.compile(r"@\w{2,}")
# Public bodies stay visible: chief ministers' offices, disaster authorities, response forces, police and the weather office.
OFFICIAL = re.compile(r"(?:cmo[a-z_]*|cmofficeassam|[a-z_]*(?:sdma|ddma|sdrf|police)|ndrf\w{0,6}|ndmaindia|pmoindia|indiannavy|iaf_mcc|adgpi|indiacoastguard|kerala_rescue|defenceminindia|imd_?[a-z]*|cwcofficial\w*)", re.IGNORECASE)
NAME = r"(?:(?:Mr|Mrs|Ms|Dr|Smt|Sri|Shri)\.?\s+)?[A-Z][a-z]+(?:\s+[A-Z][a-z]*){0,2}"
PHONE_MARK, NAME_MARK = "[phone hidden]", "[name hidden]"
NAME_BEFORE = re.compile(rf"(?<![#\w])({NAME})(\s*[:\-–.,(]*\s*)(?=\[phone hidden\])")
NAME_AFTER = re.compile(rf"(?<=\[phone hidden\])(\s*[\-–(,]\s*)({NAME})")
NAME_CUE = re.compile(rf"(\b(?:[Cc]ontact(?: person)?|[Cc]all|[Nn]ame|[Vv]olunteer|[Uu]ncle|[Aa]unt|[Ff]riend|[Mm]other|[Ff]ather|[Mm]om|[Dd]ad|[Bb]rother|[Ss]ister|[Ss]on|[Dd]aughter|[Ww]ife|[Hh]usband)\s*(?:is|:|-|–)?\s*)({NAME})(?=[\s,.:;)]|$)")
TITLED = re.compile(r"\b(Mr|Mrs|Ms|Dr|Smt|Sri|Shri)\b\.?\s+[A-Za-z]+(?:\s+[A-Z][a-z]+){0,2}")
BRACKETED = re.compile(r"((?:[Mm]other|[Ff]ather|[Kk]ids?|[Ww]ife|[Ss]on|[Dd]aughter|[Pp]arents|[Ff]amily|[Ff]riends?)\s*)\((?:[A-Z][a-z]+[\s,&]*(?:and\s+)?)+\)")
NOT_NAMES = {"Contact", "Call", "Phone", "Ph", "Mob", "Mobile", "Number", "No", "Please", "Pls", "Urgent", "Help", "Need",
             "Rescue", "Location", "Address", "The", "At", "In", "Near", "Road", "House", "Village", "And", "Or", "Me", "Us"}


def clean(raw: str) -> str:
    """Undo HTML escapes, normalise Unicode and collapse whitespace."""
    s = unicodedata.normalize("NFC", html.unescape(html.unescape(raw))).translate(DIGITS)
    s = re.sub(r"[\u1f00-\u1fff]\w?", "", s)  # Broken emoji in the HumAID files.
    s = "".join(c for c in s if c in "\n\u200c\u200d" or unicodedata.category(c)[0] != "C")
    return re.sub(r"\s+", " ", s).strip()


@lru_cache
def english() -> frozenset[str]:
    path = Path(__file__).resolve().parent.parent / "data/english_words.txt"
    return frozenset(path.read_text().split()) if path.exists() else frozenset()


def is_english(text: str) -> bool:
    """False when few of the words are English, as in Tamil or Bengali typed in Latin letters."""
    plain = re.sub(r"[#@]\w+|\[[a-z ]+\]", " ", text)
    words = [w.lower() for w in re.findall(r"[A-Za-z]{3,}", plain)]
    return len(words) < 4 or not english() or sum(w in english() for w in words) >= 0.35 * len(words)


def detect_language(text: str) -> tuple[str, bool]:
    """Return (language code, written in Latin letters)."""
    if script := by_script(text):
        return script, False
    words = re.findall(r"[a-z]+", text.lower())
    ml, hi = sum(w in ROMAN_ML for w in words), sum(w in ROMAN_HI for w in words)
    if max(ml, hi) >= 2 and max(ml, hi) / max(len(words), 1) >= 0.2:
        return ("ml" if ml >= hi else "hi"), True
    return ("en" if is_english(text) else "xx"), True


def phone_tokens(text: str, secret: str) -> list[str]:
    """Keyed hashes of phone numbers: enough to spot the same caller, not enough to call them."""
    found = []
    for m in PHONE.finditer(text):
        digits = re.sub(r"\D", "", m.group())[-10:]
        if len(digits) >= 9:
            found.append(hmac.new(secret.encode(), digits.encode(), hashlib.sha256).hexdigest()[:16])
    return sorted(set(found))


def _is_place(words: str, places: set[str]) -> bool:
    return any(w.lower() in places for w in words.split())


def mask(text: str, places: set[str] = frozenset()) -> str:
    """Hide phone numbers, emails, links, private handles, and names written next to contact details."""
    s = URL.sub("[link]", text)
    s = EMAIL.sub("[email hidden]", s)
    s = PHONE.sub(PHONE_MARK, s)
    s = re.sub(r"(\[phone hidden\][\s,/&]*){2,}", PHONE_MARK + " ", s)
    s = HANDLE.sub(lambda m: m.group() if OFFICIAL.fullmatch(m.group()[1:]) else "@user", s)
    s = re.sub(r"(@user[\s,]*){2,}", "@user ", s)

    def hide(name: str) -> str:
        first = name.split()[0].rstrip(".")
        return name if first in NOT_NAMES or _is_place(name, places) else NAME_MARK

    s = BRACKETED.sub(lambda m: f"{m.group(1)}({NAME_MARK})", s)
    s = TITLED.sub(NAME_MARK, s)
    s = NAME_BEFORE.sub(lambda m: hide(m.group(1)) + m.group(2), s)
    s = NAME_AFTER.sub(lambda m: m.group(1) + hide(m.group(2)), s)
    s = NAME_CUE.sub(lambda m: m.group(1) + hide(m.group(2)), s)
    return re.sub(r"\s+", " ", s).strip()

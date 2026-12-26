"""Spell a word from any major Indian script in Latin letters, closely enough to look a place name up.

The Unicode blocks for Indian scripts share one layout, so one table serves Devanagari, Bengali and Assamese,
Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada and Malayalam.
"""

from __future__ import annotations

import re

BLOCKS = {0x0900: "deva", 0x0980: "beng", 0x0A00: "guru", 0x0A80: "gujr", 0x0B00: "orya", 0x0B80: "taml", 0x0C00: "telu", 0x0C80: "knda", 0x0D00: "mlym"}
INDIC = re.compile(r"[\u0900-\u0d7f\u200c\u200d]+")

VOWELS = {0x05: "a", 0x06: "aa", 0x07: "i", 0x08: "i", 0x09: "u", 0x0A: "u", 0x0B: "ri", 0x0D: "e", 0x0E: "e", 0x0F: "e", 0x10: "ai", 0x11: "o", 0x12: "o", 0x13: "o", 0x14: "au"}
SIGNS = {0x3E: "aa", 0x3F: "i", 0x40: "i", 0x41: "u", 0x42: "u", 0x43: "ri", 0x45: "e", 0x46: "e", 0x47: "e", 0x48: "ai", 0x49: "o", 0x4A: "o", 0x4B: "o", 0x4C: "au", 0x57: "au"}
CONSONANTS = dict(zip(range(0x15, 0x3A), "k kh g gh n ch chh j jh n t th d dh n t th d dh n n p ph b bh m y r r l l zh v sh sh s h".split(), strict=True))
NUKTA = {"d": "r", "dh": "rh", "j": "z", "ph": "f", "k": "q", "y": "y"}
# Malayalam letters that stand alone without a vowel, and the Assamese and Bengali extras.
ALONE = {0x0D7A: "n", 0x0D7B: "n", 0x0D7C: "r", 0x0D7D: "l", 0x0D7E: "l", 0x0D7F: "k", 0x09CE: "t", 0x0A70: "n"}
EXTRA = {0x09F0: "r", 0x09F1: "w", 0x09DC: "r", 0x09DD: "rh", 0x09DF: "y"}
DROPS_FINAL_A = {"deva", "beng", "guru", "gujr"}

# Endings that mean "in", "of", "to" or "from", joined to the end of a place name.
ENDINGS = {
    "deva": ["मध्ये", "मधील", "मधून", "तील", "च्या", "हून", "ात", "ला", "त"],
    "beng": ["তে", "য়ে", "য়", "ের", "ে", "র", "ত", "ৰ"],
    "gujr": ["માંથી", "માં", "ના", "ની", "થી"],
    "orya": ["ରେ", "ର", "କୁ"],
    "taml": ["த்தில்", "யில்", "வில்", "ில்", "ல்", "க்கு"],
    "telu": ["లోని", "లో", "కి", "కు", "ంలో"],
    "knda": ["ದಲ್ಲಿ", "ಯಲ್ಲಿ", "ನಲ್ಲಿ", "ಿನಲ್ಲಿ", "ಲ್ಲಿ"],
    "mlym": ["ത്തിൽ", "യിൽ", "വിൽ", "ിൽ", "ത്ത്", "യിലെ", "ിലെ"],
    "guru": [],
}


def script_of(word: str) -> str | None:
    return next((BLOCKS[ord(c) & ~0x7F] for c in word if (ord(c) & ~0x7F) in BLOCKS), None)


def latin(word: str) -> list[str]:
    """Likely Latin spellings, best first. The unwritten vowel is tried both spoken and silent."""
    parts: list[list[str]] = []  # [consonant or "", vowel]
    for c in word:
        code = ord(c)
        if code in ALONE:
            parts.append([ALONE[code], ""])
            continue
        if code in EXTRA:
            parts.append([EXTRA[code], "a"])
            continue
        at = code & 0x7F
        if (code & ~0x7F) not in BLOCKS:
            continue
        if at in CONSONANTS:
            parts.append([CONSONANTS[at], "a"])
        elif at in VOWELS:
            parts.append(["", VOWELS[at]])
        elif at in SIGNS and parts:
            parts[-1][1] = SIGNS[at]
        elif at == 0x4D and parts:
            parts[-1][1] = ""
        elif at == 0x3C and parts:
            parts[-1][0] = NUKTA.get(parts[-1][0], parts[-1][0])
        elif at in (0x01, 0x02):
            parts.append(["n", ""])
    for i, p in enumerate(parts[:-1]):
        if p == ["n", ""] and parts[i + 1][0][:1] in ("p", "b", "m"):
            p[0] = "m"
    if parts and parts[-1] == ["n", ""] and word[-1:] in "\u0c02\u0c82\u0d02":
        parts[-1][0] = "m"  # In the south a final nasal sign is "m": Bhimavaram, Kollam.
    full = "".join(a + b for a, b in parts)
    if script_of(word) not in DROPS_FINAL_A:
        return [full]
    if parts and parts[-1][1] == "a" and parts[-1][0]:
        parts[-1][1] = ""
    spoken = "".join(a + b for a, b in parts)
    # A silent vowel sits between two spoken ones: da-ra-bhan-gaa is said "darbhanga".
    for i in range(len(parts) - 2, 0, -1):
        if parts[i][1] == "a" and parts[i][0] and parts[i - 1][1] and parts[i + 1][0] and parts[i + 1][1]:
            parts[i][1] = ""
    silent = "".join(a + b for a, b in parts)
    return list(dict.fromkeys([silent, spoken, full]))


def without_endings(word: str) -> list[str]:
    """The word itself, then the word with each possible ending removed."""
    out = [word]
    for end in ENDINGS.get(script_of(word) or "", []):
        if word.endswith(end) and len(word) - len(end) >= 3:
            out.append(word[: -len(end)])
    return out

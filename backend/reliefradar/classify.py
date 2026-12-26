"""Decide whether a message asks for help that a rescuer could act on.

Order matters. Clear distress always gets through, whatever the trained model thinks, because dropping a real
plea costs far more than showing a coordinator one extra message.
"""

from __future__ import annotations

import json
import math
import re
from functools import lru_cache
from pathlib import Path

from . import lexicon as lx
from .geo import gazetteer
from .languages import FULL
from .models import Decision, Extraction
from .text import PHONE_MARK

MODEL = Path(__file__).resolve().parent.parent / "data/filter_model.json"

REASONS = {
    "sympathy_and_support": "Prayer or support",
    "rescue_volunteering_or_donation_effort": "Donation or volunteering",
    "other_relevant_information": "News or information",
    "injured_or_dead_people": "News or information",
    "infrastructure_and_utility_damage": "News or information",
    "caution_and_advice": "Advice or warning",
    "displaced_people_and_evacuations": "News or information",
    "missing_or_found_people": "Missing person notice",
    "not_humanitarian": "Unrelated",
    "requests_or_urgent_needs": "General appeal",
}
NOISE_REASONS = {"prayer": "Prayer or support", "appeal": "Donation or volunteering", "offer": "Offer of help", "news": "News or information", "thanks": "Prayer or support"}
PLACE = "zplace"
REQUEST = "requests_or_urgent_needs"
UNREAD = "Needs a person to read it"
KEEP_AT = 4


@lru_cache
def _places() -> tuple[frozenset[str], re.Pattern[str]]:
    g = gazetteer()
    return frozenset(g.names), re.compile(rf"(?<![a-z])({'|'.join(sorted({*g.state_spelt, *g.state_joined}, key=len, reverse=True))})(?=[a-z]*)")


def _without_places(text: str) -> str:
    """Hide place names from the model, so what it learned in one flood carries over to the next one, somewhere else."""
    names, states = _places()
    text = states.sub(PLACE, text)
    return re.sub(r"[a-z]+", lambda m: PLACE if m.group() in names else m.group(), text)


class FilterModel:
    """Linear text model trained by ml/train.py and stored as plain JSON, so serving needs no ML library."""

    def __init__(self, raw: dict):
        self.labels: list[str] = raw["labels"]
        self.bias: list[float] = raw["bias"]
        self.features: dict[str, list] = raw["features"]
        self.scale: float = raw["scale"]

    @staticmethod
    def tokens(text: str) -> list[str]:
        s = re.sub(r"\[[a-z ]+\]|@\w+", " ", text.lower())
        s = _without_places(s)
        s = re.sub(r"\d+", "0", s)
        words = re.findall(r"#?\w\w+", s)
        grams = [f"w:{w}" for w in words] + [f"b:{a} {b}" for a, b in zip(words, words[1:], strict=False)]
        for w in words:
            w = f" {w.lstrip('#')} "
            grams += [f"c:{w[i : i + 4]}" for i in range(len(w) - 3)]
        return grams

    def predict(self, text: str) -> dict[str, float]:
        counts: dict[str, int] = {}
        for t in self.tokens(text):
            if t in self.features:
                counts[t] = counts.get(t, 0) + 1
        values = {t: (1 + math.log(c)) * self.features[t][0] for t, c in counts.items()}
        norm = math.sqrt(sum(v * v for v in values.values())) or 1.0
        logits = list(self.bias)
        for t, v in values.items():
            for i, w in enumerate(self.features[t][1]):
                logits[i] += w * self.scale * v / norm
        top = max(logits)
        exp = [math.exp(x - top) for x in logits]
        return {label: e / sum(exp) for label, e in zip(self.labels, exp, strict=True)}


@lru_cache
def model() -> FilterModel | None:
    return FilterModel(json.loads(MODEL.read_text())) if MODEL.exists() else None


def distress(text: str, x: Extraction) -> tuple[int, dict[str, int]]:
    """Score how clearly a message describes specific people in danger."""
    noise = {k: len(p.findall(text)) for k, p in lx.NOISE.items()}
    specific = x.location.precision in ("gps", "place") or bool(x.location.unsure)
    danger = set(x.danger) - {"Trapped"}
    # Someone at risk is named and asks for something: "grandmother needs medicine", "milk for the baby".
    person = bool(x.vulnerable) and bool(set(x.needs) - {"rescue", "supplies"})
    score = 0
    score += 2 if "rescue" in x.needs else 0
    score += 1 if set(x.needs) - {"rescue", "supplies"} else 0
    score += 1 if lx.CALL.search(text) else 0
    score += 1 if specific else 0
    score += 1 if x.location.precision == "gps" else 0
    score += 1 if x.landmark else 0
    score += 1 if x.people and x.people < 5000 else 0
    score += 1 if lx.CLOSE.search(text) else 0
    score += 1 if PHONE_MARK in text else 0
    score += 1 if danger else 0
    score += 1 if "Medical emergency" in danger else 0
    score += 1 if person else 0
    # Kozhikode and Kottayam are cities as well as districts, so a district is enough when a person is named.
    score += 1 if lx.ASK.search(text) and set(x.needs) - {"rescue"} and (specific or x.landmark or (person and x.location.name)) else 0
    score -= 2 if noise["appeal"] else 0
    score -= 3 if noise["offer"] else 0
    score -= min(2 * noise["news"], 4)
    score -= 2 if noise["thanks"] else 0
    score -= 2 if noise["prayer"] and "rescue" not in x.needs else 0
    score -= 3 if lx.PAST.search(text) else 0
    score -= 1 if x.area_report else 0
    score -= 1 if text.startswith("RT ") else 0
    return score, noise


def is_safe_update(text: str) -> bool:
    return bool(lx.SAFE.search(text)) and not re.search(r"\bnot (?:yet )?(?:safe|rescued)\b|\bif .{0,30}safe\b|\?", text, re.IGNORECASE)


def decide(text: str, language: str, romanised: bool, x: Extraction) -> Decision:
    score, noise = distress(text, x)
    loudest = max(noise, key=lambda k: noise[k])
    # The model learned from English tweets only.
    scores = model().predict(text) if model() and language == "en" else None
    label = max(scores, key=lambda k: scores[k]) if scores else None
    confidence = round(scores[label], 2) if scores and label else None

    # Without a place, a message must describe particular people, or it is an appeal for the whole state.
    named = x.location.precision != "none" or bool(x.location.unsure)
    particular = bool(x.people and x.people < 500) or bool(lx.CLOSE.search(text)) or len(set(x.danger) - {"Trapped"}) >= 2
    # Insulin, oxygen or a birth cannot wait for a better address: it is shown with its place marked unknown.
    acute = "medical" in x.needs and ("Medical emergency" in x.danger or "Pregnant" in x.vulnerable) and not any(noise.values())
    pressing = acute or ("rescue" in x.needs and particular)
    if not named and not (pressing and lx.CALL.search(text) and not x.area_report):
        score = min(score, KEEP_AT - 2)

    asks = "Asks for help, place unclear" if x.location.unsure else "Asks for help" if named else "Asks for help, place not given"
    if score >= KEEP_AT:
        agrees = label in (None, REQUEST)
        return Decision(keep=True, reason=asks, label=label, confidence=confidence, method="rules" if label is None else "model" if agrees else "safety_rule")
    if scores and label == REQUEST and score >= KEEP_AT - 1 and x.needs:
        return Decision(keep=True, reason=asks, label=label, confidence=confidence, method="model")
    if x.needs and lx.CALL.search(text) and score >= KEEP_AT - 1 and not named and not any(noise.values()):
        return Decision(keep=True, reason="Asks for help, place not given", label=label, confidence=confidence, method="safety_rule" if label else "rules")
    # The word list for this language is short or missing, so silence from the rules proves nothing.
    # The same goes for Hindi or Malayalam typed in Latin letters, which people spell in many ways.
    if (language not in FULL or (romanised and language != "en")) and not any(noise.values()) and not lx.SAFE.search(text):
        return Decision(keep=True, reason=UNREAD, method="safety_rule")
    if is_safe_update(text):
        return Decision(keep=False, reason="Says people are safe", label=label, confidence=confidence, method="rules")
    plain = loudest in ("prayer", "thanks") and not noise["appeal"]
    if noise[loudest] and (label in (None, REQUEST) or loudest == "offer" or plain):
        return Decision(keep=False, reason=NOISE_REASONS[loudest], label=label, confidence=confidence, method="rules")
    if label:
        return Decision(keep=False, reason=REASONS[label], label=label, confidence=confidence, method="model")
    reason = "Not enough information" if x.needs or lx.CALL.search(text) else "Unrelated"
    return Decision(keep=False, reason=reason, method="rules")

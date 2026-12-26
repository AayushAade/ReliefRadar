"""Decide whether a new message is about an incident already on the board.

Merging the wrong messages can hide people who still need help, so every merge needs positive evidence,
and any clear conflict (another landmark, a very different head count) keeps incidents apart.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from rapidfuzz import fuzz

from .geo import km
from .models import Extraction, Incident

WINDOW_HOURS = 18
MERGE_AT = 5
LIFE = {"rescue"}
GOODS = {"food", "water", "medical", "shelter", "supplies"}


@dataclass
class Evidence:
    """What the engine remembers about an incident for matching. Never leaves the server."""

    texts: list[str] = field(default_factory=list)
    phones: set[str] = field(default_factory=set)
    people: list[int] = field(default_factory=list)
    landmarks: list[tuple[str, str]] = field(default_factory=list)
    needs: set[str] = field(default_factory=set)


def _landmark_words(label: str) -> set[str]:
    return {w for w in re.findall(r"[a-z]+", label.lower()) if len(w) > 2 and w not in {"near", "church", "temple", "school", "college", "hospital", "camp", "relief", "bridge", "junction", "road", "station", "railway", "the", "colony", "home", "old", "age", "mosque"}}


def compare_landmarks(kind: str, label: str, known: list[tuple[str, str]]) -> int:
    """1 same landmark, -1 different landmark, 0 cannot tell."""
    best = 0
    for other_kind, other in known:
        a, b = _landmark_words(label), _landmark_words(other)
        if kind == other_kind:
            if a and b:
                same = any(fuzz.ratio(x, y) >= 80 for x in a for y in b)
                best = max(best, 1) if same else best or -1
            else:
                best = 1
        elif not best:
            best = -1
    return best


def similar(text: str, texts: list[str]) -> float:
    return max((fuzz.token_set_ratio(text, t) for t in texts[-12:]), default=0)


def score_match(x: Extraction, text: str, phones: set[str], at: float, incident: Incident, seen: Evidence) -> tuple[int, list[str]]:
    """Return (evidence points, reasons in plain words). Points below MERGE_AT mean "keep separate"."""
    if incident.status in ("resolved", "dismissed") or abs(at - incident.updated_at) > WINDOW_HOURS * 3600:
        return 0, []
    points, why = 0, []
    here, there = x.location, incident.location
    distance = km((here.lat, here.lon), (there.lat, there.lon)) if here.lat is not None and there.lat is not None else None
    exact = here.precision in ("gps", "place") and there.precision in ("gps", "place")

    if phones & seen.phones:
        if distance is not None and exact and distance > 30:
            return 0, []
        points += 6
        why.append("Same phone number")
    # "4 people stuck in Ranni" and "60 people stuck in Ranni" read alike but are different emergencies.
    if not points and x.people and seen.people and min(max(x.people, p) / min(x.people, p) for p in seen.people) >= 1.8:
        return 0, []
    alike = similar(text, seen.texts)
    if alike >= 90 and len(text) > 40:
        points += 6
        why.append("Same wording")
    elif alike >= 75 and len(text) > 40:
        points += 2
        why.append("Similar wording")

    if distance is not None and exact:
        both_gps = here.precision == there.precision == "gps"
        if distance > (0.6 if both_gps else 4):
            return (points, why) if points >= 6 and distance < 12 else (0, [])
        points += 4 if both_gps else 3
        why.append(f"Same place, {there.name}" if distance < 0.05 or here.name == there.name else f"{distance:.1f} km apart")
    elif here.precision == "none" or there.precision == "none" or not exact:
        if points < 6:
            return 0, []

    mine, theirs = set(x.needs), seen.needs
    if mine & theirs:
        points += 1
        why.append("Same need")
    elif mine and theirs:
        life = bool(mine & LIFE), bool(theirs & LIFE)
        points -= 3 if life[0] != life[1] else 1

    if x.landmark and x.landmark_kind and seen.landmarks:
        verdict = compare_landmarks(x.landmark_kind, x.landmark, seen.landmarks)
        points += {1: 3, 0: 0, -1: -4}[verdict]
        if verdict == 1:
            why.append(f"Same {x.landmark_kind}")

    if x.people and seen.people:
        gap = min(abs(x.people - p) for p in seen.people)
        ratio = min(max(x.people, p) / min(x.people, p) for p in seen.people)
        if gap <= max(1, 0.15 * x.people):
            points += 2
            why.append("Same number of people" if gap == 0 else "Similar number of people")
        elif ratio >= 1.8:
            points -= 3
    elif not x.people and not x.landmark and exact and mine & theirs & LIFE and len(seen.texts) >= 1:
        points += 1  # A vaguer repeat of a report from the same spot.
    if x.area_report != incident.area_report:
        points -= 3
    elif x.area_report and incident.area_report:
        points += 2
        why.append("Both describe the whole area")
    return points, why


def best_match(x: Extraction, text: str, phones: set[str], at: float, incidents: dict[str, Incident], evidence: dict[str, Evidence]) -> tuple[str | None, list[str]]:
    ranked = sorted(((*score_match(x, text, phones, at, inc, evidence[i]), i) for i, inc in incidents.items() if i in evidence), key=lambda r: (-r[0], r[2]))
    if ranked and ranked[0][0] >= MERGE_AT:
        return ranked[0][2], ranked[0][1]
    return None, []

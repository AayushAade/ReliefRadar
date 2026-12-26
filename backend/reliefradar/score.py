"""Urgency from 0 to 100, as a sum of parts a coordinator can read and challenge."""

from __future__ import annotations

import math

from .extract import NEED_TEXT, join
from .models import Incident, Priority, ScorePart

NEED_POINTS = {"rescue": 40, "medical": 38, "water": 26, "food": 22, "shelter": 18, "supplies": 12}
DANGER_POINTS = {"Medical emergency": 26, "Landslide or collapse": 24, "Water rising": 15, "On a roof or upper floor": 12, "No food or water": 10, "Trapped": 9}
VULNERABLE_POINTS = {"Patient or disabled": 7, "Pregnant": 7, "Children": 5, "Elderly": 5}


def priority(score: int) -> Priority:
    return "critical" if score >= 80 else "high" if score >= 60 else "medium" if score >= 40 else "low"


def score(incident: Incident, now: float) -> tuple[int, list[ScorePart]]:
    needs = sorted(incident.needs, key=lambda n: -NEED_POINTS[n])
    need = min(NEED_POINTS[needs[0]] + 2 * (len(needs) - 1), 40) if needs else 6
    danger = min(sum(DANGER_POINTS[d] for d in incident.danger), 32)
    vulnerable = min(sum(VULNERABLE_POINTS[v] for v in incident.vulnerable), 12)
    n = incident.people or incident.families or 0
    people = min(round(4 * math.log10(n) + 1), 8) if n else 1
    hours = max(0.0, (now - incident.created_at) / 3600)
    waiting = min(round(hours), 4)
    confirm = min(2 * (incident.reports - 1), 4)
    parts = [
        ScorePart(key="need", label="Type of need", points=need, max=40, detail=join([NEED_TEXT[x] for x in needs]).capitalize() or "Not stated"),
        ScorePart(key="danger", label="Danger signs", points=danger, max=32, detail=join(incident.danger) or "None mentioned"),
        ScorePart(key="vulnerable", label="People at higher risk", points=vulnerable, max=12, detail=join(incident.vulnerable) or "None mentioned"),
        ScorePart(key="people", label="Number of people", points=people, max=8, detail=f"{n:,} {'reported' if incident.people else 'families reported'}" if n else "Unknown"),
        ScorePart(key="waiting", label="Time waiting", points=waiting, max=4, detail="Under an hour" if hours < 1 else f"{hours:.0f} hour{'s' if round(hours) != 1 else ''} since the first report"),
        ScorePart(key="reports", label="Separate reports", points=confirm, max=4, detail=f"{incident.reports} report{'s' if incident.reports != 1 else ''}"),
    ]
    return min(100, sum(p.points for p in parts)), parts

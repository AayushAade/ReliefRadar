"""Suggest a response unit. The roster is demonstration data, not real units or real availability."""

from __future__ import annotations

from .extract import NEED_TEXT, join
from .geo import km
from .models import Incident, Team, TeamOption

_ROSTER = [
    ("boat-aluva", "Boat Unit, Aluva", "Boat rescue", "Aluva", "Ernakulam", 10.1076, 76.3516, 12, ["rescue", "food", "water"]),
    ("boat-paravur", "Boat Unit, North Paravur", "Boat rescue", "North Paravur", "Ernakulam", 10.1450, 76.2290, 12, ["rescue", "food", "water"]),
    ("medic-kochi", "Medical Unit, Kochi", "Medical", "Kochi", "Ernakulam", 9.9399, 76.2602, 6, ["medical"]),
    ("boat-chengannur", "Boat Unit, Chengannur", "Boat rescue", "Chengannur", "Alappuzha", 9.3183, 76.6111, 12, ["rescue", "food", "water"]),
    ("boat-kuttanad", "Country Boat Unit, Kuttanad", "Boat rescue", "Nedumudi", "Alappuzha", 9.4430, 76.4050, 8, ["rescue", "food", "water"]),
    ("supply-alappuzha", "Supply Unit, Alappuzha", "Relief supplies", "Alappuzha", "Alappuzha", 9.4981, 76.3388, 400, ["food", "water", "shelter", "supplies"]),
    ("medic-thiruvalla", "Medical Boat, Thiruvalla", "Medical", "Thiruvalla", "Pathanamthitta", 9.3835, 76.5741, 6, ["medical", "rescue"]),
    ("fire-ranni", "Fire and Rescue Unit, Ranni", "Fire and rescue", "Ranni", "Pathanamthitta", 9.3860, 76.7850, 10, ["rescue", "medical"]),
    ("fire-chalakudy", "Fire and Rescue Unit, Chalakudy", "Fire and rescue", "Chalakudy", "Thrissur", 10.3010, 76.3330, 10, ["rescue", "medical"]),
    ("supply-thrissur", "Supply Unit, Thrissur", "Relief supplies", "Thrissur", "Thrissur", 10.5276, 76.2144, 400, ["food", "water", "shelter", "supplies"]),
    ("hill-idukki", "Hill Rescue Unit, Idukki", "Landslide rescue", "Cheruthoni", "Idukki", 9.8480, 76.9650, 14, ["rescue", "medical"]),
    ("hill-wayanad", "Hill Rescue Unit, Wayanad", "Landslide rescue", "Kalpetta", "Wayanad", 11.6080, 76.0830, 14, ["rescue", "medical"]),
    ("supply-malappuram", "Supply Unit, Malappuram", "Relief supplies", "Nilambur", "Malappuram", 11.2770, 76.2260, 300, ["food", "water", "shelter", "supplies"]),
    ("fire-kozhikode", "Fire and Rescue Unit, Kozhikode", "Fire and rescue", "Kozhikode", "Kozhikode", 11.2588, 75.7804, 10, ["rescue", "medical"]),
    ("volunteer-kottayam", "Volunteer Unit, Kottayam", "Local volunteers", "Kottayam", "Kottayam", 9.5916, 76.5222, 20, ["rescue", "food", "water", "supplies"]),
    ("volunteer-kollam", "Volunteer Boat Unit, Kollam", "Local volunteers", "Kollam", "Kollam", 8.8932, 76.6141, 16, ["rescue", "food", "water"]),
]


def roster() -> dict[str, Team]:
    keys = ("id", "name", "kind", "base", "district", "lat", "lon", "capacity", "skills")
    return {row[0]: Team(**dict(zip(keys, row, strict=True))) for row in _ROSTER}


def suggest(incident: Incident, teams: dict[str, Team], limit: int = 3) -> list[TeamOption]:
    if not incident.needs:
        return []
    here = incident.location
    medical_first = "Medical emergency" in incident.danger or "Pregnant" in incident.vulnerable
    primary = "medical" if "medical" in incident.needs and (medical_first or "rescue" not in incident.needs) else incident.needs[0]
    ranked = []
    for team in teams.values():
        if primary not in team.skills:
            continue
        distance = km((here.lat, here.lon), (team.lat, team.lon)) if here.lat is not None and here.lon is not None else None
        busy = len([i for i in team.incident_ids if i != incident.id])
        cost = (distance or 0) + 40 * busy
        cost -= 15 if "Landslide or collapse" in incident.danger and team.kind == "Landslide rescue" else 0
        cost += 12 if team.kind == "Landslide rescue" and "Landslide or collapse" not in incident.danger else 0
        covers = [n for n in incident.needs if n in team.skills]
        cost -= 4 * (len(covers) - 1)
        reason = f"Covers {join([NEED_TEXT[n] for n in covers])}"
        if busy:
            reason += f". Already on {busy} other incident{'s' if busy > 1 else ''}"
        ranked.append((cost, team.id, TeamOption(team_id=team.id, distance_km=round(distance, 1) if distance is not None else None, reason=reason)))
    return [r[2] for r in sorted(ranked, key=lambda r: r[:2])[:limit]]

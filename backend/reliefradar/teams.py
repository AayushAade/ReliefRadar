"""Suggest a response unit. The roster is demonstration data, not real units or real availability."""

from __future__ import annotations

from functools import lru_cache

from .extract import NEED_TEXT, join
from .geo import fold, gazetteer, km
from .models import Incident, Team, TeamOption

KINDS = {
    "boat": ("Boat Unit", "Boat rescue", 12, ["rescue", "food", "water"]),
    "medic": ("Medical Unit", "Medical", 6, ["medical"]),
    "supply": ("Supply Unit", "Relief supplies", 400, ["food", "water", "shelter", "supplies"]),
    "fire": ("Fire and Rescue Unit", "Fire and rescue", 10, ["rescue", "medical"]),
    "hill": ("Hill Rescue Unit", "Landslide rescue", 14, ["rescue", "medical"]),
    "volunteer": ("Volunteer Unit", "Local volunteers", 20, ["rescue", "food", "water", "supplies"]),
}
# Placed in towns that often need relief or act as hubs for it. Coordinates come from the place data.
BASES = {
    "Andaman and Nicobar": "Port Blair: boat",
    "Andhra Pradesh": "Vijayawada: boat supply; Visakhapatnam: medic; Rajahmundry: boat; Kurnool: fire",
    "Arunachal Pradesh": "Itanagar: hill; Pasighat: boat",
    "Assam": "Guwahati: supply medic fire; Silchar: boat; Dibrugarh: boat; Dhemaji: boat; Barpeta: volunteer",
    "Bihar": "Patna: boat medic fire; Darbhanga: boat; Supaul: boat; Muzaffarpur: supply; Bhagalpur: boat",
    "Chandigarh": "Chandigarh: fire medic",
    "Chhattisgarh": "Raipur: fire medic",
    "Delhi": "Delhi: boat medic fire",
    "Goa": "Panaji: fire",
    "Gujarat": "Vadodara: boat; Surat: boat; Ahmedabad: medic fire; Rajkot: supply fire",
    "Haryana": "Karnal: boat",
    "Himachal Pradesh": "Shimla: hill; Kullu: hill; Mandi: medic",
    "Jammu and Kashmir": "Srinagar: boat medic fire; Jammu: boat; Anantnag: volunteer",
    "Jharkhand": "Ranchi: medic fire; Sahibganj: boat",
    "Karnataka": "Bengaluru: fire medic; Belagavi: boat; Madikeri: hill; Kalaburagi: supply",
    "Kerala": "Aluva: boat; North Paravur: boat; Kochi: medic; Chengannur: boat; Nedumudi: boat; Alappuzha: supply; Thiruvalla: medic; Ranni: fire; Chalakudy: fire; Thrissur: supply; Cheruthoni: hill; Kalpetta: hill; Nilambur: supply; Kozhikode: fire; Kottayam: volunteer; Kollam: volunteer",
    "Ladakh": "Leh: hill",
    "Lakshadweep": "Kavaratti: medic",
    "Madhya Pradesh": "Bhopal: medic fire; Jabalpur: boat; Gwalior: boat",
    "Maharashtra": "Mumbai: boat medic fire; Kolhapur: boat; Sangli: boat; Nagpur: supply fire; Pune: medic",
    "Manipur": "Imphal: boat medic",
    "Meghalaya": "Shillong: hill; Tura: boat",
    "Mizoram": "Aizawl: hill",
    "Nagaland": "Dimapur: fire",
    "Odisha": "Bhubaneswar: medic fire; Puri: boat; Kendrapara: boat; Balasore: supply",
    "Puducherry": "Puducherry: boat",
    "Punjab": "Gurdaspur: boat; Ludhiana: medic fire",
    "Rajasthan": "Jaipur: medic fire; Kota: boat; Barmer: supply",
    "Sikkim": "Gangtok: hill",
    "Tamil Nadu": "Chennai: boat medic fire; Cuddalore: boat; Nagapattinam: supply; Udhagamandalam: hill; Thoothukudi: boat",
    "Telangana": "Hyderabad: boat medic fire; Warangal: boat",
    "Tripura": "Agartala: boat",
    "Uttar Pradesh": "Lucknow: medic fire; Gorakhpur: boat; Prayagraj: boat; Varanasi: boat; Bahraich: boat; Agra: supply",
    "Uttarakhand": "Dehradun: medic fire; Joshimath: hill; Haridwar: boat",
    "West Bengal": "Kolkata: boat medic fire; Siliguri: hill; Gosaba: boat; Malda: supply",
}


@lru_cache
def _units() -> tuple[Team, ...]:
    g, out = gazetteer(), []
    for state, line in BASES.items():
        for base in line.split(";"):
            town, kinds = (part.strip() for part in base.split(":"))
            known = [p for p in [*g.latin.get(fold(town), []), *g.villages.named(fold(town))] if p.tier and p.state == state]
            p = max(known, key=lambda p: (-p.tier, p.pop))
            for kind in kinds.split():
                name, label, capacity, skills = KINDS[kind]
                out.append(Team(id=f"{kind}-{town.lower().replace(' ', '-')}", name=f"{name}, {town}", kind=label, base=town, district=p.district, state=state, lat=p.lat, lon=p.lon, capacity=capacity, skills=skills))
    return tuple(out)


def roster() -> dict[str, Team]:
    return {t.id: t.model_copy(deep=True) for t in _units()}


def suggest(incident: Incident, teams: dict[str, Team], limit: int = 3) -> list[TeamOption]:
    here = incident.location
    if here.lat is None:  # Nobody can be sent to an unknown place, but a known state narrows the choice.
        teams = {k: t for k, t in teams.items() if here.state and t.state == here.state}
    if not incident.needs:
        return []
    medical_first = "Medical emergency" in incident.danger or "Pregnant" in incident.vulnerable
    cut_off = "rescue" in incident.needs and {"On a roof or upper floor", "Trapped", "Water rising"} & set(incident.danger)
    primary = "medical" if "medical" in incident.needs and not cut_off and (medical_first or "rescue" not in incident.needs) else "rescue" if cut_off else incident.needs[0]
    ranked = []
    for team in teams.values():
        if primary not in team.skills:
            continue
        distance = km((here.lat, here.lon), (team.lat, team.lon)) if here.lat is not None and here.lon is not None else None
        busy = len([i for i in team.incident_ids if i != incident.id])
        cost = (distance or 0) + 40 * busy
        cost -= 15 if "Landslide or collapse" in incident.danger and team.kind == "Landslide rescue" else 0
        cost += 12 if team.kind == "Landslide rescue" and "Landslide or collapse" not in incident.danger else 0
        cost += 5 if primary == "medical" and team.kind != "Medical" else 0
        # A boat is no use at a fire or a collapsed building, however close it is.
        if "flood" not in incident.hazards and set(incident.hazards) & {"fire", "earthquake", "landslide"}:
            cost += 2000 if team.kind == "Boat rescue" else 0
            cost -= 60 if team.kind == "Fire and rescue" and "landslide" not in incident.hazards else 0
        covers = [n for n in incident.needs if n in team.skills]
        cost -= 4 * (len(covers) - 1)
        reason = f"Covers {join([NEED_TEXT[n] for n in covers])}"
        if busy:
            reason += f". Already on {busy} other incident{'s' if busy > 1 else ''}"
        ranked.append((cost, team.id, TeamOption(team_id=team.id, distance_km=round(distance, 1) if distance is not None else None, reason=reason)))
    return [r[2] for r in sorted(ranked, key=lambda r: r[:2])[:limit]]

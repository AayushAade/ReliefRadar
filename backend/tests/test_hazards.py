"""Safety advice for one kind of disaster can be deadly in another, so each reply must fit what the messages describe."""

import pytest
from reliefradar.engine import Workspace

UP = "highest safe floor"
SLOPE = "Move away from the slope"
PATIENT = "Keep the patient warm"
WATER = "floodwater"

CASES = [
    ("Fire in our building in Chennai, 5 people trapped on third floor, send help", None),
    ("Fire in our house in Rampur, 3 people trapped, please send help", None),
    ("सूरत में आग लगी है, 5 लोग छत पर फंसे हैं, मदद भेजो", None),
    ("Building collapsed in Bhuj after the earthquake, 4 people trapped under rubble, please send help", None),
    ("भुज में इमारत ढह गई, 4 लोग फंसे हैं, मदद भेजो", None),
    ("Cyclone tore our roof off in Puri, 8 of us need shelter and drinking water", None),
    ("Heatwave in Nagpur, old man unconscious, need ambulance", None),
    ("Gas leak in Visakhapatnam, 6 people trapped, need ambulance", None),
    ("Bus fell into a gorge near Shimla, 12 people trapped, send rescue", None),
    ("Earthquake in Imphal, 20 of us need drinking water and food", None),
    ("Landslide in Mandi, 6 people buried, need rescue", SLOPE),
    ("Landslide in Joshimath, our house collapsed, 5 people trapped, send help", SLOPE),
    ("Water is rising in Patna, 6 of us on the roof with a baby, send a boat", UP),
    ("दरभंगा में घर में पानी भर गया है, 5 लोग फंसे हैं, मदद चाहिए", UP),
    ("My grandmother needs insulin in Silchar, roads are blocked", PATIENT),
]


@pytest.mark.parametrize(("text", "advice"), CASES)
async def test_advice_fits_the_disaster(text, advice):
    ws = Workspace("t", None)
    await ws.add(text, "report")
    (incident,) = ws.incidents.values()
    reply = incident.replies["en"]
    assert "112" in reply
    assert [a for a in (UP, SLOPE, PATIENT) if a in reply] == ([advice] if advice else [])
    assert (WATER in reply) == (advice == UP)


async def test_a_later_message_about_fire_takes_the_flood_advice_away():
    ws = Workspace("t", None)
    await ws.add("Water is rising near the Shiva temple in Patna, 6 people on the roof, send a boat", "report")
    (incident,) = ws.incidents.values()
    assert UP in incident.replies["en"]
    await ws.add("Fire near the Shiva temple in Patna, 6 people on the roof, send help", "report")
    assert len(ws.incidents) == 1 and UP not in incident.replies["en"]


@pytest.mark.parametrize("text", [CASES[0][0], CASES[3][0], CASES[10][0]])
async def test_no_boat_is_suggested_away_from_water(text):
    ws = Workspace("t", None)
    await ws.add(text, "report")
    (incident,) = ws.incidents.values()
    assert incident.options and all(ws.teams[o.team_id].kind != "Boat rescue" for o in incident.options)

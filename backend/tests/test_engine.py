"""Merging, ranking, approval and replay."""
import json

import pytest
from reliefradar.config import BACKEND
from reliefradar.engine import Refused, Workspace


async def board(*texts):
    ws = Workspace("t", None, "live")
    for t in texts:
        await ws.add(t, "report", at=1000.0)
    return ws


@pytest.fixture
async def replayed():
    ws = Workspace("t", None)
    await ws.control("finish")
    return ws


# The demo set covers all of India. The first set, all in Kerala, stays as a check that the wider reach broke nothing.
SETS = {"india": BACKEND / "data/test_messages.json", "kerala": BACKEND / "tests/data/kerala_messages.json"}


@pytest.mark.parametrize("name", SETS)
async def test_every_label_in_both_message_sets_matches(name):
    truth = json.loads(SETS[name].read_text(encoding="utf8"))["messages"]
    ws = Workspace("t", None)
    ws.rows = [dict(at=1000.0 + r["minute"] * 60, text=r["text"], source="test") for r in truth]
    ws.replay.total = 40
    await ws.control("finish")
    s, replayed = ws.stats(), ws
    assert (s.total, s.incidents, s.filtered, s.duplicates) == (40, 19, 8, 1)
    owner = {}
    for t, m in zip(truth, replayed.messages.values(), strict=True):
        assert m.decision.keep == bool(t["incident"]), m.text
        if t["incident"]:
            assert owner.setdefault(t["incident"], m.incident_id) == m.incident_id, m.text
            assert (m.extraction.people, m.extraction.location.name) == (t["people"], t["place"]), m.text
        else:
            assert m.decision.reason == t["reason"], m.text
    assert len(set(owner.values())) == 19


async def test_people_are_not_counted_twice(replayed):
    church = next(i for i in replayed.incidents.values() if i.reports == 3 and i.location.name == "Chengannur")
    assert church.people == 6


async def test_different_landmarks_in_one_town_stay_apart():
    ws = await board("10 people trapped near St Mary church, Aluva. Send boat", "10 people trapped near Government school, Aluva. Send boat")
    assert len(ws.incidents) == 2


async def test_very_different_head_counts_stay_apart():
    ws = await board("4 people stuck in Ranni, please send a boat", "60 people stuck in Ranni, please send a boat")
    assert len(ws.incidents) == 2


async def test_same_phone_number_joins_vague_reports():
    ws = await board("Family of 5 trapped in Pandalam, send boat 9876543210", "We are still stuck here, water rising, please help us. Call 98765 43210")
    assert len(ws.incidents) == 1
    assert "Same phone number" in ws.messages["m2"].match_reasons


async def test_phone_numbers_never_reach_the_saved_state():
    ws = await board("Family of 5 trapped in Pandalam, send boat 9876543210")
    assert "9876543210" not in ws.dump()


async def test_retweets_do_not_add_reports():
    text = "10 students stranded in a hostel near Kalady bridge, please send a boat"
    ws = await board(text, f"RT @someone: {text}")
    (incident,) = ws.incidents.values()
    assert incident.reports == 1 and ws.messages["m2"].status == "duplicate"


async def test_a_plea_without_a_place_is_kept_and_marked():
    ws = await board("We are 5 people stuck on the roof, water still rising, please help")
    (incident,) = ws.incidents.values()
    assert incident.location.precision == "none" and incident.options == []
    assert "exact location" in incident.replies["en"]


async def test_safe_message_flags_but_never_closes(replayed):
    flagged = [i for i in replayed.incidents.values() if i.says_safe]
    assert len(flagged) == 1 and flagged[0].status == "pending_review"


async def test_score_is_the_sum_of_its_parts(replayed):
    for i in replayed.incidents.values():
        assert i.score == min(100, sum(p.points for p in i.breakdown))
        assert all(0 <= p.points <= p.max for p in i.breakdown)


async def test_waiting_raises_the_score():
    ws = Workspace("t", None)
    await ws.add("Family of 6 trapped in Ranni, send boat", "report")
    (incident,) = ws.incidents.values()
    before = incident.score
    ws.replay.clock += 5 * 3600
    ws.refresh(incident)
    assert incident.score > before


async def test_assignment_lifecycle(replayed):
    iid, incident = next(iter(replayed.incidents.items()))
    team = incident.options[0].team_id
    with pytest.raises(Refused):
        await replayed.assign(iid, "no-such-team", "Asha")
    await replayed.assign(iid, team, "Asha")
    assert incident.status == "assigned" and replayed.teams[team].incident_ids == [iid]
    with pytest.raises(Refused):
        await replayed.assign(iid, team, "Asha")
    with pytest.raises(Refused):
        await replayed.edit_reply(iid, "en", "changed", "Asha")
    await replayed.set_status(iid, "in_progress", "Asha")
    await replayed.set_status(iid, "resolved", "Asha")
    assert replayed.teams[team].incident_ids == [] and replayed.stats().resolved == 1
    assert [a.actor for a in incident.activity][-3:] == ["Asha"] * 3


async def test_busy_team_is_not_the_first_choice_again():
    ws = await board("Family of 6 trapped near St Mary church, Aluva. Send boat", "9 people trapped near Government school, Aluva. Send boat")
    first, second = ws.incidents.values()
    chosen = first.options[0].team_id
    await ws.assign(first.id, chosen, "Asha")
    assert second.options[0].team_id != chosen


async def test_split_gives_the_report_its_own_incident():
    ws = await board("Family of 6 trapped in Ranni, send boat", "6 people trapped in Ranni please help")
    (incident,) = ws.incidents.values()
    fresh = await ws.split(incident.id, "m2", "Asha")
    assert len(ws.incidents) == 2 and fresh.message_ids == ["m2"] and incident.message_ids == ["m1"]
    with pytest.raises(Refused):
        await ws.split(incident.id, "m1", "Asha")


async def test_operator_location_is_not_overwritten():
    ws = await board("We are 5 people stuck on the roof, water still rising, please help us 9876543210")
    (incident,) = ws.incidents.values()
    await ws.set_location(incident.id, "Edathua", "Alappuzha", "Kerala", 9.368, 76.474, "Asha")
    await ws.add("5 people stuck in Ranni, please help us. 9876543210", "report", at=1100.0)
    assert incident.location.name == "Edathua"


async def test_edited_reply_survives_new_reports():
    ws = await board("Family of 6 trapped in Ranni, send boat")
    (incident,) = ws.incidents.values()
    await ws.edit_reply(incident.id, "en", "Stay on the roof.", "Asha")
    await ws.add("6 people trapped in Ranni please help", "report", at=1100.0)
    assert incident.replies["en"] == "Stay on the roof." and incident.reports == 2


async def test_state_survives_a_restart(replayed):
    again = Workspace.load(replayed.dump(), None)
    assert again.stats() == replayed.stats()
    await again.add("Family of 6 trapped near St Thomas church, Chengannur, please send boat", "report")
    assert len(again.incidents) == 19


@pytest.mark.parametrize(("place", "language", "first", "last"), [
    ("Aluva", "ml", "\u0d00", "\u0d7f"), ("Velachery, Chennai", "ta", "\u0b80", "\u0bff"), ("Vijayawada", "te", "\u0c00", "\u0c7f"), ("Belagavi", "kn", "\u0c80", "\u0cff"),
    ("Silchar", "as", "\u0980", "\u09ff"), ("Siliguri", "bn", "\u0980", "\u09ff"), ("Vadodara", "gu", "\u0a80", "\u0aff"), ("Gurdaspur", "pa", "\u0a00", "\u0a7f"), ("Kendrapara", "or", "\u0b00", "\u0b7f"), ("Sangli", "mr", "\u0900", "\u097f"),
])
async def test_replies_come_in_english_hindi_and_the_language_of_the_state(place, language, first, last):
    ws = await board(f"Family of 6 trapped in {place}, please send a boat")
    (incident,) = ws.incidents.values()
    assert list(incident.replies) == ["en", "hi", language]
    assert sum(first <= c <= last for c in incident.replies[language]) > 60 and "112" in incident.replies[language]


async def test_a_name_shared_by_many_places_gets_no_pin():
    ws = await board("9 people stuck on a rooftop in Rampur village, please send a boat")
    (incident,) = ws.incidents.values()
    assert incident.location.lat is None and incident.location.unsure == "Rampur" and incident.location.choices > 500
    assert incident.options == [] and "not confirmed" in incident.summary


async def test_the_state_a_board_covers_settles_a_shared_name():
    ws = Workspace("t", None, "live")
    await ws.set_focus("Himachal Pradesh")
    await ws.add("9 people stuck on a rooftop in Hamirpur, please send a boat", "report", at=1000.0)
    (incident,) = ws.incidents.values()
    assert incident.location.state == "Himachal Pradesh" and incident.location.lat


async def test_a_language_the_rules_cannot_read_goes_to_a_person():
    ws = await board("سری نگر میں ہم پانچ لوگ چھت پر پھنسے ہیں", "ꯑꯩꯈꯣꯌ ꯌꯨꯝꯗ ꯂꯩꯔꯤ")
    assert len(ws.incidents) == 2
    assert "Message in Urdu that needs a person to read it" in ws.incidents["RR-1001"].summary


async def test_units_are_suggested_near_the_incident_in_any_state():
    from reliefradar.teams import BASES, roster
    assert {t.state for t in roster().values()} == set(BASES) and len(BASES) >= 35
    ws = await board("Family of 6 trapped in Dibrugarh, please send a boat")
    (incident,) = ws.incidents.values()
    assert incident.options[0].team_id == "boat-dibrugarh"

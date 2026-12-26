"""How often is a town found where it really is? Writes one plea about each town and compares the pin with the map.

    cd backend && .venv/bin/python ../ml/check_places.py

Checks towns above 50,000 people twice: in English, with and without the state, and in the script their own state uses.
"Asked" means the name fits several places and ReliefRadar asks a person instead of choosing. That is not an error.
"""

import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
from reliefradar.geo import HOME, gazetteer, km  # noqa: E402
from reliefradar.scripts import INDIC, script_of  # noqa: E402

PLEA = {
    "beng": "{} স্টেশনের কাছে ৫ জন আটকে আছি, নৌকা পাঠান",
    "gujr": "{}માં ૫ લોકો ફસાયા છે, હોડી મોકલો",
    "orya": "{}ରେ ୫ ଜଣ ଅଟକି ଛନ୍ତି, ଡଙ୍ଗା ପଠାନ୍ତୁ",
    "taml": "{} பேருந்து நிலையம் அருகே 5 பேர் சிக்கியுள்ளோம், படகு அனுப்புங்கள்",
    "telu": "{}లో 5 మంది చిక్కుకున్నారు, పడవ పంపండి",
    "knda": "{} ಬಸ್ ನಿಲ್ದಾಣದ ಬಳಿ 5 ಜನ ಸಿಲುಕಿದ್ದೇವೆ, ದೋಣಿ ಕಳುಹಿಸಿ",
    "mlym": "{} ബസ് സ്റ്റാൻഡിന് അടുത്ത് 5 പേർ കുടുങ്ങി, ബോട്ട് അയക്കൂ",
    "guru": "{} ਵਿੱਚ 5 ਲੋਕ ਫਸੇ ਹਨ, ਕਿਸ਼ਤੀ ਭੇਜੋ",
    "deva": "{} में 5 लोग छत पर फंसे हैं, नाव भेजो",
}
NAMES = {"beng": "Bengali and Assamese", "gujr": "Gujarati", "orya": "Odia", "taml": "Tamil", "telu": "Telugu", "knda": "Kannada", "mlym": "Malayalam", "guru": "Punjabi", "deva": "Hindi and Marathi"}


def main(show: int) -> None:
    places = gazetteer()
    score: dict[str, Counter] = {}
    wrong = []

    def check(group: str, text: str, p) -> None:
        at, _ = places.locate(text)
        near = at.lat is not None and km((at.lat, at.lon), (p.lat, p.lon)) < 25
        result = "right" if near or (at.precision == "district" and at.district == p.district) else "asked" if at.lat is None and at.unsure else "missed" if at.lat is None else "wrong"
        score.setdefault(group, Counter())[result] += 1
        if result in ("wrong", "missed"):
            wrong.append(f"{result}: {text}  ->  {at.name}, {at.state}")

    script_in = {state: script for script, states in HOME.items() for state in sorted(states)}
    for p in places.places:
        if p.pop < 50_000:
            continue
        check("English, name only", f"Family of 5 stuck in {p.name}, please send a boat", p)
        check("English, with state", f"Family of 5 stuck in {p.name}, {p.state}", p)
        script = script_in.get(p.state, "guru" if p.state == "Punjab" else "deva")
        spelt = [n for n in p.alt if INDIC.match(n) and script_of(n) == script]
        if spelt:
            check(NAMES[script], PLEA[script].format(max(spelt, key=len)), p)
    print(f"{'':24}{'towns':>7}{'right':>7}{'asked':>7}{'missed':>7}{'wrong':>7}")
    for group, c in score.items():
        print(f"{group:24}{c.total():7}{c['right']:7}{c['asked']:7}{c['missed']:7}{c['wrong']:7}")
    print("\n".join(wrong[:show]))


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 0)

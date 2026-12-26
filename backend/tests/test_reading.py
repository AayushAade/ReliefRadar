"""Masking, place finding and extraction."""
import pytest
from reliefradar.classify import decide
from reliefradar.config import settings
from reliefradar.extract import extract, read_families, read_people
from reliefradar.geo import gazetteer, read_coordinates
from reliefradar.text import clean, detect_language, mask, phone_tokens


def read(text):
    text = clean(text)
    coordinates, text = read_coordinates(text)
    lang, roman = detect_language(text)
    text = mask(text, gazetteer().names)
    x = extract(text, coordinates)
    return x, decide(text, lang, roman, x), text


@pytest.mark.parametrize("number", ["9876543210", "+91 98765 43210", "098765-43210", "987 654 3210", "0484-2345678", "+919876543210"])
def test_phone_numbers_are_hidden(number):
    out = mask(f"Need boat at Aluva, call {number} now")
    assert "[phone hidden]" in out
    assert not any(ch.isdigit() for ch in out)


def test_same_phone_in_different_formats_gives_the_same_token():
    assert phone_tokens("call +91 98765 43210", "k") == phone_tokens("ph: 9876543210", "k")
    assert phone_tokens("call 9876543210", "k") != phone_tokens("call 9876543210", "other")


def test_without_a_setting_the_server_makes_its_own_phone_key(tmp_path, monkeypatch):
    monkeypatch.setenv("PHONE_SECRET", "")
    monkeypatch.setenv("DATA_DIR", str(tmp_path / "one"))
    first, again = settings.__wrapped__(), settings.__wrapped__()
    assert len(first.phone_secret) >= 32
    assert first.phone_secret == again.phone_secret, "a restart must still match earlier callers"
    assert (tmp_path / "one/phone.key").stat().st_mode & 0o077 == 0, "other users must not read it"
    monkeypatch.setenv("DATA_DIR", str(tmp_path / "two"))
    assert settings.__wrapped__().phone_secret != first.phone_secret, "every install has its own"
    monkeypatch.setenv("PHONE_SECRET", "chosen")
    assert settings.__wrapped__().phone_secret == "chosen"


def test_names_next_to_phone_numbers_are_hidden_but_places_stay():
    out = mask("Contact Ravi Kumar 9876543210, near Chengannur", gazetteer().names)
    assert "Ravi" not in out and "Chengannur" in out


@pytest.mark.parametrize("text", ["My uncle Mr jayaraman Iyer and his family are stuck", "Two kids and mother(Beena Kumari, Rohini) stuck", "#KeralaFloodRequest Shaiju – 9876543210. needs clothes"])
def test_names_of_people_in_trouble_are_hidden(text):
    out = mask(text, gazetteer().names)
    assert "[name hidden]" in out
    assert not any(n in out for n in ("jayaraman", "Iyer", "Beena", "Rohini", "Shaiju"))


def test_links_emails_and_private_handles_are_hidden():
    out = mask("see https://t.co/abc or a.b@mail.com @someone @CMOKerala")
    assert "t.co" not in out and "mail.com" not in out and "@someone" not in out and "@CMOKerala" in out


def test_phone_numbers_in_indian_digits_are_hidden():
    assert "[phone hidden]" in mask(clean("நம்பர் ௯௮௭௬௫௪௩௨௧௦")) and "[phone hidden]" in mask(clean("फोन ९८७६५ ४३२१०"))


@pytest.mark.parametrize(("text", "code"), [("പന്തളത്ത് സഹായം വേണം", "ml"), ("मदद चाहिए", "hi"), ("Need help", "en"), ("Aluvayil vellam kayari sahayam venam", "ml"), ("ghar mein paani bhar gaya madad chahiye", "hi")])
def test_language(text, code):
    assert detect_language(text)[0] == code


@pytest.mark.parametrize(("text", "place"), [
    ("ചെങ്ങന്നൂരിൽ കുടുങ്ങി", "Chengannur"), ("കോട്ടയത്ത് വെള്ളം കയറി", "Kottayam"), ("पंडालम में मदद चाहिए", "Pandalam"),
    ("#ChengannurNeedsHelp food shortage", "Chengannur"), ("stuck in Chenganoor", "Chengannur"), ("stranded at chalakudy", "Chalakudy"),
    ("people stuck at Kainakary, Kuttanad", "Kainakary"), ("boat needed in Kuttanad", "Kuttanad"), ("Aluvayil vellam kayari", "Aluva"),
    ("rescue needed in Trivandrum", "Thiruvananthapuram"),
])
def test_places(text, place):
    assert gazetteer().locate(text)[0].name == place


@pytest.mark.parametrize("text", ["phone battery at 4%", "please help the people of Kerala", "we need a room and a pump", "need water and food"])
def test_ordinary_words_are_not_places(text):
    assert gazetteer().locate(text)[0].precision == "none"


def test_coordinates_in_both_styles():
    assert read_coordinates("Location 9.332805, 76.638429")[0] == pytest.approx((9.3328, 76.6384), abs=1e-3)
    point, text = read_coordinates("Location: 10°1037.8N 76°1830.5E 30 people at a house")
    assert point == pytest.approx((10.1772, 76.3085), abs=1e-3)
    assert "76" not in text and "30 people" in text


@pytest.mark.parametrize("point", ["31.5497, 74.3436", "27.7172, 85.3240", "23.8103, 90.4125", "6.9271, 79.8612", "15.000, 70.000"])
def test_coordinates_outside_india_are_ignored(point):
    assert read_coordinates(point)[0] is None


@pytest.mark.parametrize("point", ["28.6139, 77.2090", "35.9208, 74.3080", "27.5860, 91.8690", "11.6234, 92.7265", "10.5669, 72.6420", "8.0883, 77.5385", "23.7337, 69.0600"])
def test_coordinates_anywhere_in_india_are_read(point):
    assert read_coordinates(point)[0]


@pytest.mark.parametrize(("text", "n"), [
    ("Family of 6 on the roof", 6), ("Help required.40 people stranded", 40), ("12 people including 3 small kids", 12), ("2 adults and 3 children", 5), ("അഞ്ച് പേർ കുടുങ്ങി", 5), ("पाँच लोग फंसे हैं", 5),
    ("My grandparents are stuck", 2), ("no food for 3 days", None), ("water is 5 feet deep", None), ("1,200 people are stuck", 1200), ("My mother is alone", 1),
])
def test_people(text, n):
    assert read_people(text)[0] == n


def test_families_are_not_turned_into_a_guess():
    x, *_ = read("40 families in Nilambur camp need blankets and food urgently")
    assert x.people is None and x.families == 40
    assert read_families("no families")[0] is None


def test_spans_point_at_the_words_they_describe():
    x, _, text = read("Family of 6 trapped on the terrace near St Thomas church, Chengannur")
    words = {s.kind: text[s.start : s.end] for s in x.spans}
    assert words["people"] == "Family of 6" and words["place"] == "Chengannur"


@pytest.mark.parametrize("text", [
    "My uncle and his family stuck in chalakudy. Pls help. #KeralaFloods",
    "35 ppl trapped in puthankavu, #Chengannur need urgent rescuing",
    "We are 5 people stuck on the roof, water still rising, please help",
    "എടത്വയിൽ 4 പേർ ഒറ്റപ്പെട്ടു, രക്ഷിക്കണം",
])
def test_real_pleas_are_kept(text):
    assert read(text)[1].keep


@pytest.mark.parametrize("text", [
    "Praying for Kerala, stay strong", "Please donate to the CM relief fund", "Salute to the fishermen who rescued so many",
    "IMD forecast: heavy rain expected in Idukki, red alert", "Helicopter airlifted 7 people from Ranni and landed safely", "We have 500 food packets ready to distribute in Ernakulam",
    "Thousands are stranded in Kerala. Donate now",
])
def test_noise_is_filtered(text):
    assert not read(text)[1].keep

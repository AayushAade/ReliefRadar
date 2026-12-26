"""Finding places anywhere in India, in ten scripts, and refusing to guess when a name is shared.

Each answer is "place|state", "?name" for a name that fits several places, "~state" when only the state is known, or "-".
"""
import pytest
from reliefradar.classify import decide
from reliefradar.extract import extract
from reliefradar.geo import gazetteer
from reliefradar.text import clean, detect_language

PLACES = [
    ("Family stuck in Silchar, Assam","Silchar|Assam"),("सिलचर में 5 लोग फंसे हैं","Silchar|Assam"),("শিলচরে ৫ জন আটকে আছে","Silchar|Assam"),("দার্জিলিঙে ধস","Darjeeling|West Bengal"),
    ("दरभंगा में बाढ़ का पानी घर में घुस गया है","Darbhanga|Bihar"),("पटना के राजेंद्र नगर में पानी भर गया है","Patna|Bihar"),("Hayaghat, Darbhanga: people on roof","Hayaghat|Bihar"),
    ("water entered our house in Velachery, Chennai","Velachery|Tamil Nadu"),("#ChennaiRains need boat at Mudichur","Mudichur|Tamil Nadu"),("#chennairains please send boat","Chennai|Tamil Nadu"),("சென்னையில் வெள்ளம், 4 பேர் மாடியில்","Chennai|Tamil Nadu"),("வேளச்சேரியில் வெள்ளம்","Velachery|Tamil Nadu"),
    ("విజయవాడలో వరద, 6 మంది చిక్కుకున్నారు","Vijayawada|Andhra Pradesh"),("Vijayawada Singh Nagar is under water","Vijayawada|Andhra Pradesh"),("ಬೆಳಗಾವಿಯಲ್ಲಿ ಪ್ರವಾಹ","Belagavi|Karnataka"),("कोल्हापुरात पूर आला आहे","Kolhapur|Maharashtra"),("सांगलीत 7 जण अडकले","Sangli|Maharashtra"),
    ("વડોદરામાં પાણી ભરાયું","Vadodara|Gujarat"),("Vadodara crocodile in flood","Vadodara|Gujarat"),("Landslide in Joshimath, Chamoli","Joshimath|Uttarakhand"),("Mandi, Himachal: bridge washed away","Mandi|Himachal Pradesh"),("मंडी में बादल फटा","Mandi|Himachal Pradesh"),
    ("Puri, Odisha cyclone","Puri|Odisha"),("ପୁରୀରେ ବାତ୍ୟା","Puri|Odisha"),("Srinagar flood, stuck on second floor in Rajbagh","Rajbagh|Jammu and Kashmir"),("Srinagar, Uttarakhand bridge gone","Srinagar|Uttarakhand"),("Leh cloudburst","Leh|Ladakh"),
    ("people stuck in Rampur","?Rampur"),("people stuck in Rampur, Uttar Pradesh","Rampur|Uttar Pradesh"),("Need help at Aurangabad, Bihar","Aurangabad|Bihar"),("Bilaspur, Himachal needs boats","Bilaspur|Himachal Pradesh"),("stuck in Hamirpur","?Hamirpur"),
    ("Gurdaspur ਵਿੱਚ ਹੜ੍ਹ","Gurdaspur|Punjab"),("ਗੁਰਦਾਸਪੁਰ ਵਿੱਚ ਹੜ੍ਹ","Gurdaspur|Punjab"),("Majuli island is cut off","Majuli|Assam"),("Patna district needs food","Patna|Bihar"),("पानी भर गया है, छत पर हैं","-"),("पूरी रात से फंसे हैं","-"),("Someone in Assam please help","~Assam"),("असम में मदद चाहिए","~Assam"),
    ("Please send boat, we are on the roof","-"),("Kochi, near the Marine Drive","Kochi|Kerala"),("Family trapped in Chengannur","Chengannur|Kerala"),("Aluvayil vellam kayari","Aluva|Kerala"),("Thane me paani bhar gaya","Thane|Maharashtra"),("Mumbai Sion station waterlogged","Mumbai|Maharashtra"),("Kosi river flooding Supaul","Supaul|Bihar"),
    ("Bhagalpur ke Naugachia mein log phanse hain","Naugachhia|Bihar"),("Cuttack, Odisha","Cuttack|Odisha"),("Kendrapara, need tarpaulins","Kendrapara|Odisha"),("Imphal flooded","Imphal|Manipur"),("Dibrugarh, Assam","Dibrugarh|Assam"),("ডিব্ৰুগড়ত বানপানী","Dibrugarh|Assam"),("Sundarbans Gosaba embankment broke","~West Bengal"),("Embankment broke in Gosaba, Sundarbans","Gosaba|West Bengal"),("Sagar, Madhya Pradesh is flooded","Sagar|Madhya Pradesh"),("Puri mein toofan","Puri|Odisha"),
    ("Hyderabad Moosarambagh flooded","Hyderabad|Telangana"),("Kullu valley cut off","Kullu|Himachal Pradesh"),("Wayanad landslide at Meppadi","Meppadi|Kerala"),("Idukki roads closed","Idukki|Kerala"),("Bengaluru Bellandur waterlogged","Bellandur|Karnataka"),
    ("Boat needed in Velachery","Velachery|Tamil Nadu"),("Kurla mein paani bhar gaya hai","Kurla|Maharashtra"),("people stuck in Bilaspur","Bilaspur|Chhattisgarh"),("5 people stuck in Aurangabad","Aurangabad|Maharashtra"),
    ("हायाघाट, दरभंगा में लोग फंसे हैं","Hayaghat|Bihar"),("Ramnagar village needs food","?Ramnagar"),("Rampur, Shimla road blocked","Rampur|Himachal Pradesh"),("Pratapgarh me baadh","?Pratapgarh"),("Balrampur ke paas nav chahiye","Balrampur|Uttar Pradesh"),
    ("Contact Rahul Sharma for boats","-"),("Pray for Assam #AssamFloods","~Assam"),("Need insulin for my father in Guwahati Maligaon","Guwahati|Assam"),("Sagar and Kiran are stuck on the roof","-"),
]


@pytest.mark.parametrize(("text", "answer"), PLACES)
def test_place(text, answer):
    at, _ = gazetteer().locate(clean(text))
    assert (f"{at.name}|{at.state}" if at.name else f"?{at.unsure}" if at.unsure else f"~{at.state}" if at.state else "-") == answer


def test_every_state_and_union_territory_is_covered():
    g = gazetteer()
    assert len(g.states) == 36 and {d.state for d in g.districts} == set(g.states) and g.count > 550_000


def test_the_border_follows_the_official_outline():
    g = gazetteer()
    for point, state in {(35.92, 74.31): "Jammu and Kashmir", (34.37, 73.47): "Jammu and Kashmir", (35.2, 79.5): "Ladakh", (27.59, 91.87): "Arunachal Pradesh"}.items():
        assert g.district_at(*point)[1] == state


def test_search_shows_the_state_and_can_be_narrowed():
    g = gazetteer()
    assert {p.state for p in g.search("Rampur")} != {"Uttar Pradesh"}
    assert all(p.state == "Bihar" for p in g.search("Rampur, Bihar")) and g.search("Rampur, Bihar")
    assert g.search("Hayaghat")[0].state == "Bihar" and g.search("गुवाहाटी")[0].name == "Guwahati"


# Written without a native speaker's review. They show that each language is recognised and read, not how well.
PLEAS = [
    ("ta", "சென்னையில் நால்வர் மாட்டிக் கொண்டனர், படகு அனுப்புங்கள்", 4), ("te", "నలుగురు చిక్కుకున్నారు విజయవాడలో, కాపాడండి", 4), ("kn", "ಬೆಳಗಾವಿಯಲ್ಲಿ 3 ಜನ ಮಹಡಿಯಲ್ಲಿ ಸಿಲುಕಿದ್ದಾರೆ, ಸಹಾಯ ಬೇಕು", 3),
    ("bn", "পাঁচজন আটকে আছি শিলিগুড়িতে, নৌকা পাঠান", 5), ("as", "ডিব্ৰুগড়ত ৫ জন মানুহ ঘৰত আবদ্ধ, নাও লাগে", 5), ("mr", "सांगलीत 7 जण घरात अडकले आहेत, बोट पाठवा", 7),
    ("gu", "વડોદરામાં 5 લોકો ધાબા પર ફસાયા છે, મદદ મોકલો", 5), ("or", "କେନ୍ଦ୍ରାପଡ଼ାରେ 25 ଜଣ ଫସି ରହିଛନ୍ତି, ସାହାଯ୍ୟ ଦରକାର", 25), ("pa", "ਗੁਰਦਾਸਪੁਰ ਵਿੱਚ 7 ਲੋਕ ਛੱਤ 'ਤੇ ਫਸੇ ਹਨ, ਕਿਸ਼ਤੀ ਭੇਜੋ", 7),
]


@pytest.mark.parametrize(("language", "text", "people"), PLEAS)
def test_a_plea_in_nine_more_languages(language, text, people):
    text = clean(text)
    x = extract(text)
    assert detect_language(text)[0] == language
    assert decide(text, language, False, x).keep and x.people == people and x.location.precision == "place" and "rescue" in x.needs


@pytest.mark.parametrize("text", ["আসামের জন্য প্রার্থনা করছি", "சென்னையில் நாளை கனமழை எச்சரிக்கை, வானிலை மையம்", "Stand with Assam", "We stand with Himachal in this hour", "Donate to the CMRF for Bihar", "महाराष्ट्र पूरग्रस्तांसाठी देणगी द्या"])
def test_noise_from_any_state_is_filtered(text):
    text = clean(text)
    assert not decide(text, *detect_language(text), extract(text)).keep


@pytest.mark.parametrize(
    ("text", "name", "state"),
    [
        ("ঘাটালে আমরা ৬ জন ছাদে আটকে আছি, জল বাড়ছে, নৌকা পাঠান", "Ghatal", "West Bengal"),
        ("ଭୁବନେଶ୍ୱର ବସଷ୍ଟାଣ୍ଡ ପାଖରେ ୫ ଜଣ ଅଟକି ଛନ୍ତି", "Bhubaneswar", "Odisha"),
        ("ଜୟପୁରରେ ୫ ଜଣ ଅଟକି ଛନ୍ତି", "Jeypore", "Odisha"),
        ("ಕೋಲಾರ ಬಸ್ ನಿಲ್ದಾಣದ ಬಳಿ 5 ಜನ ಸಿಲುಕಿದ್ದಾರೆ", "Kolar", "Karnataka"),
        ("భీమవరంలో 5 మంది చిక్కుకున్నారు", "Bhimavaram", "Andhra Pradesh"),
        ("ஓசூரில் 5 பேர் சிக்கியுள்ளனர்", "Hosur", "Tamil Nadu"),
        ("ભરૂચ સ્ટેશન પાસે ૫ લોકો ફસાયા છે", "Bharuch", "Gujarat"),
        ("दुर्ग जिले में 5 लोग फंसे हैं", "Durg", "Chhattisgarh"),
        ("गया में 5 लोग फंसे हैं", "Gaya", "Bihar"),
    ],
)
def test_towns_in_their_own_script(text, name, state):
    at, _ = gazetteer().locate(text)
    assert (at.name, at.state) == (name, state)


@pytest.mark.parametrize(
    "text",
    [
        "আমরা ৬ জন ছাদে আটকে আছি, নৌকা পাঠান।",  # "Send" sounds like Patan.
        "আমাদের বাড়িতে জল ঢুকেছে, পরিবার আটকে",  # "At home" sounds like Bari.
        "এটা শিশু আছে, নাও লাগে",  # "One" is spelt like Etah.
        "வீட்டில் தாத்தா உள்ளார், தண்ணீர் ஏறுகிறது",
        "వరదలో తాత ఉన్నారు, పడవ కావాలి",
        "വീട്ടിൽ മുത്തശ്ശി ഉണ്ട്, പള്ളിയിൽ 20 പേർ",
        "ਘਰ ਵਿੱਚ ਪਾਣੀ ਆ ਗਿਆ, ਖਾਣਾ ਭੇਜੋ",
        "ઘરમાં પાણી આવી ગયું, બધા ધાબા પર ગયા",
        "हमारी बस्ती में पानी भर गया",
        "आम्ही बारा जण छतावर आहोत",
    ],
)
def test_everyday_words_are_not_towns(text):
    at, _ = gazetteer().locate(text)
    assert at.lat is None and at.unsure is None, at


def test_a_shared_name_in_hindi_is_asked_about():
    at, _ = gazetteer().locate("रामनगर में 5 लोग फंसे हैं")
    assert at.lat is None and at.unsure == "Ramnagar" and at.choices > 100


@pytest.mark.parametrize("text", [
    "Water is entering our house near the temple in Majuli. 5 of us with a baby, please send a boat",
    "in Majuli with a baby, please send a boat",
])
def test_small_words_side_by_side_are_not_a_town(text):
    place = extract(text).location
    assert (place.name, place.state) == ("Majuli", "Assam")


@pytest.mark.parametrize("text, people", [("5 of us stuck in Majuli", 5), ("three of us on the roof", 3), ("one of us is injured", None), ("10 of us, 2 of us hurt", 10)])
def test_counts_of_us(text, people):
    assert extract(text).people == people


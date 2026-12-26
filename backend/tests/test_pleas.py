"""Short pleas for one person, and messages that look like them, in all three languages.

Dropping a real plea is the worst mistake this system can make, so these are kept as a permanent check.
"""
import pytest
from reliefradar.classify import decide
from reliefradar.extract import extract

PLEAS = [
    ("hi","कोझिकोड में दादी को दवा चाहिए, सड़क बंद है"),
    ("en","Grandmother in Kozhikode needs medicine, the road is blocked"),
    ("ml","കോഴിക്കോട് മുത്തശ്ശിക്ക് മരുന്ന് വേണം, റോഡ് അടഞ്ഞു"),
    ("en","Need insulin for a diabetic patient in Mala"),
    ("hi","आलुवा में मरीज को ऑक्सीजन चाहिए"),
    ("ml","മാളയിൽ രോഗിക്ക് ഓക്സിജൻ വേണം"),
    ("en","Baby food needed in Paravur, 2 babies"),
    ("hi","पंडालम में बच्चे के लिए दूध चाहिए"),
    ("ml","പറവൂരിൽ കുഞ്ഞിന് പാൽപ്പൊടി വേണം"),
    ("en","No drinking water in Chengannur since yesterday, please help"),
    ("hi","चेंगन्नूर में कल से पीने का पानी नहीं है, मदद करें"),
    ("ml","ചെങ്ങന്നൂരിൽ ഇന്നലെ മുതൽ കുടിവെള്ളമില്ല, സഹായിക്കൂ"),
    ("en","Pregnant woman in Ranni, labour pain started, no way to reach hospital"),
    ("hi","रन्नी में गर्भवती महिला को अस्पताल ले जाना है, मदद चाहिए"),
    ("ml","റാന്നിയിൽ ഗർഭിണിയെ ആശുപത്രിയിൽ എത്തിക്കണം, സഹായം വേണം"),
    ("hi","अलुवा में पानी घर में आ गया है, बचाओ"),
    ("en","water came inside home aluva pls help"),
    ("ml","ആലുവയിൽ വീട്ടിൽ വെള്ളം കയറി, രക്ഷിക്കൂ"),
    ("hi","Kottayam mein dadi ko dawai chahiye"),
    ("ml","Aluvayil ammummakku marunnu venam"),
    ("en","Dialysis patient stuck in Kumarakom, needs hospital today"),
    ("hi","त्रिशूर में नानी को डॉक्टर की जरूरत है"),
    ("ml","തൃശ്ശൂരിൽ അമ്മൂമ്മയ്ക്ക് ഡോക്ടറെ വേണം"),
    ("en","Three kids without milk since morning in Kuttanad"),
    ("hi","इडुक्की में बूढ़े माता-पिता को खाना चाहिए"),
    ("ml","ഇടുക്കിയിൽ കുട്ടികൾക്ക് ഭക്ഷണം വേണം"),
    ("en","My father has chest pain, roads flooded, near Pala town"),
    ("ml","വൈക്കത്ത് പ്രസവവേദന തുടങ്ങി, ആംബുലൻസ് വേണം"),
]
LOOK_ALIKES = [
    ("en","Medicines and food are available at the camp in Kozhikode"),
    ("hi","कोझिकोड में दवा उपलब्ध है, जरूरत हो तो आएं"),
    ("ml","കോഴിക്കോട് മരുന്ന് ലഭ്യമാണ്"),
    ("en","Praying for the children and elderly in Kozhikode"),
    ("hi","केरल के बच्चों के लिए प्रार्थना करें"),
    ("en","Doctors say children in Kottayam need vaccines after floods, according to reports"),
    ("en","We are collecting baby food and medicines for Chengannur, donate now"),
    ("hi","अलुवा के बच्चों के लिए दूध दान करें"),
    ("en","Beware of fever after floods, elderly people should drink boiled water"),
    ("en","Kids in Kochi drew pictures of the rescue boats, so sweet"),
    ("ml","കുട്ടികൾക്കായി പ്രാർത്ഥിക്കുക, കോഴിക്കോട്"),
    ("en","Volunteers needed in Kozhikode to help elderly people with medicine"),
    ("en","Elderly couple in Kottayam celebrate 50 years together at relief camp"),
    ("hi","कोट्टायम में बच्चों को खाना बांटा गया, धन्यवाद"),
    ("ml","തൃശ്ശൂരിൽ കുട്ടികൾക്ക് ഭക്ഷണം നൽകി, നന്ദി"),
    ("en","Doctors from Delhi reached Idukki to treat patients"),
    ("en","Schools closed in Thrissur tomorrow, children stay home"),
    ("hi","इडुक्की में मौसम साफ, बच्चे स्कूल लौटे"),
    ("en","Army doctors saved a pregnant woman in Aluva yesterday"),
    ("ml","എറണാകുളത്ത് നാളെ മഴ മുന്നറിയിപ്പ്"),
]


@pytest.mark.parametrize(("language", "text"), PLEAS)
def test_a_plea_is_never_dropped(language, text):
    assert decide(text, language, False, extract(text)).keep


@pytest.mark.parametrize(("language", "text"), LOOK_ALIKES)
def test_a_look_alike_is_set_aside(language, text):
    assert not decide(text, language, False, extract(text)).keep


def test_an_urgent_plea_without_a_known_place_says_so():
    text = "Need insulin for a diabetic patient in Mala"
    assert decide(text, "en", False, extract(text)).reason == "Asks for help, place not given"

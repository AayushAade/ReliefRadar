"""Draft replies in three languages. A person approves every reply, and nothing is sent automatically.

The wording is fixed rather than generated, so safety advice stays the same in every language.
"""

from __future__ import annotations

from .geo import gazetteer
from .models import Incident

ASSIGNED = {
    "en": "A response team has been assigned to your request{place}.",
    "ml": "നിങ്ങളുടെ അഭ്യർത്ഥനയ്ക്കായി ഒരു സംഘത്തെ നിയോഗിച്ചിട്ടുണ്ട്{place}.",
    "hi": "आपके अनुरोध के लिए एक राहत दल नियुक्त किया गया है{place}।",
}
RECEIVED = {
    "en": "We have received your request for help. Please send your exact location or a nearby landmark so a team can find you.",
    "ml": "നിങ്ങളുടെ സഹായ അഭ്യർത്ഥന ലഭിച്ചു. സംഘത്തിന് നിങ്ങളെ കണ്ടെത്താൻ കൃത്യമായ സ്ഥലമോ അടുത്തുള്ള ഒരു അടയാളമോ അയച്ചുതരിക.",
    "hi": "आपका मदद का अनुरोध मिल गया है। कृपया अपना सही पता या पास की कोई पहचान भेजें, ताकि दल आप तक पहुँच सके।",
}
ADVICE = {
    "landslide": {
        "en": "Move away from the slope and from cracked walls. Stay off the road below the slide.",
        "ml": "ചരിവിൽ നിന്നും വിള്ളൽ വീണ ചുമരുകളിൽ നിന്നും മാറിനിൽക്കുക. മണ്ണിടിഞ്ഞ ഭാഗത്തിനു താഴെയുള്ള റോഡിലേക്ക് പോകരുത്.",
        "hi": "ढलान और दरार वाली दीवारों से दूर रहें। भूस्खलन के नीचे वाली सड़क पर न जाएँ।",
    },
    "rescue": {
        "en": "Move to the highest safe floor or the roof. Switch off the mains power if you can reach it safely, and do not walk into floodwater.",
        "ml": "സുരക്ഷിതമായ ഏറ്റവും ഉയർന്ന നിലയിലേക്കോ ടെറസിലേക്കോ മാറുക. സുരക്ഷിതമായി കഴിയുമെങ്കിൽ മെയിൻ സ്വിച്ച് ഓഫ് ചെയ്യുക. വെള്ളത്തിലേക്ക് ഇറങ്ങരുത്.",
        "hi": "सबसे ऊँची सुरक्षित मंज़िल या छत पर चले जाएँ। अगर सुरक्षित रूप से पहुँच सकें तो बिजली का मेन स्विच बंद कर दें। बाढ़ के पानी में न उतरें।",
    },
    "medical": {
        "en": "Keep the patient warm, dry and still. Keep any prescriptions ready to show the team.",
        "ml": "രോഗിയെ നനയാതെ, ചൂടോടെ വിശ്രമിക്കാൻ അനുവദിക്കുക. മരുന്നിന്റെ കുറിപ്പടി സംഘത്തെ കാണിക്കാൻ തയ്യാറാക്കി വെക്കുക.",
        "hi": "मरीज़ को सूखा, गर्म और आराम से रखें। दवा की पर्ची दल को दिखाने के लिए तैयार रखें।",
    },
    "goods": {
        "en": "Tell us if the number of people or what you need changes. Do not drink floodwater.",
        "ml": "ആളുകളുടെ എണ്ണമോ ആവശ്യങ്ങളോ മാറിയാൽ ഞങ്ങളെ അറിയിക്കുക. പ്രളയജലം കുടിക്കരുത്.",
        "hi": "लोगों की संख्या या ज़रूरत बदले तो हमें बताएँ। बाढ़ का पानी न पिएँ।",
    },
}
URGENT = {
    "en": "If anyone is in immediate danger, call 112.",
    "ml": "ആരുടെയെങ്കിലും ജീവൻ അപകടത്തിലാണെങ്കിൽ ഉടൻ 112-ൽ വിളിക്കുക.",
    "hi": "अगर किसी की जान को तुरंत ख़तरा हो तो 112 पर कॉल करें।",
}


def _local_name(incident: Incident, lang: str) -> str:
    name = incident.location.name or ""
    if lang == "en" or not name:
        return name
    low, high = ("\u0d00", "\u0d7f") if lang == "ml" else ("\u0900", "\u097f")
    g = gazetteer()
    for p in [*g.places[:120], *g.districts]:
        if p.name == name:
            return next((a for a in p.alt if low <= a[:1] <= high), name)
    return name


def draft(incident: Incident) -> dict[str, str]:
    if "Landslide or collapse" in incident.danger:
        advice = ADVICE["landslide"]
    elif "rescue" in incident.needs:
        advice = ADVICE["rescue"]
    elif "medical" in incident.needs:
        advice = ADVICE["medical"]
    else:
        advice = ADVICE["goods"]
    out = {}
    for lang in ("en", "ml", "hi"):
        if incident.location.precision == "none":
            opening = RECEIVED[lang]
        else:
            opening = ASSIGNED[lang].format(place=f" ({_local_name(incident, lang)})")
        out[lang] = f"{opening} {advice[lang]} {URGENT[lang]}"
    return out

"""Words that signal need, danger and noise in English, Malayalam and Hindi, including Latin-letter spellings.

Starter lists for nine more Indian languages come from languages.py.

Malayalam entries are stems: case endings attach to the end of the word, so a stem matches every form.
"""

from __future__ import annotations

import re

from .languages import LANDMARKS as MARKS
from .languages import NUMBERS, words


def rx(*parts: str) -> re.Pattern[str]:
    return re.compile("|".join(parts), re.IGNORECASE)


NEEDS: dict[str, re.Pattern[str]] = {
    "rescue": rx(
        *words("rescue"),
        r"\bstrand(?:ed|ing)\b", r"\bstuck\b", r"\btrapped\b", r"\bmarooned\b",
        r"\brescue (?:me|us|them|him|her|needed|required|by|boat|this|our|my|a family|the family)\b",
        r"\b(?:need|require|requires|requiring|send|want)s?(?: \w+){0,2} (?:rescue|boats?|evacuation|airlift\w*|helicopter)\b",
        r"\b(?:boats?|helicopter|airlift|rescue|evacuation)(?: is| are)?(?: \w+)? (?:needed|required)\b",
        r"\b(?:please |pls |plz )(?:save|evacuate|rescue|airlift)\b", r"\bsave (?:us|them|him|her|my)\b", r"\bevacuate (?:us|them|him|her)\b",
        r"\b(?:can ?not|can'?t|unable to) (?:get|come|move) out\b", r"\bwater (?:has |is |was )?enter(?:ed|ing|s)\b", r"\bwater (?:has |is )?(?:came|come|comes|coming|got|gets) (?:in|into|inside)\b",
        "രക്ഷിക്ക", "രക്ഷപ്പെടുത്ത", "രക്ഷാപ്രവർത്തക", "കുടുങ്ങി", "ഒറ്റപ്പെട്ട", "ഒഴിപ്പിക്ക", r"വെള്ളം കയറി", r"വീട്ടിൽ വെള്ളം",
        r"(?:ബോട്ട്|വള്ളം|ഹെലികോപ്റ്റർ)(?: \S+)? ?(?:വേണം|അയക്ക|ആവശ്യ)",
        r"\brakshikk\w*", r"\bkudung\w*", r"\bottapett\w*", r"\bvellam kayar\w*", r"\b(?:boat|vallam) (?:venam|ayakk\w*)",
        "फंसे", "फँसे", "फंसी", "फँसी", "फंसा", "फँसा", "बचाओ", "बचाइए", "बचा लो", "बचा लीजिए", "बचाया जाए", r"नाव (?:भेज|चाहिए|की)", r"घर में पानी", r"पानी भर",
        r"\b(?:phan?se|fase)\b", r"\bbachao\b", r"\bnaav\b", r"\bpaa?ni bhar\w*", r"\bghar me(?:in)? paa?ni",
    ),
    "medical": rx(
        *words("medical"),
        r"\bmedicines?\b", r"\binsulin\b", r"\bdialysis\b", r"\boxygen\b", r"\bambulance\b", r"\bdoctors?\b", r"\binjur(?:ed|y)\b", r"\bbleeding\b",
        r"\bmedical (?:help|emergency|attention|aid|assistance|support)\b", r"\bheart (?:patient|attack)\b", r"\bchest pain\b", r"\blabou?r pain\b", r"\bpregnant\b", r"\bfever\b", r"\btablets?\b",
        "മരുന്ന", "ഇൻസുലിൻ", "ഡോക്ടർ", "ഡോക്ടറ", "ഗർഭിണി", "ഡയാലിസിസ്", "ആംബുലൻസ്", "ഓക്സിജൻ", "രോഗി", "പരിക്ക", r"\bmarunn\w*",
        "दवा", "इंसुलिन", "डॉक्टर", "गर्भवती", "बीमार", "एम्बुलेंस", "मरीज", "मरीज़", "ऑक्सीजन", "डायलिसिस", "घायल", r"\bdawai?\b",
    ),
    "water": rx(
        *words("water"),
        r"\bdrinking water\b", r"\bno (?:food (?:or|and|nor|,) ?)?water\b", r"\b(?:need|without)(?: \w+){0,2} (?:food (?:and|or|&) )?water\b", r"\bfood,? (?:and|&|or) (?:drinking )?water\b", r"\bbottled water\b",
        "കുടിവെള്ള", "കുടിക്കാൻ വെള്ള", r"\bkudivellam\b", "पीने का पानी", "पीने के पानी", "पेयजल", r"खाना-?पानी", r"\bpeene ka paa?ni\b",
    ),
    "food": rx(
        *words("food"),
        r"\bfoods?\b", r"\bhungry\b", r"\bstarving\b", r"\bbaby food\b", r"\bmilk(?: powder)?\b", r"\brice\b", r"\bbiscuits?\b", r"\bprovisions\b",
        "ഭക്ഷണ", "ആഹാര", "വിശക്ക", "പട്ടിണി", "പാൽപ്പൊടി", r"\bbhakshanam\b", "खाना", "खाने", "भोजन", "भूखे", "राशन", "दूध", r"\bkhaa?na\b", r"\bbhook\w*",
    ),
    "shelter": rx(
        *words("shelter"),
        r"\bshelter\b", r"\bplace to stay\b", r"\bhomeless\b", r"\btarpaulins?\b", r"\bnowhere to (?:go|stay)\b",
        "അഭയ", "താമസിക്കാൻ", "ടാർപോളിൻ", "ടാർപ്പായ", "शरण", "रहने की जगह", "तिरपाल", "आश्रय",
    ),
    "supplies": rx(
        *words("supplies"),
        r"\bblankets?\b", r"\bclothes\b", r"\bbedsheets?\b", r"\bsanitary\b", r"\bnapkins?\b", r"\bdiapers?\b", r"\bcandles?\b", r"\btorch(?:es)?\b",
        "പുതപ്പ", "വസ്ത്ര", "സാനിറ്ററി", "कंबल", "कपड़े", "सैनिटरी",
    ),
}

DANGER: dict[str, re.Pattern[str]] = {
    "Water rising": rx(
        *words("rising"),
        r"\bwater(?: level)?(?: is| are| has been)?(?: \w+)? (?:rising|increasing|going up|coming up)\b", r"\brising water\b", r"\bwater up to\b", r"\b(?:neck|chest|waist)[- ](?:deep|high|level)\b",
        r"വെള്ളം (?:\S+ )?(?:ഉയര|ഉയർന്ന|കൂടിക്കൊണ്ട|കൂടി വര|കയറിക്കൊണ്ട)", "ജലനിരപ്പ് ഉയ", r"പാലം മുങ്ങി", "കഴുത്തറ്റം",
        r"पानी (?:\S+ )?(?:बढ़|बढ|चढ़)", "जलस्तर बढ़", r"\bvellam (?:koodi|uyar)\w*", r"\bpaa?ni (?:\w+ )?(?:badh|chadh)\w*",
    ),
    "On a roof or upper floor": rx(
        *words("roof"),
        r"\broof(?:top)?\b", r"\bterrace\b", r"\b(?:first|second|third|top|upper|1st|2nd) floor\b", r"\bupstairs\b",
        "മേൽക്കൂര", "ടെറസ", "രണ്ടാം നില", "ഒന്നാം നില", "മുകളിലത്തെ നില", r"(?<!\S)छत", "दूसरी मंजिल", "पहली मंजिल", "ऊपरी मंजिल", r"\bchh?at par\b",
    ),
    "Trapped": rx(
        *words("trapped"),
        r"\btrapped\b", r"\bstuck\b", r"\bstranded\b", r"\bmarooned\b", r"\b(?:can ?not|can'?t|unable to) (?:get|come|move) out\b",
        "കുടുങ്ങി", "ഒറ്റപ്പെട്ട", r"\bkudung\w*", "फंसे", "फँसे", "फंसी", "फँसी", "फंसा", "फँसा", r"\b(?:phan?se|fase)\b",
    ),
    "No food or water": rx(
        *words("without"),
        r"\bno (?:food|drinking water|water)\b", r"\bwithout (?:any )?(?:food|water)\b", r"\bnot eaten\b", r"\bstarving\b", r"\bran out of (?:food|water)\b",
        "ഭക്ഷണമില്ല", "ഭക്ഷണം ഇല്ല", "വെള്ളമില്ല", "കുടിവെള്ളമില്ല", "പട്ടിണി", r"ഭക്ഷണവും (?:\S+ )?(?:ഇല്ല|വെള്ളവുമില്ല)", r"खाना (?:नहीं|ख़त्म|खत्म)", "भूखे", r"पानी (?:नहीं|ख़त्म|खत्म)", r"\bkhaa?na nahi\b",
    ),
    "Medical emergency": rx(
        *words("emergency"),
        r"\bdialysis\b", r"\binsulin\b", r"\boxygen\b", r"\blabou?r pain\b", r"\bbleeding\b", r"\bunconscious\b", r"\bchest pain\b", r"\bheart (?:attack|patient)\b", r"\bmedical emergency\b",
        "ഡയാലിസിസ്", "ഇൻസുലിൻ", "ഓക്സിജൻ", "പ്രസവവേദന", "ബോധം", "നെഞ്ചുവേദന", "डायलिसिस", "इंसुलिन", "ऑक्सीजन", "प्रसव", "बेहोश",
    ),
    "Landslide or collapse": rx(
        *words("slide"),
        r"\blandslides?\b", r"\bland ?slip\b", r"\bcollaps(?:ed|ing)\b", r"\bburied\b", "ഉരുൾപൊട്ട", "മണ്ണിടിച്ചി", "ഇടിഞ്ഞുവീ", "भूस्खलन", "ढह", "मलबे",
    ),
}

VULNERABLE: dict[str, re.Pattern[str]] = {
    "Elderly": rx(
        *words("elderly"),
        r"\belder(?:ly|s)\b", r"\bold (?:people|couple|man|woman|parents|age|mother|father|lady)\b", r"\baged (?:people|parents|mother|father|couple)\b", r"\bgrand ?(?:mother|father|parents|ma|pa)\b", r"\bsenior citizens?\b",
        "പ്രായമായ", "വൃദ്ധ", "വയസ്സായ", "മുത്തശ്ശ", "അമ്മൂമ്മ", "അപ്പൂപ്പ", "बुजुर्ग", "बुज़ुर्ग", "बूढ़", "वृद्ध", "दादी", "दादा", "नानी", "नाना जी", r"\bbujurg\b", r"\b(?:dadi|daadi|nani|naani)\b", r"\b(?:ammumma|ammoomma|appuppan|muthassi)\w*",
    ),
    "Children": rx(
        *words("children"),
        r"\bchild(?:ren)?\b", r"\b(?:small |little )?kids?\b", r"\bbab(?:y|ies)\b", r"\binfants?\b", r"\btoddlers?\b", r"\bnew ?born\b",
        "കുട്ടി", "കുഞ്ഞ", "ശിശു", "बच्च", "शिशु", "नवजात", r"\bkutti\w*", r"\bbachch?[eoia]\w*",
    ),
    "Pregnant": rx(*words("pregnant"), r"\bpregnant\b", r"\blabou?r pain\b", "ഗർഭിണി", "പ്രസവ", "गर्भवती", "प्रसव"),
    "Patient or disabled": rx(
        *words("patient"),
        r"\bpatients?\b", r"\bdisab(?:led|ility|ilities)\b", r"\bwheel ?chair\b", r"\bbed ?ridden\b", r"\bdialysis\b", r"\bparaly[sz]ed\b", r"\bdiabetic\b",
        "രോഗി", "കിടപ്പിലായ", "ഭിന്നശേഷി", "ഡയാലിസിസ്", "मरीज", "मरीज़", "विकलांग", "दिव्यांग", "लकवा",
    ),
}

CALL = rx(
    *words("call"),
    r"\bhelp\b", r"\bsos\b", r"\bplea?se\b", r"\bpl[sz]\b", r"\burgent(?:ly)?\b", r"\bimmediate(?:ly)?\b", r"\bemergency\b", r"\bneed(?:s|ed)?\b", r"\brequir(?:e|es|ed|ement|ing)\b", r"\bshortage\b", r"\bsend\b", r"\bsave\b",
    "സഹായ", "വേണം", "അടിയന്തര", "ദയവ", "ആവശ്യ", "രക്ഷിക്ക", r"\bsahayam\b", r"\bvenam\b", r"\bpettannu\b",
    "मदद", "सहायता", "चाहिए", "कृपया", "तुरंत", "जल्दी", "जरूरत", "ज़रूरत", "बचाओ", r"\bmadad\b", r"\bchahiye\b", r"\bjaldi\b", r"\bkripya\b",
)

ASK = rx(
    *words("ask"),
    r"\bneed(?:s|ed)?\b", r"\brequir(?:e|es|ed|ement|ements|ing)\b", r"\bshortage\b", r"\brun(?:ning)? out\b", r"\bran out\b", r"\burgent(?:ly)?\b", r"\bno (?:food|water|medicines?)\b", r"\bsend\b", r"\bwithout (?:food|water|medicines?)\b",
    "വേണം", "ആവശ്യ", "ഇല്ല", "തീർന്ന", "ക്ഷാമ", r"\bvenam\b", "चाहिए", "जरूरत", "ज़रूरत", "नहीं", "खत्म", "ख़त्म", "कमी", r"\bchahiye\b",
)

CLOSE = rx(
    *words("close"),
    r"\bmy (?:\w+ ){0,2}(?:family|uncle|aunt|mother|father|mom|mum|dad|parents|friends?|brother|sister|grand\w+|cousins?|wife|husband|relatives?|neighbou?rs?|house|home)\b",
    r"\bwe(?: are|'re)? (?:\w+ )?(?:stuck|trapped|stranded|on the|need|have no)\b", r"\bour (?:house|home|family)\b", r"\b(?:rescue|save|help) us\b", r"\bfamily\b", r"\bfamilies\b",
    "ഞങ്ങ", "എന്റെ", "കുടുംബ", "വീട്ടി", r"\bnjangal\b", r"\bente\b", "हम", "मेरे", "मेरी", "परिवार", "घर", r"\bhum\b", r"\bmere\b",
)

NOISE: dict[str, re.Pattern[str]] = {
    "prayer": rx(
        *words("prayer"),
        r"\bpray(?:s|ing|er|ers)?\b", r"\bthoughts\b", r"\bgod bless\b", r"\bstay (?:strong|safe)\b", r"\bcondolences?\b", r"\bsolidarity\b", r"\bmy heart goes\b", r"\bstand(?:s|ing)? (?:with|by) (?!us\b|me\b|for\b)\w+", r"\bheartfelt\b",
        "പ്രാർത്ഥ", "പ്രാർഥ", "ദൈവം", "प्रार्थना", "दुआ", "भगवान", r"\bprarthana\b",
    ),
    "appeal": rx(
        *words("appeal"),
        r"\bdonat\w*", r"\brelief fund\b", r"\b(?:cm|pm)(?:'?s)? ?(?:d?rf|nrf|cares)\b", r"\bcontribut\w*", r"\bfund ?rais\w*", r"\bcrores?\b", r"\blakhs?\b", r"₹", r"\brs\.? ?\d", r"\bpaytm\b",
        "സംഭാവന", "ദുരിതാശ്വാസ നിധി", "दान", "राहत कोष", "चंदा",
    ),
    "offer": rx(
        *words("offer"),
        r"\bavailable\b", r"\bwe are (?:collecting|travelling|planning|ready|organi[sz]ing)\b", r"\bready to (?:help|eat|go|serve|provide)\b", r"\bcan (?:provide|offer|accommodate|host)\b", r"\bif (?:any(?:one|body)|you)\b.{0,40}\b(?:needs?|require|know)\b",
        r"\bcollection (?:point|cent(?:er|re))\b", r"(?<!reach )(?<!reach the )\bhelp ?lines?\b", r"\bcontrol room\b", r"\bvolunteers? (?:needed|wanted|ready|can)\b", r"\bdistribut\w+\b", r"\bfree (?:stay|food|service)\b",
        "തയ്യാറാണ", "ലഭ്യമാണ", "ഹെൽപ്പ്", "ഹെൽപ്‌ലൈൻ", "കൺട്രോൾ റൂം", "उपलब्ध", "तैयार हैं", "हेल्पलाइन", "कंट्रोल रूम",
    ),
    "news": rx(
        *words("news"),
        r"\baccording to\b", r"\breport(?:s|ed|edly)\b", r"\bminister\b", r"\bgovernment\b", r"\bgovt\b", r"\bimd\b", r"\bforecast\b", r"\bexpected\b", r"\b(?:red|orange|yellow) alert\b", r"\bshutters?\b", r"\bdeath toll\b", r"\bbreaking\b", r"\bkilled\b", r"\bupdates?:", r"\bnews\b", r"\bdam\b",
        "റിപ്പോർട്ട", "മുന്നറിയിപ്പ", "അലർട്ട", "കാലാവസ്ഥ", "മന്ത്രി", "അണക്കെട്ട", "ഷട്ടർ", "രിപ്പോര്", "रिपोर्ट", "चेतावनी", "अलर्ट", "मौसम", "मंत्री", "बांध", "समाचार",
    ),
    "thanks": rx(
        *words("thanks"),
        r"\bthank(?:s|you| you)?\b", r"\bsalutes?\b", r"\bhero(?:es)?\b", r"\bproud\b", r"\bhats off\b", r"\bkudos\b", r"\bgrateful\b", "നന്ദി", "അഭിനന്ദ", "धन्यवाद", "सलाम", "शुक्रिया",
    ),
}

SAFE = rx(
    *words("safe"),
    r"\b(?:are|is|am|were|was|have been|has been|got|all)(?: now| all| finally)? (?:safe|rescued|evacuated|airlifted)\b", r"\breached (?:the )?(?:relief )?camp\b", r"\bsafely (?:reached|evacuated|shifted|moved)\b", r"\bno longer (?:need|stuck|trapped)\b",
    r"രക്ഷപ്പെടുത്തി(?!യി)(?![ക്ക])", "സുരക്ഷിതരാണ", "സുരക്ഷിതമായി", "ക്യാമ്പിൽ എത്തി", "सुरक्षित हैं", "सुरक्षित पहुंच", "सुरक्षित पहुँच", "बचा लिया गया", "बचा लिए गए",
)

PAST = rx(
    r"\bwere (?:stranded|trapped|stuck|rescued|evacuated)\b", r"\b(?:was|were|had been) (?:being )?(?:rescued|evacuated|airlifted|shifted)\b", r"\brescued\b", r"\bsaved (?:an?|the|many|more|over|\d)", r"\bhelped (?:more|over|\d)", r"\bhelped to save\b",
)

NUMBER_WORDS = {
    **NUMBERS,
    **{w: i for i, w in enumerate(["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"])},
    "രണ്ട": 2, "മൂന്ന": 3, "നാല": 4, "അഞ്ച": 5, "ആറ": 6, "ഏഴ": 7, "എട്ട": 8, "ഒമ്പത": 9, "പത്ത": 10, "പന്ത്രണ്ട": 12, "ഇരുപത": 20,
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "बारह": 12, "बीस": 20,
    "randu": 2, "moonnu": 3, "naalu": 4, "nalu": 4, "anchu": 5, "aaru": 6, "do": 2, "teen": 3, "chaar": 4, "char": 4, "paanch": 5, "panch": 5, "chhe": 6, "saat": 7,
}

LANDMARKS: dict[str, re.Pattern[str]] = {
    "church": rx(MARKS["church"], r"\bchurch\b", r"\bforane\b", "പള്ളി", "चर्च", r"\bpalli\b"),
    "temple": rx(MARKS["temple"], r"\btemple\b", "ക്ഷേത്ര", "അമ്പല", "मंदिर", r"\bambalam\b", r"\bmandir\b"),
    "mosque": rx(MARKS["mosque"], r"\bmosque\b", r"\bmasjid\b", "മസ്ജിദ", "मस्जिद"),
    "gurdwara": rx(r"\bguru?dwara\w*", "ਗੁਰਦੁਆਰ", "गुरुद्वार", "गुरद्वार"),
    "school": rx(MARKS["school"], r"\bschool\b", r"\blps\b", r"\bups\b", r"\bhss\b", "സ്കൂൾ", "സ്കൂള", "स्कूल"),
    "college": rx(MARKS["college"], r"\bcollege\b", r"\bcollge\b", "കോളേജ", "കോളജ", "कॉलेज"),
    "hospital": rx(MARKS["hospital"], r"\bhospital\b", "ആശുപത്രി", "अस्पताल"),
    "relief camp": rx(MARKS["relief camp"], r"\b(?:relief |rescue )?camps?\b", r"\brescue cent(?:er|re)\b", "ക്യാമ്പ", "शिविर", "कैंप", "कैम्प"),
    "bridge": rx(MARKS["bridge"], r"\bbridge\b", "പാലം", "പാലത്തി", "പാലത്തിന", r"(?<!\S)पुल(?!\S*िस)", r"\bpaalam\b"),
    "junction": rx(r"\bjunction\b", r"\bjn\b", "ജംഗ്ഷൻ", "ജങ്ഷൻ", "കവല", "जंक्शन", "चौराह"),
    "railway station": rx(r"\brailway station\b", "റെയിൽവേ സ്റ്റേഷൻ", "रेलवे स्टेशन"),
    "colony": rx(r"\bcolony\b", "കോളനി", "कॉलोनी"),
    "old age home": rx(r"\bold age home\b", "വൃദ്ധസദന", "वृद्धाश्रम"),
}


# What kind of disaster a message describes. It decides the safety advice and which teams suit, so a wrong answer can hurt.
# These lists were written without a native speaker. A missed word leads to the neutral reply, which is safe anywhere.
HAZARDS: dict[str, re.Pattern[str]] = {
    "fire": rx(
        r"\bfires?\b(?! (?:and rescue|brigade|station|force|service|engine))", r"\bburn(?:ing|t|ed)?\b", r"\bflames?\b", r"\bsmoke\b", r"\bblast\b", r"\bexplosions?\b", r"\bgas leak\w*", r"\baag lag\w*",
        r"(?<!\S)आग", "धुआँ", "धुआं", "विस्फोट", "আগুন", "জুই", r"(?<!\S)આગ", "ਅੱਗ", "ନିଆଁ", "தீப்பிடி", "தீ விபத்த", "தீயில்", "మంటల", "అగ్ని", "ಬೆಂಕಿ", "തീപിടി", "തീപ്പിടി",
    ),
    "earthquake": rx(
        r"\bearth ?quakes?\b", r"\btremors?\b", r"\baftershocks?\b", r"\brubble\b", r"\bdebris\b", r"\b(?:building|house|wall|roof|school|bridge)s?(?: \w+){0,2} collaps\w*", r"\bcollapsed (?:building|house|wall|roof|school|bridge)\b", r"\bbhukamp\b",
        "भूकंप", "भूकम्प", "मलबे", "ढह", "ভূমিকম্প", "ভূমিকম্প", "ভূঁইকঁপ", "ભૂકંપ", "ધરાશાયી", "ਭੂਚਾਲ", "ଭୂମିକମ୍ପ", "நிலநடுக்க", "பூகம்ப", "భూకంప", "ಭೂಕಂಪ", "ഭൂകമ്പ", "ഭൂചലന",
    ),
    "storm": rx(
        r"\bcyclon\w*", r"\btornado\w*", r"\bhurricane\b", r"\btoofan\b", "चक्रवात", "तूफान", "तूफ़ान", "वादळ", "ঘূর্ণিঝড়", "ঘূৰ্ণীবতাহ", "વાવાઝોડ", "ਤੂਫ਼ਾਨ", "ਤੂਫਾਨ", "ବାତ୍ୟା", "புயல்", "తుఫాన", "ಚಂಡಮಾರುತ", "ചുഴലിക്കാറ്റ",
    ),
    "heat": rx(r"\bheat ?(?:wave|stroke)s?\b", r"(?<!\S)लू (?:लग|से)", "उष्माघात"),
    "landslide": rx(
        r"\bland ?(?:slides?|slip)\b", r"\bmud ?slides?\b", "भूस्खलन", "दरड", "ভূমিধস", "ভূমিস্খলন", r"(?<!\S)ধস", "ભૂસ્ખલન", "ਢਿੱਗਾਂ", "ଭୂସ୍ଖଳନ", "நிலச்சரிவு", "కొండచరియ", "ಭೂಕುಸಿತ", "ഉരുൾപൊട്ട", "മണ്ണിടിച്ചി",
    ),
    "flood": rx(
        r"\bflood\w*", r"\bboats?\b", r"\bsubmerged\b", r"\binundat\w*", r"\bunder ?water\b", r"\bwater ?log\w*", r"\brising water\b", r"\bin (?:the )?water\b",
        r"\bwater(?: level)? (?:\w+ ){0,3}(?:enter|ris|increas|com(?:e|ing)|came|fill|up to|reach|inside|everywhere|all around)\w*", r"\b(?:neck|chest|waist|knee)[- ](?:deep|high|level)\b",
        r"\bbaa?dh\b", r"\bpaa?ni\b", r"\bnaav\b", r"\bvellam\b", r"\bvallam\b",
        "बाढ़", "बाढ", "पानी", "नाव", r"(?<!\S)पूर(?!\S)", "पाण", "बोट", "വെള്ള", "പ്രളയ", "ബോട്ട", "വള്ളം", "বন্যা", "জল", "পানি", "নৌকা", "বানপানী", "পানী", r"(?<!\S)নাও", "પૂર", "પાણી", "હોડી", "બોટ",
        "ਹੜ੍ਹ", "ਪਾਣੀ", "ਕਿਸ਼ਤੀ", "ବନ୍ୟା", "ପାଣି", "ଡଙ୍ଗା", "ବୋଟ", "வெள்ள", "தண்ணீர்", "படகு", "వరద", "నీరు", "నీళ్", "నీటి", "పడవ", "ಪ್ರವಾಹ", "ನೀರ", "ದೋಣಿ",
    ),
}


def hazards(text: str) -> list[str]:
    # Asking for drinking water says nothing about a flood.
    dry = NEEDS["water"].sub(" ", text)
    return [name for name, pattern in HAZARDS.items() if pattern.search(dry if name == "flood" else text)]

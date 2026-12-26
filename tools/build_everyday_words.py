"""List the everyday words of eleven Indian languages that the place reader would take for a town.

"পাঠান" is "please send" in Bengali and sounds like Patan in Gujarat. A plea that ends in "send a boat" must not be
placed there. Writes backend/data/everyday_words.txt. Word counts come from three open sources, downloaded once to a
folder given on the command line:
  FrequencyWords (OpenSubtitles 2018), CC BY-SA 4.0   hi bn ml ta te
  Tatoeba sentences, CC BY 2.0                        all eleven
  Wikipedia introductions, CC BY-SA 4.0               mr gu kn pa or as

  python tools/build_everyday_words.py <folder>
"""

import bz2
import collections
import json
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from reliefradar import geo  # noqa: E402
from reliefradar.scripts import INDIC, without_endings  # noqa: E402

OUT = ROOT / "backend/data/everyday_words.txt"
TATOEBA = {"hi": "hin", "bn": "ben", "ml": "mal", "ta": "tam", "te": "tel", "mr": "mar", "gu": "guj", "kn": "kan", "pa": "pan", "or": "ori", "as": "asm"}
SUBTITLES = ("hi", "bn", "ml", "ta", "te")
ENCYCLOPEDIA = ("mr", "gu", "kn", "pa", "or", "as")
# How often a word must be seen to count as everyday. Encyclopedias are full of place names, so they need more.
LEAST = {"gu": 4, "kn": 4, "pa": 4, "or": 4, "mr": 3, "as": 2, "ta": 2, "te": 2, "ml": 2, "hi": 2, "bn": 2}

# Checked by hand: common in the sources because they are places.
REAL = set(
    """
    মাদুরাই মুম্বাইয়ের বিহারে পানিপথ পানিপথের নাগাওঁ কামৰূপ पोलाची धारावी बनारस मुंबईचं പയ്യന്നൂര് പയ്യന്നൂർ
    નર્મદા સુરેન્દ્રનગર વલસાડ કચ્છ મહેસાણા દાહોદ બનાસકાંઠા જેતપુર અરવલ્લી અરવલ્લીની જૂનાગઢ ખંભાત વિજાપુર રામપુર અમરાવતી ગોંડલ રાજકોટ
    ભરૂચ ભરૂચના હાલોલ ઇમ્ફાલ કોલકત્તા ઉડુપી પાટણ વેરાવળ અંજાર નવસારી ધ્રાંગધ્રા પાલનપુર સિદ્ધપુર
    ಬೆಂಗಳೂರಿನಿಂದ ಕುರುಕ್ಷೇತ್ರ ಠಾಣೆಗೆ ತಂಜಾವೂರಿಗೆ ಮಂಗಳೂರಿನ ಮೈಸೂರಿನ ಹುಬ್ಬಳ್ಳಿಗೆ ಧಾರವಾಡದ ಕಂಚಿ ವಿಜಾಪುರ ಪ್ರಯಾಗ್
    ਗੋਰਖਪੁਰ ਫ਼ਾਜ਼ਿਲਕਾ ਫਾਜ਼ਿਲਕਾ ਪੋਰਬੰਦਰ ਝਾਂਸੀ ଆଗ୍ରା ବରୋଦା ଗୋମତୀ ପୁନା ପାଳି
    """.split()
)
# Checked by hand: spelt exactly like a town, but nearly always the everyday word.
ALSO = set(
    """
    বাহ আনন্দ আনন্দের আনন্দে চাস বাহ্ দেহ দেহে দেহের দেহত নগর নগরের নগরীর নগরীতে নগরী নগৰ পরী পরীর পরি পৰি পুৰি পেয়ে চেঁচাতে জোকার হাসান হাসানের
    দুর্গ দুর্গে দুর্গের দূর্গে মানের কারবার বাহু বাহুর বাহুতে বাহুৰ বাহুত বাঁহ জিরা কুল বেরি বেরিয়ে ভোজ বারুদ নির্মল নিৰ্মল শিল শিলত ধুলে লেহে
    खैर आनंद रानी कीमत क़ीमत रहती रहतीं कुल कूल किम चूर गुना गुणा नगर नगरात बस्ती सायन पूंछ पूँछ देवा देवाला देवात देवाच्या बनत बनतं बनतात साखळी हसन हसनला
    കൊല്ല് കൊല്ലൂ മൂക്ക് മധുരം കൂള് ആനന്ദ് ആനന്ദം പമ്പ് வருட பூம் గుణం ఆనందం నగరం భుజం లేహ్ નગર નગરના ನಗರ ದುರ್ಗ ಆನಂದ
    এটা এটার এটাতে এটায় উনার ধার ধারে ছাত্র সাগর সাগরের সাগরে পালিয়ে পালিত বালি বালির বাঁধন ওরাই বান্দা বাঁকা বস্তি বস্তির কৃষ্ণা সাম্বা আরা তাপীয় বক্সার
    এটাৰ এটাত ছাত্ৰ সাগৰ সাগৰৰ সাগৰত ধাৰ ধাৰত ধাৰে চুৰ পালি सीधी आनन्द धार नूह बक्सा पन्ना बारा फेक फेकला फेकत सेनापती बालीला जोडा
    കല്യാണം കല്യാണ മോന് മോൻ ബാങ്ക് ബാങ്കിൽ പന്ന ഗുണം കോട്ട് കോട്ട പ്രകാശം പ്രകാശ മനസ് മനസിൽ ധാര് കൃഷ്ണ ഡിയ നാദിയ ഗോഡ് ഡോഡ്
    பிட் உன்ன பேக் சாம்பல் தீய அங்குல బక్స్ ગયાં ગયા તમારા ಕೃಷ್ಣ ಪಾಲಿ ਪੂਰੀ ଯୋଡ଼ାଗଲା
    """.split()
)


def get(url: str) -> bytes:
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "word-count/1.0"}), timeout=30).read()  # noqa: S310


def subtitles(lang: str) -> dict[str, int]:
    rows = get(f"https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/{lang}/{lang}_full.txt").decode().splitlines()[:15_000]
    return {w: int(n) for w, n in (row.rsplit(" ", 1) for row in rows) if int(n) >= 3}


def sentences(lang: str) -> dict[str, int]:
    code, seen = TATOEBA[lang], collections.Counter()
    for line in bz2.decompress(get(f"https://downloads.tatoeba.org/exports/per_language/{code}/{code}_sentences.tsv.bz2")).decode().splitlines():
        seen.update(set(INDIC.findall(line.split("\t")[-1])))
    return seen


def introductions(lang: str) -> dict[str, int]:
    seen, ask = collections.Counter(), {"action": "query", "format": "json", "generator": "random", "grnnamespace": 0, "grnlimit": 20, "prop": "extracts", "explaintext": 1, "exlimit": 20, "exintro": 1}
    for _ in range(25):
        try:
            for page in json.loads(get(f"https://{lang}.wikipedia.org/w/api.php?{urllib.parse.urlencode(ask)}"))["query"]["pages"].values():
                seen.update(set(INDIC.findall(page.get("extract", ""))))
        except OSError:
            time.sleep(2)
    return seen


def main(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    jobs = [(f, lang) for f, langs in ((subtitles, SUBTITLES), (sentences, TATOEBA), (introductions, ENCYCLOPEDIA)) for lang in langs if not (folder / f"{f.__name__}-{lang}.json").exists()]

    def fetch(job: tuple) -> None:  # Each source is saved as it arrives, so a broken connection only costs what is missing.
        f, lang = job
        (folder / f"{f.__name__}-{lang}.json").write_text(json.dumps(f(lang), ensure_ascii=False))

    with ThreadPoolExecutor(12) as pool:
        list(pool.map(fetch, jobs))

    geo.EVERYDAY = frozenset()  # Read as if there were no list yet.
    places = geo.gazetteer()
    # A frequent word that is spelt exactly like a small town still means the word. Like a city, it means the city, unless listed above.
    spelt = {name for rows in places.indic.values() for name, p in rows if p.weight >= 100_000 or p.tier == 0}
    everyday = set(ALSO)
    for lang, least in LEAST.items():
        seen = collections.Counter()
        for f in (subtitles, sentences, introductions):
            if (path := folder / f"{f.__name__}-{lang}.json").exists():
                for word, n in json.loads(path.read_text()).items():
                    for part in INDIC.findall(word):
                        seen[part.strip("।॥")] += n
        kept = 0
        for word, n in seen.items():
            if n < least or len(word) < 3 or word in REAL or any(geo.stem(form) in spelt for form in without_endings(word)):
                continue
            # The two settings in which a sound-alike is easiest to believe: before a comma, and before "in".
            if any(places._indic_hits(t, word, 0, len(word)) for t in (f"{word}, ", f"{word} में ", f"{word} ਵਿੱਚ ")):
                everyday.add(word)
                kept += 1
        print(f"{lang}: {len(seen):,} words, {kept:,} sound like a place")
    # The words ReliefRadar itself looks for, such as flood, roof and boat, are never places.
    for source in ("lexicon.py", "languages.py", "replies.py"):
        for word in INDIC.findall((ROOT / "backend/reliefradar" / source).read_text(encoding="utf8")):
            if len(word) >= 3 and word not in REAL and not places.states_in(word) and any(places._indic_hits(t, word, 0, len(word)) for t in (f"{word}, ", f"{word} में ", f"{word} ਵਿੱਚ ")):
                everyday.add(word)
    head = "# Everyday words that sound like an Indian town. Built by tools/build_everyday_words.py from FrequencyWords (CC BY-SA 4.0),\n# Tatoeba (CC BY 2.0) and Wikipedia (CC BY-SA 4.0). This list is shared under CC BY-SA 4.0.\n"
    OUT.write_text(head + "\n".join(sorted(everyday)) + "\n", encoding="utf8")
    print(f"{len(everyday):,} words, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]))

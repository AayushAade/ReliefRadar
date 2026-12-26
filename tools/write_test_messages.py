"""The labelled test replay. Every message here was written for testing. None is a real plea.

Columns: minute, incident key (or None), filter reason (if any), needs, people, place, text
"""
import json
from pathlib import Path

START = "2018-08-16T06:10:00+05:30"
ROWS = [
    (0, "chengannur-church", None, ["rescue"], 6, "Chengannur", "Family of 6 trapped on the terrace near St Thomas church, Chengannur. Water is rising fast, please send a boat. Call 90000 00001"),
    (4, "chengannur-church", None, ["rescue"], 6, "Chengannur", "ചെങ്ങന്നൂരിൽ പള്ളിക്ക് സമീപം ആറ് പേർ ടെറസിൽ കുടുങ്ങിക്കിടക്കുന്നു. വെള്ളം ഉയരുന്നു, ബോട്ട് വേണം. 90000 00001"),
    (9, "chengannur-church", None, ["rescue"], 6, "Chengannur", "चेंगन्नूर में चर्च के पास 6 लोग छत पर फंसे हैं, पानी बढ़ रहा है, कृपया नाव भेजिए"),
    (12, "chengannur-college", None, ["food", "water"], 200, "Chengannur", "Relief camp at College of Engineering, Chengannur has run out of food and drinking water. 200 people here including children. Urgent."),
    (13, None, "Prayer or support", [], None, None, "Praying for everyone in Kerala tonight. Stay strong, God bless you all."),
    (16, "aluva-house", None, ["rescue"], 4, "Aluva", "अलुवा में घर में पानी भर गया है, 4 लोग पहली मंजिल पर फंसे हैं, मदद चाहिए"),
    (18, None, "Advice or warning", [], None, None, "IMD forecast: heavy rain expected in Idukki and Wayanad for the next 48 hours, red alert issued"),
    (22, "aluva-house", None, ["rescue"], 4, "Aluva", "4 people stuck on the first floor in Aluva near Manappuram temple, water has entered the house. Please help"),
    (25, "aluva-hospital", None, ["medical"], 35, "Aluva", "ആലുവ ജില്ലാ ആശുപത്രിയിൽ ഓക്സിജൻ തീരാറായി, 35 രോഗികൾ ഉണ്ട്, അടിയന്തര സഹായം വേണം"),
    (27, "ranni-couple", None, ["rescue"], 2, "Ranni", "My grandparents are on their own in their house at Ranni, 9.3861, 76.7862. He is bedridden and the water is up to the window. Please rescue them"),
    (29, "kainakary", None, ["rescue"], 12, "Kainakary", "കുട്ടനാട് കൈനകരിയിൽ 12 പേർ വീട്ടിൽ കുടുങ്ങി, കുട്ടികളും ഉണ്ട്, വള്ളം വേണം"),
    (30, "aluva-house", None, ["rescue"], 4, "Aluva", "Aluvayil vellam kayari, veettil 4 per kudungi, boat venam, sahayam please"),
    (31, None, "Prayer or support", [], None, None, "Salute to the fishermen who came with their own boats. Real heroes of Kerala!"),
    (33, "aluva-hospital", None, ["medical"], 35, "Aluva", "Hospital in Aluva is running out of oxygen. 35 patients and the power is gone. Need oxygen cylinders urgently"),
    (35, "pandalam", None, ["medical"], 1, "Pandalam", "പന്തളത്ത് ഗർഭിണിയായ സ്ത്രീക്ക് പ്രസവവേദന, റോഡ് മുഴുവൻ വെള്ളം, ആംബുലൻസിന് എത്താൻ കഴിയുന്നില്ല, ഉടൻ സഹായം വേണം"),
    (36, "kainakary", None, ["rescue"], 12, "Kainakary", "12 people including 3 small kids marooned at Kainakary, Kuttanad. Country boat needed, big boats cannot enter the canal"),
    (38, "meppadi", None, ["rescue"], 8, "Meppadi", "Landslide near Meppadi, Wayanad. Two houses buried and 8 people missing. Need a rescue team"),
    (40, "chengannur-college", None, ["food", "water"], 200, "Chengannur", "ചെങ്ങന്നൂർ എഞ്ചിനീയറിംഗ് കോളേജ് ക്യാമ്പിൽ ഭക്ഷണം തീർന്നു, 200 പേർ ഉണ്ട്, കുടിവെള്ളവും വേണം"),
    (41, None, "News or information", [], None, None, "ഇടുക്കി അണക്കെട്ടിന്റെ ഷട്ടറുകൾ ഇന്ന് തുറക്കുമെന്ന് മന്ത്രി അറിയിച്ചു"),
    (43, "chalakudy", None, ["rescue", "food"], 25, "Chalakudy", "25 elderly residents stuck at an old age home in Chalakudy. The ground floor is under water and there is no food since yesterday"),
    (44, "ranni-couple", None, ["rescue"], 2, "Ranni", "റാന്നിയിൽ കിടപ്പിലായ വൃദ്ധനും ഭാര്യയും വീട്ടിൽ ഒറ്റയ്ക്ക്, വെള്ളം ഉയരുന്നു, രക്ഷിക്കണം"),
    (47, "pandalam", None, ["medical"], 1, "Pandalam", "Pregnant woman in labour pain at Pandalam. Roads are flooded and the ambulance cannot reach her. Need help now"),
    (49, "paravur", None, ["water", "food"], 60, "North Paravur", "About 60 people sheltering in a church hall at North Paravur. No drinking water and many babies. Please send water and milk powder"),
    (50, None, "Donation or volunteering", [], None, None, "केरल बाढ़ राहत कोष में दान करें, हर छोटी मदद मायने रखती है"),
    (52, "meppadi", None, ["rescue"], 8, "Meppadi", "वायनाड के मेप्पाडी में भूस्खलन हुआ है, 8 लोग मलबे में फंसे हैं, तुरंत मदद भेजो"),
    (55, "thamarassery", None, ["rescue"], 3, "Thamarassery", "കോഴിക്കോട് താമരശ്ശേരിയിൽ വീട്ടിൽ വെള്ളം കയറി, 3 പേർ മുകളിലത്തെ നിലയിൽ, സഹായം വേണം"),
    (57, "haripad", None, ["medical"], 1, "Haripad", "Diabetic patient in Haripad has had no insulin since last night. The house is surrounded by water. Contact Ravi 90000 00012"),
    (58, "chalakudy", None, ["rescue", "food"], 25, "Chalakudy", "ചാലക്കുടിയിലെ വൃദ്ധസദനത്തിൽ 25 പേർ കുടുങ്ങിക്കിടക്കുന്നു, ഭക്ഷണമില്ല"),
    (60, None, "Prayer or support", [], None, None, "കേരളത്തിനു വേണ്ടി പ്രാർത്ഥിക്കുന്നു. ദൈവം എല്ലാവരെയും കാക്കട്ടെ"),
    (63, "thiruvalla", None, ["rescue", "water"], 7, "Thiruvalla", "तिरुवल्ला में 7 लोग स्कूल की छत पर फंसे हैं, बच्चे भी हैं, पीने का पानी नहीं है, जल्दी मदद करो"),
    (66, "cheruthoni", None, ["medical"], 15, "Cheruthoni", "Road collapsed at Cheruthoni, Idukki. 15 people are cut off, including an old woman who needs her heart medicines"),
    (71, "thiruvalla", None, ["rescue", "water"], 7, "Thiruvalla", "SOS Thiruvalla: 7 people including children on a school roof, no drinking water. #KeralaFloods"),
    (74, "perumbavoor", None, ["rescue"], 5, "Perumbavoor", "Perumbavoor mein ghar me paani bhar gaya hai, hum 5 log phanse hain, madad chahiye"),
    (78, "nilambur", None, ["food", "supplies"], None, "Nilambur", "നിലമ്പൂരിൽ 40 കുടുംബങ്ങൾ ക്യാമ്പിൽ, പുതപ്പും വസ്ത്രവും ഭക്ഷണവും വേണം"),
    (82, "unknown-roof", None, ["rescue"], 5, None, "We are 5 people stuck on the roof, water still rising, phone battery at 4%. Please send help fast!!"),
    (85, None, "Offer of help", [], None, None, "We have 500 food packets ready to distribute in Ernakulam. Camps in need, please contact us"),
    (88, "edathua", None, ["rescue"], 4, "Edathua", "എടത്വയിൽ കിടപ്പുരോഗി ഉൾപ്പെടെ 4 പേർ ഒറ്റപ്പെട്ടു, വെള്ളം ഉയരുന്നു, രക്ഷിക്കണം"),
    (92, "kalady", None, ["rescue"], 10, "Kalady", "10 students stranded in a hostel near Kalady bridge, water has reached the first floor. Please send a boat"),
    (97, "kalady", None, ["rescue"], 10, "Kalady", "RT @floodwatch: 10 students stranded in a hostel near Kalady bridge, water has reached the first floor. Please send a boat"),
    (105, None, "Says people are safe", [], None, "Chengannur", "Update: the family of 6 near St Thomas church, Chengannur has been rescued and all are safe now. Thank you"),
]

if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "backend/data/test_messages.json"
    rows = [dict(minute=m, incident=i, reason=r, needs=n, people=p, place=pl, text=t) for m, i, r, n, p, pl, t in ROWS]
    assert len(rows) == 40 and len({r["incident"] for r in rows if r["incident"]}) == 19
    out.write_text(json.dumps(dict(note="Written for testing. These are not real messages.", start=START, messages=rows), ensure_ascii=False, indent=1))
    print("40 messages, 19 incidents ->", out)

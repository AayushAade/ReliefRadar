"""The labelled test replay, set across India. Every message here was written for testing. None is a real plea.

Columns: minute, incident key (or None), filter reason (if any), needs, people, place, text
"""
import json
from pathlib import Path

START = "2026-08-14T06:10:00+05:30"
ROWS = [
    (0, "chengannur-church", None, ["rescue"], 6, "Chengannur", "Family of 6 trapped on the terrace near St Thomas church, Chengannur. Water is rising fast, please send a boat. Call 90000 00001"),
    (4, "chengannur-church", None, ["rescue"], 6, "Chengannur", "ചെങ്ങന്നൂരിൽ പള്ളിക്ക് സമീപം ആറ് പേർ ടെറസിൽ കുടുങ്ങിക്കിടക്കുന്നു. വെള്ളം ഉയരുന്നു, ബോട്ട് വേണം. 90000 00001"),
    (9, "chengannur-church", None, ["rescue"], 6, "Chengannur", "चेंगन्नूर में चर्च के पास 6 लोग छत पर फंसे हैं, पानी बढ़ रहा है, कृपया नाव भेजिए"),
    (12, "silchar-camp", None, ["food", "water"], 200, "Silchar", "Relief camp at the college in Silchar has run out of food and drinking water. 200 people here including children. Urgent."),
    (13, None, "Prayer or support", [], None, None, "Praying for everyone in the floods tonight. Stay strong, God bless you all."),
    (16, "velachery-house", None, ["rescue"], 4, "Velachery", "வேளச்சேரியில் 4 பேர் முதல் மாடியில் சிக்கியுள்ளனர், வீட்டிற்குள் தண்ணீர் புகுந்துவிட்டது, உதவி தேவை"),
    (18, None, "Advice or warning", [], None, None, "IMD forecast: heavy rain expected in Konkan and Goa for the next 48 hours, red alert issued"),
    (22, "velachery-house", None, ["rescue"], 4, "Velachery", "4 people stuck on the first floor in Velachery, Chennai, water has entered the house. Please help"),
    (25, "patna-hospital", None, ["medical"], 35, "Patna", "पटना के अस्पताल में ऑक्सीजन खत्म हो रही है, 35 मरीज हैं, तुरंत मदद चाहिए"),
    (27, "majuli-couple", None, ["rescue"], 2, "Garamur", "My grandparents are on their own in their house at Garamur, Majuli, 26.9524, 94.1843. He is bedridden and the water is up to the window. Please rescue them"),
    (29, "vijayawada", None, ["rescue"], 12, "Vijayawada", "విజయవాడలో 12 మంది ఇంట్లో చిక్కుకున్నారు, పిల్లలు కూడా ఉన్నారు, పడవ కావాలి"),
    (30, "aluva-house", None, ["rescue"], 4, "Aluva", "Aluvayil vellam kayari, veettil 4 per kudungi, boat venam, sahayam please"),
    (31, None, "Prayer or support", [], None, None, "Salute to the fishermen who came with their own boats. Real heroes!"),
    (33, "patna-hospital", None, ["medical"], 35, "Patna", "Hospital in Patna is running out of oxygen. 35 patients and the power is gone. Need oxygen cylinders urgently"),
    (35, "sangli-labour", None, ["medical"], 1, "Sangli", "सांगलीत एका गरोदर महिलेला प्रसूती कळा सुरू झाल्या आहेत, रस्ता पाण्याखाली आहे, रुग्णवाहिका पाहिजे"),
    (36, "vijayawada", None, ["rescue"], 12, "Vijayawada", "12 people including 3 small kids marooned in Vijayawada. Small boat needed, big boats cannot enter the lane"),
    (38, "joshimath", None, ["rescue"], 8, "Joshimath", "Landslide near Joshimath, Chamoli. Two houses buried and 8 people missing. Need a rescue team"),
    (40, "silchar-camp", None, ["food", "water"], 200, "Silchar", "শিলচরের কলেজ ক্যাম্পে খাবার শেষ, ২০০ জন আছেন, পানীয় জল দরকার"),
    (41, None, "News or information", [], None, None, "ഇടുക്കി അണക്കെട്ടിന്റെ ഷട്ടറുകൾ ഇന്ന് തുറക്കുമെന്ന് മന്ത്രി അറിയിച്ചു"),
    (43, "kendrapara-home", None, ["rescue", "food"], 25, "Kendrapara", "25 elderly residents stuck at an old age home in Kendrapara. The ground floor is under water and there is no food since yesterday"),
    (44, "majuli-couple", None, ["rescue"], 2, "Garamur", "মাজুলীৰ গড়মূৰত দুজন বৃদ্ধ মানুহ ঘৰত আবদ্ধ, পানী বাঢ়ি আছে, নাও লাগে"),
    (47, "sangli-labour", None, ["medical"], 1, "Sangli", "Pregnant woman in labour pain at Sangli. Roads are flooded and the ambulance cannot reach her. Need help now"),
    (49, "gosaba-school", None, ["water", "food"], 60, "Gosaba", "About 60 people sheltering in a school at Gosaba, Sundarbans. No drinking water and many babies. Please send water and milk powder"),
    (50, None, "Donation or volunteering", [], None, None, "बाढ़ राहत कोष में दान करें, हर छोटी मदद मायने रखती है"),
    (52, "joshimath", None, ["rescue"], 8, "Joshimath", "चमोली के जोशीमठ में भूस्खलन हुआ है, 8 लोग मलबे में फंसे हैं, तुरंत मदद भेजो"),
    (55, "belagavi-house", None, ["rescue"], 3, "Belagavi", "ಬೆಳಗಾವಿಯಲ್ಲಿ ಮನೆಗೆ ನೀರು ನುಗ್ಗಿದೆ, 3 ಜನ ಮಹಡಿಯಲ್ಲಿ ಸಿಲುಕಿದ್ದಾರೆ, ಸಹಾಯ ಬೇಕು"),
    (57, "imphal-insulin", None, ["medical"], 1, "Imphal", "Diabetic patient in Imphal has had no insulin since last night. The house is surrounded by water. Contact Ravi 90000 00012"),
    (58, "kendrapara-home", None, ["rescue", "food"], 25, "Kendrapara", "କେନ୍ଦ୍ରାପଡ଼ାରେ 25 ଜଣ ବୃଦ୍ଧ ଫସି ରହିଛନ୍ତି, ଖାଦ୍ୟ ନାହିଁ, ସାହାଯ୍ୟ ଦରକାର"),
    (60, None, "Prayer or support", [], None, None, "বন্যার্তদের জন্য প্রার্থনা করছি, সবাই ভালো থাকুন"),
    (63, "gurdaspur-school", None, ["rescue"], 7, "Gurdaspur", "ਗੁਰਦਾਸਪੁਰ ਵਿੱਚ 7 ਲੋਕ ਸਕੂਲ ਦੀ ਛੱਤ 'ਤੇ ਫਸੇ ਹਨ, ਬੱਚੇ ਵੀ ਹਨ, ਪੀਣ ਵਾਲਾ ਪਾਣੀ ਨਹੀਂ ਹੈ, ਜਲਦੀ ਮਦਦ ਕਰੋ"),
    (71, "aluva-house", None, ["rescue"], 4, "Aluva", "अलुवा में घर में पानी भर गया है, 4 लोग पहली मंजिल पर फंसे हैं, मदद चाहिए"),
    (74, "hayaghat-house", None, ["rescue"], 5, "Hayaghat", "Hayaghat, Darbhanga mein ghar me paani bhar gaya hai, hum 5 log phanse hain, madad chahiye"),
    (78, "vadodara-roof", None, ["rescue"], 5, "Vadodara", "વડોદરામાં ઘરમાં પાણી ભરાયું છે, 5 લોકો ધાબા પર ફસાયા છે, મદદ મોકલો"),
    (80, "vadodara-roof", None, ["rescue"], 5, "Vadodara", "5 people on the terrace in Vadodara, the ground floor is under water and it is still rising. One heart patient. Send a boat"),
    (82, "unknown-roof", None, ["rescue"], 5, None, "We are 5 people stuck on the roof, water still rising, phone battery at 4%. Please send help fast!!"),
    (85, None, "Offer of help", [], None, None, "We have 500 food packets ready to distribute in Guwahati. Camps in need, please contact us"),
    (88, "rampur", None, ["rescue"], 9, None, "9 people stuck on a rooftop in Rampur village, no way out, please send a boat"),
    (92, "dibrugarh-hostel", None, ["rescue"], 10, "Dibrugarh", "10 students stranded in a hostel near the bridge in Dibrugarh, water has reached the first floor. Please send a boat"),
    (97, "dibrugarh-hostel", None, ["rescue"], 10, "Dibrugarh", "RT @floodwatch: 10 students stranded in a hostel near the bridge in Dibrugarh, water has reached the first floor. Please send a boat"),
    (105, None, "Says people are safe", [], None, "Chengannur", "Update: the family of 6 near St Thomas church, Chengannur has been rescued and all are safe now. Thank you"),
]

if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "backend/data/test_messages.json"
    rows = [dict(minute=m, incident=i, reason=r, needs=n, people=p, place=pl, text=t) for m, i, r, n, p, pl, t in ROWS]
    assert len(rows) == 40 and len({r["incident"] for r in rows if r["incident"]}) == 19, (len(rows), len({r["incident"] for r in rows if r["incident"]}))
    out.write_text(json.dumps(dict(note="Written for testing. These are not real messages.", start=START, messages=rows), ensure_ascii=False, indent=1))
    print("40 messages, 19 incidents ->", out)

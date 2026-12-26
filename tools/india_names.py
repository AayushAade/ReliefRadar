"""Hand-checked names for India's states and districts, on top of what GeoNames and geoBoundaries hold."""

# name: spellings in English, Hindi and the state's own language. Two-letter short forms are read only after a comma.
STATES = {
    "Andaman and Nicobar": ["Andamans", "Andaman Islands", "Andaman & Nicobar", "अंडमान", "আন্দামান"],
    "Andhra Pradesh": ["Rayalaseema", "Andhra", "Andhrapradesh", "आंध्र प्रदेश", "आंध्रप्रदेश", "ఆంధ్రప్రదేశ్", "ఆంధ్ర"],
    "Arunachal Pradesh": ["Arunachal", "अरुणाचल"],
    "Assam": ["Barak Valley", "Asom", "असम", "অসম", "আসাম"],
    "Bihar": ["Seemanchal", "Mithilanchal", "सीमांचल", "बिहार", "বিহার"],
    "Chandigarh": ["चंडीगढ़", "ਚੰਡੀਗੜ੍ਹ"],
    "Chhattisgarh": ["Chattisgarh", "Chhatisgarh", "छत्तीसगढ़"],
    "Dadra and Nagar Haveli and Daman and Diu": ["Daman and Diu", "Dadra and Nagar Haveli", "Silvassa region"],
    "Delhi": ["New Delhi", "NCR", "दिल्ली", "ਦਿੱਲੀ"],
    "Goa": ["गोवा", "गोंय"],
    "Gujarat": ["Saurashtra", "Gujrat", "गुजरात", "ગુજરાત"],
    "Haryana": ["हरियाणा", "ਹਰਿਆਣਾ"],
    "Himachal Pradesh": ["Himachal", "हिमाचल"],
    "Jammu and Kashmir": ["Jammu & Kashmir", "Jammu Kashmir", "Kashmir", "J&K", "जम्मू-कश्मीर", "जम्मू कश्मीर", "कश्मीर"],
    "Jharkhand": ["झारखंड", "झारखण्ड"],
    "Karnataka": ["कर्नाटक", "ಕರ್ನಾಟಕ"],
    "Kerala": ["Keralam", "केरल", "കേരള", "கேரள"],
    "Ladakh": ["लद्दाख"],
    "Lakshadweep": ["लक्षद्वीप", "ലക്ഷദ്വീപ്"],
    "Madhya Pradesh": ["Madhyapradesh", "मध्य प्रदेश", "मध्यप्रदेश"],
    "Maharashtra": ["Marathwada", "Vidarbha", "मराठवाड़ा", "विदर्भ", "Maharastra", "महाराष्ट्र"],
    "Manipur": ["मणिपुर", "মণিপুর"],
    "Meghalaya": ["मेघालय", "মেঘালয়"],
    "Mizoram": ["मिजोरम", "मिज़ोरम"],
    "Nagaland": ["नागालैंड", "नगालैंड"],
    "Odisha": ["Orissa", "ओडिशा", "उड़ीसा", "ଓଡ଼ିଶା", "ଓଡିଶା"],
    "Puducherry": ["Pondicherry", "Pondy", "पुदुचेरी", "புதுச்சேரி"],
    "Punjab": ["पंजाब", "ਪੰਜਾਬ"],
    "Rajasthan": ["राजस्थान"],
    "Sikkim": ["सिक्किम"],
    "Tamil Nadu": ["Tamilnadu", "Tamil Nad", "तमिलनाडु", "தமிழ்நாடு", "தமிழக"],
    "Telangana": ["तेलंगाना", "తెలంగాణ"],
    "Tripura": ["त्रिपुरा", "ত্রিপুরা"],
    "Uttar Pradesh": ["Uttarpradesh", "उत्तर प्रदेश", "उत्तरप्रदेश", "यूपी"],
    "Uttarakhand": ["Garhwal", "Kumaon", "गढ़वाल", "कुमाऊं", "Uttaranchal", "Uttrakhand", "Uttarkhand", "उत्तराखंड", "उत्तराखण्ड"],
    "West Bengal": ["Sundarbans", "Sunderbans", "সুন্দরবন", "Westbengal", "Bengal", "पश्चिम बंगाल", "পশ্চিমবঙ্গ", "পশ্চিম বঙ্গ"],
}
SHORT = {"AP": "Andhra Pradesh", "CG": "Chhattisgarh", "HP": "Himachal Pradesh", "MP": "Madhya Pradesh", "TN": "Tamil Nadu", "TS": "Telangana", "UK": "Uttarakhand", "UP": "Uttar Pradesh", "WB": "West Bengal"}

# Border file name -> today's usual name. The old name stays searchable.
DISTRICTS = {
    "Agar": "Agar Malwa", "Ahmadabad": "Ahmedabad", "Ahmadnagar": "Ahilyanagar", "Bid": "Beed", "Gondiya": "Gondia", "The Dangs": "Dang", "Allahabad": "Prayagraj", "Anugul": "Angul", "Aravali": "Aravalli", "Bangalore": "Bengaluru Urban", "Bangalore Rural": "Bengaluru Rural",
    "Barddhaman": "Purba Bardhaman", "Batod": "Botad", "Baudh": "Boudh", "Belgaum": "Belagavi", "Bellary": "Ballari", "Bemetra": "Bemetara", "Bhadradri": "Bhadradri Kothagudem",
    "Buldana": "Buldhana", "Chengalputtu": "Chengalpattu", "Chikmagalur": "Chikkamagaluru", "Chikkaballapura": "Chikkaballapur", "Darjiling": "Darjeeling", "Faizabad": "Ayodhya",
    "Gariaband": "Gariyaband", "Gulbarga": "Kalaburagi", "Gurgaon": "Gurugram", "Haora": "Howrah", "Hardwar": "Haridwar", "Hoshangabad": "Narmadapuram", "Hugli": "Hooghly", "Hydrabad": "Hyderabad",
    "Jagatsinghapur": "Jagatsinghpur", "Jajapur": "Jajpur", "Jalor": "Jalore", "Jayashankar": "Jayashankar Bhupalpally", "Jhunjhunun": "Jhunjhunu", "Jogulamba": "Jogulamba Gadwal",
    "Jyotiba Phule Nagar": "Amroha", "Kachchh": "Kutch", "Kadapa(YSR)": "Kadapa", "Kaimur (Bhabua)": "Kaimur", "Kanshiram Nagar": "Kasganj", "Karbi Anglong East": "Karbi Anglong", "Karbi Anglong West": "West Karbi Anglong",
    "Kendujhar": "Keonjhar", "Khandwa (East Nimar)": "Khandwa", "Khargone (West Nimar)": "Khargone", "Koch Bihar": "Cooch Behar", "Komaram Bheem": "Kumuram Bheem Asifabad", "Lahul & Spiti": "Lahaul and Spiti", "Leh(Ladakh)": "Leh",
    "Mahamaya Nagar": "Hathras", "Mahrajganj": "Maharajganj", "Maldah": "Malda", "Medchal": "Medchal Malkajgiri", "Mewat": "Nuh", "Mysore": "Mysuru", "Nabarangapur": "Nabarangpur", "Nicobars": "Nicobar",
    "North Twenty Four Parganas": "North 24 Parganas", "South Twenty Four Parganas": "South 24 Parganas", "Osmanabad": "Dharashiv", "Paschim Barddhaman": "Paschim Bardhaman", "Pashchimi Singhbhum": "West Singhbhum", "Purbi Singhbhum": "East Singhbhum",
    "Puruliya": "Purulia", "Rangareddy": "Ranga Reddy", "Sahibzada Ajit Singh Nagar": "Mohali", "Samli": "Shamli", "Sant Ravidas Nagar (Bhadohi)": "Bhadohi", "Saraikela-Kharsawan": "Saraikela Kharsawan", "Shimoga": "Shivamogga",
    "Sipahijula": "Sepahijala", "South Salmara-Mankachar": "South Salmara Mankachar", "Sri Potti Sriramulu Nellore": "Nellore", "The Nilgiris": "Nilgiris", "Tumkur": "Tumakuru", "Unokoti": "Unakoti", "Viluppuram": "Villupuram",
    "Warangal (R)": "Warangal", "Warangal (U)": "Hanamkonda", "Yadadri Bhongiri": "Yadadri Bhuvanagiri", "Punch": "Poonch", "Badgam": "Budgam", "Bandipore": "Bandipora", "Baramula": "Baramulla", "Shupiyan": "Shopian",
    "Chamarajanagar": "Chamarajanagara", "Dahod": "Dahod", "Dohad": "Dahod", "Mahesana": "Mehsana", "Panch Mahals": "Panchmahal", "Banas Kantha": "Banaskantha", "Sabar Kantha": "Sabarkantha",
}
# The same border name in more than one state, or a name that means nothing without its state.
IN_STATE = {
    ("Aurangabad", "Maharashtra"): "Chhatrapati Sambhajinagar", ("Bijapur", "Karnataka"): "Vijayapura", ("Raigarh", "Maharashtra"): "Raigad",
    **{(d, "Delhi"): f"{d} Delhi" for d in ("North", "South", "East", "West", "Central", "North West", "North East", "South West", "South East")},
    **{(f"{d} District", "Sikkim"): f"{d} Sikkim" for d in ("North", "South", "East", "West")},
}
UNNAMED = "DATA NOT AVAILABLE"  # Shown inside India's border, without a district name.
# GeoNames spelling -> the spelling people use, for neighbourhoods and villages.
USUAL = {"Velachcheri": "Velachery", "Mudichchur": "Mudichur", "Dinapore": "Danapur", "Panjim": "Panaji", "Fyzabad": "Faizabad", "Barddhaman": "Bardhaman"}
# Spellings GeoNames does not have.
MORE = {"Visakhapatnam": ["Vizag", "Vishakhapatnam", "Vishakapatnam", "Visakapatnam", "विशाखापट्टनम", "विशाखापत्तनम", "విశాఖపట్నం", "విశాఖ", "వైజాగ్"]}
VAGUE = {"north", "south", "east", "west", "central", "north west", "north east", "south west", "south east", "north district", "south district", "east district", "west district", "new delhi"}

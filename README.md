# ReliefRadar

**From signals to safety.** ReliefRadar reads the cries for help that follow a disaster anywhere in India, whether an
earthquake, a landslide, a cyclone, a fire or a flood, and turns them into a short, ranked list of people who need help, on a map, with a team and a reply ready for a person to approve.

![Cries for help in many languages fly onto one map of India](docs/media/hero.gif)

![The dashboard: a map of India with incidents, the most urgent one open beside it](frontend/public/img/dashboard.webp)

Made by Aayush Aade for ForgeHacks, December 2026, in the AI for Social Good track.
It is a prototype and not an emergency service. In an emergency in India, call **112**.

## The problem

When disaster strikes, people ask for help wherever they can: posts, forwards, texts, in whatever language and
script comes first. The pleas are buried under prayers, news and donation drives. The same family is reported five times.
Place names are misspelled, shared by hundreds of villages, or missing. Someone has to read all of it by hand.

## What it does

1. **Filters** out prayers, news, donations and good wishes.
2. **Reads** what is needed, how many people, what danger they are in, and where, in English and eleven Indian languages,
   including those languages typed in Latin letters.
3. **Finds the place** among 557,922 cities, towns and villages in all 36 states and union territories.
4. **Merges** repeated reports into one incident, and says why.
5. **Ranks** incidents from 0 to 100 with a score that is a plain sum anyone can check.
6. **Suggests** the nearest suitable team and drafts a reply in the sender's language.
7. **Waits.** Nothing is assigned or sent until a person approves it.

| Three languages, one incident | A person approves |
| --- | --- |
| ![Three reports of one collapse in Bhuj join into one incident](docs/media/merge.gif) | ![An operator assigns a team in the dashboard](docs/media/approve.gif) |

The incident list can be downloaded as a spreadsheet, with no phone numbers in it, for teams who work from paper or their own sheets.

The built-in replay shows it end to end: 40 messages become 19 incidents, 5 of them critical.

## How it works

```mermaid
flowchart LR
  subgraph In[Messages]
    A[Replay]
    B[Public report form]
    C[SMS or chat gateway]
  end
  In --> M[Mask phone numbers<br/>and handles]
  M --> L[Detect language<br/>and script]
  L --> F{Asks for help?}
  F -->|rules, trained filter,<br/>safety override| X[Extract need, people,<br/>danger, landmark, place]
  F -->|no| N[Kept in the feed<br/>with the reason]
  X -. optional, masked text only .-> G[Gemini or Groq]
  G -. facts, never coordinates .-> X
  X --> P[Place finder<br/>557,922 places]
  P --> D[Merge with an open incident<br/>if the evidence is strong]
  D --> S[Score 0 to 100]
  S --> T[Suggest team,<br/>draft reply]
  T --> H((Coordinator<br/>approves))
```

| Part | How |
| --- | --- |
| Server | Python 3.12, FastAPI, SQLite. Pushes changes to the browser with server-sent events. |
| Filter | Keyword rules in twelve languages, then a small text classifier for English (TF-IDF and logistic regression) that runs in plain Python. Enough signs of real distress, such as a rescue call, a place and a head count, keep a message even when the classifier would drop it. |
| AI reader | Optional. With a free Gemini or Groq key, a language model reads the masked text and returns facts in a fixed format. If it is slow, wrong or out of quota, the rules answer instead, and the dashboard says which one did. |
| Place finder | GeoNames, geoBoundaries and Wikidata, matched by spelling and by sound across Latin and nine Indian scripts. |
| Dashboard | React, TypeScript, Tailwind CSS, MapLibre. The 3D India on the landing page is real elevation data in three.js. |

### Rules it is built on

- **Losing a real plea is the worst mistake.** When unsure, a message stays in front of a person. One in a language it
  cannot read well, such as Urdu, is kept and marked for someone to read.
- **Merge too little rather than too much.** A merge needs evidence such as the same phone, place, landmark or head count.
  A different landmark or a very different head count keeps two reports apart. Any merge can be split by hand.
- **Never guess a place.** There are over a thousand Rampurs. If a name fits several places, the incident is marked as
  needing a location and the drafted reply asks for one. The language model is never allowed to give coordinates.
- **Advice must fit the disaster.** Going up to the roof helps in a flood and can kill in a fire. Flood or landslide advice is
  drafted only when the messages name that danger. Anything else gets a neutral reply that says to call 112.
- **"We are safe" does not close an incident.** It raises a flag for a person to check.
- **The team list is a demonstration** and is labelled that way. No real agency is shown as available.

## Results

**Sorting messages.** Trained on 41,281 English tweets from 11 floods and storms in
[HumAID](https://crisisnlp.qcri.org/humaid_dataset). Scored on tweets it had never seen, across nine classes.

| Test | Tweets | Weighted F1 | Accuracy |
| --- | ---: | ---: | ---: |
| Kerala 2018, keyword rules only | 1,582 | 0.510 | 0.567 |
| **Kerala 2018, trained filter** | 1,582 | **0.703** | **0.722** |
| Kerala 2018, with no Kerala tweets in training | 1,582 | 0.652 | 0.623 |
| Sri Lanka 2017, a country it never saw | 560 | 0.705 | 0.693 |

On its own the trained filter finds 49 of every 100 requests for help in Kerala, and 66 of every 100 it marks as requests
are right. That is not good enough to trust alone, which is why the rules can overrule it and why filtered messages stay
visible with a reason. Sri Lanka is worse: 24 of every 100 requests.

**Finding places.** One plea was written about every Indian town above 50,000 people, then the pin was compared with the map.

| Message names the town | Right | Asked a person | Missed | Wrong |
| --- | ---: | ---: | ---: | ---: |
| In English, with the state | 1,117 | 6 | 0 | 2 |
| In English, town only | 1,060 | 60 | 0 | 5 |
| In Hindi or Marathi, town only | 426 | 26 | 9 | 3 |
| In nine other languages, town only | 518 | 8 | 3 | 0 |

Run these yourself with `ml/train.py` and `ml/check_places.py`.

## Run it

You need Python 3.12 and Node 22.

```bash
git clone https://github.com/AayushAade/ReliefRadar.git && cd ReliefRadar

# server
cd backend
python3.12 -m venv .venv && .venv/bin/pip install -e ".[dev]"

# dashboard
cd ../frontend
npm ci && npm run build

# both together at http://localhost:8000
cd ../backend
.venv/bin/python -m uvicorn reliefradar.main:app --port 8000
```

While changing the dashboard, run `npm run dev` in `frontend/` as well and open http://localhost:5173.

Or with Docker:

```bash
docker build -t reliefradar . && docker run -p 8000:8000 reliefradar
```

**Everything works without a key.** To switch on the AI reader, copy `.env.example` to `backend/.env` and add a free key from
[Google AI Studio](https://aistudio.google.com/apikey).

**Real tweets** are not in this repository. To replay them on your own machine, run
`.venv/bin/python -m reliefradar.humaid` in `backend/`. It downloads the Kerala test tweets, masks them, and saves only the masked copy.

**To host it,** choose New, then Blueprint, on [Render](https://render.com) and pick this repository. `render.yaml` does the rest.
The free plan sleeps after 15 idle minutes, takes about a minute to wake, and forgets open boards when it does.

### Checks

```bash
cd backend && .venv/bin/python -m pytest -q      # reading, places, merging, scoring, API
cd frontend && npm test                          # formatting, map, landing page figures
cd frontend && npm run build && npm run e2e      # clicks through the real product in Google Chrome
```

## Privacy

- Phone numbers, emails and handles are masked before a message is stored, shown or sent to a language model.
- To spot repeat callers, a number is kept only as a keyed hash. The number itself is never stored.
  The key is yours: set `PHONE_SECRET`, or the server makes a random one and keeps it with its data.
- A public report never shows other people's reports.
- Each board and the server limit how many messages they accept, so a faked address cannot flood them. Set
  `TRUSTED_PROXIES` if you know how many proxies sit in front of the server.
- Boards are private to their link and are deleted after 12 hours.

## Known limits

- The trained filter reads English only. Other languages rely on keyword rules, and no native speaker has checked those
  rules or the drafted replies yet.
- The filter learned from floods and storms only, and just one of them was in India. For earthquakes, fires and other disasters
  the keyword rules do more of the work, and only a small set of written examples has been tested.
- The rules were shaped partly by reading Kerala tweets, some of them from the test split, so the replay of real tweets
  looks a little better than a new disaster would. The classifier itself was never trained or tuned on them.
- Distances to teams are straight lines. Flooded roads are not considered.
- Accounts, roles and a permanent database would be needed before real use.

## Where things are

```
backend/reliefradar/   the server: reading, places, merging, scoring, API
backend/data/          place data, word lists, trained filter, test messages
backend/tests/
frontend/src/          landing page and dashboard
frontend/e2e/          browser checks
docs/media/            the animations above and on the project page
ml/                    training and measurement
tools/                 scripts that build the data and the 3D scenes
```

## Data and credits

| Source | Used for | Licence |
| --- | --- | --- |
| [HumAID](https://crisisnlp.qcri.org/humaid_dataset), QCRI | Training and testing the filter, real replay | CC BY-NC-SA 4.0 |
| [CrisisBench](https://crisisnlp.qcri.org/crisis_datasets_benchmarks), QCRI | Extra test on Indian flood news | CC BY-NC-SA 4.0 |
| [GeoNames](https://www.geonames.org) | Cities, towns and villages | CC BY 4.0 |
| [Wikidata](https://www.wikidata.org) | Town names in Indian scripts | CC0 |
| [geoBoundaries](https://www.geoboundaries.org) | State and district borders | ODbL 1.0 |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords), [Tatoeba](https://tatoeba.org), [Wikipedia](https://www.wikipedia.org) | Everyday words that must not be read as places | CC BY-SA 4.0, CC BY 2.0, CC BY-SA 4.0 |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), Mapzen | Elevation for the 3D model | See source |
| [CARTO](https://carto.com/attributions), [OpenStreetMap](https://www.openstreetmap.org/copyright) | Map tiles | ODbL 1.0 for the map data |
| [EOxCloudless 2020](https://cloudless.eox.at), EOX IT Services | Satellite view, contains modified Copernicus Sentinel data 2020 | CC BY-NC-SA 4.0 |

Because the filter was trained on HumAID, it is for non-commercial use only.

The flooded street on the landing page is a 3D illustration made in Blender. The place and the people in it are invented.

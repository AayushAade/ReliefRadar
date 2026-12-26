# ReliefRadar: working plan

Written 26 Dec 2026, 3:50 PM IST. Status: draft, waiting for Aayush's approval. Nothing is built until then.

- Deadline: 27 Dec, 10:30 PM IST. Target: submitted by 8 PM.
- Track: AI for Social Good. Team: Aayush Aade (solo).
- Background, colours, layout and the submission checklist: https://claude.ai/artifact/QqspGkvQKtjth7PfLALNQa
- This file replaces that document's hour-by-hour schedule, which assumed a 9 AM start today.

## What a judge should see

Raw flood messages stream in. Prayers and news drop out. Repeated pleas merge into one incident. The most urgent
incidents rise to the top, and a person approves the suggested team and reply. The video leads with merge, rank and
act, because sorting disaster tweets is common.

## Phases

### 0. Get the code and agree the look (today)
- Aayush: put `reliefradar-code.zip` in this folder. If it is lost, rebuild from the document above.
- Together: choose the visual theme.
- Done when: the code is here and the theme is chosen.

### 1. Run what exists
- Read the code, run the backend tests, replay the 40 test messages, open the dashboard in a browser.
- Fix what is broken. Apply the theme.
- Done when: the full replay works in a browser with no console errors, and 40 messages give 19 incidents.

### 2. Private GitHub repo
- Check for keys and personal data before the first push. `.env` and raw tweets stay out of git.
- Done when: a fresh clone runs by following the README.

### 3. Real Kerala tweets
- Aayush: download the HumAID set if the site needs a person to do it.
- Convert it, then replay only tweets from the test split, so the classifier has not been trained on the demo.
- Mask phone numbers everywhere they are shown. These were real people.
- Done when: real tweets replay in time order.

### 4. Gemini
- Aayush: create the key in Google AI Studio and put it in the backend `.env` (not in chat).
- Hand-check 50 extractions, then process the demo slice once and cache it. Keyword rules stay as the fallback.
- Done when: the replay runs from cache, and only a typed message calls Gemini.

### 5. Filter classifier
- Train on the train split, tune on dev, report on test.
- Done when: the README has a results table with the keyword rules as the baseline.

### 6. Ship
- Deploy the frontend to Vercel and the backend to Render.
- README: architecture diagram, results, screenshots, limits, credits (HumAID, GeoNames, CARTO, OpenStreetMap).
- Aayush: record the video (3 minutes or less, public), make the repo public, submit on Devpost.
- Done when: every link on the public Devpost page opens in a logged-out browser.

## Checkpoints (IST)

| When | Must be true |
| --- | --- |
| 26 Dec, 8 PM | Phases 0 to 2 done |
| 26 Dec, midnight | Real tweets replay with Gemini results |
| 27 Dec, 12 PM | Classifier measured; features frozen |
| 27 Dec, 3 PM | Deployed; README and Devpost text drafted |
| 27 Dec, 6 PM | Video uploaded |
| 27 Dec, 8 PM | Submitted |

If late, cut in this order: voice notes, sponsor prizes, the trained classifier (keep the rules and say so).
Never cut: the working replay, the video, the public repo.

## Things to check

1. **The 0.746 F1 baseline may not be comparable.** The paper sorts tweets into many categories; our filter is
   keep or drop. Compare with it only if we also train the full category version on the same test split.
2. **Malayalam merging is unproven.** The planned embedding model may not support Malayalam. If it fails, compare
   Gemini's English summaries of the messages instead.
3. **The free Render server may be too small** for the embedding model and classifier. If so, precompute the replay
   and use a lighter path for typed messages.
4. **HumAID is mostly English.** Malayalam and Hindi examples written by us must be labelled as ours.

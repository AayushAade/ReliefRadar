"""Fetch real disaster tweets (HumAID, CC BY-NC-SA 4.0) and keep only a masked copy.

    python -m reliefradar.humaid                      # Kerala, test split: the replay on the dashboard
    python -m reliefradar.humaid all train dev test   # every flood and storm in the set, for training

Raw tweets are held in memory, masked, and never written to disk or committed to git.
Only the test split is replayed, because the filter model learned from the other splits.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import httpx

from .config import settings
from .geo import gazetteer, read_coordinates
from .text import clean, mask, phone_tokens

URL = "https://huggingface.co/datasets/QCRI/HumAID-events/resolve/main/{event}/{split}.json"
KERALA = "kerala_floods_2018"  # The only Indian disaster in HumAID.
FLOODS = [
    KERALA, "srilanka_floods_2017", "maryland_floods_2018", "midwestern_us_floods_2019", "cyclone_idai_2019", "pakistan_earthquake_2019",
    "hurricane_dorian_2019", "hurricane_florence_2018", "hurricane_harvey_2017", "hurricane_irma_2017", "hurricane_maria_2017", "hurricane_matthew_2016",
]


def tweet_time(tweet_id: int) -> float:
    return ((int(tweet_id) >> 22) + 1288834974657) / 1000


def path_for(event: str, split: str) -> Path:
    return settings().data_dir / f"humaid_{'kerala' if event == KERALA else event}_{split}.json"


def rows(split: str, event: str = KERALA) -> list[dict]:
    r = httpx.get(URL.format(event=event, split=split), follow_redirects=True, timeout=60)
    r.raise_for_status()
    out = []
    for t in r.json():
        text = clean(t["tweet_text"])
        phones = phone_tokens(text, settings().phone_secret)
        coordinates, text = read_coordinates(text)
        row = {"at": tweet_time(t["tweet_id"]), "text": mask(text, gazetteer().names), "label": t["class_label"], "source": "humaid", "phones": phones}
        if coordinates:
            row["coordinates"] = [round(c, 3) for c in coordinates]
        out.append(row)
    return sorted(out, key=lambda x: x["at"])


def main() -> None:
    settings().data_dir.mkdir(parents=True, exist_ok=True)
    args = sys.argv[1:]
    events = FLOODS if "all" in args else [KERALA]
    for event in events:
        for split in [a for a in args if a != "all"] or ["test"]:
            data = rows(split, event)
            path = path_for(event, split)
            path.write_text(json.dumps({"source": "HumAID, QCRI (CC BY-NC-SA 4.0). Phone numbers, names and handles masked.", "messages": data}, ensure_ascii=False))
            print(f"{event} {split}: {len(data)} tweets, masked -> {path.name}")


if __name__ == "__main__":
    main()

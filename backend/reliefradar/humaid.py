"""Fetch the real 2018 Kerala flood tweets (HumAID, CC BY-NC-SA 4.0) and keep only a masked copy.

    python -m reliefradar.humaid

Raw tweets are held in memory, masked, and never written to disk or committed to git.
Only the test split is replayed, because the filter model learned from the other splits.
"""

from __future__ import annotations

import json
import sys

import httpx

from .config import settings
from .geo import gazetteer, read_coordinates
from .text import clean, mask, phone_tokens

URL = "https://huggingface.co/datasets/QCRI/HumAID-events/resolve/main/kerala_floods_2018/{split}.json"


def tweet_time(tweet_id: int) -> float:
    return ((int(tweet_id) >> 22) + 1288834974657) / 1000


def rows(split: str) -> list[dict]:
    r = httpx.get(URL.format(split=split), follow_redirects=True, timeout=60)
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
    cfg = settings()
    cfg.data_dir.mkdir(parents=True, exist_ok=True)
    for split in sys.argv[1:] or ["test"]:
        data = rows(split)
        path = cfg.data_dir / f"humaid_kerala_{split}.json"
        path.write_text(json.dumps({"source": "HumAID, QCRI (CC BY-NC-SA 4.0). Phone numbers, names and handles masked.", "messages": data}, ensure_ascii=False))
        print(f"{split}: {len(data)} tweets, masked -> {path}")


if __name__ == "__main__":
    main()

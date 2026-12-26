"""Compare the pipeline's output with the labels on the 40 test messages, field by field."""
import asyncio
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from reliefradar.engine import Workspace


async def main() -> dict:
    truth = json.loads((ROOT / "backend/data/test_messages.json").read_text())["messages"]
    ws = Workspace("check", None)
    await ws.control("finish")
    got = list(ws.messages.values())
    ok = Counter()
    for t, m in zip(truth, got, strict=True):
        x, bad = m.extraction, []
        checks = {"filter": m.decision.keep == bool(t["incident"])}
        if t["incident"]:
            checks |= {"needs": set(t["needs"]) <= set(x.needs), "people": x.people == t["people"], "place": x.location.name == t["place"]}
        else:
            checks |= {"reason": m.decision.reason == t["reason"]}
        for k, good in checks.items():
            ok[k, good] += 1
            if not good:
                bad.append(k)
        if bad:
            print(f"{m.id:4} WRONG {bad} | {m.decision.keep} {m.decision.reason} | {x.needs} {x.people} {x.location.name} | {m.text[:95]}")
    groups = {}
    for t, m in zip(truth, got, strict=True):
        if t["incident"]:
            groups.setdefault(t["incident"], set()).add(m.incident_id)
    owners = Counter(i for s in groups.values() for i in s)
    split = {k: v for k, v in groups.items() if len(v) > 1}
    joined = [i for i, n in owners.items() if n > 1]
    print("incidents:", len(ws.incidents), "split:", split, "wrongly joined:", joined)
    print({k: f"{ok[k, True]}/{ok[k, True] + ok[k, False]}" for k in ("filter", "reason", "needs", "people", "place")})
    for i in sorted(ws.incidents.values(), key=lambda i: -i.score):
        print(i.score, i.priority, i.id, i.location.name, i.reports, "|", i.summary, "|", i.options[0].team_id if i.options else None)
    return ws.stats().model_dump()


if __name__ == "__main__":
    print(asyncio.run(main()))

"""Replay the real test-split tweets end to end and summarise the board."""
import asyncio
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from reliefradar.engine import Workspace  # noqa: E402


async def main():
    ws = Workspace("real", None, "humaid"); t = time.time(); await ws.control("finish")
    print(ws.stats().model_dump(), f"{time.time() - t:.1f}s, state {len(ws.dump()) // 1024} KB")
    for i in sorted(ws.incidents.values(), key=lambda i: -i.score):
        print(i.score, i.priority, i.location.name, i.location.precision, i.reports, i.people, "|", i.summary, "||", ws.messages[i.message_ids[0]].text[:130])
asyncio.run(main())

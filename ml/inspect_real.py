"""Print what the pipeline keeps and drops on real tweets. Use train or dev while tuning, never test."""
import json
import sys
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from reliefradar.classify import decide, distress  # noqa: E402
from reliefradar.extract import extract  # noqa: E402
from reliefradar.text import detect_language  # noqa: E402

split = sys.argv[1]
rows = json.loads((ROOT / f"backend/var/humaid_kerala_{split}.json").read_text())["messages"]
t = time.time(); out = []
for r in rows:
    lang, rom = detect_language(r["text"])
    x = extract(r["text"], tuple(r["coordinates"]) if "coordinates" in r else None)
    out.append((r, x, decide(r["text"], lang, rom, x), distress(r["text"], x)[0]))
print(split, len(rows), f"{(time.time() - t) / len(rows) * 1000:.1f} ms each; kept", sum(o[2].keep for o in out), Counter(o[0]["label"] for o in out if o[2].keep).most_common(4))
mode = sys.argv[2] if len(sys.argv) > 2 else "kept"
sel = [o for o in out if (o[2].keep if mode == "kept" else (not o[2].keep and o[3] in (2, 3) and "rescue" in o[1].needs))]
for r, x, _, s in sel[: int(sys.argv[3]) if len(sys.argv) > 3 else 60]:
    print(f"{s} {r['label'][:9]:9} {x.people or '-'} {x.location.name}/{x.location.precision[:2]} {','.join(x.needs)} | {r['text'][:190]}")

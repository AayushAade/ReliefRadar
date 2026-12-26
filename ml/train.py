"""Train the English message filter on HumAID floods and storms, and measure it on tweets it has never seen.

    python -m reliefradar.humaid all train dev test      # from backend/, once
    python ml/train.py

Kerala 2018 is the only Indian disaster in HumAID, so four questions are asked:
  1. How well does it sort unseen Kerala tweets?                    (test split, scored once)
  2. How well would it have done in Kerala without Kerala's data?   (what to expect from the next Indian flood)
  3. How well does it sort a flood in a country it never saw?       (Sri Lanka 2017, held out completely)
  4. How often does a news tweet about another Indian flood get through? (CrisisBench, India floods 2014)

Place names are hidden from the model. Choices are made on the dev splits.
Writes backend/data/filter_model.json, english_words.txt and evaluation.json.
"""
import json
import re
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score, precision_recall_fscore_support

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from reliefradar import lexicon as lx  # noqa: E402
from reliefradar.classify import REQUEST, FilterModel, decide  # noqa: E402
from reliefradar.extract import extract  # noqa: E402
from reliefradar.humaid import FLOODS, KERALA, path_for  # noqa: E402
from reliefradar.text import clean, detect_language  # noqa: E402

HELD_OUT = "srilanka_floods_2017"
OTHERS = [e for e in FLOODS if e not in (KERALA, HELD_OUT)]


def load(event, *splits):
    rows = [r for s in splits for r in json.loads(path_for(event, s).read_text())["messages"]]
    return [r["text"] for r in rows], [r["label"] for r in rows]


def gather(events, *splits):
    parts = [load(e, *splits) for e in events]
    return [t for p in parts for t in p[0]], [y for p in parts for y in p[1]]


def fit(home, away, c, balance, share):
    """`home` is Kerala and `away` the other events, whose tweets count for `share` of a Kerala tweet."""
    texts, labels = home[0] + away[0], np.array(home[1] + away[1])
    vec = TfidfVectorizer(analyzer=str.split, sublinear_tf=True, min_df=3, max_features=60000, lowercase=False)
    x = vec.fit_transform(texts)
    names, counts = np.unique(labels, return_counts=True)
    weights = {n: (len(labels) / (len(names) * k)) ** balance for n, k in zip(names, counts, strict=True)}
    sample = np.array([1.0] * len(home[0]) + [share] * len(away[0]))
    clf = LogisticRegression(alpha=1 / c, max_iter=300, class_weight=weights).fit(x, labels, sample_weight=sample)
    return vec, clf


SEP = "\x1f"


class Tokens:
    """Tokenise once and reuse: the slow part of every run."""

    def __init__(self):
        self.seen = {}

    def __call__(self, texts):
        new = [t for t in dict.fromkeys(texts) if t not in self.seen]
        with ProcessPoolExecutor(4) as pool:
            self.seen.update(zip(new, pool.map(joined, new, chunksize=500), strict=True))
        return [self.seen[t] for t in texts]


def joined(text):
    return " ".join(t.replace(" ", SEP) for t in FilterModel.tokens(text))


def trial(args):
    home, away, dev, abroad, c, balance, share = args
    vec, clf = fit(home, away, c, balance, share)
    f = [f1_score(y, clf.predict(vec.transform(x)), average="weighted") for x, y in (dev, abroad)]
    return c, balance, share, *f


def keyword_baseline(text):
    """What a simple keyword filter would do: the bar the model has to beat."""
    if lx.NOISE["prayer"].search(text):
        return "sympathy_and_support"
    if lx.NOISE["news"].search(text):
        return "other_relevant_information"
    if lx.ASK.search(text) and any(p.search(text) for p in lx.NEEDS.values()) and not lx.NOISE["appeal"].search(text):
        return REQUEST
    return "rescue_volunteering_or_donation_effort"


def scores(y, pred):
    p, r, _, _ = precision_recall_fscore_support(y, pred, labels=[REQUEST], zero_division=0)
    return {"size": len(y), "weighted_f1": round(f1_score(y, pred, average="weighted"), 3), "accuracy": round(float((np.array(y) == pred).mean()), 3), "request_precision": round(float(p[0]), 3), "request_recall": round(float(r[0]), 3)}


if __name__ == "__main__":
    tok = Tokens()
    raw = {"home": load(KERALA, "train"), "dev": load(KERALA, "dev"), "test": load(KERALA, "test"), "away": gather(OTHERS, "train"), "away_dev": gather(["cyclone_idai_2019", "pakistan_earthquake_2019"], "dev"), "held": load(HELD_OUT, "train", "dev", "test")}
    data = {k: (tok(x), y) for k, (x, y) in raw.items()}
    print({k: len(v[1]) for k, v in data.items()}, flush=True)

    grid = [(c, b, s) for c in (3, 8) for b in (0.0, 0.3) for s in (0.15, 0.5)]
    with ProcessPoolExecutor(4) as pool:
        results = sorted(pool.map(trial, [(data["home"], data["away"], data["dev"], data["away_dev"], *g) for g in grid]), key=lambda r: -(r[3] + r[4]))
    for r in results:
        print("dev  C=%-3s balance=%-4s other events count %-5s weighted F1: Kerala %.3f, Mozambique and Pakistan %.3f" % r, flush=True)
    c, balance, share, *_ = results[0]

    def plus(a, b):
        return a[0] + b[0], a[1] + b[1]

    home, away = plus(data["home"], data["dev"]), data["away"]
    with ProcessPoolExecutor(2) as pool:
        final, abroad_only = pool.submit(fit, home, away, c, balance, share), pool.submit(fit, ([], []), away, c, balance, 1.0)
        (vec, clf), (vec2, clf2) = final.result(), abroad_only.result()

    # Keep the features that carry weight, so the served model stays small.
    order = np.argsort(-np.abs(clf.coef_).max(axis=0) * vec.idf_)[:16000]
    names, top = vec.get_feature_names_out(), float(np.abs(clf.coef_).max())
    model = {
        "labels": list(clf.classes_), "bias": [round(float(b), 4) for b in clf.intercept_], "scale": top / 1000,
        "features": {names[i].replace(SEP, " "): [round(float(vec.idf_[i]), 3), [round(float(w) / top * 1000) for w in clf.coef_[:, i]]] for i in order},
    }
    (ROOT / "backend/data/filter_model.json").write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")))
    served = FilterModel(model)

    # Words that show a message is in English at all, from tweets written in the United States.
    seen = Counter(w for t in gather([e for e in OTHERS if e.startswith(("hurricane", "mary", "midwest"))], "train")[0] for w in set(re.findall(r"[a-z]{3,}", re.sub(r"[#@]\w+", " ", t.lower()))))
    (ROOT / "backend/data/english_words.txt").write_text("\n".join(sorted(w for w, n in seen.items() if n >= 8)))

    def predict(texts):
        return np.array([max((s := served.predict(t)), key=lambda k: s[k]) for t in texts])

    xe, ye = raw["test"]
    pred, labels = predict(xe), list(clf.classes_)
    base = np.array([keyword_baseline(t) for t in xe])
    p, r, f, n = precision_recall_fscore_support(ye, pred, labels=labels, zero_division=0)
    report = {
        "trained": date.today().isoformat(), "data": "HumAID floods and storms 2016 to 2019 (QCRI)", "train_size": len(home[1]) + len(away[1]), "events": 1 + len(OTHERS), "test_size": len(xe),
        "weighted_f1": round(f1_score(ye, pred, average="weighted"), 3), "macro_f1": round(f1_score(ye, pred, average="macro", labels=sorted(set(ye))), 3), "accuracy": round(float((pred == np.array(ye)).mean()), 3),
        "baseline_weighted_f1": round(f1_score(ye, base, average="weighted"), 3), "baseline_accuracy": round(float((base == np.array(ye)).mean()), 3),
        "new_place": scores(ye, clf2.predict(vec2.transform(data["test"][0]))),
        "new_country": scores(raw["held"][1], predict(raw["held"][0])),
        "classes": [{"label": a, "precision": round(float(b), 3), "recall": round(float(c_), 3), "f1": round(float(d), 3), "count": int(e)} for a, b, c_, d, e in zip(labels, p, r, f, n, strict=True) if e],
        "confusion": confusion_matrix(ye, pred, labels=[a for a, e in zip(labels, n, strict=True) if e]).tolist(),
    }
    bench = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if bench:
        rows = [clean(t) for t in json.loads(bench.read_text())]
        kept = [t for t in rows if decide(t, *detect_language(t), extract(t)).keep]
        report["other_indian_flood"] = {"event": "India floods 2014", "size": len(rows), "kept": len(kept)}
        for t in kept:
            print("  kept from 2014:", t[:150])
    (ROOT / "backend/data/evaluation.json").write_text(json.dumps(report, indent=1))
    print(json.dumps({k: v for k, v in report.items() if k not in ("classes", "confusion")}, indent=1))
    for row in report["classes"]:
        print("%-42s P %.2f R %.2f F1 %.2f n=%d" % tuple(row.values()))
    print((ROOT / "backend/data/filter_model.json").stat().st_size // 1024, "KB;", len((ROOT / "backend/data/english_words.txt").read_text().split()), "English words")

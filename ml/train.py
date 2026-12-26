"""Train the English message filter on HumAID and measure it on tweets it has never seen.

    python -m reliefradar.humaid train dev test      # from backend/, once
    python ml/train.py

Choices are made on the dev split. The test split is scored once, at the end.
Writes backend/data/filter_model.json and backend/data/evaluation.json.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score, precision_recall_fscore_support

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from reliefradar import lexicon as lx
from reliefradar.classify import REQUEST, FilterModel, decide
from reliefradar.extract import extract
from reliefradar.text import detect_language

VAR = ROOT / "backend/var"


def load(split):
    rows = json.loads((VAR / f"humaid_kerala_{split}.json").read_text())["messages"]
    return [r["text"] for r in rows], np.array([r["label"] for r in rows])


def fit(texts, labels, c, balance, min_df=2):
    vec = TfidfVectorizer(analyzer=FilterModel.tokens, sublinear_tf=True, min_df=min_df, max_features=40000)
    weights = None
    if balance:
        names, counts = np.unique(labels, return_counts=True)
        weights = {n: (len(labels) / (len(names) * k)) ** balance for n, k in zip(names, counts, strict=True)}
    clf = LogisticRegression(alpha=1 / c, max_iter=400, class_weight=weights).fit(vec.fit_transform(texts), labels)
    return vec, clf


def trial(args):
    c, balance = args
    (xt, yt), (xd, yd) = load("train"), load("dev")
    vec, clf = fit(xt, yt, c, balance)
    p = clf.predict(vec.transform(xd))
    return c, balance, f1_score(yd, p, average="weighted"), f1_score(yd, p, average="macro")


def keyword_baseline(text):
    """What a simple keyword filter would do: the bar the model has to beat."""
    if lx.NOISE["prayer"].search(text):
        return "sympathy_and_support"
    if lx.NOISE["news"].search(text):
        return "other_relevant_information"
    if lx.ASK.search(text) and any(p.search(text) for p in lx.NEEDS.values()) and not lx.NOISE["appeal"].search(text):
        return REQUEST
    return "rescue_volunteering_or_donation_effort"


def pipeline_keeps(text):
    lang, roman = detect_language(text)
    return decide(text, lang, roman, extract(text)).keep


if __name__ == "__main__":
    grid = [(c, b) for c in (2, 5, 12) for b in (0, 0.3, 0.6)]
    with ProcessPoolExecutor(4) as pool:
        results = sorted(pool.map(trial, grid), key=lambda r: -r[2])
    for r in results:
        print("dev  C=%-3s balance=%-4s weighted F1 %.3f  macro F1 %.3f" % r)
    c, balance, *_ = results[0]

    (xt, yt), (xd, yd), (xe, ye) = load("train"), load("dev"), load("test")
    vec, clf = fit(xt + xd, np.concatenate([yt, yd]), c, balance)

    # Keep the features that carry weight, so the served model stays small.
    strength = np.abs(clf.coef_).max(axis=0) * vec.idf_
    order = np.argsort(-strength)[:14000]
    names = vec.get_feature_names_out()
    top = float(np.abs(clf.coef_).max())
    raw = {
        "labels": list(clf.classes_),
        "bias": [round(float(b), 4) for b in clf.intercept_],
        "scale": top / 1000,
        "features": {names[i]: [round(float(vec.idf_[i]), 3), [round(float(w) / top * 1000) for w in clf.coef_[:, i]]] for i in order},
    }
    (ROOT / "backend/data/filter_model.json").write_text(json.dumps(raw, ensure_ascii=False, separators=(",", ":")))
    served = FilterModel(raw)
    pred = np.array([max((s := served.predict(t)), key=lambda k: s[k]) for t in xe])
    full = clf.predict(vec.transform(xe))
    base = np.array([keyword_baseline(t) for t in xe])
    labels = list(clf.classes_)
    p, r, f, n = precision_recall_fscore_support(ye, pred, labels=labels, zero_division=0)
    report = {
        "trained": date.today().isoformat(),
        "data": "HumAID, Kerala floods 2018 (QCRI)",
        "train_size": len(xt) + len(xd), "test_size": len(xe),
        "weighted_f1": round(f1_score(ye, pred, average="weighted"), 3), "macro_f1": round(f1_score(ye, pred, average="macro"), 3),
        "accuracy": round(float((pred == ye).mean()), 3),
        "baseline_weighted_f1": round(f1_score(ye, base, average="weighted"), 3), "baseline_accuracy": round(float((base == ye).mean()), 3),
        "classes": [{"label": a, "precision": round(float(b), 3), "recall": round(float(c_), 3), "f1": round(float(d), 3), "count": int(e)} for a, b, c_, d, e in zip(labels, p, r, f, n, strict=True)],
        "confusion": confusion_matrix(ye, pred, labels=labels).tolist(),
    }
    (ROOT / "backend/data/evaluation.json").write_text(json.dumps(report, indent=1))
    print(json.dumps({k: v for k, v in report.items() if k not in ("classes", "confusion")}, indent=1))
    print("full-size model on test: %.3f; served model agrees with it on %.1f%%" % (f1_score(ye, full, average="weighted"), 100 * (full == pred).mean()))
    for row in report["classes"]:
        print("%-42s P %.2f R %.2f F1 %.2f n=%d" % tuple(row.values()))
    print((ROOT / "backend/data/filter_model.json").stat().st_size // 1024, "KB")

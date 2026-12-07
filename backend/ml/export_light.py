"""Export a trained TF-IDF + Logistic Regression pipeline to a small JSON file that the API can
run with NumPy only (no scikit-learn/SciPy). This keeps the serverless bundle small enough for
Vercel. Predictions are numerically identical to the scikit-learn pipeline.

    python ml/export_light.py                       # exports ml/artifacts/model.joblib if it is logistic regression
    python ml/export_light.py --model other.joblib  # any TF-IDF + LogisticRegression pipeline
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def export_pipeline(pipe, out_path: Path) -> dict:
    from sklearn.linear_model import LogisticRegression

    tfidf, clf = pipe.named_steps["tfidf"], pipe.named_steps["clf"]
    if not isinstance(clf, LogisticRegression):
        raise ValueError("Lightweight export supports TF-IDF + LogisticRegression pipelines only")
    if tfidf.analyzer != "word" or tfidf.norm != "l2" or not tfidf.lowercase or tfidf.stop_words:
        raise ValueError("Unsupported TF-IDF settings for lightweight export")
    terms = tfidf.get_feature_names_out().tolist()
    payload = {
        "format": "jobshield-linear-v1",
        "ngram_range": list(tfidf.ngram_range),
        "sublinear_tf": bool(tfidf.sublinear_tf),
        "token_pattern": tfidf.token_pattern,
        "terms": terms,
        "idf": [round(float(v), 7) for v in tfidf.idf_],
        "coef": [round(float(v), 7) for v in clf.coef_[0]],
        "intercept": float(clf.intercept_[0]),
    }
    out_path.write_text(json.dumps(payload, separators=(",", ":")))
    return {"terms": len(terms), "bytes": out_path.stat().st_size}


def main() -> None:
    import joblib

    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=str(HERE / "artifacts" / "model.joblib"))
    ap.add_argument("--out", default=str(HERE / "artifacts" / "linear_model.json"))
    args = ap.parse_args()
    info = export_pipeline(joblib.load(args.model), Path(args.out))
    print(f"Exported {info['terms']} terms ({info['bytes'] / 1e6:.1f} MB) -> {args.out}")


if __name__ == "__main__":
    main()

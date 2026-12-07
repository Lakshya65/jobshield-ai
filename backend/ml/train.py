"""Train the JobShield text classifier.

Compares TF-IDF + Logistic Regression, Random Forest and XGBoost on a stratified hold-out
split, saves the best pipeline by F1 (fraud class) to ml/artifacts/, and writes metadata
(metrics, dataset name, demo flag) that the API exposes in the admin dashboard.

Supported dataset formats
- JobShield format: columns  title, company, text, label (1 = fraudulent)
- EMSCAD / Kaggle fake_job_postings.csv: columns title, company_profile, description,
  requirements, benefits, fraudulent  (auto-detected)

Examples
    python ml/generate_demo_dataset.py
    python ml/train.py                                   # trains on synthetic demo data
    python ml/train.py --dataset fake_job_postings.csv --dataset-name EMSCAD
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
from app.services.text_utils import clean_text  # noqa: E402


def load_dataset(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path)
    cols = set(df.columns)
    if {"text", "label"} <= cols:
        df["doc"] = (df.get("title", "").fillna("") + ". " + df["text"].fillna("")).astype(str)
        df["y"] = df["label"].astype(int)
    elif "fraudulent" in cols:
        parts = [c for c in ["title", "company_profile", "description", "requirements", "benefits"] if c in cols]
        df["doc"] = df[parts].fillna("").astype(str).agg(". ".join, axis=1)
        df["y"] = df["fraudulent"].astype(int)
    else:
        raise SystemExit("Unrecognised dataset format. Need (text,label) or EMSCAD (fraudulent) columns.")
    df["doc"] = df["doc"].map(clean_text)
    return df[["doc", "y"]]


def make_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_df=0.9, max_features=40000, sublinear_tf=True)


def candidates(pos_weight: float) -> dict[str, Pipeline]:
    models: dict[str, Pipeline] = {
        "tfidf_logreg": Pipeline([("tfidf", make_vectorizer()),
                                  ("clf", LogisticRegression(max_iter=2000, C=4.0, class_weight="balanced"))]),
        "tfidf_random_forest": Pipeline([("tfidf", make_vectorizer()),
                                         ("clf", RandomForestClassifier(n_estimators=300, class_weight="balanced_subsample",
                                                                        n_jobs=-1, random_state=42))]),
    }
    try:
        from xgboost import XGBClassifier

        models["tfidf_xgboost"] = Pipeline([("tfidf", make_vectorizer()),
                                            ("clf", XGBClassifier(n_estimators=300, max_depth=6, learning_rate=0.1,
                                                                  scale_pos_weight=pos_weight, eval_metric="logloss",
                                                                  n_jobs=4, random_state=42))])
    except ImportError:
        print("xgboost not installed; skipping")
    return models


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", default=str(HERE / "data" / "demo_jobs.csv"))
    ap.add_argument("--dataset-name", default=None)
    ap.add_argument("--out", default=str(HERE / "artifacts"))
    ap.add_argument("--only", default=None, help="Train only this candidate (e.g. tfidf_logreg)")
    args = ap.parse_args()

    path = Path(args.dataset)
    if not path.exists():
        raise SystemExit(f"Dataset not found: {path}. Run ml/generate_demo_dataset.py first.")
    is_demo = path.name == "demo_jobs.csv"
    dataset_name = args.dataset_name or ("Synthetic demo dataset" if is_demo else path.stem)

    df = load_dataset(path)
    X_train, X_test, y_train, y_test = train_test_split(df["doc"], df["y"], test_size=0.2, stratify=df["y"], random_state=42)
    pos_weight = float((y_train == 0).sum() / max((y_train == 1).sum(), 1))

    results = {}
    fitted = {}
    best_name, best_f1, best_pipe = None, -1.0, None
    for name, pipe in candidates(pos_weight).items():
        if args.only and name != args.only:
            continue
        pipe.fit(X_train, y_train)
        proba = pipe.predict_proba(X_test)[:, 1]
        pred = (proba >= 0.5).astype(int)
        m = {
            "accuracy": round(accuracy_score(y_test, pred), 4),
            "precision": round(precision_score(y_test, pred, zero_division=0), 4),
            "recall": round(recall_score(y_test, pred, zero_division=0), 4),
            "f1": round(f1_score(y_test, pred, zero_division=0), 4),
            "roc_auc": round(roc_auc_score(y_test, proba), 4),
        }
        results[name] = m
        fitted[name] = pipe
        print(f"{name:22s} {m}")
        # Prefer Logistic Regression (better calibrated, directly explainable) unless another
        # model beats it by more than 1 F1 point.
        margin = 0.01 if best_name == "tfidf_logreg" else 0.0
        if m["f1"] > best_f1 + margin:
            best_name, best_f1, best_pipe = name, m["f1"], pipe

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    version = datetime.now(timezone.utc).strftime("v%Y%m%d%H%M%S")
    joblib.dump(best_pipe, out / "model.joblib")
    meta = {
        "version": version,
        "algorithm": best_name,
        "dataset": dataset_name,
        "is_demo_dataset": is_demo,
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "fraud_rate": round(float(np.mean(df["y"])), 4),
        "metrics": results[best_name],
        "all_candidates": results,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "note": ("Trained on template-generated synthetic data. Metrics are NOT representative of real-world "
                 "performance. Retrain on EMSCAD or another labelled dataset." if is_demo else ""),
    }
    (out / "model_meta.json").write_text(json.dumps(meta, indent=2))
    # NumPy-only copy of the logistic-regression model for serverless hosts (Vercel)
    if "tfidf_logreg" in fitted:
        from export_light import export_pipeline

        info = export_pipeline(fitted["tfidf_logreg"], out / "linear_model.json")
        print(f"Exported lightweight model ({info['terms']} terms) -> {out / 'linear_model.json'}")
    print(f"\nSaved best model: {best_name} (F1={best_f1}) -> {out / 'model.joblib'}")


if __name__ == "__main__":
    main()

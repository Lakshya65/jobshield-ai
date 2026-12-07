"""Loads the trained text classifier and produces predictions with local explanations.

Two interchangeable backends:
- the scikit-learn pipeline (`model.joblib`), used when scikit-learn is installed (local dev, Docker);
- `linear_model.json`, a NumPy-only TF-IDF + Logistic Regression runtime used on Vercel, where
  scikit-learn + SciPy would exceed the serverless bundle limit. `ml/train.py` writes it
  automatically; `ml/export_light.py` can regenerate it. Both give the same predictions.

Explanations use occlusion: for each term present in the document we remove that TF-IDF
feature and measure how much the fraud probability changes. This works for Logistic Regression,
Random Forest and XGBoost pipelines alike. A BERT model can be plugged in by implementing the
same `predict()` contract.
"""
from __future__ import annotations

import json
import logging
import os
import re
import threading
from collections import Counter
from dataclasses import dataclass, field

import numpy as np

from ..config import settings
from .stopwords import ENGLISH_STOP_WORDS
from .text_utils import clean_text

log = logging.getLogger(__name__)
_KEEP = {"no", "not", "without", "pay", "fee"}


@dataclass
class MLResult:
    available: bool
    probability: float | None = None
    confidence: float | None = None
    top_terms: list[dict] = field(default_factory=list)
    model_version: str | None = None
    algorithm: str | None = None
    is_demo: bool = True
    note: str = ""


def _top_terms(terms: list[str], deltas, top: int) -> list[dict]:
    pairs = [
        (t, float(d)) for t, d in zip(terms, deltas)
        if abs(d) > 1e-4 and len(t) > 2 and not all(w in ENGLISH_STOP_WORDS and w not in _KEEP for w in t.split())
    ]
    pairs.sort(key=lambda p: -abs(p[1]))
    return [{"term": t, "impact": round(d, 4), "direction": "fraud" if d > 0 else "legitimate"} for t, d in pairs[:top]]


class LightLinearModel:
    """NumPy re-implementation of TfidfVectorizer(word n-grams, l2 norm) + LogisticRegression."""

    def __init__(self, payload: dict) -> None:
        self.terms: list[str] = payload["terms"]
        self.index = {t: i for i, t in enumerate(self.terms)}
        self.idf = np.asarray(payload["idf"], dtype=np.float64)
        self.coef = np.asarray(payload["coef"], dtype=np.float64)
        self.intercept = float(payload["intercept"])
        self.ngram_min, self.ngram_max = payload["ngram_range"]
        self.sublinear = bool(payload["sublinear_tf"])
        self.token_re = re.compile(payload["token_pattern"])

    def features(self, doc: str) -> tuple[np.ndarray, np.ndarray]:
        tokens = self.token_re.findall(doc.lower())
        counts: Counter[str] = Counter()
        for n in range(self.ngram_min, self.ngram_max + 1):
            for i in range(len(tokens) - n + 1):
                g = " ".join(tokens[i:i + n])
                if g in self.index:
                    counts[g] += 1
        if not counts:
            return np.zeros(0, dtype=np.int64), np.zeros(0)
        idx = np.fromiter((self.index[g] for g in counts), dtype=np.int64, count=len(counts))
        tf = np.fromiter(counts.values(), dtype=np.float64, count=len(counts))
        if self.sublinear:
            tf = 1.0 + np.log(tf)
        vals = tf * self.idf[idx]
        norm = np.linalg.norm(vals)
        return idx, (vals / norm if norm else vals)

    def predict(self, doc: str, top: int) -> tuple[float, list[dict]]:
        idx, vals = self.features(doc)
        contrib = vals * self.coef[idx]
        z = float(contrib.sum()) + self.intercept
        prob = 1.0 / (1.0 + np.exp(-z))
        without = 1.0 / (1.0 + np.exp(-(z - contrib)))  # occlusion of each present feature
        return float(prob), _top_terms([self.terms[i] for i in idx], prob - without, top)


class FraudTextModel:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.pipeline = None
        self.light: LightLinearModel | None = None
        self.meta: dict = {}
        self.backend: str | None = None
        self.load()

    def load(self) -> None:
        joblib_path = settings.model_dir / "model.joblib"
        light_path = settings.model_dir / "linear_model.json"
        meta_path = settings.model_dir / "model_meta.json"
        with self._lock:
            self.pipeline, self.light, self.backend = None, None, None
            self.meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
            prefer_light = os.getenv("JOBSHIELD_LIGHT_MODEL") == "1"
            if joblib_path.exists() and not prefer_light:
                try:
                    import joblib

                    self.pipeline = joblib.load(joblib_path)
                    self.backend = "scikit-learn"
                except ImportError:
                    log.info("scikit-learn not installed; using the NumPy model runtime")
            if self.pipeline is None and light_path.exists():
                self.light = LightLinearModel(json.loads(light_path.read_text()))
                self.backend = "numpy"
                if self.meta.get("algorithm") != "tfidf_logreg":
                    self.meta = {**self.meta, "algorithm": "tfidf_logreg",
                                 "served_algorithm_note": "Serving the exported logistic-regression model (NumPy runtime)."}
            if self.backend is None:
                log.warning("No trained model in %s; running rules-only analysis", settings.model_dir)
                self.meta = {}
            else:
                log.info("Loaded model %s (%s, %s backend)", self.meta.get("version"), self.meta.get("algorithm"), self.backend)

    @property
    def available(self) -> bool:
        return self.backend is not None

    def predict(self, text: str, explain_top: int = 10) -> MLResult:
        if not self.available:
            return MLResult(available=False, note="No trained model found. Run `python ml/train.py`.")
        doc = clean_text(text)
        if len(doc) < 20:
            return MLResult(available=False, note="Not enough text for a reliable ML prediction.")
        if self.light is not None:
            prob, top_terms = self.light.predict(doc, explain_top)
        else:
            tfidf = self.pipeline.named_steps["tfidf"]
            clf = self.pipeline.named_steps["clf"]
            x = tfidf.transform([doc])
            prob = float(clf.predict_proba(x)[0, 1])
            top_terms = self._explain(x, clf, tfidf, prob, explain_top)
        return MLResult(
            available=True,
            probability=round(prob, 4),
            confidence=round(max(prob, 1 - prob), 4),
            top_terms=top_terms,
            model_version=self.meta.get("version"),
            algorithm=self.meta.get("algorithm"),
            is_demo=bool(self.meta.get("is_demo_dataset", True)),
            note=self.meta.get("note", ""),
        )

    @staticmethod
    def _explain(x, clf, tfidf, base_prob: float, top: int) -> list[dict]:
        from scipy.sparse import vstack

        idx = x.nonzero()[1]
        if len(idx) == 0:
            return []
        values = np.asarray(x[0, idx].todense()).ravel()
        if hasattr(clf, "coef_"):
            prior = np.abs(clf.coef_[0][idx]) * values
        elif hasattr(clf, "feature_importances_"):
            prior = clf.feature_importances_[idx] * values
        else:
            prior = values
        cand = idx[np.argsort(-prior)[:60]]
        rows = []
        for j in cand:
            r = x.copy().tolil()
            r[0, j] = 0
            rows.append(r.tocsr())
        probs = clf.predict_proba(vstack(rows))[:, 1]
        vocab = tfidf.get_feature_names_out()
        return _top_terms([str(vocab[j]) for j in cand], base_prob - probs, top)


_model: FraudTextModel | None = None


def get_model() -> FraudTextModel:
    global _model
    if _model is None:
        _model = FraudTextModel()
    return _model

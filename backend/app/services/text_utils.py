from __future__ import annotations

import hashlib
import re

_WS = re.compile(r"\s+")
_URL = re.compile(r"https?://\S+")


def clean_text(text: str) -> str:
    text = (text or "").replace(" ", " ")
    text = _URL.sub(" urltoken ", text)
    return _WS.sub(" ", text).strip().lower()


def normalize_company(name: str | None) -> str:
    if not name:
        return ""
    n = name.lower()
    n = re.sub(r"\b(pvt|private|ltd|limited|llp|inc|corp|corporation|co|company|technologies|solutions)\b\.?", " ", n)
    n = re.sub(r"[^a-z0-9 ]", " ", n)
    return _WS.sub(" ", n).strip()


def content_hash(*parts: str | None) -> str:
    joined = "|".join(_WS.sub(" ", (p or "")).strip().lower() for p in parts)
    return hashlib.sha256(joined.encode()).hexdigest()

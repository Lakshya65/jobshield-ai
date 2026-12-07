"""Combines ML, rules, verification and document signals into one explainable risk report."""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from .ml_model import get_model
from .rules import Indicator, completeness_indicators, salary_analysis, text_indicators
from .verification import domain_of, extract_contacts, recruiter_indicators, verify_company

DEFAULT_THRESHOLDS = {"moderate": 30, "high": 60, "very_high": 80}
WEAK_ONLY_CAP = 45  # never push to High risk on missing-info / new-domain signals alone

LEVEL_LABELS = {
    "low": ("Low Risk", "Likely legitimate"),
    "moderate": ("Moderate Risk", "Suspicious – verify before proceeding"),
    "high": ("High Risk", "Potentially fraudulent"),
    "very_high": ("Very High Risk", "Potentially fraudulent – strong scam indicators"),
}


@dataclass
class ScanInput:
    text: str
    title: str | None = None
    company_name: str | None = None
    company_website: str | None = None
    recruiter_name: str | None = None
    recruiter_email: str | None = None
    recruiter_phone: str | None = None
    salary: str | None = None
    location: str | None = None
    listing_url: str | None = None
    source_type: str = "text"
    extra_indicators: list[Indicator] = field(default_factory=list)
    document: dict | None = None
    community: dict | None = None  # {"verified_reports": n}
    network_checks: bool = True


def level_for(score: int, thresholds: dict | None = None) -> str:
    t = thresholds or DEFAULT_THRESHOLDS
    if score >= t["very_high"]:
        return "very_high"
    if score >= t["high"]:
        return "high"
    if score >= t["moderate"]:
        return "moderate"
    return "low"


def _saturate(points: float, k: float = 45.0) -> float:
    """Map unbounded indicator points to 0-100 with diminishing returns."""
    return 100.0 * (1.0 - math.exp(-points / k))


def analyze(inp: ScanInput, thresholds: dict | None = None) -> dict:
    full_text = "\n".join(x for x in [inp.title, inp.text] if x)
    contacts = extract_contacts(full_text)

    # ---- content rules
    content_ind = text_indicators(full_text)
    salary_info, salary_ind = salary_analysis(inp.text, inp.salary, inp.title)
    missing, completeness_ind = completeness_indicators(
        inp.text,
        has_company=bool(inp.company_name),
        has_location=bool(inp.location),
        has_salary=bool(inp.salary) or bool(salary_info["claims"]),
        has_contact=bool(inp.recruiter_email or inp.company_website or contacts["emails"] or contacts["urls"]),
    )
    content_ind += salary_ind + list(inp.extra_indicators)

    # ---- company + recruiter
    website = inp.company_website
    if not website:
        corp_emails = [e for e in ([inp.recruiter_email] if inp.recruiter_email else []) + contacts["emails"]]
        # Use the posting's own URL only if it is not a job board
        if inp.listing_url and not any(b in (domain_of(inp.listing_url) or "") for b in ("linkedin", "indeed", "internshala", "naukri", "superset")):
            website = inp.listing_url
        elif corp_emails:
            from .verification import FREE_EMAIL_DOMAINS
            d = domain_of(corp_emails[0])
            if d and d not in FREE_EMAIL_DOMAINS:
                website = d
    company = verify_company(inp.company_name, website, network=inp.network_checks)
    rec_evidence, rec_ind = recruiter_indicators(inp.recruiter_email, inp.company_name, company.get("domain"), contacts)
    if inp.recruiter_phone and not inp.recruiter_email and not contacts["emails"]:
        rec_evidence.append({"check": "Contact method", "status": "warn", "detail": "Phone-only recruiter contact", "source": "input"})

    community_ind: list[Indicator] = []
    if inp.community and inp.community.get("verified_reports"):
        n = inp.community["verified_reports"]
        community_ind.append(Indicator("community_verified_reports", "community", f"{n} admin-verified community report(s)", "high",
                                       min(15 + 5 * n, 30), "Other users reported this company/recruiter and an administrator verified the evidence.",
                                       [f"{n} verified"], True))

    verification_ind = company["indicators"] + rec_ind + community_ind

    # ---- ML
    model = get_model()
    ml = model.predict(full_text)

    # ---- combine
    rules_score = _saturate(sum(i.points for i in content_ind + completeness_ind))
    verif_score = _saturate(sum(i.points for i in verification_ind), k=35)
    components = []
    if ml.available:
        ml_score = (ml.probability or 0) * 100
        weights = {"ml": 0.45, "rules": 0.35, "verification": 0.20}
        combined = weights["ml"] * ml_score + weights["rules"] * rules_score + weights["verification"] * verif_score
        components.append({"name": "ML text classifier", "key": "ml", "score": round(ml_score), "weight": weights["ml"]})
        mode = "demo_model" if ml.is_demo else "full"
    else:
        weights = {"rules": 0.70, "verification": 0.30}
        combined = weights["rules"] * rules_score + weights["verification"] * verif_score
        mode = "rules_only"
    components.append({"name": "Rule-based indicators", "key": "rules", "score": round(rules_score), "weight": weights["rules"]})
    components.append({"name": "Company & recruiter verification", "key": "verification", "score": round(verif_score), "weight": weights["verification"]})

    all_ind = content_ind + completeness_ind + verification_ind
    strong = [i for i in all_ind if i.strong]
    # Strong evidence floors: a direct payment demand is serious regardless of other signals
    if strong:
        floor = 60 + min(10 * (len(strong) - 1), 25)
        combined = max(combined, floor)
    ml_strong = ml.available and (ml.probability or 0) >= 0.8
    weak_only = not strong and not ml_strong and not any(i.severity in ("medium", "high") for i in content_ind + verification_ind)
    if weak_only:
        combined = min(combined, WEAK_ONLY_CAP)

    score = int(round(max(0, min(100, combined))))
    level = level_for(score, thresholds)
    level_label, classification = LEVEL_LABELS[level]

    kw = {m.lower(): m for i in content_ind if i.category in ("text", "payment") for m in i.matches}
    keywords = sorted((v for k, v in kw.items() if not any(k != o and k in o for o in kw)), key=str.lower)[:20]
    payment = next((i for i in all_ind if i.id in ("payment_request", "offer_fee_clause")), None)

    report = {
        "risk_score": score,
        "risk_level": level,
        "risk_label": level_label,
        "classification": classification,
        "thresholds": thresholds or DEFAULT_THRESHOLDS,
        "disclaimer": "This is a model-generated risk assessment based on the information provided, not a guarantee. "
                      "Always verify directly with the company through official channels.",
        "analysis_mode": mode,
        "analysis_mode_note": {
            "full": "ML model + rules + verification.",
            "demo_model": "ML model trained on a synthetic demo dataset. Its contribution is illustrative only; retrain on a real labelled dataset for production use.",
            "rules_only": "No ML model available. This is a preliminary rule-based analysis.",
        }[mode],
        "components": components,
        "ml": {
            "available": ml.available, "fraud_probability": ml.probability, "confidence": ml.confidence,
            "model_version": ml.model_version, "algorithm": ml.algorithm, "is_demo": ml.is_demo,
            "top_terms": ml.top_terms, "note": ml.note,
        },
        "indicators": [i.to_dict() for i in sorted(all_ind, key=lambda i: -i.points)],
        "suspicious_keywords": keywords,
        "payment_request": {"detected": bool(payment), "matches": payment.matches if payment else []},
        "salary_analysis": salary_info,
        "company_verification": {k: v for k, v in company.items() if k != "indicators"},
        "recruiter_verification": {"evidence": rec_evidence, "contacts": contacts},
        "missing_information": missing,
        "document": inp.document,
        "explanation": build_explanation(score, level_label, strong, all_ind, ml, missing, weak_only),
        "recommendations": build_recommendations(all_ind, level, missing),
    }
    return report


def build_explanation(score: int, level_label: str, strong: list[Indicator], inds: list[Indicator], ml, missing: list[str],
                      weak_only: bool) -> str:
    parts = [f"This listing received a risk score of {score}/100 ({level_label})."]
    if strong:
        parts.append("The score is driven mainly by strong warning signs: " + "; ".join(i.label.lower() for i in strong[:3]) + ".")
    others = [i for i in sorted(inds, key=lambda i: -i.points) if not i.strong][:3]
    if others:
        parts.append("Additional signals: " + "; ".join(i.label.lower() for i in others) + ".")
    if ml.available:
        fraud_terms = [t["term"] for t in ml.top_terms if t["direction"] == "fraud"][:4]
        legit_terms = [t["term"] for t in ml.top_terms if t["direction"] == "legitimate"][:3]
        s = f"The text classifier estimated a {round((ml.probability or 0) * 100)}% probability of fraud"
        if fraud_terms:
            s += ", influenced by phrases like " + ", ".join(f'"{t}"' for t in fraud_terms)
        if legit_terms:
            s += "; phrases such as " + ", ".join(f'"{t}"' for t in legit_terms) + " pulled it towards legitimate"
        parts.append(s + ".")
    if not inds:
        parts.append("No common scam indicators were found in the provided information.")
    if weak_only and inds:
        parts.append("Only weak signals (such as missing details or domain characteristics) were found, which are not evidence of fraud on their own.")
    if missing:
        parts.append(f"Missing details: {', '.join(missing[:4]).lower()}.")
    return " ".join(parts)


def build_recommendations(inds: list[Indicator], level: str, missing: list[str]) -> list[str]:
    ids = {i.id for i in inds}
    recs: list[str] = []
    if ids & {"payment_request", "offer_fee_clause"}:
        recs.append("Do not pay any registration, training, deposit or joining fee. Legitimate employers never charge candidates.")
    if ids & {"sensitive_info", "offer_financial_info"}:
        recs.append("Do not share OTPs, bank/card details or ID documents with this recruiter.")
    if ids & {"brand_free_email", "brand_domain_mismatch"}:
        recs.append("Verify the opening on the company's official careers page and contact HR through the official website.")
    if ids & {"free_email", "email_domain_mismatch", "off_platform"}:
        recs.append("Ask the recruiter to contact you from an official company email address.")
    if ids & {"task_scam"}:
        recs.append("Task-for-money schemes typically escalate to asking for deposits. Stop engaging.")
    if ids & {"no_interview", "guaranteed_selection"}:
        recs.append("Be wary of offers without any interview or assessment; ask for the detailed selection process.")
    if missing:
        recs.append("Ask for the missing details (" + ", ".join(missing[:3]).lower() + ") in writing before proceeding.")
    if level in ("high", "very_high"):
        recs.append("If you have already paid or shared data, report it at cybercrime.gov.in or call 1930 (India).")
        recs.append("Consider reporting this listing to the JobShield community after collecting evidence.")
    if not recs:
        recs.append("No major red flags found. Still apply through official channels and never pay to get a job.")
    return recs

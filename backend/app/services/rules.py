"""Rule-based fraud indicators: transparent, explainable signals that complement the ML model."""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field


@dataclass
class Indicator:
    id: str
    category: str  # text | salary | payment | recruiter | company | document | completeness | community
    label: str
    severity: str  # info | low | medium | high
    points: float
    explanation: str
    matches: list[str] = field(default_factory=list)
    strong: bool = False  # strong evidence on its own (e.g. payment request)

    def to_dict(self) -> dict:
        return asdict(self)


# (id, label, severity, points, strong, explanation, patterns)
TEXT_RULES: list[tuple] = [
    ("payment_request", "Payment or fee requested from candidate", "high", 35, True,
     "Legitimate employers do not charge candidates for applications, training, equipment or joining.",
     [r"registration (fee|charge|amount)", r"security (deposit|amount)", r"joining (fee|charge|kit charge)",
      r"training (fee|charge)s?", r"processing (fee|charge)s?", r"verification (fee|charge)s?",
      r"(pay|deposit|transfer|send)\s+(rs\.?|inr|₹|\$)\s?\d", r"refundable (fee|deposit|amount)",
      r"(google ?pay|phonepe|paytm|upi id|gpay)\b", r"(document|background) verification charges?",
      r"pay (the )?(fee|amount|charges)"]),
    ("sensitive_info", "Requests sensitive personal or financial information", "high", 25, True,
     "Bank details, OTPs, card numbers or ID documents should only be shared after a verified offer through official HR systems—and OTPs never.",
     [r"\botp\b", r"bank (account )?details", r"\bcvv\b", r"debit card|credit card number", r"net ?banking",
      r"aadhaa?r (card )?(number|copy|details)?", r"\bpan card\b", r"passport (copy|number)"]),
    ("guaranteed_selection", "Guaranteed selection or placement claim", "medium", 18, False,
     "Genuine recruiters cannot guarantee selection before an assessment.",
     [r"100\s?% (job|placement|selection)", r"(job|selection|placement) guarantee", r"guaranteed (job|selection|placement|income)",
      r"selection (is )?guaranteed", r"assured (job|placement)"]),
    ("no_interview", "No interview / direct joining", "medium", 15, False,
     "Skipping interviews entirely is unusual for real roles and common in offer-letter scams.",
     [r"without (any )?interview", r"no interview", r"direct (joining|selection)", r"spot offer",
      r"selected without", r"you have been (shortlisted|selected)"]),
    ("task_scam", "Task-based or easy-money work", "high", 22, True,
     "'Like videos / rate products / copy-paste for money' schemes are a well-documented scam pattern.",
     [r"like (youtube )?videos", r"rate (products|hotels|apps)", r"copy[ -]?paste (work|job)", r"typing (work|job)",
      r"earn (unlimited|daily|per day)", r"simple tasks", r"(daily|instant) (payment|payout)", r"unlimited income",
      r"work only \d+ hours?"]),
    ("urgency", "High-pressure / urgent language", "low", 7, False,
     "Artificial urgency pushes candidates to act before verifying the offer.",
     [r"urgent(ly)? hiring", r"\burgent\b", r"limited (seats|vacancies|slots)", r"hurry", r"apply (immediately|now)",
      r"within 24 hours", r"last chance", r"act now", r"immediate joining"]),
    ("off_platform", "Communication moved to WhatsApp / Telegram", "low", 8, False,
     "Recruiters that only communicate over personal messaging apps are harder to verify.",
     [r"whats ?app", r"telegram", r"\bt\.me/", r"wa\.me/"]),
    ("vague_requirements", "No real requirements ('anyone can apply')", "low", 6, False,
     "Real roles usually list specific skills; 'no skills needed' combined with high pay is a warning sign.",
     [r"no (skills|qualification|experience) (required|needed)", r"any graduate", r"anyone can apply",
      r"freshers? (and|&) experienced (both )?can apply", r"no target"]),
    ("brand_impersonation_text", "Claims to recruit 'for top MNCs'", "low", 6, False,
     "Third parties claiming to hire 'for top MNCs' often have no relationship with those companies.",
     [r"(top|leading|reputed) mnc", r"hiring for (amazon|google|microsoft|tcs|infosys|wipro|accenture)"]),
]

_COMPILED = [(r[0], r[1], r[2], r[3], r[4], r[5], [re.compile(p, re.I) for p in r[6]]) for r in TEXT_RULES]


def text_indicators(text: str) -> list[Indicator]:
    found: list[Indicator] = []
    for rid, label, sev, pts, strong, expl, pats in _COMPILED:
        matches: list[str] = []
        for p in pats:
            for m in p.finditer(text):
                s = m.group(0).strip()
                if s.lower() not in (x.lower() for x in matches):
                    matches.append(s)
        # drop matches contained in a longer match ("urgent" vs "urgent hiring")
        low = [m.lower() for m in matches]
        matches = [m for m, l in zip(matches, low) if not any(l != o and l in o for o in low)]
        if matches:
            found.append(Indicator(rid, "payment" if rid == "payment_request" else "text", label, sev, pts, expl,
                                   matches[:6], strong))
    return found


# ------------------------------------------------------------------ salary analysis
_AMOUNT = re.compile(
    r"(?P<cur>rs\.?|inr|₹|\$|usd)?\s?(?P<num>\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)\s?(?P<mult>k|lakh|lakhs|lac|lpa|l|crore|cr)?\s*"
    r"(?:(?:/|per|a|an|every)\s*(?P<per>day|daily|week|weekly|month|monthly|annum|year|yr|hour|hr))?",
    re.I,
)


def _to_monthly_inr(num: float, cur: str | None, mult: str | None, per: str | None) -> float | None:
    mult = (mult or "").lower()
    if mult in ("k",):
        num *= 1_000
    elif mult in ("lakh", "lakhs", "lac", "l", "lpa"):
        num *= 100_000
    elif mult in ("crore", "cr"):
        num *= 10_000_000
    if cur and cur.lower() in ("$", "usd"):
        num *= 85  # rough conversion for comparison only
    per = (per or ("annum" if mult == "lpa" else "")).lower()
    if per in ("day", "daily"):
        return num * 26
    if per in ("week", "weekly"):
        return num * 4.3
    if per in ("hour", "hr"):
        return num * 8 * 22
    if per in ("annum", "year", "yr"):
        return num / 12
    if per in ("month", "monthly"):
        return num
    return None


def salary_analysis(text: str, salary_field: str | None, title: str | None) -> tuple[dict, list[Indicator]]:
    blob = " ".join(x for x in [salary_field or "", text] if x)
    is_entry = bool(re.search(r"intern|fresher|trainee|entry|no experience|part[ -]?time|work from home|data entry",
                              f"{title or ''} {blob}", re.I))
    claims = []
    for m in _AMOUNT.finditer(blob):
        cur, mult, per = m.group("cur"), m.group("mult"), m.group("per")
        if not (cur or mult or per):
            continue
        try:
            num = float(m.group("num").replace(",", ""))
        except ValueError:
            continue
        monthly = _to_monthly_inr(num, cur, mult, per)
        if monthly is None or monthly < 500:
            continue
        claims.append({"text": m.group(0).strip(), "monthly_inr_estimate": round(monthly)})
    result = {"claims": claims[:5], "entry_level_context": is_entry, "assessment": "No salary/stipend information found."}
    indicators: list[Indicator] = []
    if not claims:
        return result, indicators
    top = max(c["monthly_inr_estimate"] for c in claims)
    per_day_or_week = any(re.search(r"day|daily|week", c["text"], re.I) for c in claims)
    limit = 100_000 if is_entry else 600_000
    if top > limit or (is_entry and per_day_or_week and top > 60_000):
        result["assessment"] = (f"Claimed pay (~₹{top:,.0f}/month) is unusually high for "
                                f"{'an entry-level / part-time' if is_entry else 'this'} role.")
        indicators.append(Indicator("unrealistic_salary", "salary", "Unrealistic pay for the role", "medium", 16,
                                    "Pay far above market for low-skill or entry-level work is a common lure.",
                                    [c["text"] for c in claims[:3]]))
    else:
        result["assessment"] = f"Stated pay (~₹{top:,.0f}/month) is within a plausible range."
    return result, indicators


# ------------------------------------------------------------------ completeness
def completeness_indicators(text: str, *, has_company: bool, has_location: bool, has_salary: bool,
                            has_contact: bool) -> tuple[list[str], list[Indicator]]:
    missing = []
    t = text.lower()
    if not re.search(r"responsibilit|you will|role involves|duties|day to day|what you'll do", t):
        missing.append("Role responsibilities")
    if not re.search(r"requirement|qualification|must have|skills|experience with|we expect|degree", t):
        missing.append("Job requirements / qualifications")
    if not re.search(r"interview|assessment|selection process|apply (at|through|via)|careers page|application", t):
        missing.append("Application / interview process")
    if not has_location and not re.search(
            r"remote|location|based in|office|hybrid|on-?site|work from home|wfh|bengaluru|bangalore|pune|hyderabad|chennai|"
            r"mumbai|delhi|gurugram|gurgaon|noida|kolkata|ahmedabad|jaipur|kochi|chandigarh|indore|coimbatore", t):
        missing.append("Work location")
    if not has_salary:
        missing.append("Salary / stipend details")
    if not has_company:
        missing.append("Company name")
    if not has_contact:
        missing.append("Verifiable official contact")
    indicators = []
    if len(missing) >= 3:
        indicators.append(Indicator("incomplete_listing", "completeness", "Listing is missing key details", "low",
                                    min(3 * len(missing), 12),
                                    "Missing information is not evidence of fraud by itself, but it makes the posting harder to verify.",
                                    missing))
    return missing, indicators

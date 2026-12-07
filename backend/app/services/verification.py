"""Company, domain and recruiter verification signals.

Every check returns evidence with its source and status. Network-dependent checks
(HTTPS, WHOIS) report "unavailable" rather than guessing when they cannot run.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx

from ..config import settings
from .rules import Indicator
from .text_utils import normalize_company

FREE_EMAIL_DOMAINS = {
    "gmail.com", "yahoo.com", "yahoo.co.in", "outlook.com", "hotmail.com", "live.com", "rediffmail.com",
    "aol.com", "protonmail.com", "proton.me", "icloud.com", "ymail.com", "mail.com", "gmx.com", "zoho.com",
}
SUSPICIOUS_TLDS = {"xyz", "top", "club", "online", "site", "icu", "buzz", "work", "click", "link", "live", "shop", "tk", "ml", "ga", "cf", "gq"}
FREE_HOSTING = ("blogspot.", "wixsite.", "weebly.", "sites.google.", "wordpress.com", "000webhost", "netlify.app",
                "vercel.app", "github.io", "godaddysites.", "business.site", "carrd.co", "linktr.ee", "forms.gle", "docs.google.")
# Well-known employers frequently impersonated in Indian job scams -> official domains
KNOWN_BRANDS = {
    "amazon": ["amazon.com", "amazon.in", "amazon.jobs"], "google": ["google.com"], "microsoft": ["microsoft.com"],
    "tcs": ["tcs.com"], "tata consultancy": ["tcs.com"], "infosys": ["infosys.com"], "wipro": ["wipro.com"],
    "accenture": ["accenture.com"], "flipkart": ["flipkart.com"], "deloitte": ["deloitte.com"],
    "hcl": ["hcltech.com", "hcl.com"], "cognizant": ["cognizant.com"], "capgemini": ["capgemini.com"],
    "ibm": ["ibm.com"], "reliance": ["ril.com", "jio.com"], "meta": ["meta.com", "fb.com"],
}
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}")
URL_RE = re.compile(r"https?://[^\s)>\]]+|www\.[^\s)>\]]+", re.I)


def extract_contacts(text: str) -> dict:
    return {
        "emails": sorted(set(EMAIL_RE.findall(text)))[:10],
        "phones": sorted(set(p.strip() for p in PHONE_RE.findall(text)))[:10],
        "urls": sorted(set(URL_RE.findall(text)))[:10],
    }


def domain_of(url_or_email: str | None) -> str | None:
    if not url_or_email:
        return None
    s = url_or_email.strip().lower()
    if "@" in s and "://" not in s:
        return s.split("@", 1)[1].strip(".>")
    if not s.startswith("http"):
        s = "http://" + s
    host = urlparse(s).hostname
    if not host:
        return None
    return host[4:] if host.startswith("www.") else host


def _registrable(domain: str) -> str:
    parts = domain.split(".")
    if len(parts) >= 3 and parts[-2] in ("co", "com", "org", "net", "ac", "gov") and len(parts[-1]) == 2:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def brand_for(company: str | None) -> str | None:
    n = normalize_company(company)
    for brand in KNOWN_BRANDS:
        if re.search(rf"\b{re.escape(brand)}\b", n):
            return brand
    return None


def name_domain_consistency(company: str | None, domain: str | None) -> tuple[bool | None, str]:
    if not company or not domain:
        return None, "Not enough information to compare company name and domain."
    tokens = [t for t in normalize_company(company).split() if len(t) >= 3]
    label = _registrable(domain).split(".")[0].replace("-", "")
    if not tokens:
        return None, "Company name too short to compare."
    joined = "".join(tokens)
    ok = any(t in label for t in tokens) or label in joined or joined[:6] in label
    return ok, ("Domain matches the company name." if ok else f"Domain '{domain}' does not resemble '{company}'.")


def domain_pattern_flags(domain: str) -> list[str]:
    flags = []
    tld = domain.rsplit(".", 1)[-1]
    if tld in SUSPICIOUS_TLDS:
        flags.append(f"Uses a low-cost TLD (.{tld}) often seen in throwaway sites")
    if domain.count("-") >= 2:
        flags.append("Multiple hyphens in domain")
    if re.search(r"\d{3,}", domain.split(".")[0]):
        flags.append("Long digit sequence in domain")
    if re.search(r"(career|job|hiring|recruit|hr|placement|offer)s?[-.]", domain) or re.search(
            r"[-.](career|job|hiring|recruit|hr|placement|offer)s?\.", domain):
        flags.append("Recruitment keyword embedded in domain")
    if any(h in domain for h in FREE_HOSTING):
        flags.append("Hosted on a free website builder / form service")
    return flags


def check_https(domain: str) -> dict:
    if not settings.enable_network_checks:
        return {"status": "unavailable", "detail": "Network checks disabled"}
    try:
        r = httpx.get(f"https://{domain}", timeout=settings.http_timeout, follow_redirects=True,
                      headers={"User-Agent": "JobShieldAI/1.0 (+verification)"})
        return {"status": "ok", "https": True, "http_status": r.status_code, "final_url": str(r.url)}
    except httpx.ConnectError as e:
        return {"status": "failed", "https": False, "detail": f"Could not connect over HTTPS: {type(e).__name__}"}
    except httpx.HTTPError as e:
        return {"status": "failed", "https": False, "detail": f"{type(e).__name__}"}


def check_domain_age(domain: str) -> dict:
    if not settings.enable_network_checks:
        return {"status": "unavailable", "detail": "Network checks disabled"}
    try:
        import whois  # python-whois
        from concurrent.futures import ThreadPoolExecutor
        from concurrent.futures import TimeoutError as FutTimeout

        # WHOIS servers can hang; never let one block a scan (important on serverless time limits).
        pool = ThreadPoolExecutor(max_workers=1)
        fut = pool.submit(whois.whois, _registrable(domain))
        try:
            w = fut.result(timeout=settings.http_timeout)
        except FutTimeout:
            pool.shutdown(wait=False, cancel_futures=True)
            return {"status": "unavailable", "detail": "WHOIS lookup timed out"}
        pool.shutdown(wait=False)
        created = w.creation_date[0] if isinstance(w.creation_date, list) else w.creation_date
        if not created:
            return {"status": "unavailable", "detail": "WHOIS record has no creation date"}
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        age = (datetime.now(timezone.utc) - created).days
        return {"status": "ok", "created": created.date().isoformat(), "age_days": age, "registrar": w.registrar}
    except Exception as e:  # whois raises many error types / may be blocked
        return {"status": "unavailable", "detail": f"WHOIS lookup failed ({type(e).__name__})"}


def verify_company(name: str | None, website: str | None, *, network: bool = True) -> dict:
    """Returns {evidence: [...], indicators: [Indicator], domain, https_ok, domain_age_days, trust_score}."""
    evidence: list[dict] = []
    indicators: list[Indicator] = []
    domain = domain_of(website)
    out: dict = {"name": name, "website": website, "domain": domain, "https_ok": None, "domain_age_days": None}

    if not domain:
        evidence.append({"check": "Website", "status": "missing", "detail": "No company website provided.", "source": "input"})
        out.update(evidence=evidence, indicators=indicators, trust_score=None)
        return out

    brand = brand_for(name)
    if brand:
        official = KNOWN_BRANDS[brand]
        reg = _registrable(domain)
        if reg not in official:
            indicators.append(Indicator("brand_domain_mismatch", "company", "Well-known brand on a non-official domain", "high", 22,
                                        f"'{name}' is a known employer whose official domains are {', '.join(official)}. "
                                        f"'{domain}' is not one of them.", [domain], True))
            evidence.append({"check": "Official domain", "status": "fail", "detail": f"Expected {', '.join(official)}", "source": "JobShield brand list"})
        else:
            evidence.append({"check": "Official domain", "status": "pass", "detail": f"{domain} is an official domain", "source": "JobShield brand list"})

    consistent, detail = name_domain_consistency(name, domain)
    evidence.append({"check": "Name / domain consistency", "status": {True: "pass", False: "warn", None: "unknown"}[consistent],
                     "detail": detail, "source": "heuristic"})
    if consistent is False and not brand:
        indicators.append(Indicator("name_domain_mismatch", "company", "Website does not match company name", "low", 6,
                                    "Mismatches can be innocent (parent companies, rebrands) but are worth verifying.", [domain]))

    flags = domain_pattern_flags(domain)
    for f in flags:
        evidence.append({"check": "Domain pattern", "status": "warn", "detail": f, "source": "heuristic"})
    if flags:
        indicators.append(Indicator("suspicious_domain_pattern", "company", "Suspicious domain pattern", "medium",
                                    min(6 * len(flags), 15), "Domain characteristics commonly seen in short-lived scam sites.", flags))

    if network:
        https = check_https(domain)
        out["https_ok"] = https.get("https") if https["status"] != "unavailable" else None
        evidence.append({"check": "HTTPS", "status": {"ok": "pass", "failed": "warn"}.get(https["status"], "unknown"),
                         "detail": https.get("detail") or f"HTTPS reachable (status {https.get('http_status')})", "source": "live request"})
        if https["status"] == "failed":
            indicators.append(Indicator("no_https", "company", "Website not reachable over HTTPS", "low", 5,
                                        "Most established employers serve their site over HTTPS.", [domain]))
        age = check_domain_age(domain)
        if age["status"] == "ok":
            out["domain_age_days"] = age["age_days"]
            new = age["age_days"] < 180
            evidence.append({"check": "Domain age", "status": "warn" if new else "pass",
                             "detail": f"Registered {age['created']} ({age['age_days']} days ago)", "source": "WHOIS"})
            if new:
                indicators.append(Indicator("new_domain", "company", "Recently registered domain", "low", 6,
                                            "A new domain is NOT proof of fraud (startups are new too), but scam sites are often weeks old.",
                                            [f"{age['age_days']} days"]))
        else:
            evidence.append({"check": "Domain age", "status": "unknown", "detail": age["detail"], "source": "WHOIS"})
    else:
        evidence.append({"check": "HTTPS / WHOIS", "status": "unknown", "detail": "Live checks skipped for this scan", "source": "config"})

    penalty = sum(i.points for i in indicators)
    out.update(evidence=evidence, indicators=indicators, trust_score=max(0, 100 - int(penalty * 1.5)))
    return out


def recruiter_indicators(email: str | None, company: str | None, company_domain: str | None, text_contacts: dict) -> tuple[list[dict], list[Indicator]]:
    evidence: list[dict] = []
    indicators: list[Indicator] = []
    emails = [e for e in ([email] if email else []) + text_contacts.get("emails", []) if e]
    brand = brand_for(company)
    for e in dict.fromkeys(e.lower() for e in emails):
        d = domain_of(e)
        if not d:
            continue
        if d in FREE_EMAIL_DOMAINS:
            if brand:
                indicators.append(Indicator("brand_free_email", "recruiter", f"'{company}' recruiter using free email", "high", 22,
                                            f"Large employers like {brand.title()} recruit from corporate domains, not {d}.", [e], True))
                evidence.append({"check": "Recruiter email", "status": "fail", "detail": f"{e} uses free provider while claiming {company}", "source": "heuristic"})
            else:
                indicators.append(Indicator("free_email", "recruiter", "Recruiter uses a free email address", "medium", 9,
                                            "Small firms sometimes do this, but official corporate email is easier to verify.", [e]))
                evidence.append({"check": "Recruiter email", "status": "warn", "detail": f"{e} is a free email provider", "source": "heuristic"})
        else:
            if company_domain and _registrable(d) != _registrable(company_domain):
                indicators.append(Indicator("email_domain_mismatch", "recruiter", "Email domain differs from company website", "low", 7,
                                            "The recruiter's email domain doesn't match the company's website domain.", [e]))
                evidence.append({"check": "Recruiter email", "status": "warn", "detail": f"{d} ≠ {company_domain}", "source": "heuristic"})
            else:
                flags = domain_pattern_flags(d)
                evidence.append({"check": "Recruiter email", "status": "warn" if flags else "pass",
                                 "detail": f"Corporate domain {d}" + (f" ({'; '.join(flags)})" if flags else ""), "source": "heuristic"})
                if flags:
                    indicators.append(Indicator("recruiter_domain_pattern", "recruiter", "Recruiter email domain looks suspicious", "medium", 10,
                                                "Recruitment keywords or cheap TLDs in an email domain are common in impersonation.", flags))
    if not emails:
        evidence.append({"check": "Recruiter email", "status": "unknown", "detail": "No recruiter email provided", "source": "input"})
        if text_contacts.get("phones"):
            evidence.append({"check": "Contact method", "status": "warn", "detail": "Only phone/WhatsApp contact found", "source": "input"})
    return evidence, indicators

"""Text extraction from PDFs, images (OCR) and authorised web pages."""
from __future__ import annotations

import json
import re
import shutil
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup

from ..config import settings
from .rules import Indicator

USER_AGENT = "JobShieldAI/1.0 (+https://github.com/jobshield-ai; job fraud verification)"
# Platforms whose terms prohibit automated access. We never fetch these; users paste text or import CSV instead.
BLOCKED_HOSTS = ("linkedin.com", "indeed.com", "indeed.co.in", "naukri.com", "glassdoor.com", "internshala.com", "joinsuperset.com")


class ExtractionError(Exception):
    pass


# ------------------------------------------------------------------ PDF
def extract_pdf(data: bytes) -> dict:
    try:
        import pymupdf as fitz
    except ImportError:  # older PyMuPDF
        import fitz

    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception as e:
        raise ExtractionError(f"Could not open PDF: {e}") from e
    text = "\n".join(page.get_text() for page in doc)
    links = []
    for page in doc:
        for link in page.get_links():
            if link.get("uri"):
                links.append(link["uri"])
    meta = {k: v for k, v in (doc.metadata or {}).items() if v}
    pages = doc.page_count
    doc.close()
    if len(text.strip()) < 20:
        raise ExtractionError("No extractable text in PDF (it may be a scanned image). Try uploading it as an image for OCR.")
    return {"text": text, "page_count": pages, "metadata": meta, "links": sorted(set(links))[:20]}


OFFER_CLAUSES = [
    ("registration_fee", "Registration fee", r"registration (fee|charge|amount)"),
    ("security_deposit", "Security deposit", r"security (deposit|amount)|caution (money|deposit)"),
    ("joining_fee", "Joining / onboarding fee", r"joining (fee|charge|kit)|onboarding (fee|charge)"),
    ("training_fee", "Training fee", r"training (fee|charge|cost)"),
    ("upfront_bond", "Bond amount payable upfront", r"bond (amount )?(payable|to be paid) (upfront|before|in advance)"),
    ("payment_deadline", "Payment deadline pressure", r"(pay|deposit|transfer).{0,40}within \d+ (hours|days)"),
    ("bank_details", "Requests bank / card details", r"bank (account )?details|account number|ifsc|debit card|credit card|cvv"),
    ("id_documents", "Requests ID documents before joining", r"aadhaa?r|pan card|passport (copy|number)"),
    ("otp", "Requests OTP", r"\botp\b|one[- ]time password"),
    ("refundable", "'Refundable' payment language", r"(fully )?refundable"),
]


def offer_letter_findings(text: str, meta: dict) -> tuple[dict, list[Indicator]]:
    clauses = []
    for cid, label, pat in OFFER_CLAUSES:
        m = re.search(r"[^.\n]{0,80}" + pat + r"[^.\n]{0,80}", text, re.I)
        if m:
            clauses.append({"id": cid, "label": label, "excerpt": m.group(0).strip()[:220]})
    indicators: list[Indicator] = []
    fee_ids = {"registration_fee", "security_deposit", "joining_fee", "training_fee", "upfront_bond", "payment_deadline"}
    fee_hits = [c for c in clauses if c["id"] in fee_ids]
    if fee_hits:
        indicators.append(Indicator("offer_fee_clause", "document", "Offer letter asks for money", "high", 35,
                                    "Genuine offer letters never require the candidate to pay a fee, deposit or bond upfront.",
                                    [c["label"] for c in fee_hits], True))
    if any(c["id"] in ("bank_details", "otp") for c in clauses):
        indicators.append(Indicator("offer_financial_info", "document", "Offer letter requests financial details / OTP", "high", 20,
                                    "Bank details are collected through HR onboarding systems after joining—never OTPs.",
                                    [c["label"] for c in clauses if c["id"] in ("bank_details", "otp")], True))
    producer = f"{meta.get('producer', '')} {meta.get('creator', '')}".strip()
    doc_notes = []
    if producer:
        doc_notes.append(f"Created with: {producer}")
    if re.search(r"canva|ilovepdf|smallpdf|sejda|pdfescape|microsoft word", producer, re.I):
        doc_notes.append("Generic consumer tool used to create the PDF. Many real letters are too, so this is informational only.")
    return {"clauses": clauses, "document_notes": doc_notes}, indicators


# ------------------------------------------------------------------ Images (OCR)
def ocr_available() -> bool:
    return shutil.which("tesseract") is not None


def extract_image(data: bytes) -> dict:
    if not ocr_available():
        raise ExtractionError("OCR is not available on this server (install Tesseract). Paste the text instead.")
    import io

    import pytesseract
    from PIL import Image

    try:
        img = Image.open(io.BytesIO(data))
        img = img.convert("L")
        text = pytesseract.image_to_string(img)
    except Exception as e:
        raise ExtractionError(f"Could not read image: {e}") from e
    if len(text.strip()) < 15:
        raise ExtractionError("Very little text was recognised in the image. Try a clearer screenshot or paste the text.")
    return {"text": text}


# ------------------------------------------------------------------ Web pages (authorised parsing only)
def _robots_allows(url: str, client: httpx.Client) -> bool:
    p = urlparse(url)
    robots_url = f"{p.scheme}://{p.netloc}/robots.txt"
    try:
        r = client.get(robots_url)
        if r.status_code >= 400:
            return True  # no robots.txt -> allowed
        rp = RobotFileParser()
        rp.parse(r.text.splitlines())
        return rp.can_fetch(USER_AGENT, url)
    except httpx.HTTPError:
        return True


def _jsonld_jobposting(soup: BeautifulSoup) -> dict | None:
    for tag in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(tag.string or "")
        except (json.JSONDecodeError, TypeError):
            continue
        items = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for it in items:
            if isinstance(it, dict) and it.get("@type") == "JobPosting":
                return it
    return None


def fetch_job_page(url: str) -> dict:
    host = (urlparse(url).hostname or "").lower()
    if any(host == b or host.endswith("." + b) for b in BLOCKED_HOSTS):
        raise ExtractionError(
            f"{host} does not permit automated access. Open the listing yourself and paste its text, "
            "or use the CSV/manual import in My Job Boards.")
    if not settings.enable_network_checks:
        raise ExtractionError("URL fetching is disabled on this server. Paste the job description instead.")
    with httpx.Client(timeout=settings.http_timeout, follow_redirects=True, headers={"User-Agent": USER_AGENT}) as client:
        if not _robots_allows(url, client):
            raise ExtractionError("This website's robots.txt disallows automated fetching. Paste the description instead.")
        try:
            r = client.get(url)
            r.raise_for_status()
        except httpx.HTTPError as e:
            raise ExtractionError(f"Could not fetch the page ({type(e).__name__}). Paste the description instead.") from e
    soup = BeautifulSoup(r.text, "html.parser")
    posting = _jsonld_jobposting(soup)
    for t in soup(["script", "style", "noscript", "nav", "footer", "header", "svg"]):
        t.decompose()
    main = soup.find("main") or soup.find("article") or soup.body or soup
    text = re.sub(r"\n{3,}", "\n\n", main.get_text("\n", strip=True))
    out = {"url": str(r.url), "page_title": (soup.title.string.strip() if soup.title and soup.title.string else None),
           "text": text[:30000], "structured": None}
    if posting:
        org = posting.get("hiringOrganization") or {}
        loc = posting.get("jobLocation") or {}
        if isinstance(loc, list):
            loc = loc[0] if loc else {}
        addr = (loc.get("address") or {}) if isinstance(loc, dict) else {}
        out["structured"] = {
            "title": posting.get("title"),
            "company": org.get("name") if isinstance(org, dict) else org,
            "company_website": org.get("sameAs") or org.get("url") if isinstance(org, dict) else None,
            "location": addr.get("addressLocality") if isinstance(addr, dict) else None,
            "date_posted": posting.get("datePosted"),
            "employment_type": posting.get("employmentType"),
            "salary": json.dumps(posting.get("baseSalary")) if posting.get("baseSalary") else None,
            "description": BeautifulSoup(posting.get("description") or "", "html.parser").get_text(" ", strip=True),
        }
    links = [urljoin(str(r.url), a.get("href")) for a in soup.find_all("a", href=True)][:50]
    out["links"] = links
    return out

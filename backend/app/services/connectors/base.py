"""Job-source connector architecture.

Each platform has a connector describing what it *actually* supports. Connectors that need
partner API access raise `IntegrationNotAvailable` until credentials are configured, so the
UI can never show a fake "connected" state.
"""
from __future__ import annotations

import csv
import io
import json
import os
import re
from dataclasses import dataclass, field
from datetime import datetime
from xml.etree import ElementTree as ET

import httpx
from bs4 import BeautifulSoup

from ...config import settings


class IntegrationNotAvailable(Exception):
    pass


class ImportErrorWithDetail(Exception):
    pass


@dataclass
class RawJob:
    title: str
    company_name: str | None = None
    location: str | None = None
    salary: str | None = None
    employment_type: str | None = None
    description: str = ""
    listing_url: str | None = None
    recruiter_email: str | None = None
    date_posted: datetime | None = None
    external_id: str | None = None
    extra: dict = field(default_factory=dict)


@dataclass
class BoardDefinition:
    slug: str
    name: str
    website: str
    description: str
    support_level: str  # api_available | integration_pending | manual_import
    methods: list[str]
    supports_scheduled_sync: bool
    status_note: str
    api_env_vars: list[str] = field(default_factory=list)


class Connector:
    definition: BoardDefinition

    def api_configured(self) -> bool:
        return bool(self.definition.api_env_vars) and all(os.getenv(v) for v in self.definition.api_env_vars)

    def fetch_api(self, access_token: str | None) -> list[RawJob]:
        raise IntegrationNotAvailable(
            f"{self.definition.name} does not offer a job-listing API we can use without partner approval. "
            "Use CSV import or manual URL submission instead.")

    def fetch_feed(self, feed_url: str) -> list[RawJob]:
        return parse_feed_url(feed_url)


# ------------------------------------------------------------------ CSV
COLUMN_ALIASES = {
    "title": ["title", "job title", "job_title", "position", "role", "designation", "profile"],
    "company_name": ["company", "company name", "company_name", "employer", "organization", "organisation"],
    "location": ["location", "city", "job location", "place"],
    "salary": ["salary", "stipend", "ctc", "compensation", "pay", "package"],
    "employment_type": ["type", "job type", "employment type", "employment_type", "work type"],
    "description": ["description", "job description", "details", "about", "jd", "summary"],
    "listing_url": ["url", "link", "job url", "listing url", "apply link", "job link"],
    "recruiter_email": ["email", "recruiter email", "contact email", "hr email", "contact"],
    "date_posted": ["date", "date posted", "posted", "posted on", "date_posted", "posted date"],
    "external_id": ["id", "job id", "job_id", "external id", "listing id"],
}


def _parse_date(v: str | None) -> datetime | None:
    if not v:
        return None
    v = v.strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y", "%Y-%m-%dT%H:%M:%S", "%d %b %Y", "%b %d, %Y",
                "%a, %d %b %Y %H:%M:%S %z", "%a, %d %b %Y %H:%M:%S %Z"):
        try:
            return datetime.strptime(v, fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(v.replace("Z", "+00:00"))
    except ValueError:
        return None


def parse_csv(data: bytes, max_rows: int = 2000) -> tuple[list[RawJob], list[str]]:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("latin-1")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ImportErrorWithDetail("CSV has no header row.")
    headers = {h.strip().lower(): h for h in reader.fieldnames if h}
    mapping = {}
    for field_name, aliases in COLUMN_ALIASES.items():
        for a in aliases:
            if a in headers:
                mapping[field_name] = headers[a]
                break
    if "title" not in mapping:
        raise ImportErrorWithDetail(f"CSV needs a job title column (one of: {', '.join(COLUMN_ALIASES['title'])}).")
    jobs, warnings = [], []
    for n, row in enumerate(reader, start=2):
        if len(jobs) >= max_rows:
            warnings.append(f"Stopped after {max_rows} rows.")
            break
        title = (row.get(mapping["title"]) or "").strip()
        if not title:
            warnings.append(f"Row {n}: skipped (no title)")
            continue
        get = lambda k: (row.get(mapping[k]) or "").strip() or None if k in mapping else None  # noqa: E731
        jobs.append(RawJob(title=title[:300], company_name=get("company_name"), location=get("location"), salary=get("salary"),
                           employment_type=get("employment_type"), description=get("description") or "",
                           listing_url=get("listing_url"), recruiter_email=get("recruiter_email"),
                           date_posted=_parse_date(get("date_posted")), external_id=get("external_id")))
    return jobs, warnings


# ------------------------------------------------------------------ Feeds (RSS / Atom / JSON)
def parse_feed_bytes(content: bytes, content_type: str = "") -> list[RawJob]:
    s = content.strip()
    if s[:1] in (b"{", b"[") or "json" in content_type:
        data = json.loads(s)
        items = data if isinstance(data, list) else data.get("jobs") or data.get("items") or data.get("results") or []
        jobs = []
        for it in items:
            if not isinstance(it, dict) or not (it.get("title") or it.get("job_title")):
                continue
            company = it.get("company") or it.get("company_name") or it.get("hiringOrganization")
            if isinstance(company, dict):
                company = company.get("name")
            jobs.append(RawJob(title=str(it.get("title") or it.get("job_title"))[:300], company_name=company,
                               location=it.get("location") if isinstance(it.get("location"), str) else None,
                               salary=str(it.get("salary") or it.get("stipend") or "") or None,
                               employment_type=it.get("employment_type") or it.get("type"),
                               description=BeautifulSoup(str(it.get("description") or it.get("content_html") or it.get("content_text") or ""), "html.parser").get_text(" ", strip=True),
                               listing_url=it.get("url") or it.get("link"), date_posted=_parse_date(it.get("date_posted") or it.get("date_published")),
                               external_id=str(it.get("id")) if it.get("id") else None))
        return jobs
    try:
        root = ET.fromstring(s)
    except ET.ParseError as e:
        raise ImportErrorWithDetail(f"Feed is not valid RSS/Atom/JSON: {e}") from e
    ns = {"atom": "http://www.w3.org/2005/Atom"}
    jobs = []
    for item in root.iter("item"):
        g = lambda t: (item.findtext(t) or "").strip()  # noqa: E731
        title = g("title")
        if not title:
            continue
        company = None
        m = re.match(r"(.+?)\s+(?:at|@|-|\|)\s+(.+)$", title)
        if m:
            title, company = m.group(1), m.group(2)
        jobs.append(RawJob(title=title[:300], company_name=company,
                           description=BeautifulSoup(g("description"), "html.parser").get_text(" ", strip=True),
                           listing_url=g("link") or None, date_posted=_parse_date(g("pubDate")), external_id=g("guid") or g("link") or None))
    for entry in root.findall("atom:entry", ns):
        title = (entry.findtext("atom:title", default="", namespaces=ns) or "").strip()
        if not title:
            continue
        link = entry.find("atom:link", ns)
        jobs.append(RawJob(title=title[:300],
                           description=BeautifulSoup(entry.findtext("atom:summary", default="", namespaces=ns) or entry.findtext("atom:content", default="", namespaces=ns) or "", "html.parser").get_text(" ", strip=True),
                           listing_url=link.get("href") if link is not None else None,
                           date_posted=_parse_date(entry.findtext("atom:updated", default="", namespaces=ns)),
                           external_id=entry.findtext("atom:id", default=None, namespaces=ns)))
    return jobs


def parse_feed_url(url: str) -> list[RawJob]:
    if not settings.enable_network_checks:
        raise ImportErrorWithDetail("Network access is disabled on this server.")
    try:
        r = httpx.get(url, timeout=settings.http_timeout * 2, follow_redirects=True,
                      headers={"User-Agent": "JobShieldAI/1.0 (+feed-sync)", "Accept": "application/rss+xml, application/atom+xml, application/json, */*"})
        r.raise_for_status()
    except httpx.HTTPError as e:
        raise ImportErrorWithDetail(f"Could not download feed: {type(e).__name__}") from e
    return parse_feed_bytes(r.content, r.headers.get("content-type", ""))

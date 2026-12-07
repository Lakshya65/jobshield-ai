"""End-to-end API tests. Run: pytest -q"""
from __future__ import annotations

import io
import os
import tempfile

os.environ.setdefault("DATABASE_URL", f"sqlite:///{tempfile.mkdtemp()}/test.db")
os.environ["ENABLE_NETWORK_CHECKS"] = "false"
os.environ["ENABLE_SCHEDULER"] = "false"
os.environ["APP_ENV"] = "development"

import pymupdf as fitz  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

SCAM = ("Congratulations! You have been selected for Data Entry at Amazon without interview. Earn Rs 5000 per day. "
        "Pay refundable registration fee of Rs 1999 via Google Pay. Contact amazonhr.jobs@gmail.com or WhatsApp 9876543210")
LEGIT = ("Bluepeak Software is hiring a Backend Developer for our platform team in Pune. Responsibilities include designing APIs "
         "and writing tests. Requirements: 2+ years of Python and SQL. Interview process: technical round and HR round. "
         "Salary Rs 12 LPA. Apply at https://bluepeak.io/careers")


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def auth(client, email="student@test.com", password="Passw0rd!x"):
    r = client.post("/api/auth/register", json={"email": email, "full_name": "Test Student", "password": password})
    if r.status_code == 409:
        r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code in (200, 201), r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def admin_headers(client):
    r = client.post("/api/auth/login", json={"email": "admin@jobshield.ai", "password": "Admin@12345"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_auth_flow(client):
    h = auth(client)
    me = client.get("/api/auth/me", headers=h).json()
    assert me["role"] == "user"
    assert client.post("/api/auth/login", json={"email": "student@test.com", "password": "wrong"}).status_code == 401
    assert client.get("/api/auth/me").status_code == 401
    weak = client.post("/api/auth/register", json={"email": "x@test.com", "full_name": "X Y", "password": "short"})
    assert weak.status_code == 422
    r = client.post("/api/auth/forgot-password", json={"email": "student@test.com"}).json()
    token = r["dev_reset_link"].split("token=")[1]
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "NewPassw0rd!"}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "student@test.com", "password": "NewPassw0rd!"}).status_code == 200
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "Another1pass"}).status_code == 400


def test_profile_thresholds(client):
    h = auth(client, "p@test.com")
    r = client.patch("/api/auth/me", headers=h, json={"risk_thresholds": {"moderate": 20, "high": 50, "very_high": 70}, "institution": "IIT"})
    assert r.status_code == 200 and r.json()["profile"]["risk_thresholds"]["high"] == 50
    assert client.patch("/api/auth/me", headers=h, json={"risk_thresholds": {"moderate": 60, "high": 50, "very_high": 70}}).status_code == 422


def test_scan_scam_vs_legit(client):
    h = auth(client, "scan@test.com")
    scam = client.post("/api/scans/text", headers=h, json={"description": SCAM, "job_title": "Data Entry", "company_name": "Amazon Hiring Team"})
    assert scam.status_code == 201, scam.text
    s = scam.json()
    assert s["risk_score"] >= 60 and s["risk_level"] in ("high", "very_high")
    rep = s["report"]
    assert rep["payment_request"]["detected"]
    assert any(i["id"] == "brand_free_email" for i in rep["indicators"])
    assert rep["explanation"] and rep["recommendations"]
    assert rep["analysis_mode"] in ("demo_model", "full", "rules_only")
    legit = client.post("/api/scans/text", headers=h, json={"description": LEGIT, "job_title": "Backend Developer",
                                                            "company_name": "Bluepeak Software", "company_website": "bluepeak.io"}).json()
    assert legit["risk_score"] < 30
    assert client.get(f"/api/scans/{s['id']}", headers=h).status_code == 200
    other = auth(client, "other@test.com")
    assert client.get(f"/api/scans/{s['id']}", headers=other).status_code == 404
    lst = client.get("/api/scans?risk_level=low", headers=h).json()
    assert lst["total"] >= 1
    notes = client.get("/api/notifications", headers=h).json()
    assert notes["unread"] >= 1 and any(n["kind"] == "high_risk" for n in notes["items"])


def test_missing_info_never_high(client):
    h = auth(client, "weak@test.com")
    r = client.post("/api/scans/text", headers=h, json={"description": "Hiring a marketing intern. Message us for more details please.",
                                                        "company_name": "Some Startup", "company_website": "newstartup-jobs-hr.xyz"}).json()
    assert r["risk_score"] < 60


def test_pdf_offer_letter(client):
    h = auth(client, "pdf@test.com")
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 72), "OFFER LETTER - Global Placement Services", fontsize=12)
    page.insert_text((50, 100), "You are selected for Junior Analyst with salary Rs 85,000 per month.", fontsize=10)
    page.insert_text((50, 120), "Please pay a refundable security deposit of Rs 4,999 within 24 hours.", fontsize=10)
    page.insert_text((50, 140), "Share your bank account details and OTP with hr.globalplacement@gmail.com", fontsize=10)
    pdf = doc.tobytes()
    r = client.post("/api/scans/document", headers=h, files={"file": ("offer.pdf", io.BytesIO(pdf), "application/pdf")},
                    data={"company_name": "Global Placement Services"})
    assert r.status_code == 201, r.text
    j = r.json()
    assert j["risk_score"] >= 60
    assert any(c["id"] == "security_deposit" for c in j["offer_letter"]["findings"]["clauses"])
    bad = client.post("/api/scans/document", headers=h, files={"file": ("x.pdf", io.BytesIO(b"not a pdf"), "application/pdf")})
    assert bad.status_code == 415


def test_url_scan_blocked_host(client):
    h = auth(client, "url@test.com")
    r = client.post("/api/scans/url", headers=h, json={"url": "https://www.linkedin.com/jobs/view/123"})
    assert r.status_code == 422 and "does not permit" in r.json()["detail"]


def test_integrations_and_jobs(client):
    h = auth(client, "integ@test.com")
    boards = client.get("/api/integrations/boards", headers=h).json()
    by = {b["slug"]: b for b in boards}
    assert set(by) == {"linkedin", "indeed", "internshala", "superset", "other"}
    assert by["linkedin"]["status_label"] == "Integration Pending"
    assert by["internshala"]["status_label"] == "Manual Import Available"
    # OAuth without server credentials must NOT show connected
    r = client.post("/api/integrations/linkedin/connect", headers=h, json={"method": "oauth"}).json()
    assert r["status_label"] == "Awaiting Authorization"
    assert client.post("/api/integrations/internshala/connect", headers=h, json={"method": "oauth"}).status_code == 400
    csv_data = ("Job Title,Company,Location,Stipend,Type,Description,Link\n"
                f"Data Entry,Prime WFH,Remote,Rs 40000 per week,Part-time,\"{SCAM}\",https://x.example/1\n"
                f"Backend Developer,Bluepeak Software,Pune,12 LPA,Full-time,\"{LEGIT}\",https://bluepeak.io/careers/1\n"
                f"Backend Developer,Bluepeak Software,Pune,12 LPA,Full-time,\"{LEGIT}\",https://bluepeak.io/careers/1\n")
    r = client.post("/api/integrations/internshala/import-csv", headers=h, files={"file": ("jobs.csv", csv_data.encode(), "text/csv")})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["created"] == 2 and j["duplicates"] == 1 and j["scan"]["scanned"] == 2
    # re-import -> all duplicates
    r2 = client.post("/api/integrations/internshala/import-csv", headers=h, files={"file": ("jobs.csv", csv_data.encode(), "text/csv")}).json()
    assert r2["created"] == 0 and r2["duplicates"] == 3
    jobs = client.get("/api/jobs?sort=risk_desc", headers=h).json()
    assert jobs["total"] == 2 and jobs["items"][0]["risk_score"] >= jobs["items"][1]["risk_score"]
    assert client.get("/api/jobs?risk=high", headers=h).json()["total"] >= 1
    assert client.get("/api/jobs?platform=internshala&location=pune", headers=h).json()["total"] == 1
    facets = client.get("/api/jobs/facets", headers=h).json()
    assert facets["counts"]["all"] == 2
    m = client.post("/api/integrations/manual-job", headers=h, json={"title": "Content Writer", "company_name": "Tidewater Media",
                                                                       "description": "Write blogs. Requirements: strong English."})
    assert m.status_code == 201 and m.json()["scan_status"] == "scanned"
    assert client.post("/api/jobs/scan-new", headers=h).json()["scanned"] == 0
    cfg = client.patch("/api/integrations/internshala/config", headers=h, json={"sync_interval_minutes": 60})
    assert cfg.status_code == 400  # internshala has no scheduled sync
    assert client.post("/api/integrations/internshala/disconnect", headers=h).status_code == 200


def test_feed_parsing():
    from app.services.connectors.base import parse_feed_bytes

    rss = b"""<?xml version="1.0"?><rss><channel><item><title>QA Engineer at Orbitra Labs</title>
    <link>https://orbitra.example/jobs/1</link><description>Test web apps</description><guid>1</guid></item></channel></rss>"""
    jobs = parse_feed_bytes(rss)
    assert jobs[0].title == "QA Engineer" and jobs[0].company_name == "Orbitra Labs"
    js = b'{"jobs":[{"id":7,"title":"Analyst","company":"Kestrel","description":"<p>Hi</p>"}]}'
    assert parse_feed_bytes(js)[0].description == "Hi"


def test_community_reports_and_admin(client):
    h = auth(client, "reporter@test.com")
    r = client.post("/api/reports", headers=h, data={"report_type": "recruiter", "category": "payment_request",
                                                    "description": "Recruiter asked me to pay Rs 2000 as registration fee.",
                                                    "recruiter_contact": "scammer.hr@gmail.com", "company_name": "Fake Corp"})
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    community = client.get("/api/reports/community", headers=h).json()
    assert community["pending_count"] >= 1 and all(x["status"] == "verified" for x in community["verified"])
    assert client.get("/api/admin/stats", headers=h).status_code == 403
    a = admin_headers(client)
    stats = client.get("/api/admin/stats", headers=a).json()
    assert stats["users"] >= 2 and stats["reports_pending"] >= 1
    v = client.patch(f"/api/admin/reports/{rid}", headers=a, json={"status": "verified", "admin_notes": "Evidence checked"})
    assert v.status_code == 200
    assert any(x["id"] == rid for x in client.get("/api/reports/community", headers=h).json()["verified"])
    # verified community report now influences scans mentioning that recruiter
    s = client.post("/api/scans/text", headers=h, json={"description": "Hiring analyst, interview process: two rounds. Responsibilities: reporting.",
                                                        "recruiter_email": "scammer.hr@gmail.com", "company_name": "Fake Corp"}).json()
    assert any(i["id"] == "community_verified_reports" for i in s["report"]["indicators"])
    assert client.get("/api/admin/activity", headers=a).status_code == 200
    assert client.get("/api/admin/model", headers=a).json()["loaded"] in (True, False)
    assert client.patch("/api/admin/boards/indeed", headers=a, json={"status_note": "Applied for partner access"}).status_code == 200


def test_company_verify(client):
    h = auth(client, "company@test.com")
    r = client.post("/api/companies/verify", headers=h, json={"name": "Amazon", "website": "amazon-careers-hiring.xyz"}).json()
    ids = {i["id"] for i in r["indicators"]}
    assert "brand_domain_mismatch" in ids and "suspicious_domain_pattern" in ids
    assert client.get("/api/companies?q=amazon", headers=h).json()


def test_dashboard(client):
    h = auth(client, "scan@test.com")
    d = client.get("/api/dashboard", headers=h).json()
    assert d["totals"]["scanned"] >= 2 and len(d["trend"]) == 14


def test_demo_account_seeded(client):
    r = client.post("/api/auth/login", json={"email": "demo@jobshield.ai", "password": "Demo@12345"})
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    jobs = client.get("/api/jobs", headers=h).json()
    assert jobs["total"] == 6 and all(j["is_demo"] for j in jobs["items"])
    res = client.post("/api/jobs/scan-new", headers=h).json()
    assert res["scanned"] == 6 and res["high_risk"] >= 2


def test_evidence_stored_in_db_and_downloadable(client):
    h = auth(client, "evidence@test.com")
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    r = client.post("/api/reports", headers=h, data={"report_type": "recruiter", "category": "payment_request",
                                                    "description": "Asked me to pay a joining fee before the interview.",
                                                    "recruiter_contact": "fee.hr@gmail.com"},
                    files=[("evidence", ("shot.png", png, "image/png"))])
    assert r.status_code == 201, r.text
    a = admin_headers(client)
    rep = next(x for x in client.get("/api/admin/reports", headers=a).json() if x["id"] == r.json()["id"])
    fid = rep["evidence_files"][0]
    f = client.get(f"/api/admin/reports/{rep['id']}/evidence/{fid}", headers=a)
    assert f.status_code == 200 and f.content == png and f.headers["content-type"] == "image/png"
    assert client.get(f"/api/admin/reports/{rep['id']}/evidence/999999", headers=a).status_code == 404


def test_cron_requires_secret(client):
    assert client.get("/api/cron/sync-feeds").status_code == 401


def test_settings_production_rules(monkeypatch):
    from app.config import Settings, _normalize_db_url

    assert _normalize_db_url("postgres://u:p@h/db?sslmode=require") == "postgresql+psycopg2://u:p@h/db?sslmode=require"
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("SECRET_KEY", raising=False)
    monkeypatch.delenv("APP_ENV", raising=False)
    with pytest.raises(RuntimeError):
        Settings()
    monkeypatch.setenv("SECRET_KEY", "x" * 40)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    s = Settings()
    assert s.env == "production" and s.database_is_ephemeral and s.admin_password is None and not s.enable_scheduler


def test_numpy_runtime_matches_sklearn(monkeypatch):
    pytest.importorskip("sklearn")
    from app.services.ml_model import FraudTextModel

    full = FraudTextModel()
    monkeypatch.setenv("JOBSHIELD_LIGHT_MODEL", "1")
    light = FraudTextModel()
    assert full.backend == "scikit-learn" and light.backend == "numpy"
    for text in (SCAM, LEGIT, "Earn Rs 3000 daily by liking YouTube videos. Pay Rs 999 joining kit fee on Telegram."):
        assert abs(full.predict(text).probability - light.predict(text).probability) < 1e-4

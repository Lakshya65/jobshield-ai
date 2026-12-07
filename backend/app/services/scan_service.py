"""Persistence layer around the analyzer: scans, companies, recruiters, imports, notifications."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import (
    Company,
    ImportedJob,
    IntegrationStatus,
    JobBoard,
    JobScan,
    ModelVersion,
    Recruiter,
    RiskLevel,
    ScanHistory,
    ScanStatus,
    User,
    UserIntegration,
)
from .connectors.base import RawJob
from .ml_model import get_model
from .notifications import notify
from .scoring import ScanInput, analyze
from .text_utils import content_hash, normalize_company
from .verification import domain_of


def user_thresholds(user: User) -> dict:
    if user.profile and user.profile.risk_thresholds:
        return user.profile.risk_thresholds
    return {"moderate": 30, "high": 60, "very_high": 80}


def active_model_version(db: Session) -> ModelVersion | None:
    model = get_model()
    if not model.available or not model.meta.get("version"):
        return None
    mv = db.scalar(select(ModelVersion).where(ModelVersion.version == model.meta["version"]))
    if not mv:
        db.query(ModelVersion).update({ModelVersion.is_active: False})
        mv = ModelVersion(version=model.meta["version"], algorithm=model.meta.get("algorithm", "unknown"),
                          dataset=model.meta.get("dataset", "unknown"), is_demo_dataset=model.meta.get("is_demo_dataset", True),
                          metrics={**model.meta.get("metrics", {}), "n_train": model.meta.get("n_train"), "n_test": model.meta.get("n_test"),
                                   "all_candidates": model.meta.get("all_candidates", {})},
                          is_active=True, artifact_path="ml/artifacts/model.joblib")
        db.add(mv)
        db.flush()
    return mv


def upsert_company(db: Session, name: str | None, verification: dict | None) -> Company | None:
    if not name:
        return None
    norm = normalize_company(name)
    if not norm:
        return None
    c = db.scalar(select(Company).where(Company.normalized_name == norm))
    if not c:
        c = Company(name=name.strip(), normalized_name=norm)
        db.add(c)
    if verification:
        if verification.get("domain"):
            c.domain = verification["domain"]
            c.website = verification.get("website") or c.website
        if verification.get("https_ok") is not None:
            c.https_ok = verification["https_ok"]
        if verification.get("domain_age_days") is not None:
            c.domain_age_days = verification["domain_age_days"]
        c.verification = {"evidence": verification.get("evidence", [])}
        c.trust_score = verification.get("trust_score")
        c.last_checked_at = datetime.now(timezone.utc)
    db.flush()
    return c


def upsert_recruiter(db: Session, name: str | None, email: str | None, phone: str | None, company: Company | None,
                     evidence: list[dict]) -> Recruiter | None:
    if not (email or phone):
        return None
    q = select(Recruiter)
    q = q.where(Recruiter.email == email.lower()) if email else q.where(Recruiter.phone == phone)
    r = db.scalar(q)
    if not r:
        r = Recruiter(name=name, email=email.lower() if email else None, phone=phone, company_id=company.id if company else None)
        db.add(r)
    r.indicators = {"evidence": evidence}
    db.flush()
    return r


def community_signal(db: Session, company_name: str | None, recruiter_email: str | None) -> dict:
    n = 0
    norm = normalize_company(company_name)
    if norm:
        c = db.scalar(select(Company).where(Company.normalized_name == norm))
        if c:
            n += c.verified_report_count
    if recruiter_email:
        r = db.scalar(select(Recruiter).where(Recruiter.email == recruiter_email.lower()))
        if r:
            n += r.verified_report_count
    return {"verified_reports": n}


def run_scan(db: Session, user: User, inp: ScanInput, *, imported_job: ImportedJob | None = None,
             notify_user: bool = True) -> JobScan:
    inp.community = community_signal(db, inp.company_name, inp.recruiter_email)
    report = analyze(inp, user_thresholds(user))
    company = upsert_company(db, inp.company_name, report["company_verification"])
    recruiter = upsert_recruiter(db, inp.recruiter_name, inp.recruiter_email, inp.recruiter_phone, company,
                                 report["recruiter_verification"]["evidence"])
    mv = active_model_version(db) if report["ml"]["available"] else None
    scan = JobScan(
        user_id=user.id,
        imported_job_id=imported_job.id if imported_job else None,
        company_id=company.id if company else None,
        recruiter_id=recruiter.id if recruiter else None,
        model_version_id=mv.id if mv else None,
        source_type=inp.source_type,
        title=(inp.title or (inp.text.strip().split("\n")[0][:80] if inp.text.strip() else "Untitled scan"))[:300],
        company_name=inp.company_name,
        input_excerpt=inp.text[:4000],
        content_hash=content_hash(inp.title, inp.company_name, inp.text),
        risk_score=report["risk_score"],
        risk_level=RiskLevel(report["risk_level"]),
        ml_probability=report["ml"]["fraud_probability"],
        ml_confidence=report["ml"]["confidence"],
        analysis_mode=report["analysis_mode"],
        report=report,
    )
    db.add(scan)
    db.flush()
    db.add(ScanHistory(user_id=user.id, job_scan_id=scan.id, event="scanned", risk_score=scan.risk_score))
    if imported_job:
        imported_job.scan_status = ScanStatus.scanned
        imported_job.risk_score = scan.risk_score
        imported_job.risk_level = scan.risk_level
        imported_job.latest_scan_id = scan.id
    if notify_user:
        alert_at = user.profile.alert_threshold if user.profile else 60
        if scan.risk_score >= alert_at:
            notify(db, user, "high_risk", f"High-risk listing: {scan.title[:60]}",
                   f"Risk score {scan.risk_score}/100 ({report['risk_label']}). {report['recommendations'][0]}",
                   f"/reports/{scan.id}", email=True)
        elif not imported_job:
            notify(db, user, "scan_complete", "Scan complete", f"'{scan.title[:60]}' scored {scan.risk_score}/100 ({report['risk_label']}).",
                   f"/reports/{scan.id}")
    return scan


def scan_imported_job(db: Session, user: User, job: ImportedJob, network_checks: bool = False) -> JobScan:
    text = "\n".join(x for x in [job.description, f"Salary: {job.salary}" if job.salary else "",
                                 f"Location: {job.location}" if job.location else ""] if x)
    inp = ScanInput(text=text or job.title, title=job.title, company_name=job.company_name, salary=job.salary,
                    location=job.location, listing_url=job.listing_url, recruiter_email=job.recruiter_email,
                    source_type="imported", network_checks=network_checks)
    try:
        return run_scan(db, user, inp, imported_job=job, notify_user=False)
    except Exception:
        job.scan_status = ScanStatus.failed
        raise


def import_jobs(db: Session, user: User, raw_jobs: list[RawJob], board: JobBoard | None, source_label: str) -> dict:
    created, duplicates = [], 0
    seen_hashes: set[str] = set()
    for rj in raw_jobs:
        h = content_hash(rj.title, rj.company_name, rj.description, rj.listing_url)
        if h in seen_hashes:
            duplicates += 1
            continue
        seen_hashes.add(h)
        exists = db.scalar(select(ImportedJob.id).where(ImportedJob.user_id == user.id, ImportedJob.content_hash == h))
        if not exists and rj.external_id and board:
            exists = db.scalar(select(ImportedJob.id).where(ImportedJob.user_id == user.id, ImportedJob.job_board_id == board.id,
                                                             ImportedJob.external_id == rj.external_id))
        if exists:
            duplicates += 1
            continue
        job = ImportedJob(user_id=user.id, job_board_id=board.id if board else None, external_id=rj.external_id,
                          content_hash=h, title=rj.title, company_name=rj.company_name, location=rj.location,
                          salary=rj.salary, employment_type=rj.employment_type, description=rj.description or "",
                          listing_url=rj.listing_url, recruiter_email=rj.recruiter_email, date_posted=rj.date_posted,
                          source_label=source_label)
        db.add(job)
        created.append(job)
    db.flush()
    return {"created": created, "duplicates": duplicates}


def scan_jobs(db: Session, user: User, jobs: list[ImportedJob]) -> dict:
    results = {"scanned": 0, "failed": 0, "high_risk": 0, "suspicious": 0}
    for job in jobs:
        try:
            with db.begin_nested():
                scan = scan_imported_job(db, user, job)
            results["scanned"] += 1
            if scan.risk_level in (RiskLevel.high, RiskLevel.very_high):
                results["high_risk"] += 1
            elif scan.risk_level == RiskLevel.moderate:
                results["suspicious"] += 1
        except Exception:
            job.scan_status = ScanStatus.failed
            results["failed"] += 1
    if results["high_risk"] or results["suspicious"]:
        notify(db, user, "suspicious", "Suspicious listings found",
               f"{results['high_risk']} high-risk and {results['suspicious']} suspicious listing(s) found among {results['scanned']} scanned.",
               "/jobs?risk=high", email=results["high_risk"] > 0)
    return results


def sync_integration(db: Session, integ: UserIntegration) -> dict:
    from .connectors.base import ImportErrorWithDetail
    from .connectors.registry import IntegrationNotAvailable, get_connector

    from ..security import decrypt_secret

    user, board = integ.user, integ.job_board
    conn = get_connector(board.slug)
    try:
        if integ.method == "feed" and integ.feed_url:
            raw = conn.fetch_feed(integ.feed_url)
        elif integ.method in ("api", "oauth"):
            raw = conn.fetch_api(decrypt_secret(integ.encrypted_access_token))
        else:
            return {"created": 0, "duplicates": 0, "message": "This integration uses manual/CSV import; nothing to sync."}
    except (IntegrationNotAvailable, ImportErrorWithDetail) as e:
        integ.last_error = str(e)
        integ.status = IntegrationStatus.error
        notify(db, user, "sync", f"{board.name} sync failed", str(e), "/job-boards")
        return {"created": 0, "duplicates": 0, "error": str(e)}
    res = import_jobs(db, user, raw, board, board.name)
    integ.last_sync_at = datetime.now(timezone.utc)
    integ.last_error = None
    integ.status = IntegrationStatus.connected
    scan_res = scan_jobs(db, user, res["created"]) if integ.auto_scan and res["created"] else None
    notify(db, user, "sync", f"{board.name} synced", f"{len(res['created'])} new listing(s), {res['duplicates']} duplicate(s) skipped.",
           "/jobs")
    return {"created": len(res["created"]), "duplicates": res["duplicates"], "scan": scan_res}


def integration_stats(db: Session, user_id: int, board_id: int) -> dict:
    base = select(func.count(ImportedJob.id)).where(ImportedJob.user_id == user_id, ImportedJob.job_board_id == board_id)
    return {
        "jobs_imported": db.scalar(base) or 0,
        "jobs_scanned": db.scalar(base.where(ImportedJob.scan_status == ScanStatus.scanned)) or 0,
        "suspicious_found": db.scalar(base.where(ImportedJob.risk_level.in_([RiskLevel.moderate, RiskLevel.high, RiskLevel.very_high]))) or 0,
    }


__all__ = ["run_scan", "import_jobs", "scan_jobs", "sync_integration", "integration_stats", "domain_of"]

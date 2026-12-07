from __future__ import annotations

from datetime import timezone

from .models import (
    Company,
    FraudReport,
    ImportedJob,
    JobBoard,
    JobScan,
    Notification,
    OfferLetter,
    User,
    UserIntegration,
)


def _dt(v):
    """ISO timestamp, always with a UTC offset (SQLite returns naive datetimes)."""
    if not v:
        return None
    if v.tzinfo is None:
        v = v.replace(tzinfo=timezone.utc)
    return v.isoformat()


def dt(v):
    return _dt(v)


def _enum(v):
    return v.value if v is not None and hasattr(v, "value") else v


def user_out(u: User) -> dict:
    p = u.profile
    return {
        "id": u.id, "email": u.email, "full_name": u.full_name, "role": _enum(u.role), "is_active": u.is_active,
        "auth_provider": u.auth_provider, "created_at": _dt(u.created_at), "last_login": _dt(u.last_login),
        "profile": {
            "headline": p.headline, "institution": p.institution, "location": p.location, "phone": p.phone,
            "email_alerts": p.email_alerts, "alert_threshold": p.alert_threshold, "risk_thresholds": p.risk_thresholds,
        } if p else None,
    }


def scan_summary(s: JobScan) -> dict:
    return {
        "id": s.id, "title": s.title, "company_name": s.company_name, "source_type": s.source_type,
        "risk_score": s.risk_score, "risk_level": _enum(s.risk_level), "risk_label": s.report.get("risk_label"),
        "classification": s.report.get("classification"), "analysis_mode": s.analysis_mode,
        "created_at": _dt(s.created_at), "imported_job_id": s.imported_job_id,
    }


def scan_full(s: JobScan) -> dict:
    return {**scan_summary(s), "input_excerpt": s.input_excerpt, "report": s.report,
            "ml_probability": s.ml_probability, "ml_confidence": s.ml_confidence,
            "model_version": s.model_version.version if s.model_version else None}


def job_out(j: ImportedJob) -> dict:
    return {
        "id": j.id, "title": j.title, "company_name": j.company_name, "location": j.location, "salary": j.salary,
        "employment_type": j.employment_type, "description": j.description[:600], "listing_url": j.listing_url,
        "date_posted": _dt(j.date_posted), "imported_at": _dt(j.created_at),
        "platform": j.job_board.name if j.job_board else j.source_label, "platform_slug": j.job_board.slug if j.job_board else None,
        "scan_status": _enum(j.scan_status), "risk_score": j.risk_score, "risk_level": _enum(j.risk_level),
        "latest_scan_id": j.latest_scan_id, "is_demo": j.is_demo,
    }


def board_out(b: JobBoard) -> dict:
    return {"id": b.id, "slug": b.slug, "name": b.name, "website": b.website, "description": b.description,
            "support_level": b.support_level, "methods": b.methods, "supports_scheduled_sync": b.supports_scheduled_sync,
            "is_enabled": b.is_enabled, "status_note": b.status_note}


def integration_out(i: UserIntegration | None) -> dict | None:
    if not i:
        return None
    return {"id": i.id, "status": _enum(i.status), "method": i.method, "feed_url": i.feed_url, "auto_scan": i.auto_scan,
            "sync_interval_minutes": i.sync_interval_minutes, "last_sync_at": _dt(i.last_sync_at), "last_error": i.last_error,
            "has_token": bool(i.encrypted_access_token), "connected_at": _dt(i.created_at)}


def company_out(c: Company) -> dict:
    return {"id": c.id, "name": c.name, "website": c.website, "domain": c.domain, "domain_age_days": c.domain_age_days,
            "https_ok": c.https_ok, "trust_score": c.trust_score, "verified_report_count": c.verified_report_count,
            "evidence": (c.verification or {}).get("evidence", []), "last_checked_at": _dt(c.last_checked_at)}


def report_out(r: FraudReport, include_reporter: bool = False) -> dict:
    d = {"id": r.id, "report_type": r.report_type, "company_name": r.company_name, "recruiter_contact": r.recruiter_contact,
         "job_title": r.job_title, "listing_url": r.listing_url, "category": r.category, "description": r.description,
         "evidence_count": len(r.evidence_paths or []), "status": _enum(r.status), "admin_notes": r.admin_notes,
         "job_scan_id": r.job_scan_id, "created_at": _dt(r.created_at), "reviewed_at": _dt(r.reviewed_at)}
    if include_reporter:
        d["reporter"] = {"id": r.reporter.id, "email": r.reporter.email, "full_name": r.reporter.full_name}
        d["evidence_files"] = [p[3:] if p.startswith("db:") else p.split("/")[-1] for p in (r.evidence_paths or [])]
    return d


def notification_out(n: Notification) -> dict:
    return {"id": n.id, "kind": n.kind, "title": n.title, "message": n.message, "link": n.link, "is_read": n.is_read,
            "created_at": _dt(n.created_at)}


def offer_out(o: OfferLetter) -> dict:
    return {"id": o.id, "original_filename": o.original_filename, "page_count": o.page_count, "findings": o.findings,
            "job_scan_id": o.job_scan_id, "created_at": _dt(o.created_at)}

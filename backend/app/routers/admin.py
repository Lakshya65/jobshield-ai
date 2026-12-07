from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import audit, require_admin
from ..models import (
    AuditLog,
    Company,
    FraudReport,
    ImportedJob,
    IntegrationStatus,
    JobBoard,
    JobScan,
    ModelVersion,
    Recruiter,
    ReportStatus,
    RiskLevel,
    StoredFile,
    User,
    UserIntegration,
    UserRole,
)
from ..schemas import BoardAdminUpdateIn, ReportReviewIn, UserAdminUpdateIn
from ..serializers import board_out, dt, report_out, user_out
from ..services.ml_model import get_model
from ..services.notifications import notify

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/stats")
def stats(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    c = lambda stmt: db.scalar(stmt) or 0  # noqa: E731
    since = datetime.now(timezone.utc) - timedelta(days=13)
    rows = db.execute(select(JobScan.created_at).where(JobScan.created_at >= since)).all()
    days = {(since + timedelta(days=i)).date().isoformat(): 0 for i in range(14)}
    for (created,) in rows:
        d = created.date().isoformat()
        if d in days:
            days[d] += 1
    integ_rows = db.execute(select(JobBoard.name, func.count(UserIntegration.id)).join(UserIntegration, UserIntegration.job_board_id == JobBoard.id)
                            .where(UserIntegration.status == IntegrationStatus.connected).group_by(JobBoard.name)).all()
    imports = db.execute(select(JobBoard.name, func.count(ImportedJob.id)).join(ImportedJob, ImportedJob.job_board_id == JobBoard.id)
                         .group_by(JobBoard.name)).all()
    return {
        "users": c(select(func.count(User.id))),
        "active_users_7d": c(select(func.count(User.id)).where(User.last_login >= datetime.now(timezone.utc) - timedelta(days=7))),
        "jobs_scanned": c(select(func.count(JobScan.id))),
        "suspicious": c(select(func.count(JobScan.id)).where(JobScan.risk_level == RiskLevel.moderate)),
        "high_risk": c(select(func.count(JobScan.id)).where(JobScan.risk_level.in_([RiskLevel.high, RiskLevel.very_high]))),
        "reports_total": c(select(func.count(FraudReport.id))),
        "reports_pending": c(select(func.count(FraudReport.id)).where(FraudReport.status == ReportStatus.pending)),
        "reports_verified": c(select(func.count(FraudReport.id)).where(FraudReport.status == ReportStatus.verified)),
        "imported_jobs": c(select(func.count(ImportedJob.id))),
        "scan_trend": [{"date": d, "scans": n} for d, n in days.items()],
        "integration_activity": [{"board": b, "connected": n, "imported": dict(imports).get(b, 0)} for b, n in integ_rows]
                                 or [{"board": b, "connected": 0, "imported": n} for b, n in imports],
        "analysis_modes": [{"mode": m, "count": n} for m, n in db.execute(select(JobScan.analysis_mode, func.count(JobScan.id)).group_by(JobScan.analysis_mode))],
    }


@router.get("/model")
def model_info(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    model = get_model()
    versions = db.scalars(select(ModelVersion).order_by(ModelVersion.created_at.desc())).all()
    return {
        "loaded": model.available, "meta": model.meta,
        "versions": [{"id": v.id, "version": v.version, "algorithm": v.algorithm, "dataset": v.dataset, "is_demo_dataset": v.is_demo_dataset,
                      "metrics": v.metrics, "is_active": v.is_active, "created_at": dt(v.created_at)} for v in versions],
    }


@router.post("/model/reload")
def reload_model(request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    model = get_model()
    model.load()
    audit(db, "admin.model_reload", admin, details={"version": model.meta.get("version")}, request=request)
    db.commit()
    return {"loaded": model.available, "meta": model.meta}


@router.get("/users")
def users(q: str | None = None, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    stmt = select(User)
    if q:
        stmt = stmt.where(func.lower(User.email).like(f"%{q.lower()}%") | func.lower(User.full_name).like(f"%{q.lower()}%"))
    items = db.scalars(stmt.order_by(User.created_at.desc()).limit(200)).all()
    counts = dict(db.execute(select(JobScan.user_id, func.count(JobScan.id)).group_by(JobScan.user_id)).all())
    return [{**user_out(u), "scan_count": counts.get(u.id, 0)} for u in items]


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: UserAdminUpdateIn, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "User not found")
    if u.id == admin.id:
        raise HTTPException(400, "You cannot change your own role or status")
    if body.is_active is not None:
        u.is_active = body.is_active
    if body.role:
        u.role = UserRole(body.role)
    audit(db, "admin.user_update", admin, "user", user_id, body.model_dump(exclude_unset=True), request)
    db.commit()
    return user_out(u)


@router.get("/reports")
def reports(status: str | None = Query(None, pattern="^(pending|verified|rejected)$"), admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    stmt = select(FraudReport)
    if status:
        stmt = stmt.where(FraudReport.status == ReportStatus(status))
    items = db.scalars(stmt.order_by(FraudReport.created_at.desc()).limit(200)).all()
    return [report_out(r, include_reporter=True) for r in items]


@router.patch("/reports/{report_id}")
def review_report(report_id: int, body: ReportReviewIn, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    r = db.get(FraudReport, report_id)
    if not r:
        raise HTTPException(404, "Report not found")
    old, new = r.status, ReportStatus(body.status)
    r.status, r.admin_notes = new, body.admin_notes
    r.reviewed_by, r.reviewed_at = admin.id, datetime.now(timezone.utc)
    delta = (1 if new == ReportStatus.verified else 0) - (1 if old == ReportStatus.verified else 0)
    if delta:
        if r.company_id and (c := db.get(Company, r.company_id)):
            c.verified_report_count = max(0, c.verified_report_count + delta)
        if r.recruiter_id and (rc := db.get(Recruiter, r.recruiter_id)):
            rc.verified_report_count = max(0, rc.verified_report_count + delta)
    if old != new and new != ReportStatus.pending:
        notify(db, r.reporter, "report", f"Your report was {new.value}",
               f"Report about {r.company_name or r.recruiter_contact or r.job_title} was {new.value} by an administrator."
               + (f" Note: {body.admin_notes}" if body.admin_notes else ""), "/community")
    audit(db, "admin.report_review", admin, "fraud_report", report_id, {"from": old.value, "to": new.value}, request)
    db.commit()
    return report_out(r, include_reporter=True)


@router.get("/reports/{report_id}/evidence/{filename}")
def evidence_file(report_id: int, filename: str, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    r = db.get(FraudReport, report_id)
    if not r:
        raise HTTPException(404, "Report not found")
    for p in r.evidence_paths or []:
        if p.startswith("db:") and p[3:] == filename:
            f = db.get(StoredFile, int(filename))
            if f:
                return Response(f.data, media_type=f.content_type,
                                headers={"Content-Disposition": f'inline; filename="{f.filename}"', "X-Content-Type-Options": "nosniff"})
        if p.startswith("db:"):
            continue
        path = Path(p)
        if path.name == filename and path.resolve().is_relative_to(settings.upload_dir.resolve()) and path.exists():
            return FileResponse(path)
    raise HTTPException(404, "File not found")


@router.get("/boards")
def boards(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    out = []
    for b in db.scalars(select(JobBoard).order_by(JobBoard.id)).all():
        connected = db.scalar(select(func.count(UserIntegration.id)).where(UserIntegration.job_board_id == b.id,
                                                                           UserIntegration.status == IntegrationStatus.connected)) or 0
        awaiting = db.scalar(select(func.count(UserIntegration.id)).where(UserIntegration.job_board_id == b.id,
                                                                          UserIntegration.status == IntegrationStatus.awaiting_authorization)) or 0
        out.append({**board_out(b), "connected_users": connected, "awaiting_authorization": awaiting})
    return out


@router.patch("/boards/{slug}")
def update_board(slug: str, body: BoardAdminUpdateIn, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    b = db.scalar(select(JobBoard).where(JobBoard.slug == slug))
    if not b:
        raise HTTPException(404, "Board not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(b, k, v)
    audit(db, "admin.board_update", admin, "job_board", slug, body.model_dump(exclude_unset=True), request)
    db.commit()
    return board_out(b)


@router.get("/activity")
def activity(limit: int = Query(50, le=200), admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.execute(select(AuditLog, User.email).outerjoin(User, User.id == AuditLog.user_id)
                      .order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return [{"id": a.id, "action": a.action, "user_email": email, "entity_type": a.entity_type, "entity_id": a.entity_id,
             "details": a.details, "ip_address": a.ip_address, "created_at": dt(a.created_at)} for a, email in rows]

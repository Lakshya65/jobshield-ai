from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, nulls_last, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, get_current_user
from ..models import ImportedJob, JobBoard, RiskLevel, ScanStatus, User
from ..serializers import job_out
from ..services.scan_service import scan_jobs

router = APIRouter(prefix="/api/jobs", tags=["jobs"])

RISK_FILTERS = {
    "safe": [RiskLevel.low],
    "suspicious": [RiskLevel.moderate],
    "high": [RiskLevel.high, RiskLevel.very_high],
}


@router.get("")
def list_jobs(
    risk: str | None = Query(None, pattern="^(all|safe|suspicious|high|pending)$"),
    platform: str | None = None,
    location: str | None = None,
    job_type: str | None = None,
    q: str | None = None,
    sort: str = Query("recent", pattern="^(risk_desc|risk_asc|recent|company)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(ImportedJob).where(ImportedJob.user_id == user.id)
    if risk in RISK_FILTERS:
        stmt = stmt.where(ImportedJob.risk_level.in_(RISK_FILTERS[risk]))
    elif risk == "pending":
        stmt = stmt.where(ImportedJob.scan_status != ScanStatus.scanned)
    if platform:
        if platform == "manual":
            stmt = stmt.where(ImportedJob.job_board_id.is_(None))
        else:
            stmt = stmt.join(JobBoard, JobBoard.id == ImportedJob.job_board_id).where(JobBoard.slug == platform)
    if location:
        stmt = stmt.where(func.lower(func.coalesce(ImportedJob.location, "")).like(f"%{location.lower()}%"))
    if job_type:
        stmt = stmt.where(func.lower(func.coalesce(ImportedJob.employment_type, "")).like(f"%{job_type.lower()}%"))
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(ImportedJob.title).like(like) | func.lower(func.coalesce(ImportedJob.company_name, "")).like(like))
    order = {
        "risk_desc": [nulls_last(ImportedJob.risk_score.desc())],
        "risk_asc": [nulls_last(ImportedJob.risk_score.asc())],
        "recent": [nulls_last(ImportedJob.date_posted.desc()), ImportedJob.created_at.desc()],
        "company": [func.lower(func.coalesce(ImportedJob.company_name, "zzz")).asc()],
    }[sort]
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    items = db.scalars(stmt.order_by(*order, ImportedJob.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [job_out(j) for j in items], "total": total, "page": page, "page_size": page_size}


@router.get("/facets")
def facets(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    base = ImportedJob.user_id == user.id
    locations = [r for (r,) in db.execute(select(ImportedJob.location).where(base, ImportedJob.location.is_not(None)).distinct().limit(50))]
    types = [r for (r,) in db.execute(select(ImportedJob.employment_type).where(base, ImportedJob.employment_type.is_not(None)).distinct().limit(30))]
    platforms = [{"slug": s, "name": n} for s, n in db.execute(
        select(JobBoard.slug, JobBoard.name).join(ImportedJob, ImportedJob.job_board_id == JobBoard.id).where(base).distinct())]
    if db.scalar(select(func.count(ImportedJob.id)).where(base, ImportedJob.job_board_id.is_(None))):
        platforms.append({"slug": "manual", "name": "Manual"})
    counts = {k: db.scalar(select(func.count(ImportedJob.id)).where(base, ImportedJob.risk_level.in_(v))) or 0 for k, v in RISK_FILTERS.items()}
    counts["all"] = db.scalar(select(func.count(ImportedJob.id)).where(base)) or 0
    counts["pending"] = db.scalar(select(func.count(ImportedJob.id)).where(base, ImportedJob.scan_status != ScanStatus.scanned)) or 0
    return {"locations": sorted(locations), "job_types": sorted(types), "platforms": platforms, "counts": counts}


@router.post("/scan-new")
def scan_all_new(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    jobs = db.scalars(select(ImportedJob).where(ImportedJob.user_id == user.id, ImportedJob.scan_status != ScanStatus.scanned).limit(500)).all()
    if not jobs:
        return {"scanned": 0, "failed": 0, "high_risk": 0, "suspicious": 0, "message": "No new jobs to scan"}
    res = scan_jobs(db, user, list(jobs))
    audit(db, "jobs.scan_new", user, details=res, request=request)
    db.commit()
    return res


@router.post("/{job_id}/scan")
def rescan(job_id: int, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.get(ImportedJob, job_id)
    if not job or job.user_id != user.id:
        raise HTTPException(404, "Job not found")
    res = scan_jobs(db, user, [job])
    audit(db, "jobs.rescan", user, "imported_job", job_id, request=request)
    db.commit()
    db.refresh(job)
    return {**job_out(job), "result": res}


@router.delete("/{job_id}", status_code=204)
def delete_job(job_id: int, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.get(ImportedJob, job_id)
    if not job or job.user_id != user.id:
        raise HTTPException(404, "Job not found")
    db.delete(job)
    audit(db, "jobs.delete", user, "imported_job", job_id, request=request)
    db.commit()

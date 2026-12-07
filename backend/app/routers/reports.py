from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, get_current_user
from ..models import FraudReport, JobScan, ReportStatus, User
from ..serializers import report_out
from ..services.scan_service import upsert_company, upsert_recruiter
from .scans import read_upload, save_upload

router = APIRouter(prefix="/api/reports", tags=["community reports"])

CATEGORIES = {"payment_request", "fake_offer_letter", "impersonation", "task_scam", "data_theft", "no_response_after_payment", "other"}


@router.post("", status_code=201)
async def create_report(
    request: Request,
    report_type: str = Form(..., pattern="^(job|recruiter)$"),
    description: str = Form(..., min_length=20, max_length=5000),
    category: str = Form("other"),
    company_name: str | None = Form(None, max_length=200),
    recruiter_contact: str | None = Form(None, max_length=255),
    job_title: str | None = Form(None, max_length=300),
    listing_url: str | None = Form(None, max_length=1000),
    job_scan_id: int | None = Form(None),
    evidence: list[UploadFile] = File(default=[]),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if category not in CATEGORIES:
        raise HTTPException(422, f"category must be one of {sorted(CATEGORIES)}")
    if report_type == "recruiter" and not recruiter_contact:
        raise HTTPException(422, "Recruiter reports need the recruiter's email or phone")
    if report_type == "job" and not (company_name or job_title or listing_url or job_scan_id):
        raise HTTPException(422, "Job reports need a company, title, URL or linked scan")
    if job_scan_id:
        scan = db.get(JobScan, job_scan_id)
        if not scan or scan.user_id != user.id:
            raise HTTPException(404, "Linked scan not found")
        company_name = company_name or scan.company_name
        job_title = job_title or scan.title
    if len(evidence) > 5:
        raise HTTPException(422, "Up to 5 evidence files")
    paths = []
    for f in evidence:
        if not f.filename:
            continue
        data, kind = await read_upload(f, {"pdf", "image"})
        paths.append(save_upload(db, user.id, data, kind, "evidence"))
    company = upsert_company(db, company_name, None)
    recruiter = None
    if recruiter_contact:
        is_email = "@" in recruiter_contact
        recruiter = upsert_recruiter(db, None, recruiter_contact if is_email else None, None if is_email else recruiter_contact, company, [])
    r = FraudReport(reporter_id=user.id, report_type=report_type, description=description.strip(), category=category,
                    company_name=company_name, recruiter_contact=recruiter_contact, job_title=job_title, listing_url=listing_url,
                    job_scan_id=job_scan_id, company_id=company.id if company else None, recruiter_id=recruiter.id if recruiter else None,
                    evidence_paths=paths)
    db.add(r)
    db.flush()
    audit(db, "report.create", user, "fraud_report", r.id, {"type": report_type}, request)
    db.commit()
    return report_out(r)


@router.get("/mine")
def my_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.scalars(select(FraudReport).where(FraudReport.reporter_id == user.id).order_by(FraudReport.created_at.desc())).all()
    return [report_out(r) for r in items]


@router.get("/community")
def community_warnings(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Only admin-verified reports are shown as warnings. Pending reports are counted, never presented as confirmed."""
    verified = db.scalars(select(FraudReport).where(FraudReport.status == ReportStatus.verified)
                          .order_by(FraudReport.reviewed_at.desc()).limit(50)).all()
    pending = db.scalar(select(func.count(FraudReport.id)).where(FraudReport.status == ReportStatus.pending)) or 0
    return {"verified": [report_out(r) for r in verified], "pending_count": pending, "categories": sorted(CATEGORIES)}

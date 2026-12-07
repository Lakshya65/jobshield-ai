from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import audit, get_current_user
from ..models import Company, FraudReport, JobScan, ReportStatus, User
from ..schemas import CompanyVerifyIn
from ..serializers import company_out, report_out
from ..services.scan_service import upsert_company
from ..services.text_utils import normalize_company
from ..services.verification import verify_company

router = APIRouter(prefix="/api/companies", tags=["companies"])


@router.get("")
def search(q: str = Query("", max_length=100), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Company)
    if q:
        stmt = stmt.where(Company.normalized_name.like(f"%{normalize_company(q)}%") | func.lower(func.coalesce(Company.domain, "")).like(f"%{q.lower()}%"))
    items = db.scalars(stmt.order_by(Company.updated_at.desc()).limit(25)).all()
    return [company_out(c) for c in items]


@router.post("/verify")
def verify(body: CompanyVerifyIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    result = verify_company(body.name, body.website, network=True)
    company = upsert_company(db, body.name, result)
    audit(db, "company.verify", user, "company", company.id if company else None, {"website": body.website}, request)
    db.commit()
    return _detail(db, company, result)


@router.get("/{company_id}")
def get_company(company_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.get(Company, company_id)
    if not c:
        raise HTTPException(404, "Company not found")
    return _detail(db, c, None)


def _detail(db: Session, c: Company | None, result: dict | None) -> dict:
    if not c:
        raise HTTPException(422, "Company name could not be processed")
    scans = db.scalar(select(func.count(JobScan.id)).where(JobScan.company_id == c.id)) or 0
    avg = db.scalar(select(func.avg(JobScan.risk_score)).where(JobScan.company_id == c.id))
    verified = db.scalars(select(FraudReport).where(FraudReport.company_id == c.id, FraudReport.status == ReportStatus.verified)
                          .order_by(FraudReport.created_at.desc()).limit(10)).all()
    pending = db.scalar(select(func.count(FraudReport.id)).where(FraudReport.company_id == c.id, FraudReport.status == ReportStatus.pending)) or 0
    out = company_out(c)
    if result:
        out["indicators"] = [i.to_dict() for i in result["indicators"]]
    out["platform_stats"] = {"times_scanned": scans, "average_risk": round(avg, 1) if avg is not None else None}
    out["community"] = {"verified_reports": [report_out(r) for r in verified], "pending_unverified_count": pending,
                        "note": "Pending reports are unverified and are not treated as confirmed fraud."}
    return out

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import audit, get_current_user
from ..models import JobScan, OfferLetter, RiskLevel, StoredFile, User
from ..schemas import TextScanIn, UrlScanIn
from ..serializers import offer_out, scan_full, scan_summary
from ..services.documents import ExtractionError, extract_image, extract_pdf, fetch_job_page, offer_letter_findings
from ..services.scan_service import run_scan
from ..services.scoring import ScanInput

router = APIRouter(prefix="/api/scans", tags=["scans"])

PDF_MAGIC = b"%PDF"
IMAGE_MAGIC = {b"\x89PNG": "png", b"\xff\xd8\xff": "jpg", b"RIFF": "webp", b"GIF8": "gif"}


async def read_upload(file: UploadFile, kinds: set[str]) -> tuple[bytes, str]:
    data = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File too large (max {settings.max_upload_mb} MB)")
    if not data:
        raise HTTPException(400, "Empty file")
    if "pdf" in kinds and data.startswith(PDF_MAGIC):
        return data, "pdf"
    if "image" in kinds:
        for magic, ext in IMAGE_MAGIC.items():
            if data.startswith(magic):
                return data, ext
    raise HTTPException(415, f"Unsupported file type. Allowed: {', '.join(sorted(kinds))}")


CONTENT_TYPES = {"pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "webp": "image/webp", "gif": "image/gif"}


def save_upload(db: Session, owner_id: int, data: bytes, ext: str, kind: str) -> str:
    """Store an upload in the database (works on serverless hosts) and return its reference."""
    f = StoredFile(owner_id=owner_id, kind=kind, filename=f"{uuid.uuid4().hex}.{ext}", content_type=CONTENT_TYPES.get(ext, "application/octet-stream"),
                   size_bytes=len(data), data=data)
    db.add(f)
    db.flush()
    return f"db:{f.id}"


@router.post("/text", status_code=201)
def scan_text(body: TextScanIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if len((body.description or "").strip()) < 20 and not (body.company_name or body.recruiter_email or body.company_website):
        raise HTTPException(422, "Provide at least a job description (20+ characters) or company/recruiter details to analyse.")
    inp = ScanInput(text=body.description or "", title=body.job_title, company_name=body.company_name,
                    company_website=body.company_website, recruiter_name=body.recruiter_name,
                    recruiter_email=body.recruiter_email, recruiter_phone=body.recruiter_phone, salary=body.salary,
                    location=body.location, listing_url=body.listing_url, source_type=body.source_type)
    scan = run_scan(db, user, inp)
    audit(db, "scan.create", user, "job_scan", scan.id, {"source": body.source_type}, request)
    db.commit()
    return scan_full(scan)


@router.post("/url", status_code=201)
def scan_url(body: UrlScanIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    url = str(body.url)
    try:
        page = fetch_job_page(url)
    except ExtractionError as e:
        raise HTTPException(422, str(e)) from e
    st = page.get("structured") or {}
    inp = ScanInput(text=st.get("description") or page["text"], title=st.get("title") or page.get("page_title"),
                    company_name=body.company_name or st.get("company"), company_website=st.get("company_website"),
                    salary=st.get("salary"), location=st.get("location"), listing_url=page["url"], source_type="url")
    scan = run_scan(db, user, inp)
    scan.report = {**scan.report, "source": {"url": page["url"], "structured_data_found": bool(st)}}
    audit(db, "scan.create", user, "job_scan", scan.id, {"source": "url", "url": url}, request)
    db.commit()
    return scan_full(scan)


@router.post("/document", status_code=201)
async def scan_document(
    request: Request,
    file: UploadFile = File(...),
    company_name: str | None = Form(None),
    company_website: str | None = Form(None),
    recruiter_email: str | None = Form(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Offer letters (PDF) and screenshots / recruitment documents (PNG/JPG/WEBP via OCR)."""
    data, kind = await read_upload(file, {"pdf", "image"})
    try:
        if kind == "pdf":
            ext = extract_pdf(data)
            findings, doc_ind = offer_letter_findings(ext["text"], ext["metadata"])
            document = {"type": "pdf", "filename": file.filename, "page_count": ext["page_count"], "links": ext["links"], **findings}
        else:
            ext = extract_image(data)
            findings, doc_ind = offer_letter_findings(ext["text"], {})
            document = {"type": "image", "filename": file.filename, "ocr": True, **findings}
    except ExtractionError as e:
        raise HTTPException(422, str(e)) from e
    text = ext["text"]
    inp = ScanInput(text=text, title=f"{'Offer letter' if kind == 'pdf' else 'Screenshot'}: {file.filename}"[:300],
                    company_name=company_name, company_website=company_website, recruiter_email=recruiter_email,
                    source_type="pdf" if kind == "pdf" else "image", extra_indicators=doc_ind, document=document)
    scan = run_scan(db, user, inp)
    stored = save_upload(db, user.id, data, kind, "documents")
    offer = OfferLetter(user_id=user.id, job_scan_id=scan.id, original_filename=(file.filename or "upload")[:255], stored_path=stored,
                        page_count=ext.get("page_count", 1), extracted_text=text[:50000], findings=findings)
    db.add(offer)
    audit(db, "scan.document", user, "job_scan", scan.id, {"kind": kind, "filename": file.filename}, request)
    db.commit()
    return {**scan_full(scan), "offer_letter": offer_out(offer), "extracted_text": text[:5000]}


@router.get("")
def list_scans(
    page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
    risk_level: str | None = None, q: str | None = None,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    stmt = select(JobScan).where(JobScan.user_id == user.id)
    if risk_level:
        try:
            stmt = stmt.where(JobScan.risk_level == RiskLevel(risk_level))
        except ValueError as e:
            raise HTTPException(422, "Invalid risk level") from e
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(JobScan.title).like(like) | func.lower(func.coalesce(JobScan.company_name, "")).like(like))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    items = db.scalars(stmt.order_by(JobScan.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [scan_summary(s) for s in items], "total": total, "page": page, "page_size": page_size}


@router.get("/{scan_id}")
def get_scan(scan_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    scan = db.get(JobScan, scan_id)
    if not scan or (scan.user_id != user.id and user.role.value != "admin"):
        raise HTTPException(404, "Scan not found")
    return scan_full(scan)


@router.delete("/{scan_id}", status_code=204)
def delete_scan(scan_id: int, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    scan = db.get(JobScan, scan_id)
    if not scan or scan.user_id != user.id:
        raise HTTPException(404, "Scan not found")
    db.delete(scan)
    audit(db, "scan.delete", user, "job_scan", scan_id, request=request)
    db.commit()

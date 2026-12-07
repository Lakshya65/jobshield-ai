from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import audit, get_current_user
from ..models import IntegrationStatus, JobBoard, User, UserIntegration
from ..schemas import ConnectIn, IntegrationConfigIn, ManualJobIn
from ..security import encrypt_secret
from ..serializers import board_out, integration_out, job_out
from ..services.connectors.base import ImportErrorWithDetail, RawJob, parse_csv
from ..services.connectors.registry import get_connector
from ..services.notifications import notify
from ..services.scan_service import import_jobs, integration_stats, scan_jobs, sync_integration

router = APIRouter(prefix="/api/integrations", tags=["integrations"])


def _board(db: Session, slug: str) -> JobBoard:
    b = db.scalar(select(JobBoard).where(JobBoard.slug == slug))
    if not b:
        raise HTTPException(404, "Job board not found")
    if not b.is_enabled:
        raise HTTPException(403, "This integration has been disabled by an administrator")
    return b


def _integ(db: Session, user: User, board: JobBoard) -> UserIntegration | None:
    return db.scalar(select(UserIntegration).where(UserIntegration.user_id == user.id, UserIntegration.job_board_id == board.id))


def _card(db: Session, user: User, b: JobBoard) -> dict:
    integ = _integ(db, user, b)
    conn = get_connector(b.slug)
    status_label = {
        "api_available": "Supported",
        "integration_pending": "Integration Pending",
        "manual_import": "Manual Import Available",
    }[b.support_level]
    if integ and integ.status == IntegrationStatus.connected:
        status_label = "Connected"
    elif integ and integ.status == IntegrationStatus.awaiting_authorization:
        status_label = "Awaiting Authorization"
    elif integ and integ.status == IntegrationStatus.error:
        status_label = "Error"
    return {**board_out(b), "status_label": status_label, "api_configured": conn.api_configured(),
            "integration": integration_out(integ), "stats": integration_stats(db, user.id, b.id)}


@router.get("/boards")
def list_boards(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    boards = db.scalars(select(JobBoard).order_by(JobBoard.id)).all()
    return [_card(db, user, b) for b in boards]


@router.post("/{slug}/connect")
def connect(slug: str, body: ConnectIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _board(db, slug)
    conn = get_connector(slug)
    if body.method not in b.methods:
        raise HTTPException(400, f"{b.name} does not support '{body.method}'. Supported: {', '.join(b.methods)}")
    integ = _integ(db, user, b) or UserIntegration(user_id=user.id, job_board_id=b.id)
    db.add(integ)
    integ.method = body.method
    integ.last_error = None
    if body.method in ("oauth", "api"):
        if not conn.api_configured():
            # Do not pretend: record that the user wants this, but it awaits server-side authorization.
            integ.status = IntegrationStatus.awaiting_authorization
            integ.last_error = b.status_note
            audit(db, "integration.request", user, "job_board", slug, {"method": body.method}, request)
            db.commit()
            return {**_card(db, user, b), "message": f"{b.name} API access is not configured on this server. "
                                                     "Your request is recorded; use CSV or manual import meanwhile."}
        if body.api_key:
            integ.encrypted_access_token = encrypt_secret(body.api_key)
        integ.status = IntegrationStatus.connected
    elif body.method == "feed":
        if not body.feed_url:
            raise HTTPException(422, "feed_url is required for feed integrations")
        integ.feed_url = str(body.feed_url)
        integ.sync_interval_minutes = integ.sync_interval_minutes or 360
        integ.status = IntegrationStatus.connected
    else:  # csv / url: user-driven imports
        integ.status = IntegrationStatus.connected
    audit(db, "integration.connect", user, "job_board", slug, {"method": body.method}, request)
    db.commit()
    result = None
    if body.method == "feed":
        result = sync_integration(db, integ)
        db.commit()
    return {**_card(db, user, b), "sync_result": result}


@router.patch("/{slug}/config")
def configure(slug: str, body: IntegrationConfigIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _board(db, slug)
    integ = _integ(db, user, b)
    if not integ:
        raise HTTPException(404, "Integration not connected")
    data = body.model_dump(exclude_unset=True)
    if "sync_interval_minutes" in data and data["sync_interval_minutes"] is not None and not b.supports_scheduled_sync:
        raise HTTPException(400, f"{b.name} does not support scheduled synchronisation")
    if "feed_url" in data and data["feed_url"] is not None:
        data["feed_url"] = str(data["feed_url"])
    for k, v in data.items():
        setattr(integ, k, v)
    audit(db, "integration.configure", user, "job_board", slug, {k: str(v) for k, v in data.items()}, request)
    db.commit()
    return _card(db, user, b)


@router.post("/{slug}/disconnect")
def disconnect(slug: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _board(db, slug)
    integ = _integ(db, user, b)
    if not integ:
        raise HTTPException(404, "Integration not connected")
    db.delete(integ)  # tokens are deleted with the row; imported jobs are kept
    audit(db, "integration.disconnect", user, "job_board", slug, request=request)
    db.commit()
    return _card(db, user, b)


@router.post("/{slug}/sync")
def sync(slug: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _board(db, slug)
    integ = _integ(db, user, b)
    if not integ:
        raise HTTPException(404, "Integration not connected")
    res = sync_integration(db, integ)
    audit(db, "integration.sync", user, "job_board", slug, {k: v for k, v in res.items() if k != "scan"}, request)
    db.commit()
    if res.get("error"):
        raise HTTPException(422, res["error"])
    return {**_card(db, user, b), "sync_result": res}


@router.post("/{slug}/import-csv")
async def import_csv(slug: str, request: Request, file: UploadFile = File(...), auto_scan: bool = True,
                     user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _board(db, slug)
    data = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, "File too large")
    if not (file.filename or "").lower().endswith((".csv", ".txt")):
        raise HTTPException(415, "Please upload a .csv file")
    try:
        raw, warnings = parse_csv(data)
    except ImportErrorWithDetail as e:
        raise HTTPException(422, str(e)) from e
    integ = _integ(db, user, b)
    if not integ:
        integ = UserIntegration(user_id=user.id, job_board_id=b.id, method="csv", status=IntegrationStatus.connected)
        db.add(integ)
    res = import_jobs(db, user, raw, b, b.name)
    from datetime import datetime, timezone

    integ.last_sync_at = datetime.now(timezone.utc)
    scan_res = scan_jobs(db, user, res["created"]) if auto_scan and res["created"] else None
    notify(db, user, "sync", f"{b.name} import complete", f"{len(res['created'])} imported, {res['duplicates']} duplicate(s) skipped.", "/jobs")
    audit(db, "integration.import_csv", user, "job_board", slug, {"rows": len(raw), "created": len(res["created"])}, request)
    db.commit()
    return {"created": len(res["created"]), "duplicates": res["duplicates"], "warnings": warnings[:20], "scan": scan_res,
            "board": _card(db, user, b)}


@router.post("/manual-job", status_code=201)
def add_manual_job(body: ManualJobIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    board = _board(db, body.board_slug) if body.board_slug else None
    raw = RawJob(title=body.title, company_name=body.company_name, location=body.location, salary=body.salary,
                 employment_type=body.employment_type, description=body.description, listing_url=body.listing_url,
                 recruiter_email=body.recruiter_email, date_posted=body.date_posted)
    res = import_jobs(db, user, [raw], board, board.name if board else "Manual")
    if not res["created"]:
        raise HTTPException(409, "This listing was already imported")
    job = res["created"][0]
    scan_jobs(db, user, [job])
    audit(db, "job.manual_add", user, "imported_job", job.id, request=request)
    db.commit()
    db.refresh(job)
    return job_out(job)

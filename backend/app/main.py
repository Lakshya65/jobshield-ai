from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select

from .config import settings
from .database import Base, SessionLocal, engine
from .models import IntegrationStatus, UserIntegration
from .routers import admin, auth, companies, dashboard, integrations, jobs, notifications, reports, scans
from .seed import seed
from .services.ml_model import get_model

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("jobshield")


def scheduled_sync() -> None:
    """Sync feed-based integrations whose interval has elapsed."""
    from .services.scan_service import sync_integration

    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        integs = db.scalars(select(UserIntegration).where(UserIntegration.method == "feed",
                                                          UserIntegration.status.in_([IntegrationStatus.connected, IntegrationStatus.error]),
                                                          UserIntegration.sync_interval_minutes.is_not(None))).all()
        for integ in integs:
            last = integ.last_sync_at
            if last and last.tzinfo is None:
                last = last.replace(tzinfo=timezone.utc)
            if last is None or now - last >= timedelta(minutes=integ.sync_interval_minutes):
                try:
                    sync_integration(db, integ)
                    db.commit()
                except Exception:
                    db.rollback()
                    log.exception("Scheduled sync failed for integration %s", integ.id)
    finally:
        db.close()


def init_db() -> None:
    """Create tables and seed. Safe to run concurrently from several serverless instances."""
    from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError

    for attempt in range(3):
        try:
            Base.metadata.create_all(engine)
            with SessionLocal() as db:
                seed(db)
            return
        except (IntegrityError, OperationalError, ProgrammingError):
            # Another instance created the same rows/tables at the same moment; retry once it's done.
            log.warning("Database init race (attempt %s); retrying", attempt + 1)
            import time

            time.sleep(0.5)
    log.error("Database initialisation did not complete")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    get_model()
    scheduler = None
    if settings.enable_scheduler:
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(daemon=True)
        scheduler.add_job(scheduled_sync, "interval", minutes=5, id="feed-sync", max_instances=1, coalesce=True)
        scheduler.start()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(title="JobShield AI API", version="1.0.0", lifespan=lifespan,
              description="AI-powered job & internship fraud detection. Risk scores are model-generated assessments, not guarantees.")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    errors = exc.errors()
    first = errors[0] if errors else {}
    field = ".".join(str(x) for x in first.get("loc", [])[1:]) or "input"
    return JSONResponse(status_code=422, content={"detail": f"{field}: {first.get('msg', 'Invalid input')}", "errors": [
        {"loc": e.get("loc"), "msg": e.get("msg")} for e in errors]})


for r in (auth, scans, jobs, integrations, companies, reports, notifications, dashboard, admin):
    app.include_router(r.router)


@app.get("/api/health")
def health():
    m = get_model()
    return {"status": "ok", "model_loaded": m.available, "model_version": m.meta.get("version"),
            "demo_model": m.meta.get("is_demo_dataset") if m.available else None,
            "network_checks": settings.enable_network_checks, "smtp": settings.smtp_configured,
            "database": "postgresql" if settings.database_url.startswith("postgresql") else "sqlite",
            "database_is_temporary": settings.database_is_ephemeral, "max_upload_mb": settings.max_upload_mb}


@app.get("/api/cron/sync-feeds")
def cron_sync_feeds(request: Request):
    """Called by Vercel Cron (see vercel.json). Vercel sends `Authorization: Bearer <CRON_SECRET>`."""
    from fastapi import HTTPException

    if not settings.cron_secret or request.headers.get("authorization") != f"Bearer {settings.cron_secret}":
        raise HTTPException(401, "Unauthorized")
    scheduled_sync()
    return {"ok": True}

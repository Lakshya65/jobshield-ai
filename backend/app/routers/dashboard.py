from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import IntegrationStatus, JobScan, Notification, RiskLevel, User, UserIntegration
from ..serializers import notification_out, scan_summary
from ..services.ml_model import get_model

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
def dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    base = JobScan.user_id == user.id
    count = lambda *w: db.scalar(select(func.count(JobScan.id)).where(base, *w)) or 0  # noqa: E731
    by_level = {lvl.value: count(JobScan.risk_level == lvl) for lvl in RiskLevel}
    total = sum(by_level.values())
    since = datetime.now(timezone.utc) - timedelta(days=13)
    rows = db.execute(select(JobScan.created_at, JobScan.risk_level).where(base, JobScan.created_at >= since)).all()
    days = {(since + timedelta(days=i)).date().isoformat(): {"safe": 0, "suspicious": 0, "high": 0} for i in range(14)}
    for created, lvl in rows:
        d = created.date().isoformat()
        if d in days:
            key = "safe" if lvl == RiskLevel.low else "suspicious" if lvl == RiskLevel.moderate else "high"
            days[d][key] += 1
    source_rows = db.execute(select(JobScan.source_type, func.count(JobScan.id)).where(base).group_by(JobScan.source_type)).all()
    avg = db.scalar(select(func.avg(JobScan.risk_score)).where(base))
    recent = db.scalars(select(JobScan).where(base).order_by(JobScan.created_at.desc()).limit(6)).all()
    alerts = db.scalars(select(Notification).where(Notification.user_id == user.id, Notification.kind.in_(["high_risk", "suspicious"]))
                        .order_by(Notification.created_at.desc()).limit(5)).all()
    connected = db.scalar(select(func.count(UserIntegration.id)).where(UserIntegration.user_id == user.id,
                                                                       UserIntegration.status == IntegrationStatus.connected)) or 0
    model = get_model()
    return {
        "totals": {
            "scanned": total, "safe": by_level["low"], "suspicious": by_level["moderate"],
            "high_risk": by_level["high"] + by_level["very_high"], "connected_boards": connected,
            "average_risk": round(avg, 1) if avg is not None else None,
        },
        "risk_distribution": [
            {"level": "low", "label": "Low", "count": by_level["low"]},
            {"level": "moderate", "label": "Moderate", "count": by_level["moderate"]},
            {"level": "high", "label": "High", "count": by_level["high"]},
            {"level": "very_high", "label": "Very High", "count": by_level["very_high"]},
        ],
        "trend": [{"date": d, **v} for d, v in days.items()],
        "sources": [{"source": s, "count": c} for s, c in source_rows],
        "recent_scans": [scan_summary(s) for s in recent],
        "recent_alerts": [notification_out(n) for n in alerts],
        "model": {"available": model.available, "is_demo": model.meta.get("is_demo_dataset", True) if model.available else None,
                  "version": model.meta.get("version"), "algorithm": model.meta.get("algorithm")},
    }

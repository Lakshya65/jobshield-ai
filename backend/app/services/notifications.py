from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from sqlalchemy.orm import Session

from ..config import settings
from ..models import Notification, User

log = logging.getLogger(__name__)


def send_email(to: str, subject: str, body: str) -> bool:
    if not settings.smtp_configured:
        log.info("SMTP not configured; email to %s skipped: %s", to, subject)
        return False
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.smtp_from, to, subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as s:
            s.starttls()
            s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
        return True
    except (smtplib.SMTPException, OSError) as e:
        log.warning("Email send failed: %s", e)
        return False


def notify(db: Session, user: User, kind: str, title: str, message: str, link: str | None = None,
           email: bool = False) -> Notification:
    n = Notification(user_id=user.id, kind=kind, title=title, message=message, link=link)
    db.add(n)
    if email and user.profile and user.profile.email_alerts:
        send_email(user.email, f"[JobShield AI] {title}", f"{message}\n\n{settings.frontend_url}{link or ''}")
    return n

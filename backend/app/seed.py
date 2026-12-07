"""Seed job boards, an admin account and (optionally) a clearly-labelled demo account."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import ImportedJob, IntegrationStatus, JobBoard, User, UserIntegration, UserProfile, UserRole
from .security import hash_password
from .services.connectors.registry import CONNECTORS
from .services.text_utils import content_hash

log = logging.getLogger(__name__)

DEMO_EMAIL, DEMO_PASSWORD = "demo@jobshield.ai", "Demo@12345"

DEMO_JOBS = [
    dict(title="Backend Developer (Python)", company_name="Bluepeak Software", location="Pune", salary="₹12 LPA", employment_type="Full-time",
         description="Bluepeak Software is hiring a Backend Developer for our platform team in Pune. Responsibilities include designing REST APIs, "
                     "writing tests and reviewing code. Requirements: 2+ years with Python and PostgreSQL. Interview process: online assessment, "
                     "two technical rounds and an HR discussion. Apply at https://bluepeak.io/careers", listing_url="https://bluepeak.io/careers/backend"),
    dict(title="Data Entry Operator – Work From Home", company_name="Prime Work From Home Pvt", location="Remote", salary="₹45,000 per week",
         employment_type="Part-time",
         description="URGENT HIRING!!! Earn Rs 45000 per week. Simple copy paste work, only 2 hours per day. No experience needed, any graduate can apply. "
                     "Pay a refundable registration fee of Rs 1499 via Google Pay to confirm your seat. WhatsApp HR on 9812345678.",
         recruiter_email="primewfh.hr22@gmail.com"),
    dict(title="Marketing Intern", company_name="Sapphire EdTech", location="Bengaluru", salary="₹15,000/month", employment_type="Internship",
         description="Join Sapphire EdTech as a Marketing Intern. You will support the growth team with campaign research, social media content and "
                     "weekly reports. Requirements: good communication and basic Excel. Selection process: short assignment followed by an interview. "
                     "Stipend Rs 15,000 per month. Contact talent@sapphireedtech.com"),
    dict(title="Software Trainee – Direct Joining", company_name="Amazon Hiring Team", location="Hyderabad", salary="₹9 LPA",
         employment_type="Full-time",
         description="Congratulations! Your profile is selected for Software Trainee at Amazon without interview. Joining letter within 24 hours. "
                     "Security deposit of Rs 3500 for laptop is required, refundable after 3 months. Send Aadhaar and bank details to the HR desk.",
         recruiter_email="amazon.offerdesk@gmail.com"),
    dict(title="Product Analyst", company_name="Kestrel Fintech", location="Mumbai", salary=None, employment_type="Full-time",
         description="Kestrel Fintech is looking for a Product Analyst. Hiring urgently."),
    dict(title="Online Review Associate", company_name="Golden Opportunity Group", location="Remote", salary="₹2,000 daily",
         employment_type="Part-time",
         description="Part time job offer: earn Rs 2000 daily by rating products and liking YouTube videos from your mobile. Daily payment guaranteed. "
                     "Telegram @goldenopp_hr for task links."),
]


def seed(db: Session) -> None:
    for slug, conn in CONNECTORS.items():
        d = conn.definition
        b = db.scalar(select(JobBoard).where(JobBoard.slug == slug))
        if not b:
            db.add(JobBoard(slug=slug, name=d.name, website=d.website, description=d.description, support_level=d.support_level,
                            methods=d.methods, supports_scheduled_sync=d.supports_scheduled_sync, status_note=d.status_note))
        elif conn.api_configured() and b.support_level != "api_available":
            b.support_level = "api_available"
    db.flush()

    if not db.scalar(select(User).where(User.role == UserRole.admin)) and settings.admin_password:
        admin = User(email=settings.admin_email.lower(), full_name="Platform Admin", hashed_password=hash_password(settings.admin_password),
                     role=UserRole.admin)
        admin.profile = UserProfile()
        db.add(admin)
        log.warning("Created admin account %s", settings.admin_email)
    elif not settings.admin_password:
        log.warning("ADMIN_PASSWORD not set: no admin account created")

    if settings.seed_demo and not db.scalar(select(User).where(User.email == DEMO_EMAIL)):
        demo = User(email=DEMO_EMAIL, full_name="Demo Student", hashed_password=hash_password(DEMO_PASSWORD))
        demo.profile = UserProfile(institution="Demo University", headline="Final-year B.Tech (demo account)", location="Pune")
        db.add(demo)
        db.flush()
        other = db.scalar(select(JobBoard).where(JobBoard.slug == "other"))
        db.add(UserIntegration(user_id=demo.id, job_board_id=other.id, method="csv", status=IntegrationStatus.connected,
                               last_sync_at=datetime.now(timezone.utc)))
        now = datetime.now(timezone.utc)
        for i, j in enumerate(DEMO_JOBS):
            db.add(ImportedJob(user_id=demo.id, job_board_id=other.id, source_label="Demo data", is_demo=True,
                               content_hash=content_hash(j["title"], j["company_name"], j["description"], j.get("listing_url")),
                               date_posted=now - timedelta(days=i), external_id=f"demo-{i}", **j))
    db.commit()

"""Pydantic request schemas (validation) and lightweight response models."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, HttpUrl, field_validator


# ---------------------------------------------------------------- auth
class RegisterIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        if not any(c.isdigit() for c in v) or not any(c.isalpha() for c in v):
            raise ValueError("Password must contain at least one letter and one number")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=10)
    new_password: str = Field(min_length=8, max_length=128)


class GoogleLoginIn(BaseModel):
    credential: str


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class ProfileUpdateIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    headline: str | None = Field(default=None, max_length=200)
    institution: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    email_alerts: bool | None = None
    alert_threshold: int | None = Field(default=None, ge=0, le=100)
    risk_thresholds: dict[str, int] | None = None

    @field_validator("risk_thresholds")
    @classmethod
    def valid_thresholds(cls, v: dict[str, int] | None) -> dict[str, int] | None:
        if v is None:
            return v
        m, h, vh = v.get("moderate"), v.get("high"), v.get("very_high")
        if None in (m, h, vh) or not (0 < m < h < vh <= 100):
            raise ValueError("Thresholds must satisfy 0 < moderate < high < very_high <= 100")
        return {"moderate": m, "high": h, "very_high": vh}


# ---------------------------------------------------------------- scanning
class TextScanIn(BaseModel):
    job_title: str | None = Field(default=None, max_length=300)
    description: str = Field(default="", max_length=50000)
    company_name: str | None = Field(default=None, max_length=200)
    company_website: str | None = Field(default=None, max_length=500)
    recruiter_name: str | None = Field(default=None, max_length=150)
    recruiter_email: str | None = Field(default=None, max_length=255)
    recruiter_phone: str | None = Field(default=None, max_length=40)
    salary: str | None = Field(default=None, max_length=120)
    location: str | None = Field(default=None, max_length=200)
    listing_url: str | None = Field(default=None, max_length=1000)
    source_type: str = Field(default="text", pattern="^(text|message|url)$")


class UrlScanIn(BaseModel):
    url: HttpUrl
    company_name: str | None = None


# ---------------------------------------------------------------- integrations
class ConnectIn(BaseModel):
    method: str = Field(pattern="^(oauth|api|feed|csv|url)$")
    feed_url: HttpUrl | None = None
    api_key: str | None = Field(default=None, max_length=500)


class IntegrationConfigIn(BaseModel):
    auto_scan: bool | None = None
    sync_interval_minutes: int | None = Field(default=None, ge=15, le=10080)
    feed_url: HttpUrl | None = None


class ManualJobIn(BaseModel):
    title: str = Field(min_length=2, max_length=300)
    company_name: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=200)
    salary: str | None = Field(default=None, max_length=120)
    employment_type: str | None = Field(default=None, max_length=60)
    description: str = Field(default="", max_length=50000)
    listing_url: str | None = Field(default=None, max_length=1000)
    recruiter_email: str | None = Field(default=None, max_length=255)
    date_posted: datetime | None = None
    board_slug: str | None = None


# ---------------------------------------------------------------- companies & reports
class CompanyVerifyIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    website: str | None = Field(default=None, max_length=500)


class ReportReviewIn(BaseModel):
    status: str = Field(pattern="^(verified|rejected|pending)$")
    admin_notes: str | None = Field(default=None, max_length=2000)


class BoardAdminUpdateIn(BaseModel):
    is_enabled: bool | None = None
    support_level: str | None = Field(default=None, pattern="^(api_available|integration_pending|manual_import)$")
    status_note: str | None = Field(default=None, max_length=1000)


class UserAdminUpdateIn(BaseModel):
    is_active: bool | None = None
    role: str | None = Field(default=None, pattern="^(user|admin)$")

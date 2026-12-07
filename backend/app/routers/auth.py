from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import audit, get_current_user
from ..models import User, UserProfile
from ..schemas import (
    ChangePasswordIn,
    ForgotPasswordIn,
    GoogleLoginIn,
    LoginIn,
    ProfileUpdateIn,
    RegisterIn,
    ResetPasswordIn,
)
from ..security import create_access_token, generate_reset_token, hash_password, hash_token, verify_password
from ..serializers import user_out
from ..services.notifications import notify, send_email

router = APIRouter(prefix="/api/auth", tags=["auth"])
log = logging.getLogger(__name__)


def _token_response(user: User) -> dict:
    return {"access_token": create_access_token(str(user.id), user.role.value), "token_type": "bearer", "user": user_out(user)}


@router.post("/register", status_code=201)
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    user = User(email=email, full_name=body.full_name.strip(), hashed_password=hash_password(body.password))
    user.profile = UserProfile()
    db.add(user)
    db.flush()
    notify(db, user, "system", "Welcome to JobShield AI", "Start by scanning a job or connecting your job boards.", "/scan")
    audit(db, "user.register", user, "user", user.id, request=request)
    db.commit()
    return _token_response(user)


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.hashed_password):
        audit(db, "user.login_failed", None, "user", None, {"email": body.email.lower()}, request)
        db.commit()
        raise HTTPException(401, "Incorrect email or password")
    if not user.is_active:
        raise HTTPException(403, "This account has been deactivated")
    user.last_login = datetime.now(timezone.utc)
    audit(db, "user.login", user, "user", user.id, request=request)
    db.commit()
    return _token_response(user)


@router.get("/config")
def auth_config():
    return {"google_enabled": bool(settings.google_client_id), "google_client_id": settings.google_client_id,
            "smtp_enabled": settings.smtp_configured}


@router.post("/google")
def google_login(body: GoogleLoginIn, request: Request, db: Session = Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(400, "Google sign-in is not configured on this server")
    try:
        r = httpx.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": body.credential}, timeout=8)
        info = r.json()
    except httpx.HTTPError as e:
        raise HTTPException(502, "Could not verify Google credential") from e
    if r.status_code != 200 or info.get("aud") != settings.google_client_id or info.get("email_verified") not in ("true", True):
        raise HTTPException(401, "Invalid Google credential")
    email = info["email"].lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        user = User(email=email, full_name=info.get("name") or email.split("@")[0], auth_provider="google")
        user.profile = UserProfile()
        db.add(user)
        db.flush()
    user.last_login = datetime.now(timezone.utc)
    audit(db, "user.login_google", user, "user", user.id, request=request)
    db.commit()
    return _token_response(user)


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordIn, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    resp = {"message": "If an account exists for this email, a reset link has been sent."}
    if user and user.is_active:
        raw, hashed = generate_reset_token()
        user.reset_token_hash = hashed
        user.reset_token_expires = datetime.now(timezone.utc) + timedelta(minutes=30)
        link = f"{settings.frontend_url}/reset-password?token={raw}"
        sent = send_email(user.email, "Reset your JobShield AI password", f"Reset your password (valid 30 minutes):\n{link}")
        audit(db, "user.password_reset_requested", user, "user", user.id, request=request)
        db.commit()
        if not sent and settings.env == "development":
            # Development only: no SMTP configured, so return the link for testing.
            log.warning("DEV reset link for %s: %s", user.email, link)
            resp["dev_reset_link"] = link
    return resp


@router.post("/reset-password")
def reset_password(body: ResetPasswordIn, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.reset_token_hash == hash_token(body.token)))
    expires = user.reset_token_expires if user else None
    if expires and expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if not user or not expires or expires < datetime.now(timezone.utc):
        raise HTTPException(400, "Reset link is invalid or has expired")
    user.hashed_password = hash_password(body.new_password)
    user.reset_token_hash = None
    user.reset_token_expires = None
    audit(db, "user.password_reset", user, "user", user.id, request=request)
    db.commit()
    return {"message": "Password updated. You can now sign in."}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_out(user)


@router.patch("/me")
def update_me(body: ProfileUpdateIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.merge(user)
    if not user.profile:
        user.profile = UserProfile()
    data = body.model_dump(exclude_unset=True)
    if "full_name" in data:
        user.full_name = data.pop("full_name").strip()
    for k, v in data.items():
        setattr(user.profile, k, v)
    audit(db, "user.profile_update", user, "user", user.id, {"fields": list(body.model_dump(exclude_unset=True))}, request)
    db.commit()
    return user_out(user)


@router.post("/change-password")
def change_password(body: ChangePasswordIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.merge(user)
    if user.hashed_password and not verify_password(body.current_password, user.hashed_password):
        raise HTTPException(400, "Current password is incorrect")
    user.hashed_password = hash_password(body.new_password)
    audit(db, "user.password_change", user, "user", user.id, request=request)
    db.commit()
    return {"message": "Password changed"}

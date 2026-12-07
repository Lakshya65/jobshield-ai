"""Application configuration loaded from environment variables / .env."""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv() -> None:
    env_file = BASE_DIR / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()


def _normalize_db_url(url: str) -> str:
    """Accept postgres:// URLs as issued by Neon / Vercel Marketplace and point them at psycopg2."""
    if url.startswith("postgres://"):
        url = "postgresql+psycopg2://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


class Settings:
    def __init__(self) -> None:
        self.app_name: str = "JobShield AI"
        # Vercel sets VERCEL=1 in its build and runtime environments.
        self.on_vercel: bool = os.getenv("VERCEL") == "1"
        self.env: str = os.getenv("APP_ENV", "production" if self.on_vercel else "development")
        # PostgreSQL is the production target (Neon on Vercel injects DATABASE_URL / POSTGRES_URL).
        # Without one, SQLite is used: a local file in development, /tmp on Vercel (temporary!).
        default_sqlite = "sqlite:////tmp/jobshield.db" if self.on_vercel else f"sqlite:///{BASE_DIR / 'jobshield.db'}"
        self.database_url: str = _normalize_db_url(
            os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or default_sqlite
        )
        self.database_is_ephemeral: bool = self.on_vercel and self.database_url.startswith("sqlite")
        self.secret_key: str | None = os.getenv("SECRET_KEY")
        if not self.secret_key:
            if self.env == "production":
                raise RuntimeError("SECRET_KEY environment variable must be set in production.")
            self.secret_key = "dev-insecure-change-me-please-32chars!!"
        # Fernet key for encrypting third-party tokens. Generate with:
        #   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
        self.token_encryption_key: str | None = os.getenv("TOKEN_ENCRYPTION_KEY")
        self.access_token_minutes: int = int(os.getenv("ACCESS_TOKEN_MINUTES", "720"))
        self.cors_origins: list[str] = [
            o.strip()
            for o in os.getenv(
                "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
            ).split(",")
            if o.strip()
        ]
        # Kept for backwards compatibility; uploaded files are now stored in the database.
        self.upload_dir: Path = Path(os.getenv("UPLOAD_DIR", "/tmp/jobshield-uploads" if self.on_vercel else str(BASE_DIR / "uploads")))
        # Vercel Functions accept request bodies up to 4.5 MB by default.
        self.max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "4"))
        self.model_dir: Path = Path(os.getenv("MODEL_DIR", str(BASE_DIR / "ml" / "artifacts")))
        # Network checks (HTTPS, WHOIS, URL fetch). Disable for offline demos / tests.
        self.enable_network_checks: bool = os.getenv("ENABLE_NETWORK_CHECKS", "true").lower() == "true"
        self.http_timeout: float = float(os.getenv("HTTP_TIMEOUT", "6"))
        # SMTP (optional)
        self.smtp_host: str | None = os.getenv("SMTP_HOST")
        self.smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
        self.smtp_user: str | None = os.getenv("SMTP_USER")
        self.smtp_password: str | None = os.getenv("SMTP_PASSWORD")
        self.smtp_from: str = os.getenv("SMTP_FROM", "JobShield AI <no-reply@jobshield.local>")
        # Google OAuth (optional)
        self.google_client_id: str | None = os.getenv("GOOGLE_CLIENT_ID")
        # Seed demo data on first start
        self.seed_demo: bool = os.getenv("SEED_DEMO", "true").lower() == "true"
        self.admin_email: str = os.getenv("ADMIN_EMAIL", "admin@jobshield.ai")
        # In production an admin account is only created when ADMIN_PASSWORD is set explicitly,
        # so a public deployment never has a known default admin password.
        self.admin_password: str | None = os.getenv("ADMIN_PASSWORD") or (None if self.env == "production" else "Admin@12345")
        vercel_url = os.getenv("VERCEL_PROJECT_PRODUCTION_URL") or os.getenv("VERCEL_URL")
        self.frontend_url: str = os.getenv("FRONTEND_URL") or (f"https://{vercel_url}" if vercel_url else "http://localhost:5173")
        # Serverless platforms can't run a background scheduler; Vercel Cron calls /api/cron/sync-feeds instead.
        self.enable_scheduler: bool = os.getenv("ENABLE_SCHEDULER", "false" if self.on_vercel else "true").lower() == "true"
        self.cron_secret: str | None = os.getenv("CRON_SECRET")

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host and self.smtp_user and self.smtp_password)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

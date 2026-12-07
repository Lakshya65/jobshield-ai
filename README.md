# JobShield AI

**Your AI Shield Against Fake Jobs & Internship Scams.**

JobShield AI is a full-stack web application that helps students, freshers and job seekers spot fraudulent job postings, fake internships, suspicious recruiters and fake offer letters. It gives every listing a **0–100 fraud risk score** and explains the reasons behind it.

> Risk scores are **model-generated assessments, not guarantees**. The app says this wherever it shows a score.

---

## 1. Features

| Area | What it does |
|---|---|
| **AI Job Scanner** | Accepts a pasted job description, a WhatsApp/Telegram message, a listing URL, a PDF offer letter or a screenshot (OCR). You can also add company and recruiter details. |
| **Explainable risk report** | Shows the overall score, risk level, ML probability and confidence, fraud indicators with matched phrases, suspicious keywords, payment-request detection, salary sanity check, company/domain checks, recruiter email authenticity, missing information, an AI explanation and recommended safety actions. |
| **My Job Boards** | Integration cards for LinkedIn, Indeed, Internshala, Superset and Other Portals. Each card shows its *real* status (Connected / Integration Pending / Manual Import Available / Awaiting Authorization), import and scan counts, configure, disconnect and sync. |
| **Unified Job Monitor** | Lists every imported job with filters (risk, platform, location, type), search, sorting (highest/lowest risk, recently posted, company) and **Scan All New Jobs**. Duplicates are blocked using content hashes and external IDs. |
| **Offer Letter Scanner** | Extracts PDF text with PyMuPDF. Flags registration, security-deposit, joining and training fees, upfront bonds, payment deadlines, and requests for OTPs, bank details or ID documents. |
| **Company Verification** | Checks for brand impersonation (well-known employer on a non-official domain), name/domain consistency, suspicious domain patterns, HTTPS reachability and WHOIS domain age. Every result shows its source. |
| **Community Reporting** | Users can report a job or recruiter and attach evidence files. An admin verifies or rejects each report. **Only verified reports** are shown as warnings or affect scores. |
| **Notifications** | In-app alerts for high-risk scans, suspicious imports, sync results and finished scans. Email alerts work if SMTP is configured. |
| **Admin Console** | Shows users, scans, suspicious listings, integration activity, report review, ML model metrics and version history, integration management and the audit log. |
| **Auth** | JWT login, registration, forgot/reset password, Google sign-in (if configured), profile settings, configurable risk thresholds, and two roles: **User** and **Admin**. |

### Honesty rules built into the code
- No unauthorised scraping, credential collection or automated login. URL fetching respects `robots.txt` and refuses LinkedIn, Indeed, Naukri, Glassdoor, Internshala and Superset outright.
- An integration is **never shown as connected** without real authorisation. If the server has no partner API credentials, an OAuth or API request is stored as *Awaiting Authorization*.
- A missing value or a new domain **can never push a score above 45** (Moderate). Only strong evidence can make a listing High risk.
- If no ML model is loaded, scans are labelled **"Preliminary rule-based analysis"**. If the model was trained on the bundled synthetic data, every report and the dashboard say **"Demo model"**.
- Landing-page statistics and testimonials are labelled **demo data**.
- Job-board passwords are never stored. Third-party tokens are encrypted with Fernet.

---

## 2. Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide icons, Recharts, React Router, react-hot-toast
- **Design:** Apple-inspired light interface: San Francisco via the system font stack (`-apple-system`, `BlinkMacSystemFont`), so Mac, iPhone and iPad users see Apple's own font. Other devices get a self-hosted copy of Inter (`@fontsource-variable/inter`), the closest openly licensed match. SF Pro itself isn't bundled because Apple's licence only allows its use for Apple-platform UI. The design also uses pill buttons in Apple blue, frosted-glass navigation, iOS switches and segmented controls, and Apple system colours for risk levels.
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2, JWT (python-jose), bcrypt, APScheduler
- **Database:** PostgreSQL (SQLite works automatically for quick local runs)
- **AI/ML:** scikit-learn (TF-IDF + Logistic Regression / Random Forest), XGBoost, occlusion-based explanations, rule engine
- **Documents & web:** PyMuPDF, Tesseract OCR (pytesseract), BeautifulSoup, httpx, python-whois

---

## 3. Quick start (local development)

### Prerequisites
Python 3.11+, Node 20+, and optionally PostgreSQL 14+ and Tesseract (for screenshot OCR).

### Backend
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt     # requirements.txt alone is the lean runtime set used on Vercel
cp .env.example .env          # edit it; delete the DATABASE_URL line to use SQLite
# A trained demo model is already included in ml/artifacts/. To regenerate it:
#   python ml/generate_demo_dataset.py && python ml/train.py
uvicorn app.main:app --reload --port 8000
```
Interactive API docs: http://localhost:8000/docs

### Frontend
```bash
cd frontend
npm install
npm run dev                    # http://localhost:5173 (proxies /api to :8000)
```

### Default accounts (created on first start)
| Role | Email | Password |
|---|---|---|
| Admin | `admin@jobshield.ai` | `Admin@12345` (change via `ADMIN_PASSWORD`) |
| Demo student | `demo@jobshield.ai` | `Demo@12345` (has 6 labelled demo listings; disable with `SEED_DEMO=false`) |

### Deploy on Vercel
See **[DEPLOY_VERCEL.md](DEPLOY_VERCEL.md)**: one project with the React app and the FastAPI API, Neon Postgres, about 10 minutes.

### Docker (PostgreSQL + API + web)
```bash
cp backend/.env.example backend/.env
docker compose up --build        # web: http://localhost:8080   api: http://localhost:8000
```

### Try it
1. Sign in as the demo student, open **Job Monitor** and click **Scan All New Jobs**.
2. In **My Job Boards**, use **Import CSV** with `sample_data/sample_jobs.csv`.
3. In **Offer Letter Scanner**, upload `sample_data/sample_fake_offer_letter.pdf`.
4. In **AI Job Scanner**, click *Load a sample scam message*.
5. Create a community report, then sign in as admin and verify it under **Admin → Report review**.

---

## 4. The fraud-detection engine

```
               ┌──────────────── ML text classifier (TF-IDF → LR / RF / XGBoost) ──┐
input text ──► ├──────────────── Rule engine (payment, OTP, guarantees, tasks, …) ──┤──► weighted combination ──► 0–100 score
 + company     ├──────────────── Salary sanity (normalised to ₹/month) ────────────┤    + strong-evidence floor      + level
 + recruiter   ├──────────────── Company / domain / recruiter verification ────────┤    + weak-only cap (≤45)        + explanation
 + documents   └──────────────── Document clauses + verified community reports ────┘                                 + recommendations
```

- **Weights:** ML 45% · rules 35% · verification 20%. Without a model: rules 70% · verification 30%.
- **Strong-evidence floor:** a direct payment demand, OTP/bank-detail request, task scam, brand impersonation or admin-verified report sets a minimum score of 60 (higher if several apply).
- **Weak-only cap:** if the only signals are missing details or domain characteristics, the score cannot go above 45.
- **Explainability:** each rule stores its points, explanation and matched phrases. ML explanations use occlusion: each term is removed in turn and the change in fraud probability is measured. This works for any of the model types.
- **Thresholds:** the defaults are 0–29 Low, 30–59 Moderate, 60–79 High and 80–100 Very High. Each user can change them in **Settings**.
- Every scan saves its full breakdown in `job_scans.report` (JSON) and an entry in `scan_history`.

### Training on real data (recommended for your project report)
The bundled model was trained on **template-generated synthetic data**, so its metrics are illustrative only. For real results, retrain on the public **EMSCAD** dataset (*Employment Scam Aegean Dataset*, available on Kaggle as `fake_job_postings.csv`, ~17.9k postings):

```bash
python ml/train.py --dataset path/to/fake_job_postings.csv --dataset-name EMSCAD
```
`train.py` detects the EMSCAD columns automatically. It compares Logistic Regression, Random Forest and XGBoost on a stratified hold-out split and saves the best model with its metrics. Afterwards, click **Admin → Reload model**. The demo-model banners then disappear by themselves.

**Adding BERT later:** implement a class with the same `predict(text) -> MLResult` contract as `FraudTextModel` in `app/services/ml_model.py` (e.g. a fine-tuned DistilBERT via `transformers`) and return it from `get_model()`.

---

## 5. Job-board integrations: what is realistic

| Platform | Status in app | Why |
|---|---|---|
| LinkedIn | Integration Pending | Job APIs are restricted to approved partners, and the terms prohibit scraping. |
| Indeed | Integration Pending | Job-search API access requires partner approval. |
| Internshala | Manual Import Available | No public listings API. |
| Superset | Manual Import Available | Accessed through your institution; no public API. |
| Other Job Portals | Supported | Public RSS/Atom/JSON job feeds with scheduled sync, CSV import and manual URLs. |

Platform API policies change. Check each platform's current developer terms before you claim support. Admins can update support level and status notes in **Admin → Integrations**.

To add a real API once you have access: set the credentials in `.env` (see `api_env_vars` in `services/connectors/registry.py`), implement `fetch_api()` for that connector, and the card becomes **Supported**. Imported jobs follow the same path as everything else: dedupe, scan, notify.

---

## 6. Database schema (14 tables)

`users`, `user_profiles`, `job_boards`, `user_integrations`, `imported_jobs`, `job_scans`, `fraud_reports`, `companies`, `recruiters`, `offer_letters`, `notifications`, `scan_history`, `model_versions`, `audit_logs`

All tables have foreign keys with sensible `ON DELETE` rules, indexes on the columns used for lookups and filters, and `created_at`/`updated_at` timestamps. There is a unique `(user_id, content_hash)` constraint for de-duplication. The models are in `backend/app/models.py`. Tables are created on startup. For production schema changes, add Alembic (`alembic init` and point it to `Base.metadata`).

---

## 7. API overview

| Prefix | Endpoints |
|---|---|
| `/api/auth` | `register`, `login`, `google`, `forgot-password`, `reset-password`, `me` (GET/PATCH), `change-password`, `config` |
| `/api/scans` | `POST text`, `POST url`, `POST document` (PDF/image), `GET /`, `GET /{id}`, `DELETE /{id}` |
| `/api/jobs` | `GET /` (filters + sort + pagination), `GET facets`, `POST scan-new`, `POST /{id}/scan`, `DELETE /{id}` |
| `/api/integrations` | `GET boards`, `POST /{slug}/connect`, `PATCH /{slug}/config`, `POST /{slug}/disconnect`, `POST /{slug}/sync`, `POST /{slug}/import-csv`, `POST manual-job` |
| `/api/companies` | `GET /?q=`, `POST verify`, `GET /{id}` |
| `/api/reports` | `POST /` (multipart with evidence), `GET mine`, `GET community` |
| `/api/notifications` | `GET /`, `POST /{id}/read`, `POST read-all`, `DELETE /{id}` |
| `/api/dashboard` | `GET /` |
| `/api/admin` | `stats`, `model`, `model/reload`, `users`, `reports` (review), `boards`, `activity`, evidence download |

---

## 8. Security notes
- Passwords are hashed with bcrypt. JWTs are signed with `SECRET_KEY` (always set a strong one).
- Password-reset tokens are random, stored only as SHA-256 hashes, single-use and valid for 30 minutes. The development-only reset link is hidden when `APP_ENV=production`.
- Third-party tokens are Fernet-encrypted (`TOKEN_ENCRYPTION_KEY`) and deleted on disconnect.
- Uploads are checked by magic bytes and size (10 MB default), stored under random names, and served to admins only through an authorised endpoint.
- Role-based access is enforced on the server. Users can only see their own scans, jobs and notifications.
- Every sensitive action is written to `audit_logs`.

---

## 9. Tests
```bash
cd backend && pytest -q
# against PostgreSQL:
DATABASE_URL=postgresql+psycopg2://user:pass@localhost:5432/jobshield_test pytest -q
```
The 17 end-to-end tests cover auth and password reset, thresholds, scam vs. legitimate scoring, the weak-signal cap, PDF offer letters, refusal of blocked URL hosts, integration honesty (OAuth without credentials ≠ connected), CSV import with de-duplication, feed parsing, the community report → admin verify → score impact flow, company verification, the dashboard and demo seeding. They also check that files are stored in the database, that the cron endpoint needs its secret, that production settings are safe, and that the NumPy model runtime matches scikit-learn. All tests pass on SQLite and on PostgreSQL 16, and with both the full and the lean (Vercel) dependency sets.

---

## 10. Project structure
```
jobshield-ai/
├── backend/
│   ├── app/
│   │   ├── main.py               FastAPI app, startup, scheduler
│   │   ├── models.py             14 SQLAlchemy tables
│   │   ├── schemas.py            Pydantic validation
│   │   ├── routers/              auth, scans, jobs, integrations, companies, reports, notifications, dashboard, admin
│   │   └── services/
│   │       ├── scoring.py        combined explainable scoring
│   │       ├── rules.py          fraud rules, salary & completeness analysis
│   │       ├── ml_model.py       model loading, prediction, occlusion explanations
│   │       ├── verification.py   company/domain/recruiter checks
│   │       ├── documents.py      PDF, OCR, authorised web-page parsing
│   │       ├── scan_service.py   persistence, imports, dedupe, sync, alerts
│   │       └── connectors/       per-platform integration definitions + CSV/feed parsers
│   ├── ml/                       dataset generator, training script, model artifacts
│   └── tests/
├── frontend/src/
│   ├── components/               Sidebar, Navbar, JobCard, RiskScoreBadge, RiskScoreChart, IntegrationCard,
│   │                             JobScannerForm, AnalysisReport, CompanyVerificationCard, NotificationPanel,
│   │                             AdminStatsCard, LoadingSkeleton, ui/
│   └── pages/                    Landing, Auth, Dashboard, Scanner, ReportPage, History, Jobs, JobBoards,
│                                 OfferLetter, Companies, Community, Notifications, Settings, Admin, InfoPage
├── sample_data/                  sample CSV + fictional fake offer letter PDF
└── docker-compose.yml
```

## 11. Limitations & future work
- Retrain on EMSCAD plus India-specific scam data (WhatsApp/Telegram task scams are under-represented in EMSCAD).
- Fine-tuned transformer (DistilBERT/IndicBERT) behind the same `predict()` interface.
- Optional LLM-written explanations generated from the stored evidence.
- Official partner integrations once API access is granted.
- Alembic migrations, rate limiting, and object storage (S3) for uploads in production.

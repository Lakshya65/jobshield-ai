# Deploying JobShield AI on Vercel

The project is ready for Vercel. `vercel.json` deploys the React frontend and the FastAPI backend
together as one project using **Vercel Services** (currently in Beta, available on all plans):

| Path | Served by |
|---|---|
| `/api/*` | FastAPI (Python 3.12 Vercel Function, `backend/app/main.py`) |
| everything else | Vite build of the React app (with single-page-app fallback to `index.html`) |

A local `vercel build` of this exact configuration completes successfully.

You need a free **Vercel account** and **Node.js 20+** on your computer. It takes about 10 minutes.

---

## Option A: deploy from your computer with the Vercel CLI (recommended)

Open a terminal in the unzipped `jobshield-ai` folder (the one that contains `vercel.json`).

### 1. Sign in and create the project
```bash
npx vercel login          # opens your browser to sign in
npx vercel link           # "Set up and link?" → Yes, create a new project called jobshield-ai
```
Accept the defaults. Vercel reads the build settings from `vercel.json`.

### 2. Add a Postgres database (free)
1. Open https://vercel.com/dashboard and select the **jobshield-ai** project.
2. Go to **Storage → Create Database → Neon (Serverless Postgres)** and choose the free plan.
3. Connect it to the project for **Production** and **Preview**.

This adds `DATABASE_URL` to the project automatically. The app converts the `postgres://` URL it
receives, creates its tables and seeds the demo data on first start.

> Without a database the app still runs, but it falls back to a temporary SQLite file and **all data
> is lost whenever Vercel restarts the function**. The Admin Console shows a red warning in that case.

### 3. Add the required secrets
Generate a random value (run it once per secret):
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```
Then add each variable and paste its value when prompted:
```bash
npx vercel env add SECRET_KEY production       # random value: signs login tokens (required)
npx vercel env add ADMIN_PASSWORD production   # a strong password you choose for admin@jobshield.ai
npx vercel env add CRON_SECRET production      # random value: protects the daily feed-sync job
```
Repeat with `preview` instead of `production` if you also want preview deployments to work.

| Variable | Required | Purpose |
|---|---|---|
| `SECRET_KEY` | **Yes** | The API refuses to start in production without it. |
| `ADMIN_PASSWORD` | Recommended | Without it, no admin account is created. There's never a default admin password online. |
| `CRON_SECRET` | Recommended | Vercel Cron sends it to `/api/cron/sync-feeds`. |
| `DATABASE_URL` | Added by Neon | Postgres connection string (`POSTGRES_URL` also works). |
| `ADMIN_EMAIL` | Optional | Defaults to `admin@jobshield.ai`. |
| `SEED_DEMO` | Optional | `false` hides the demo student account and demo listings. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Optional | Needed for password-reset and alert emails. |
| `GOOGLE_CLIENT_ID` | Optional | Enables "Sign in with Google". Add your Vercel domain to the OAuth client's authorised origins. |
| `TOKEN_ENCRYPTION_KEY` | Optional | Fernet key for job-board tokens; derived from `SECRET_KEY` if unset. |

### 4. Deploy
```bash
npx vercel --prod
```
The command prints your live URL, for example `https://jobshield-ai.vercel.app`.

### 5. Check it
- Open `https://<your-url>/api/health`. You should see `"status":"ok"` and `"database":"postgresql"`.
- Sign in as **admin@jobshield.ai** with your `ADMIN_PASSWORD`, or as the demo student
  **demo@jobshield.ai / Demo@12345**.

To redeploy after changes, run `npx vercel --prod` again.

---

## Option B: deploy from GitHub
1. Push the `jobshield-ai` folder to a GitHub repository. `.gitignore` already excludes build output, databases and `.env`.
2. On https://vercel.com/new, **Import** the repository. Keep the root directory as the repository root (where `vercel.json` is).
3. Do steps 2 and 3 from Option A in the dashboard (**Settings → Environment Variables**), then click **Redeploy**.

After that, every push to `main` deploys automatically.

---

## What's different on Vercel
| Feature | On Vercel |
|---|---|
| ML model | Served by a NumPy-only runtime (`ml/artifacts/linear_model.json`) with predictions identical to the scikit-learn model. scikit-learn + SciPy don't fit the serverless size limit. After retraining with `python ml/train.py`, commit both files in `ml/artifacts/`. |
| Uploaded files | Stored in Postgres (`stored_files` table), max **4 MB** per file (Vercel's request-size limit). |
| Screenshot OCR | **Not available**: Vercel functions have no Tesseract binary. PDF offer letters work fully. The app tells users to paste the text instead. |
| Feed auto-sync | A Vercel Cron job calls `/api/cron/sync-feeds` once a day at 02:30 UTC (Hobby plan cron limit). Shorter intervals need the Pro plan; edit `schedule` in `vercel.json`. |
| WHOIS / HTTPS checks | Run live. If a WHOIS server is unreachable, the report shows "unavailable" instead of guessing. |
| Cold starts | The first request after a period of inactivity takes a few seconds. |

## Troubleshooting
- **API returns 500 right after deploy:** check **Deployments → Functions → Logs**. `SECRET_KEY environment variable must be set` means step 3 was missed. Add it and redeploy.
- **Build error mentioning `services`:** Services is a Beta feature. Make sure the Vercel CLI is current (`npx vercel@latest --prod`).
- **Admin can't sign in:** the admin account is created on first start only if `ADMIN_PASSWORD` was set then. Set it and redeploy. If a database already has an admin, the existing password stays.
- **Function size errors:** don't add scikit-learn, pandas or xgboost to `backend/requirements.txt`. They belong in `requirements-dev.txt`.

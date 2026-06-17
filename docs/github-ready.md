# GitHub Readiness

This repository is ready to push to GitHub as application source code.

## Do Not Commit Secrets

Local files such as `backend/.env`, logs, Playwright reports, and `node_modules/` are ignored by `.gitignore`.

Before the first push, confirm no secret files are staged:

```bash
git status --short
git check-ignore backend/.env
```

If `backend/.env` was ever added manually, untrack it before pushing:

```bash
git rm --cached backend/.env
```

## First Push

```bash
git init
git add .
git commit -m "Prepare TradeOS for GitHub CI"
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

## CI

GitHub Actions workflow:

```text
.github/workflows/ci.yml
```

The workflow provisions PostgreSQL and Redis services, creates a CI `.env`, runs Alembic migrations, runs backend tests, runs frontend syntax checks, installs Playwright Chromium, and runs browser E2E.

## Deployment Later

For deployment, keep secrets in the hosting provider's environment variables, not in GitHub source files.

Important production values:

```text
ENVIRONMENT=production
JWT_SECRET=<strong random secret>
DATABASE_URL=<managed postgres url>
REDIS_URL=<upstash rediss url>
RATE_LIMIT_BACKEND=redis
AI_RATE_LIMIT_BACKEND=redis
JOB_QUEUE_BACKEND=redis
AUTH_COOKIE_SECURE=true
CSRF_COOKIE_SECURE=true
CORS_ORIGINS=https://your-frontend-domain
```

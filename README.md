# Digital NCD Clinic Platform

An academic, single-clinic web application for patient and provider workflows. It includes appointment requests and review, neutral NCD screening records, follow-up tracking, role-based dashboards, notifications, and account settings.

> **Project boundary:** This is a demonstration application, not a production clinical record system. It does not provide diagnoses, risk scores, or treatment advice. Use fictional data only.

## Contents

- [Features](#features)
- [Technology](#technology)
- [Run locally](#run-locally)
- [Provider demo setup](#provider-demo-setup)
- [Run checks](#run-checks)
- [Configuration](#configuration)
- [Data and security](#data-and-security)
- [Project documents](#project-documents)

## Features

### Patient workspace

- Register and manage a patient account.
- Find a specialist and request appointments.
- Review all upcoming appointments, provider suggestions, screening history, and follow-ups.
- Respond to alternate appointment time suggestions from the dashboard.
- Read in-app notifications and manage account settings.

### Provider workspace

- Review, accept, decline, or suggest a different time for appointment requests.
- View today's and upcoming appointments, recent history, and follow-up work.
- Manage patient records and capture neutral screening observations.
- Search worklists and update follow-up status.

### Shared interface

- Responsive patient and provider dashboards.
- Light and dark themes.
- Role-aware navigation and persisted in-app notifications.

## Technology

| Layer | Stack |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Backend | Django, Django REST Framework |
| Database | PostgreSQL |
| Browser checks | Playwright with Chromium |

## Run locally

### Requirements

- Python 3.12 or later
- Node.js 20.19+ or 22.13+
- PostgreSQL 15 or later

Create a local PostgreSQL database and user. Set the database name and credentials in `backend/.env` to match your local setup. The committed `backend/.env.example` contains placeholders only.

### 1. Set up the backend

From the repository root, in PowerShell:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
Copy-Item backend/.env.example backend/.env
```

Edit `backend/.env` with your local database settings. Then start Django:

```powershell
Set-Location backend
python manage.py migrate
python manage.py runserver
```

The API runs at `http://127.0.0.1:8000/api/`. Its data-free health endpoint is `http://127.0.0.1:8000/api/health/`.

### 2. Set up the frontend

In a second terminal, from the repository root:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5000/`. During development, Vite forwards `/api`, `/admin`, and `/static` requests to Django at `http://127.0.0.1:8000`.

The frontend and backend run independently. The Vite proxy is for local development; production hosting must route frontend and API requests separately.

### Optional: private-network demonstration

For a two-computer demonstration on a private Wi-Fi network, set `NCD_BACKEND_URL` in the terminal that starts Vite to the backend computer's private IP. Django and Windows Firewall need separate private-network configuration. Keep PostgreSQL local and do not expose the app to public networks. Coordinate network setup with the instructor; see the [project guide](docs/PROJECT_GUIDE.md).

## Provider demo setup

Provider registration is controlled. From the `backend` directory, create a clinic administrator:

```powershell
python manage.py createsuperuser
```

Use Django admin to review provider enrollment requests. Provider documents also require administrator review before full provider workspace access.

## Run checks

### Frontend build

```powershell
Set-Location frontend
npm run build
```

### Browser checks

The Playwright suite uses fictional mocked API responses and does not need PostgreSQL or real accounts.

```powershell
Set-Location frontend
npm install
npm run test:e2e:install  # one-time Chromium install
npm run test:e2e
```

### Backend tests

To run Django tests with a temporary in-memory SQLite database from `backend`:

```powershell
$env:DB_ENGINE = 'django.db.backends.sqlite3'
$env:DB_NAME = ':memory:'
$env:DEBUG = 'true'
..\venv\Scripts\python.exe manage.py test core.tests --verbosity 1
```

## Configuration

Copy `backend/.env.example` to `backend/.env`. Database credentials are required and have no application defaults.

| Variable | Purpose |
| --- | --- |
| `SECRET_KEY` | Django signing secret; supply a strong environment value outside local development |
| `DEBUG` | Enables local debug settings; production must use `False` |
| `ALLOWED_HOSTS` | Comma-separated allowed hostnames; set explicitly for production |
| `DB_ENGINE` | Database backend; defaults to PostgreSQL |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Local database name and credentials |
| `DB_HOST`, `DB_PORT` | Database connection address; local defaults are `localhost:5432` |
| `CORS_ALLOWED_ORIGINS` | Allowed browser origins when using cross-origin frontend hosting |
| `CSRF_TRUSTED_ORIGINS` | Trusted HTTPS origins for deployment |

The backend also accepts the earlier `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, and `DJANGO_ALLOWED_HOSTS` names for compatibility. For a separate development backend computer, set `NCD_BACKEND_URL` in the Vite terminal. Do not put database credentials or Django secrets in frontend files.

## Data and security

- The app does not seed patient records. Records are created through clinic workflows; automated tests use fictional data.
- Never commit `.env` files, passwords, tokens, or real patient information.
- Patient/provider API access is authenticated and role-scoped.
- Keep screening capture neutral. Instructor-approved protocol is required before adding clinical interpretation.
- Production deployment is not configured. It requires deployment-specific secrets, allowed hosts, CORS/CSRF settings, HTTPS, secure cookies, and database credentials.

## Project documents

- [Project guide](docs/PROJECT_GUIDE.md) — workflows and demonstration notes.
- [Project status](docs/PROJECT_STATUS.md) — current implementation, checks, and known limits.
- [Requirements](docs/REQUIREMENTS.md) — agreed product behavior and boundaries.

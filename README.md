# Digital NCD Platform

An academic single-clinic platform for patient and provider workflows: accounts, patient records, neutral NCD screening capture, appointments, follow-up visibility, role dashboards, in-app notifications, and settings. The agreed demo feature scope is complete. See [docs/PROJECT_GUIDE.md](docs/PROJECT_GUIDE.md) for the end-to-end workflow and instructor walkthrough, and [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) for verification results and the remaining clinical-protocol/deployment decisions. Patient records appear only through clinic workflows; automated tests use isolated synthetic records.

## Stack

- **Frontend**: React 19 + TypeScript + Vite
- **Backend**: Django 6.1 + Django REST Framework
- **Database**: PostgreSQL (local development and production)

## Prerequisites

- Python 3.12+
- Node.js 20.19+ (or 22.13+; required by the Vite version in this project)
- PostgreSQL 15+

## Quick Start (Local Development with PostgreSQL)

### 1. Install PostgreSQL

**Windows:** Download from https://www.postgresql.org/download/windows/  
**macOS:** `brew install postgresql`  
**Linux (Ubuntu/Debian):** `sudo apt install postgresql postgresql-contrib`

### 2. Create Local Database and User

#### Option A: Command Line (Linux/macOS)

```bash
# Start PostgreSQL service if not running
# Windows: net start postgresql-x64-14 (version may vary)
# macOS: brew services start postgresql
# Linux: sudo systemctl start postgresql

# Open an interactive PostgreSQL prompt as the postgres administrator
sudo -u postgres psql
# At the psql prompt, run these commands (\password prompts privately):
CREATE ROLE ncd_user WITH LOGIN;
\password ncd_user
CREATE DATABASE "ncd_platform(NEW)" OWNER ncd_user;
\q
```

#### Option B: Windows pgAdmin GUI

1. Open **pgAdmin 4** (installed with PostgreSQL)
2. Connect to your local server (default: `postgres` user, password set during install)
3. Right-click **Login/Group Roles** → **Create** → **Login/Group Role...**
   - **General** tab: **Name:** `ncd_user`
   - **Definition** tab: **Password:** `your_password` (choose a secure one)
   - **Privileges** tab: **Can login?** Yes
   - Click **Save**
4. Right-click **Databases** → **Create** → **Database...**
   - **Database:** `ncd_platform(NEW)`
   - **Owner:** `ncd_user`
   - Click **Save**

### 3. Backend Setup

```bash
# From the repository root, create the shared root-level environment:
python -m venv venv
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS/Linux instead: source venv/bin/activate
pip install -r backend/requirements.txt
cd backend
cp .env.example .env
# Edit .env with your local PostgreSQL credentials (DB_NAME, DB_USER, DB_PASSWORD, etc.)
python manage.py migrate
python manage.py runserver
```

The API will be available at `http://localhost:8000/api/`  
Health check: `http://localhost:8000/api/health/`

### 4. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Vite normally starts at `http://127.0.0.1:5173/`. The browser calls the same-origin `/api` path, and Vite forwards API, Django admin, and Django static-file requests to the backend. The default backend target is `http://127.0.0.1:8000`, for running both services on one computer.

For the two-laptop private-Wi-Fi demo, set `NCD_BACKEND_URL` in the same PowerShell window before starting Vite, using the backend laptop's private Wi-Fi address:

```powershell
$env:NCD_BACKEND_URL = "http://192.168.1.25:8000"
npm run dev
```

The address above is an example; replace it with the backend laptop's actual private IP after the instructor helps configure Django and Windows Firewall. The firewall's allowed remote address is the **friend laptop's** private IP, which is a different address. PostgreSQL stays on the backend laptop and must not accept Wi-Fi connections. The development proxy avoids a browser cross-origin API call; it does not open the firewall or make Django reachable by itself.

Vite settings are in `frontend/vite.config.js`. It defines the development proxy, root URL path (`/`), and production output folder (`dist`). Run `npm run build` to create frontend files in `frontend/dist`. The Vite proxy applies only during development; production hosting must route `/api` to Django separately. The config does not upload or deploy the app, backend, or database. If the site is hosted below a URL subpath, update Vite's `base` setting before building.

### 5. Repeatable Frontend Browser Checks

The frontend smoke checks run locally in a headless Chromium browser. They mock API replies with fictional data, so they do not require PostgreSQL, real accounts, or `.env` values.

```powershell
cd frontend
npm install
npm run test:e2e:install  # one-time browser download
npm run test:e2e
```

The runner starts its own Vite server at `http://127.0.0.1:4173/`, separate from the normal development server port. The checks cover landing-page overflow at desktop/tablet/mobile widths, dashboard contents and hide/restore controls, header layout, saved theme switching, patient sign-in navigation, specialist selection into appointment booking, and upload declaration behavior. Screenshots and traces are kept in ignored `frontend/test-results/` only when a test fails.

## Patient Records

The running site does not seed sample patients or workflow records. It shows records created through patient registration and provider workflows. `remove_demo_data` first prints aggregate counts for the four reserved `@demo.local` fixture accounts; pass `--delete` to remove those reserved accounts and linked records. Other patient records are preserved.

## Configuration

### Backend Environment Variables (`.env`)

Copy `backend/.env.example` to `backend/.env` and update with your local PostgreSQL credentials. **There are no defaults for database credentials** — you must provide them in your local `.env` file.

| Variable | Description | Required |
|----------|-------------|----------|
| `DJANGO_SECRET_KEY` | Django secret key | Yes (production) |
| `DJANGO_DEBUG` | Debug mode | No (default: `False`; set `True` for local development) |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated allowed hosts | Required when `DJANGO_DEBUG=False`; local debug defaults to `localhost,127.0.0.1` |
| `DB_ENGINE` | Database engine | No (default: `django.db.backends.postgresql`) |
| `DB_NAME` | Database name | **Yes** (no default) |
| `DB_USER` | Database user | **Yes** (no default) |
| `DB_PASSWORD` | Database password | **Yes** (no default) |
| `DB_HOST` | Database host | No (default: `localhost`) |
| `DB_PORT` | Database port | No (default: `5432`) |
| `CORS_ALLOWED_ORIGINS` | CORS origins | No (default: `http://localhost:5173,http://127.0.0.1:5173`) |
| `CSRF_TRUSTED_ORIGINS` | Explicit trusted origins for Django CSRF checks | Required as appropriate for a cross-origin production frontend |
| `DJANGO_SECURE_SSL_REDIRECT` | Redirect HTTP to HTTPS | Defaults to enabled when debug is off |
| `DJANGO_SECURE_HSTS_SECONDS` | HSTS lifetime in seconds | Configure only after HTTPS is verified end-to-end |

### Frontend Development Proxy

The frontend does not need a `.env` file for its API address. Set `NCD_BACKEND_URL` in the terminal that starts Vite; the proxy target is read by `vite.config.js` and is not added to the browser bundle. Never put backend credentials or database settings in frontend configuration.

## Project Structure

```
NCD-Platform/
├── backend/
│   ├── config/           # Django project settings
│   ├── core/             # Core app with health endpoint
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example
│   └── .gitignore
├── frontend/
│   ├── src/
│   │   ├── services/     # API service layer
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   └── .gitignore
├── docs/
│   ├── PROJECT_GUIDE.md
│   ├── REQUIREMENTS.md
│   └── PROJECT_STATUS.md
├── AGENTS.md
├── .gitignore
└── README.md
```

## API Endpoints

- `GET /api/health/` - Health check endpoint (verifies Django + PostgreSQL connectivity)
- `POST /api/auth/register/patient/` - Create a patient account and linked patient profile
- `POST /api/auth/register/provider/` - Request a provider account; an administrator must approve it
- `POST /api/auth/sign-in/` - Sign in and receive a DRF token
- `GET /api/auth/me/` - Return the signed-in account and role
- `POST /api/auth/sign-out/` - Revoke the current token

Protected API requests use `Authorization: Token <token>`. Provider registration creates a pending request; a clinic administrator must approve it in Django admin before the account can sign in or access the provider dashboard. Create an administrator with `python manage.py createsuperuser`, then review Account Profiles and approve the intended provider. Existing provider profiles are retained as approved during migration. Use HTTPS whenever the API is shared outside local development.

## Development Commands

### Backend

```bash
cd backend
..\venv\Scripts\Activate.ps1  # Windows PowerShell; macOS/Linux: source ../venv/bin/activate
python manage.py runserver              # Start dev server
python manage.py migrate                # Apply migrations
python manage.py makemigrations         # Create new migrations
python manage.py createsuperuser        # Create admin user
python manage.py shell                  # Django shell
```

To create a Django superuser with the root-level virtual environment, run `..\venv\Scripts\python.exe manage.py createsuperuser` from `backend`, or `venv\Scripts\python.exe backend\manage.py createsuperuser` from the repository root. The superuser can sign in through the generic Sign In page and is mapped to the provider dashboard; use `/admin/` to approve provider registration requests. Keep the superuser password private.

### Frontend

```bash
cd frontend
npm run dev          # Start dev server
npm run build        # Production build
npm run preview      # Preview production build
npm run lint         # Run ESLint (if configured)
```

## Important Security Notes

1. **Never commit `.env` files** - They contain secrets and local configuration
2. **Use `.env.example`** - Commit this with placeholder values only
3. **Production settings**:
   - Set `DJANGO_DEBUG=False`
   - Use a strong `DJANGO_SECRET_KEY` from environment
   - Set explicit `DJANGO_ALLOWED_HOSTS`
   - Use PostgreSQL with secure credentials
   - Configure HTTPS and secure cookies
4. **Patient data** - This is sensitive health information. Use fictional data for demos only.

## Project Completion and Boundaries

The current single-clinic demonstration includes patient/provider registration and sign-in, specialty-based appointment requests, provider appointment review, multi-provider patient relationships, neutral screenings and follow-up, notifications, settings, dark mode, and the Django admin workflows. Providers see patients with confirmed/completed appointments for them; administrators can review all patients and their associated providers.

The user reports manually checking the visible application workflows and finding them functional. The backend regression suite and frontend production build also pass; detailed results and limits are in `docs/PROJECT_STATUS.md`.

Screenings remain neutral observation capture. Do not add diagnoses, thresholds, risk scores, or treatment advice without the instructor-approved protocol. This academic demo is not a production clinical record system. Before public deployment, complete the production security and hosting configuration described above.

## License

Academic project - not for production clinical use.

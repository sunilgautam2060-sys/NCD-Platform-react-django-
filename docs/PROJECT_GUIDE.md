# Digital NCD Clinic Platform — Project Guide

## Project status

The agreed feature scope for the single-clinic academic demonstration is complete. The user reports manually checking the application's visible workflows and finding them functional. The assistant also ran the backend regression suite and frontend production build; see [PROJECT_STATUS.md](PROJECT_STATUS.md) for exact checks and limits.

This is a demonstration application, not a production clinical record system. Screening records are neutral observations and do not provide diagnoses, risk scores, thresholds, or treatment advice.

## How the workflow works

1. **Guest access:** The landing page directs patients and providers to their role-specific sign-in or registration flow.
2. **Patient account:** Patient registration creates an account linked to one patient profile. Patients can review their own appointments, screening history, and follow-up information.
3. **Choose a specialist:** When requesting an appointment, the patient selects an active approved provider from a list showing the provider's name and specialty. A patient can request appointments with multiple specialists by submitting separate requests.
4. **Provider review:** A selected provider receives the appointment request. The provider dashboard shows the request and patient details, including screening history by type and date. Pending review does not expose screening values or label history as a diagnosis.
5. **Acceptance and patient relationship:** When the provider accepts, the appointment is persisted as confirmed and associates the patient with that provider. The relationship is derived from confirmed/completed appointments, so another provider can also accept a separate request without removing the first provider relationship.
6. **Provider patient list:** A provider's patient directory contains patients who have a confirmed or completed appointment with that provider. The provider can view and manage their accepted patients' records and screenings. Appointment and patient access are scoped on the server.
7. **Admin oversight:** A superuser uses Django admin and the provider workspace. Admin patient lists include every patient and the associated provider names. User and AccountProfile admin lists display email as the account identifier. If two role accounts share an email, Django retains a unique internal username; sign-in and admin display use the email.
8. **Screening and follow-up:** Providers capture dated screening types and neutral recorded values. Long screening values expand in the history view. Follow-up state is stored and reflected in patient/provider dashboards and notifications.
9. **Notifications, settings, and system status:** Notifications are persisted and account-scoped. Settings update permitted profile/password preferences. System status is a shared platform availability summary, so it is the same for all accounts; it is not personal account status.

## Local development

Follow the installation and startup instructions in the repository [README](../README.md). In summary, start Django from `backend` and Vite from `frontend`; each runs independently.

To run the backend suite safely against a temporary SQLite test database in Windows PowerShell, from `backend`:

```powershell
$env:DB_ENGINE='django.db.backends.sqlite3'
$env:DB_NAME=':memory:'
$env:DJANGO_DEBUG='True'
..\venv\Scripts\python.exe manage.py test core.tests --verbosity 1
```

To create the frontend production bundle, from `frontend`:

```powershell
npm run build
```

Do not enter real patient data into the demonstration environment. Never commit local `.env` files or credentials.

## Verification summary

- Backend regression suite: 26 tests passed using transient in-memory SQLite, including provider/patient access rules, multiple provider relationships, notifications, and the email-first admin display.
- Frontend TypeScript/Vite production build: passed.
- Django system check: no issues.
- Local Django health and Vite home requests: HTTP 200; these are service checks, not authenticated workflow tests.
- The user reports manually checking the visible application flows. No assistant-observed authenticated browser session or Playwright suite is claimed.

## Decisions outside the completed demo scope

- **Clinical protocol:** The instructor must supply the source, fields, eligible population, thresholds, and approved wording before clinical interpretation is considered.
- **Deployment:** Hosting was not selected. A public deployment requires production secrets, explicit allowed hosts, environment-specific CORS/CSRF, HTTPS, secure cookies, and deployment verification.
- **Instructor rubric:** Use the instructor's rubric, if supplied, for any final presentation-specific changes.

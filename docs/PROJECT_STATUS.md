# Project Status

**Handoff updated:** 2026-11-26 (Asia/Kathmandu)

## Current snapshot

- **Project:** Digital NCD Clinic Platform, an academic single-clinic demonstration.
- **Stack:** React + TypeScript + Vite; Django + Django REST Framework; PostgreSQL.
- **Product direction:** A polished, responsive patient/provider clinic experience with persisted workflows, accessible light/dark themes, and neutral screening capture. Build one focused increment at a time.
- **Implemented:** Patient/provider accounts and role-aware experiences; patient and screening workflows; provider-selected appointments; dashboard follow-up and appointment worklists; persisted notifications and settings; light/dark themes; controlled provider approval; browser-history navigation; patient ID/worklist searches; no sample-data seeder. Provider dashboard includes pending-request review with expandable details and accept/decline actions. A patient can belong to every provider with a confirmed/completed appointment, without a database schema change. Patient booking lists provider names and specialties and permits separate requests to multiple providers. Pending-request details show screening type/date history only. Screening history values can be expanded. Prominent academic/demo warning and watermark copy has been removed from the app UI.
- **Recent fixes:** Enrollment requests notify active superusers, appointment choices include only active approved providers, dashboard and appointment-list search cover recent and paginated appointments, browser Back/Forward restores guarded in-app views, patient search supports record ID, and only reserved demo fixtures were deleted. Migrations `0007`–`0009` are applied to configured PostgreSQL.
- **Project state:** The agreed feature scope for the single-clinic academic demonstration is complete. The user reports manually checking the visible application workflows and finding them functional.
- **Current confidence:** All 26 backend tests pass on transient SQLite; the frontend production build and Django system check pass. Configured PostgreSQL remains at migrations `0001`–`0009`; no schema change is required by the final multi-provider implementation. No clinic data was changed during final checks.

## Recent progress

| Date | Progress | Outcome |
| --- | --- | --- |
| 2026-11-26 | Appointment workflows and privacy | Added provider dashboard request review, patient details, accept/decline, selected-provider notifications, provider/specialty selection, and scoped appointment APIs. |
| 2026-11-26 | Multiple provider relationships | Patient membership derives from confirmed/completed appointments; accepting another specialist retains other provider relationships. Provider directories and admin provider lists follow these relationships. Removed the single-provider schema field that caused the missing-column HTTP 500. |
| 2026-11-26 | Screening history | Added expandable full screening values. Pending appointment context shows screening type/date only and no diagnosis or clinical interpretation. |
| 2026-11-26 | Dashboard and platform status | Patient appointment cards show provider and specialty. Shared status page uses concise platform availability language. |
| 2026-11-26 | Admin account display | User and AccountProfile admin pages display email instead of the internal username, including selection labels and edit-page breadcrumbs. Internal unique usernames remain for same-email role accounts. |
| 2026-11-26 | Verification and handoff | All 26 backend tests and frontend build pass. Django check and local service checks pass. User reports manual application checks are complete and working. Added an instructor-facing project guide. |

## Verification and limits

- From `backend`, using the root virtual environment and transient in-memory SQLite: `manage.py test core.tests --verbosity 1` — 26 tests passed in 130.215 seconds; Django system check had no issues. The temporary test database was destroyed.
- The suite includes a focused Django admin page regression: User and AccountProfile lists, the User edit page, selection labels, and breadcrumbs use email; the internal username does not appear in the rendered admin content.
- From `frontend`: `npm run build` — passed (`tsc` and Vite production build; 33 modules transformed).
- From `backend`, transient SQLite: `manage.py check` — no issues; `manage.py makemigrations --check --dry-run` — no ungenerated migrations.
- Read-only `manage.py showmigrations core` against configured PostgreSQL showed `0001`–`0009` applied. The former single-provider `0010` migration was unapplied and has been removed; the final multi-provider model needs no schema migration.
- Read-only local PowerShell GETs to Django health at `http://127.0.0.1:8000/api/health/` and Vite at `http://127.0.0.1:5173/` returned HTTP 200. These are health checks, not authenticated workflow tests.
- The user reports they manually checked the application workflows and found them working. The assistant did not independently operate an authenticated browser session in the final verification.
- No Playwright/E2E suite is installed or present. No clinic records or database schema were changed during final verification.

## Remaining work and open decisions

There are no known implementation blockers within the agreed academic demo scope. Future decisions outside the completed scope:

1. Instructor-provided screening protocol before any diagnosis, threshold, risk score, or treatment-advice behavior is considered.
2. Instructor rubric review if one is provided.
3. Whether deployment is required; hosting and production security configuration are not complete.

No Playwright/E2E suite is installed or present. User-reported manual testing is recorded above; assistant-observed browser workflows are not claimed.

## Next recommended action

The project is complete for the current academic demonstration scope and ready for presentation preparation. Use [PROJECT_GUIDE.md](PROJECT_GUIDE.md) for the workflow walkthrough. User-reported browser checks are positive; the assistant's final backend suite (26 tests), frontend build, Django check, and local service checks passed. Further implementation can follow a specific instructor rubric/protocol or an explicit deployment decision. No clinic data was changed. Do not inspect `.env` or display credentials.

### Next Kilo Code prompt

```text
If starting a new chat/session, first read `AGENTS.md`, `docs/REQUIREMENTS.md`, and `docs/PROJECT_STATUS.md`. If continuing the same session with those docs current, proceed from that context and refresh only files that may have changed. Inspect relevant code before editing.

Task: if the user supplies an instructor rubric or approved screening protocol, map it against the completed platform and identify the exact requested gap. Do not invent clinical criteria or deploy the app. Make one focused increment only after the requirements are clear.

Acceptance criteria:
- Preserve the completed patient/provider workflows, multi-provider appointment relationships, provider-specific access, and email-first admin display.
- Keep screening neutral unless an instructor-approved protocol explicitly supplies clinical criteria.
- Distinguish user-reported manual verification from assistant-run checks; do not claim browser/accessibility verification unless performed.
- Update `docs/PROJECT_STATUS.md` immediately after any code/configuration change.
- Run only named or necessary checks and report exact results.

Constraints: use fictional data only; never inspect or display `.env` values, credentials, tokens, or patient data; do not add clinical decision behavior without the approved protocol; do not add deployment automation, external integrations, or E2E dependencies without an explicit request.
```
T



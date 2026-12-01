# Project Status

**Updated:** 2026-11-30 (Asia/Kathmandu)

## Current snapshot

- **Project:** Digital NCD Clinic Platform, an academic single-clinic demonstration.
- **Stack:** React, TypeScript, and Vite; Django REST Framework; PostgreSQL.
- **State:** The agreed patient/provider demonstration workflows and current dashboard polish are implemented. The public README and project guide have been reorganized for GitHub readers.
- **Boundary:** This is not a production clinical record system. Screening data remains neutral; no diagnosis, risk score, or treatment advice is provided.

## Recent milestones

| Date | Change | Outcome |
| --- | --- | --- |
| 2026-11-30 | Dashboard list length | Patient and provider lists use compact previews with accessible Show more/Show fewer controls. Records remain persisted. |
| 2026-11-30 | Patient dashboard | Upcoming and recent appointments have separate full-width sections. Upcoming appointments include provider and timing details, and patients can respond to proposed times from the dashboard. |
| 2026-11-30 | Appointment proposals | Providers can propose another time for a pending request. Patients can accept to confirm or decline while leaving the request pending. In-app notifications reflect the workflow. |
| 2026-11-30 | Appointment timezone | Booking, proposals, displays, provider schedule grouping, and notification text use Asia/Kathmandu consistently. |
| 2026-11-28 | Frontend/backend connection | Frontend uses same-origin `/api`; Vite proxies API, admin, and static requests to Django, with `NCD_BACKEND_URL` available for a separate backend computer. |
| 2026-11-28 | Patient/provider dashboard review | Patient and provider worklists show appointment and follow-up information with role-appropriate actions and responsive layouts. |
| 2026-11-27 | Provider verification | Provider enrollment and document review are controlled through Django admin, with server-side access gating. Migration `0010` added verification state. |
| 2026-11-27 | Specialist search | Patients can search eligible providers and continue into appointment requests with a provider selected. |
| 2026-11-30 | GitHub documentation | README, project guide, and this status page were reorganized with shorter sections, tables, and direct links. |
| 2026-11-30 | Django settings repair | Fixed settings import and restored boolean/list parsing, secret-key and host validation, local host defaults, and secure cookie/redirect defaults. Django uses UTC while appointment notifications and frontend scheduling/display explicitly use Asia/Kathmandu, preserving clinic times across deployment environments. `manage.py check` and the focused appointment proposal test passed on transient SQLite. |
| 2026-12-01 | Senior settings sample review | Adapted environment-based secret/debug/host configuration for this project, with compatibility for existing prefixed variables. Removed the hardcoded development secret fallback, changed the safe example to the senior sample's variable names, and documented both variable forms. Django check and focused appointment proposal test passed on transient SQLite; diff check passed with line-ending warnings. |
| 2026-12-01 | Vite development port | Set the local frontend server to `127.0.0.1:5000` with strict port selection. Updated the README run URL and safe CORS example. The existing frontend at port 5000 returned HTTP 200; a second dev-server launch was refused because the port was occupied. |

## Verification

Latest recorded checks for the application changes:

- `npm run build` — passed.
- `npm run test:e2e` — all 17 Playwright checks passed using fictional mocked API responses.
- Focused appointment proposal backend regression — passed using transient in-memory SQLite.
- Django `check` and `makemigrations --check --dry-run` — passed.
- `git diff --check` — passed with Git line-ending normalization warnings.

The Playwright suite does not exercise PostgreSQL or a live authenticated browser session. Live two-computer network access has not been verified.

## Open decisions and limits

- Add clinical interpretation only if an instructor supplies an approved screening protocol and fields.
- Review against the instructor rubric if one is provided.
- Production hosting and deployment security are not configured.
- Provider document file-format validation does not establish document authenticity; administrators review submissions.

## Next action

The requested demonstration scope is complete for now. If the instructor provides a rubric, screening protocol, or deployment requirement, use that input to define the next focused increment. No additional feature work is currently queued.

### Next Kilo Code prompt

> If starting a new chat/session, first read `AGENTS.md`, `docs/REQUIREMENTS.md`, and `docs/PROJECT_STATUS.md`. If continuing the same session and those files are current, proceed from that context and refresh only files that may have changed. Inspect the relevant existing code before editing. Implement one focused increment based on the instructor's newly provided requirement; do not expand the product beyond it. Keep the academic demonstration boundary, existing React/TypeScript/Vite and Django REST Framework stack, server-side authorization, and fictional-data rules. Immediately update `docs/PROJECT_STATUS.md` after any code, configuration, or project-structure change. Update `docs/REQUIREMENTS.md` only if the agreed product scope changes. Run only checks requested or needed to verify the change, report their exact results, and record blockers and the next action.

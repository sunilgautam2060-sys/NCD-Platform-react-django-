# Project build instructions

You are helping build an academic Digital NCD Clinic Platform with a five-day overall project window. The user has reprioritized the work: the app should feel polished, engaging, and credible as a clinic website, with essential workflows added in small increments. Treat the timeline as context, not a fixed day-by-day schedule.

## Product goal

Build a convincing, single-clinic demonstration app for patients and providers. It should combine a polished, responsive interface with patient accounts, provider workflows, appointments, neutral NCD screening capture, follow-up visibility, and later in-app notifications and settings. The user has specifically asked for a stronger visual design, an interactive-feeling landing experience, and dark mode. Implement the roadmap one coherent increment at a time; do not attempt the whole platform in one pass.

This is an academic demonstration, not a production electronic medical record or clinical decision system. Do not claim clinical validation, certification, or legal compliance.

## Before each task

1. In a **new chat/session**, read `AGENTS.md`, `docs/REQUIREMENTS.md`, and `docs/PROJECT_STATUS.md` before work. In a continuing session, use the current versions already read; reread any that may have changed since then.
2. Inspect the relevant existing frontend/backend code and confirm the task fits the current requirements and dependencies.
3. Follow the next recommended action in `PROJECT_STATUS.md`, incorporating the user's latest explicit priority.
4. Make one focused, reviewable increment. Avoid unrelated refactors and unnecessary dependencies.

## Product experience direction

- Give the guest landing page a clear purpose, visual hierarchy, useful navigation, and obvious patient/provider entry points; it should not be only a logo and sign-in links.
- Build a consistent responsive application shell with role-aware navigation and clear page context. Stage more advanced components such as profile menus, notification center, breadcrumbs, global search, and quick actions according to the roadmap; do not show fake or nonfunctional controls.
- Establish shared design tokens and complete light/dark themes. Provide an accessible theme toggle, remember the user's choice locally for this demo, and use the operating system preference when no choice has been saved.
- Use concise copy, purposeful spacing, readable type, clear hierarchy, useful status indicators, and consistent buttons/forms/cards/tables. Make important actions easy to find and give interactive elements visible hover, focus, pressed, disabled, and loading states where applicable.
- Make responsive layouts, keyboard access, visible focus, semantic structure, labels, and sufficient contrast part of each UI increment. Respect reduced-motion preferences.
- Keep the visual language trustworthy and welcoming. Do not make the interface resemble an authoritative diagnostic or treatment tool.

## Required stack

- Frontend: existing React + TypeScript + Vite app.
- Backend: Django + Django REST Framework JSON APIs.
- Database: PostgreSQL.
- Keep the frontend and backend independently runnable; keep setup/run instructions in README.
- Prefer the current dependencies and patterns. Add a UI/state library only for a concrete need that the existing stack cannot meet cleanly.

## Working and handoff rules

1. For API or data changes, update the backend, migrations, frontend integration, validation, and useful error states together where practical.
2. **Update `docs/PROJECT_STATUS.md` immediately whenever any code, configuration, or project-structure change is made.** Record the actual outcome, current state, checks run, blockers, next action, and a ready-to-copy next Kilo Code prompt. Do this in the same task.
3. Keep status concise: current snapshot plus roughly 5–10 useful recent changes. Preserve unresolved decisions; do not create an archive without meaningful history to preserve.
4. Update `docs/REQUIREMENTS.md` deliberately when the user changes product scope. Record that scope change in project status. Do not silently remove requirements.
5. Run only checks requested by the user or needed to diagnose/verify the work. Report the exact checks and results. Do not claim browser, database, or accessibility verification unless performed.
6. When the task is primarily visual and a browser is available, inspect the actual result at relevant desktop/mobile sizes where practical. If browser inspection is unavailable, state that limitation.
7. At handoff, summarize what changed, checks actually run, unmet items, and the next recommended action. Keep it consistent with `PROJECT_STATUS.md`.

## Security, privacy, and clinical boundaries

- Require authentication on patient/provider data routes except documented registration, sign-in, and data-free health check endpoints.
- Enforce patient ownership and provider role permissions on the server. Hiding frontend links is not access control.
- Provider self-registration must use a controlled demo enrollment or approval mechanism configured outside source control.
- Keep secrets in environment variables. Never inspect, print, or commit local `.env` contents. Keep `.env.example` safe and use fictional demo data only.
- Do not log patient details or screening values. Do not add real patient data to fixtures, screenshots, or repository files.
- Keep screenings as neutral observations unless the instructor supplies fields and a protocol. Do not invent diagnoses, thresholds, risk scores, or treatment advice.
- Appointment, follow-up, and notification states must reflect persisted data. Do not present fake counts, completed work, or urgency.
- Do not add multi-clinic support, SMS/email, external integrations, complex permission systems, analytics suites, or deployment automation without an explicit requirement.
- Production must use `DEBUG=False`, explicit allowed hosts, deployment-specific CORS/CSRF, HTTPS, and environment-supplied secrets and database credentials.

## Prompt discipline

Every next Kilo Code prompt in `PROJECT_STATUS.md` must be self-contained and scoped to the next dependency-ready increment. Make the documentation-read instruction conditional: ask Kilo to read `AGENTS.md` and both project docs when starting a new chat/session; when continuing the same session with current docs already read, tell it to proceed from that context and refresh only files that may have changed. In either case, ask it to inspect current code before editing, state acceptance criteria and constraints, update status immediately after code/config changes, run only named/necessary checks, and report exact results. Do not use generic prompts to build the entire product.

# Digital NCD Clinic Platform — Product Requirements

**Scope status:** The currently agreed single-clinic academic demonstration scope is implemented. This file records product behavior and boundaries; unresolved instructor protocol, rubric, and deployment decisions remain future scope.

## 1. Product goal

Turn the working patient/screening MVP into a polished, interactive-feeling, single-clinic academic web application for patients and providers. The interface needs a clear landing experience, an intentional visual identity, a useful role-aware workspace, and a complete light/dark appearance choice. Build toward the workflows below in small, demonstrable increments, guided by `docs/PROJECT_STATUS.md` and the user's current priority.

The project has a five-day overall window; day references help prioritize impact and are not a fixed schedule. This remains an academic demonstration, not a production medical record system. It is not clinically validated and must not claim compliance or certification.

## 2. User roles and key journeys

### Guest

- Understand the clinic platform's purpose from a clean public landing page without academic/demo watermarks or warning banners.
- Find clear entry points for patient sign-in, patient registration, and controlled provider sign-in/registration.
- Reach basic service availability information without mistaking it for the main product experience.

### Patient

- Register and sign in to a patient account securely linked to one patient profile.
- Land on a patient dashboard with personal appointment, screening, and follow-up information, including the booked provider and specialty where available.
- Request and view appointments; cancel only eligible future requests/bookings.
- Review screening history and follow-up details without diagnosis or treatment recommendations.
- Read and mark personal in-app notifications; update permitted profile details and account password; manage appearance preferences.

### Provider

- Register only through a controlled demo enrollment/approval mechanism; an unauthenticated user cannot grant themselves provider access.
- Land on a provider workspace with access to clinic patient records and appointment workflows.
- Search, register, and update patients; record neutral screenings and follow-up state.
- Review appointment requests and update appointment status.
- Review provider follow-up work using stored follow-up dates, without fabricated urgency.
- Search the clinic follow-up worklist and recent appointments by patient and relevant record text/status.
- Receive a persisted in-app notification when a provider enrollment request needs administrator review.
- Read and mark in-app notifications and update permitted account settings, including provider specialty where allowed.

## 3. Design and interaction requirements

### Visual direction

- Replace the plain header-and-links feel with a coherent, modern clinic experience: clear hierarchy, purposeful color, strong typography, considered spacing, and consistent visual components.
- Make the guest landing page useful and inviting, with a brief product introduction, clear patient/provider calls to action, and selected product/workflow highlights. Avoid fabricated testimonials, outcomes, patient stories, or statistics.
- Provide a responsive application shell with role-aware navigation and a clear indication of the current section. Use desktop navigation and a usable mobile layout.
- Make dashboards and lists feel actionable through real links/buttons, relevant status chips, and clear next steps. Do not decorate the interface with controls that do nothing.
- Allow patients and providers to hide dashboard panels locally and restore them later. Hiding a panel affects presentation only and never deletes clinic records.
- Use shared tokens for color, typography, spacing, borders, surfaces, focus rings, and motion. Keep components visually consistent across auth, patient, appointment, screening, and follow-up screens.
- Provide meaningful hover, focus, active, disabled, loading, success, error, and empty states. Avoid relying on color alone to communicate status.

### Theme and accessibility

- Provide light and dark themes across the entire app, including forms, tables, alerts, status indicators, and dialogs.
- Place an accessible theme control in the application shell. Persist an explicit user selection locally for the demo; use the system color preference when no saved selection exists. Do not expose a fake settings page solely to host the control.
- Maintain readable contrast, semantic landmarks/headings, associated form labels, keyboard-usable controls, and visible focus.
- Support responsive sizes and `prefers-reduced-motion`. Keep transitions short and optional; avoid animation that delays tasks or obscures data.

### Essential shared UI patterns

Stage these as their workflows become available:

- Role-aware app navigation, page heading/context, account menu, and sign-out.
- Search and practical filters for patient and appointment lists.
- Reusable status badges, confirmation for destructive actions, and actionable empty/error states.
- Inline form validation, success feedback, loading indicators/skeletons where useful, and retry for recoverable failures.
- Notification center and unread badge only after real notification APIs/data are implemented.
- Breadcrumbs, global search, and quick actions only when they solve navigation needs for the actual app; avoid placeholder controls.

## 4. Functional scope

### Authentication and accounts

- Patient registration gathers minimal identity and the demographic/contact fields already required by the patient profile.
- Provide sign-in, sign-out, current-account loading, secure password hashing, and role-aware routing.
- Django superusers may enter the provider workspace with provider-level clinic capabilities, must be labeled `ADMIN` in the app shell, and must not be treated as patient accounts unless a separate linked patient account is used.
- A person may hold separate patient and provider accounts using the same email address. Patient and provider sign-in entry points must select the matching account and role experience; generic sign-in must handle ambiguity without granting the wrong role.
- Provider registration creates an account request that stays pending until an authorized clinic administrator approves it in Django admin. Pending provider accounts cannot sign in or access protected data. Never let patients change their role through profile editing.
- Notify active clinic superusers in the persisted in-app notification center when a provider enrollment request is submitted, with a direct path to pending profiles in Django admin.
- Keep a clear unauthenticated/unauthorized state and protect every patient/provider data API with server-side access checks.

### Patient records and screening

- Preserve patient create, list, search, detail, and update workflows for providers, with pagination where present.
- Support search by name, contact, and identifier where available.
- Preserve dated screening history, type, neutral observation values, and follow-up required/date/note/completion state.
- Screening history must allow providers and patients to expand and read the complete recorded values without clipping long or nested content.
- The user requested diagnoses, thresholds, risk scores, or treatment advice as a future screening increment and will provide an instructor-approved protocol. Until the protocol defines sources, fields, eligible population, thresholds, and approved wording, keep screening as neutral observation capture and do not implement clinical interpretation.
- Patients can view only their own linked profile, screenings, and follow-up information. Regular providers can list and manage patients with whom they have a confirmed or completed appointment; providers may read minimal patient context for their own pending request. Superusers retain clinic-wide patient administration.
- A patient may be associated with multiple providers. Accepting an appointment associates that patient with the accepting provider without removing their relationship with any other provider. Use persisted appointment relationships as the source of provider-patient membership.
- While the protocol is pending, keep screening capture neutral and do not imply diagnosis or medical advice. Do not add academic/demo watermark or warning-banner copy to the app UI. Pending appointment reviewers may see screening type/date history only; screening values and follow-up details remain restricted to that provider's accepted patients and the patient. Any later clinical content must stay within the supplied protocol and must not imply validation or certification.

### Appointments

- Persist patient, date/time, short neutral purpose/note, status, timestamps, and provider assignment as needed.
- Patient requests should let the patient choose from clinic-configured provider/specialty options when available, alongside date/time and an optional neutral purpose. Available choices must reflect persisted clinic/provider data; do not invent specialties or turn the form into a diagnostic tool. If no eligible choice is configured, make the unassigned-request behavior clear.
- Support patient request and status visibility, and provider review/status management.
- Providers may propose an alternate date/time for a pending request; the patient can accept the proposal to confirm at that time or decline it while leaving the original request pending. Proposals and responses are persisted and surfaced through in-app notifications.
- Scope provider appointment list, search, detail, and dashboard results to appointments assigned to the signed-in provider. Unassigned requests remain visible to the active approved provider pool; superusers retain clinic-wide administrative visibility.
- Accepting an appointment associates the patient with that provider while retaining accepted relationships with other providers. A provider may see existing screening types and dates in the details for a request assigned to that provider, but those records must not be represented as diagnoses.
- Route a request notification only to the patient-selected provider. If no provider was selected, notify all active, approved providers; never notify pending or inactive provider accounts.
- Include requested, confirmed, cancelled, and completed states. Patients may cancel only according to the defined eligible future workflow.
- Validate dates and input on the server, use the configured timezone, and enforce patient ownership.
- Distinguish today's, upcoming, and recent appointments using persisted data. A calendar view is optional and should be added only if it improves the demo within the project window.

### Dashboards and follow-up

- Patient dashboard lists all upcoming requested and confirmed appointments with date/time, provider and specialty where assigned, status, and purpose. A patient can accept or decline a provider-proposed alternate time directly from this list. The dashboard also shows the most recent appointment, personal follow-up items, and relevant screening history.
- Show the upcoming list and recent appointment in separate full-width dashboard sections so a long upcoming list does not create an uneven side-by-side layout.
- Keep long patient/provider dashboard lists compact by showing a small preview first with an accessible show-more control and remaining-item count; all records remain reachable in the expanded list or existing record page. Pending actions are ordered before routine future entries.
- Preserve appointment, screening, and follow-up history. Use persisted cancellation, decline, or completion statuses for workflow changes; dashboard hiding and compact previews must not delete records.
- System status is shared platform availability information, not account-specific data. Present a concise, user-facing availability state and avoid internal service names, database connection details, or machine-local URLs.
- Provider dashboard shows pending appointment requests with patient details available on demand, and lets providers confirm or decline requests there. Confirm and decline update persisted appointment status and notify the patient; declined requests use the existing cancelled status.
- Provider dashboard shows today's, upcoming, and recent appointments, plus a clinic follow-up worklist.
- Provider dashboard's Today and Upcoming sections show scheduled confirmed appointments only; pending requests remain in the request review section.
- Group follow-ups as overdue, due today, or upcoming only from stored dates. Do not imply medical urgency or completion from date grouping.
- Dashboard counts come from persisted API data, and cards lead to the related record or workflow.

### Notifications and settings

- Add in-app notifications for persisted events such as appointment requests/status changes and follow-up scheduling.
- Scope notifications to the authenticated account; provide unread/read state and a mark-read action.
- No SMS, email, or external messaging.
- Add account settings for permitted profile/contact fields and secure password update. Include appearance preference there if useful, while keeping the theme toggle accessible from the app shell.
- Never expose role changes or provider enrollment controls in ordinary settings.

## 5. Technical and security requirements

- Frontend: React + TypeScript + Vite. Backend: Django + Django REST Framework. Database: PostgreSQL.
- Keep frontend/backend independently runnable and document setup, migration, and run commands in README.
- Use environment variables for secrets and environment-specific database configuration. Commit only safe `.env.example` placeholders; ignore `.env`.
- Use Django migrations for schema changes.
- Use safe production defaults: `DEBUG=False`, explicit allowed hosts, environment-supplied secret key/database credentials, HTTPS, and environment-specific CORS/CSRF policy.
- Require authentication on patient/provider routes and APIs, except documented registration/sign-in and data-free health check endpoints.
- Enforce server-side role and ownership checks for every protected API operation; frontend visibility is not authorization.
- Do not seed sample patients or workflow records into the running clinic site. Show only records created through clinic workflows; use synthetic records only in isolated automated tests. Do not put real patient information, credentials, tokens, or database dumps in the repository or logs.

## 6. Acceptance criteria

- The guest landing experience has clear hierarchy and actionable entry points; it does not consist only of a logo and sign-in/sign-up links, and it has no academic/demo watermark or warning banner.
- The responsive application shell makes role, current section, and available actions understandable.
- Light and dark themes cover the full interface; the toggle is keyboard accessible, persists a local choice, and respects system preference when unset.
- Patient and provider registration/sign-in route to their distinct role-appropriate experiences; provider enrollment is controlled.
- Superusers are visibly identified as `ADMIN`, retain authorized provider-workspace access, and cannot enter patient experience through their administrator credentials alone.
- Patients cannot access another patient's records through API identifiers; providers can perform the authorized single-clinic workflows.
- Patient/provider dashboards use persisted appointment and follow-up data and provide useful loading, error, and empty states.
- Screening history shows a keyboard-accessible disclosure for complete long or nested screening values.
- Browser Back and Forward track in-app navigation without leaving a blank or unauthorized view.
- Patient directory, clinic follow-up worklist, and recent appointments each support useful search.
- The running site contains no seeded sample patient records; cleanup removes only known reserved demo fixtures and preserves user-created records.
- Appointment changes persist and are reflected for the relevant users; notifications (when implemented) are real, scoped, and dismissible/readable.
- An appointment assigned to a provider is absent from other providers' appointment lists, search results, details, and dashboards; unassigned requests are visible to eligible providers and superusers retain administrative access.
- A regular provider's patient directory contains only patients with a confirmed or completed appointment for that provider. The admin directory contains all patients and shows all associated providers, or `Unassigned`.
- Confirming a request associates its patient with that provider, retaining other accepted provider relationships. Pending-request context is visible only to its target provider(s) and superusers.
- Patient appointment booking lists eligible providers by name and specialty so patients can select the intended specialist for each request.
- Appointment request alerts reach only the assigned provider, or the active approved provider pool when the request is unassigned.
- Forms are labeled and keyboard accessible, server validation is authoritative, and common failures have understandable feedback.
- The current project status accurately identifies delivered features, remaining work, checks actually run, and one next implementation prompt.

## 7. Delivery sequence and completion state

The stages below have been implemented for the current academic demonstration scope. Exact tests, user-reported manual checks, and boundaries are recorded in `docs/PROJECT_STATUS.md`. The unresolved instructor-protocol, rubric, and deployment decisions are outside the completed feature scope.

Use one coherent increment at a time, adapting this order to explicit user priorities:

1. Establish authentication, role ownership, and protected API foundations.
2. Implement patient/provider authentication UI and role-aware navigation.
3. Implement appointment requests and provider appointment management.
4. Complete role-specific dashboards and the date-grouped follow-up worklist.
5. Implement persisted in-app notifications and role-appropriate account settings.
6. Apply the visual foundation across the landing page and app shell, including persistent light/dark mode.
7. Demo readiness: regression coverage, responsive/accessibility review, reproducible fictional demo data, setup walkthrough, and instructor-rubric review.

These are dependency and implementation stages, not a claim that each behavior has passed end-to-end verification. `docs/PROJECT_STATUS.md` identifies the current defects and verification state.

Defer multi-clinic tenancy, external health-system integrations, SMS/email, complex permissions, analytics suites, ML/CDS, diagnosis/treatment, and deployment automation unless explicitly required.

## 8. Open decisions

- Instructor rubric and the instructor-approved screening protocol requested by the user (including source, fields, eligible population, thresholds, and approved clinical wording).
- Classroom administrator access for approving provider account requests in Django admin.
- Whether deployment is part of the assignment; if shared, complete authentication, HTTPS, and production configuration before entering any patient data.

## 9. New instructor requirements (2026-11-27)

### 9.1 Dashboard UI Enhancement (Priority 1)
- **Patient Dashboard**: Redesign with modern card-based layout, improved visual hierarchy, better appointment cards with provider avatars/specialty badges, enhanced follow-up sections with progress indicators, screening history with expandable cards, and consistent action buttons with proper hover/focus/loading states.
- **Provider Dashboard**: Redesign with tabbed/sectioned layout for pending requests, today's schedule, upcoming appointments, and follow-up worklist. Add provider-specific metrics cards, improved appointment request cards with patient preview, quick-action buttons (accept/decline/view details), and better empty/loading states.
- Both dashboards should use the existing design token system, maintain full responsiveness, and support light/dark themes.

### 9.2 Provider Document Verification (Priority 2)
- **Backend**: Add `ProviderDocument` model with fields for document type (license, certification, diploma, specialty proof), file upload (PDF/image), specialty field, upload date, status (pending, approved, rejected), admin review notes, and reviewed-by/date.
- **Provider Registration Flow**: Extend provider registration to include document upload step or allow post-registration document submission.
- **Admin Review**: Django admin interface for reviewing submitted documents with approve/reject actions and notes.
- **Frontend**: Provider dashboard shows verification status badge; document upload UI in provider settings/profile section; status indicators (pending/approved/rejected) with admin feedback display.
- **Access Control**: Providers with pending/rejected verification cannot access full provider workspace (read-only or limited access until approved).
- **Upload attestation**: Only an authenticated provider account can submit a document. Require an explicit declaration, record its timestamp, and keep every upload pending until administrator review. File format/size checks do not establish that a credential is genuine; the administrator must review the submitted file before approval.

### 9.3 Patient Specialist Search & Selection (Priority 3)
- **Backend**: Add `specialty` field to provider profile (already exists in current model). Add search endpoint `/api/providers/search/` accepting query params: `specialty`, `name`, `disease/condition` (maps to specialty).
- **Disease-to-Specialty Mapping**: Maintain a mapping configuration (JSON/model) linking common conditions/diseases to relevant specialties (e.g., "diabetes" → "Endocrinology", "hypertension" → "Cardiology", "heart disease" → "Cardiology").
- **Frontend**: New "Find a Specialist" page for patients with search input (disease/condition/specialty), results showing provider cards with name, specialty, photo/avatar, availability, and "Book Appointment" action. Patient can select provider during appointment booking flow.
- **Integration**: Appointment request form pre-fills selected provider; shows provider specialty and available slots if configured.

### 9.4 Technical Notes for New Features
- All file uploads use Django's `FileField` with configured media storage; validate file types (PDF, JPG, PNG) and size limits.
- New API endpoints follow existing DRF patterns with proper permissions (IsAuthenticated, role-based).
- Database migrations required for ProviderDocument model and any provider profile extensions.
- Maintain existing design token system; new components use CSS variables from `theme.css`.
- No external integrations (email, SMS, cloud storage) — all local/demo only.

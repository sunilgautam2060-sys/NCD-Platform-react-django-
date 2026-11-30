# Project Guide

This guide summarizes the demonstration workflows and how to review the project. For installation and local run commands, start with the [README](../README.md).

## What the platform supports

The Digital NCD Clinic Platform is an academic, single-clinic web application for patient and provider workflows. It uses fictional data for demonstration and does not provide diagnoses, risk scores, or treatment advice.

| Role | Main tasks |
| --- | --- |
| Patient | Find a specialist, request appointments, review appointment and screening history, respond to proposed appointment times, and read notifications. |
| Provider | Review appointment requests, accept or decline them, suggest another time, manage patient records, capture neutral screening observations, and track follow-ups. |
| Clinic administrator | Review provider enrollment and verification requests through Django admin. |

## Appointment flow

1. A patient requests an appointment with an eligible provider.
2. The provider accepts or declines the request, or proposes a different time.
3. If a different time is proposed, the patient accepts or declines it. Acceptance confirms the appointment at the proposed time; declining leaves the original request pending.
4. Both dashboards show appointment status and timing. Appointment times use the clinic timezone, Asia/Kathmandu.

## Data and access boundaries

- Patient and provider data APIs require authentication and enforce role and ownership checks on the server.
- Dashboard hide controls are personal presentation preferences; they do not delete records.
- Screening entries are neutral observations. No clinical interpretation is included.
- Provider document format checks do not prove authenticity. Administrators review submitted documents.
- Production deployment is outside the current demonstration scope.

## Verification snapshot

The latest recorded checks include a successful frontend production build, 17 Playwright checks using fictional mocked API responses, a focused appointment-proposal backend regression on transient SQLite, Django system checks, and migration consistency checks. These checks do not represent a live authenticated browser session against PostgreSQL.

See [Project Status](PROJECT_STATUS.md) for the latest implementation notes, exact verification history, open decisions, and handoff prompt.

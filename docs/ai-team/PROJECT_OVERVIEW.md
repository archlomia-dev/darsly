# DARSLY — Project Overview (Current)

## What DARSLY is
DARSLY is a simple static website for a tutoring/support centre to publish **teacher names** and their **weekly working schedule**.

This version is a **static prototype** (no backend, no accounts, no real database).

## Core users
- **Public visitor:** views teacher weekly schedule.
- **Admin (local gate):** adds/edits/deletes teachers and sets day/time schedule (password gate from `frontend/config.js`).

## MVP features (current)
- Public weekly schedule table (Sun–Sat) with clock times and day-off/empty states.
- Search/filter teachers.
- Admin: add/edit/delete teacher, per-day start/end time inputs, Day off toggle, validation.
- Local persistence in browser `localStorage` (no fake seed data).
- GitHub Pages compatible static deploy.

## Out of scope (current static version)
- Student registration/login, enrollment requests, approvals.
- Real backend/API/database, notifications, announcements.
- Multi-device shared data or real security.

## Shared project
- One shared application: `/home/arch/darsly`
- Source of truth: `frontend/` (static HTML/CSS/JS)
- Deploy copy: `docs_site/` (kept in sync)
- Legacy unused prototype: `backend/` + `database/` (Flask/SQLite)

## Definition of done (current)
- `./run.sh` serves the static site locally.
- Public can view weekly schedule; admin can manage teachers locally.
- No backend/tunnel/API dependencies; no fake demo data.
- `python3 tests/smoke_static.py` passes.

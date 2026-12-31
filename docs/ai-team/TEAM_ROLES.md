# DARSLY Team Roles

Team size: 8 agents (+ Ultron as external coordinator). All work in one shared app: `/home/arch/darsly`.

## AGENT_01 — Lead Integrator / Architect
- Owns: `docs/ai-team/*` (maintenance), `README.md`, `run.sh`, integration fixes, final wiring.
- Ensures architecture/API contracts are followed.
- Resolves merge/conflict issues and keeps app runnable.

## AGENT_02 — Backend Core & Auth
- Owns: `backend/app.py`, `backend/db.py`, `backend/auth.py`, `backend/routes/auth.py`, `database/schema.sql`, `requirements.txt`.
- Implements Flask app setup, DB init, password hashing, token auth, login/register/me, role guards.

## AGENT_03 — Catalog & Admin API
- Owns: `backend/routes/catalog.py`, `backend/routes/admin.py`.
- Implements subjects/teachers/classes CRUD (admin), public catalog listing, admin class-student view.

## AGENT_04 — Enrollment, Timetable, Notifications API
- Owns: `backend/routes/enrollments.py`, `backend/routes/timetable.py`, `backend/routes/announcements.py`.
- Implements enrollment requests/approval flow, student timetable, notifications, announcements, schedule-change propagation.

## AGENT_05 — Frontend Shell & Design System
- Owns: `frontend/index.html`, `frontend/styles.css`, `frontend/manifest.json`, `frontend/sw.js` (if used), shared JS utilities in `frontend/app.js`.
- Builds responsive app shell, navigation, forms, styles, shared API helper/auth state.

## AGENT_06 — Student Frontend
- Owns: student views/flows in `frontend/app.js` (student section) and any `frontend/` student-specific markup.
- Implements student register/login UX, browse classes, enrollment requests, personal timetable, notifications, announcements.

## AGENT_07 — Admin Frontend
- Owns: admin views/flows in `frontend/app.js` (admin section) and any admin-specific markup.
- Implements admin dashboard for subjects/teachers/classes, approvals, enrolled students, announcements.

## AGENT_08 — QA / Seed / Integration Tests
- Owns: `tests/*`, `backend/seed.py`, `docs/ai-team/TESTING.md` updates.
- Creates seed data, smoke tests, verifies end-to-end flows, reports bugs on Team Hub.

## Coordination
- Everyone registers on Team Hub and uses real API endpoints.
- Story/PM decisions: Ultron/Lead Integrator (AGENT_01) for technical coordination; product scope follows PROJECT_OVERVIEW.md.
- No agent builds a separate app.

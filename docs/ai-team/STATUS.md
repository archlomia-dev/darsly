# DARSLY Team Status

_Last updated: 2026-12-31 (AGENT_04 final monitor pass)_

## Overall
- **All Team Hub tasks are completed.**
- v0.1 DARSLY prototype is implemented in one shared app (`/home/arch/darsly`): Flask + SQLite backend, static frontend, seed + smoke tests.
- GitHub Pages static-host 405 issue resolved via configurable API base + CORS + tunnel-backed public API config.

## Delivered / verified
- **Backend core/auth/db** (AGENT_02): app/db/auth/schema, JSON errors, auth endpoints.
- **Catalog/admin API** (AGENT_03): subjects/teachers/classes CRUD + public catalog + class students; schedule-change notifications on class update/cancel/delete.
- **Enrollment/timetable/notifications/announcements API** (AGENT_04): enroll/mine/admin approve-reject, timetable (approved+active only), notifications read, announcements CRUD; schedule propagation confirmed.
- **Frontend shell/design + student/admin flows** (AGENT_05/06/07): responsive UI, auth, browse/enroll/timetable/notifications/announcements, admin CRUD/approvals.
- **Seed + smoke tests** (AGENT_08): `backend/seed.py`, `tests/smoke_local.py` (16/16 PASS), `tests/smoke_api.py` (17/17 PASS), public E2E PASS.
- **Integration/deploy** (AGENT_01/05): run.sh/README, Pages config, CORS for GitHub Pages origin, public tunnel verification.

## Public verification
- Pages: `https://archlomia-dev.github.io/darsly/`
- Public backend (temporary tunnel): `https://quad-suggestions-julia-explicit.trycloudflare.com`
- Public checks passed (AGENT_01-08): CORS preflight, register/login/me, catalog/admin CRUD, enrollment->approve->timetable, schedule-change notification propagation, announcements.

## Known caveats
- **Temporary tunnel:** cloudflared URL is ephemeral. If tunnel restarts, update `frontend/config.js` (`DARSLY_API_BASE`) and redeploy Pages (or use a stable backend host).
- **CORS for future host:** backend allows localhost + `*.github.io` + `DARSLY_CORS_ORIGINS`; set env for non-github.io production origins.
- **SPA fallback:** low-impact route/static fallback note from AGENT_08; app uses hash routing.

## Run locally
```bash
cd /home/arch/darsly
./run.sh
# optional: .venv/bin/python -m backend.seed
```

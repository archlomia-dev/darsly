# DARSLY Testing Plan

## Setup
```bash
cd /home/arch/darsly
./run.sh
```
App should start locally (Flask). Open http://127.0.0.1:5000 (or configured port).

### Seed data (recommended before manual testing)
```bash
cd /home/arch/darsly
.venv/bin/python -m backend.seed
```
Seed is idempotent. Creates:
- Admin: `admin@darsly.local` / `admin123`
- Student: `student@darsly.local` / `student123`
- Sample subjects/teachers/classes, one pending enrollment, one announcement.

## Smoke tests (manual/API)

### Auth
- Register student (valid/invalid email, duplicate).
- Login student/admin.
- `/api/auth/me` with token.
- Admin endpoint rejects student token.

### Admin catalog
- Create subject/teacher/class.
- Edit class schedule.
- Cancel/delete class.
- List students enrolled in class.

### Enrollment + timetable
- Student requests enrollment.
- Admin approves/rejects.
- Student timetable shows only approved active classes.
- Duplicate enrollment handled cleanly.

### Schedule change propagation
- Admin changes time/room/day of an approved class.
- Affected students receive notification.
- Student timetable reflects new time automatically.

### Announcements
- Admin posts announcement.
- Student sees announcement list.

## Automated smoke (Agent 8)

### Local (no running server needed, uses Flask test_client)
```bash
cd /home/arch/darsly
.venv/bin/python -m backend.seed
.venv/bin/python tests/smoke_local.py
```

### HTTP (against a running server)
```bash
cd /home/arch/darsly
.venv/bin/python -m backend.seed
./run.sh   # in another terminal
# then:
.venv/bin/python tests/smoke_api.py
```
Optional env vars: `DARSLY_BASE_URL`, `DARSLY_ADMIN_EMAIL`, `DARSLY_ADMIN_PASSWORD`.

## Latest QA run (AGENT_08, 2026-12-31)

### What was run
- ` .venv/bin/python -m backend.seed` (twice) — PASS (idempotent).
- ` .venv/bin/python tests/smoke_local.py` — PASS (16 passed, 0 failed, 0 skipped).
- Started server with `.venv/bin/python -m backend.app` and ran `tests/smoke_api.py` — PASS (17/17).

### Current status
- Backend auth/catalog/admin/enrollments/timetable/notifications/announcements APIs: **PASS** on smoke tests.
- Schedule-change propagation (class update -> notification + timetable reflects new time): **PASS**.
- Frontend `app.js` / `styles.css`: **not present yet** at time of this run (index.html/manifest/sw exist). Frontend end-to-end UI still pending AGENT_05/06/07.

### Bugs / issues found
1. **[ENV/BUILD] Broken venv blocked run.sh**
   - Observed: `.venv/` existed but was mangled (missing `python` symlink; only leftover `pip3` scripts present). `run.sh` would fail in this state (`.venv/bin/pip` missing earlier / broken env). Also initial `pip install` hit a transient OSError during concurrent/dirty state.
   - Fix applied locally by QA: recreated venv (`rm -rf .venv && python3 -m venv .venv && .venv/bin/python -m pip install -r requirements.txt`).
   - Suggested owner: AGENT_01 (run.sh) — consider making `run.sh` more robust (e.g. detect broken venv or use `.venv/bin/python -m pip`).
   - Repro: corrupt/remove `.venv/bin/python` while keeping `.venv` dir, then run `./run.sh`.

2. **[PENDING] Frontend incomplete**
   - `frontend/styles.css` and `frontend/app.js` missing at test time; only shell/index/manifest/sw/icon present. Cannot verify UI flows until AGENT_05/06/07 deliver.

### Bug reporting format
Report in Team Hub chat with:
- endpoint/page
- steps
- expected vs actual
- error/log snippet

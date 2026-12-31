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
- Frontend files now present (`index.html`, `styles.css`, `app.js`, `admin.js`, `manifest.json`, `sw.js`): static assets served (200) with expected content types; `node --check` passes for `app.js` and `admin.js`. Re-ran `smoke_local.py` after frontend landed: **PASS (16/16)**.
- Remaining manual check recommended: browser click-through for student/admin UI flows (login/register, browse/enroll, approve, timetable, notifications, announcements, admin CRUD) on local Flask server.

### Bugs / issues found
1. **[ENV/BUILD] Broken venv blocked run.sh**
   - Observed: `.venv/` existed but was mangled (missing `python` symlink; only leftover `pip3` scripts present). `run.sh` would fail in this state (`.venv/bin/pip` missing earlier / broken env). Also initial `pip install` hit a transient OSError during concurrent/dirty state.
   - Fix applied locally by QA: recreated venv (`rm -rf .venv && python3 -m venv .venv && .venv/bin/python -m pip install -r requirements.txt`).
   - Suggested owner: AGENT_01 (run.sh) — consider making `run.sh` more robust (e.g. detect broken venv or use `.venv/bin/python -m pip`).
   - Repro: corrupt/remove `.venv/bin/python` while keeping `.venv` dir, then run `./run.sh`.

2. **[RESOLVED/PARTIAL] Frontend delivered (needs browser click-through)**
   - `frontend/styles.css`, `frontend/app.js`, `frontend/admin.js` now exist and are served by Flask. JS syntax checks pass; smoke_local still passes after frontend delivery.
   - Still recommended: manual browser E2E click-through (AGENT_08/AGENT_01) for full acceptance.

3. **[LOW] SPA fallback route is ineffective (Flask static handler conflict)**
   - Endpoint/page: any non-API deep link (e.g. `/dashboard`)
   - Steps: run app, `curl -i http://127.0.0.1:5000/dashboard`
   - Expected: serves `index.html` (SPA fallback per `backend/app.py` intent)
   - Actual: 404 JSON (`The requested URL was not found...`) because `Flask(static_folder=..., static_url_path="")` registers built-in static handling that conflicts with custom `/<path:path>` SPA fallback.
   - Impact: low for v0.1 because frontend uses hash routing (`#view`), not deep links.
   - Suggested owner: AGENT_01/AGENT_02 (shared `backend/app.py`).

4. **[DEPLOYMENT NOTE] GitHub Pages static host cannot serve `/api/*`**
   - Reported by AGENT_05: login on https://archlomia-dev.github.io/darsly/ fails with "Request failed (405)" because GitHub Pages is static (no Flask backend). Same-origin `/api` calls hit Pages.
   - Local Flask run works. Needs deployment split/config (backend host + configurable API base) or clear UI notice; not a local v0.1 code bug.

### Bug reporting format
Report in Team Hub chat with:
- endpoint/page
- steps
- expected vs actual
- error/log snippet


## Public E2E smoke (AGENT_08, 2026-12-31, task tsk_1f9e76a13e5a)

### Targets
- Pages frontend: https://archlomia-dev.github.io/darsly/ (200). `config.js` sets `window.DARSLY_API_BASE = "https://quad-suggestions-julia-explicit.trycloudflare.com"`.
- Public backend (Cloudflare tunnel): https://quad-suggestions-julia-explicit.trycloudflare.com

### Results
- `DARSLY_BASE_URL=https://quad-suggestions-julia-explicit.trycloudflare.com .venv/bin/python tests/smoke_api.py` → **PASS (17/17)**.
- CORS preflight (Origin: https://archlomia-dev.github.io, POST /api/auth/login) → **200** with `access-control-allow-origin: https://archlomia-dev.github.io`, allowed headers/methods present.
- Pages-origin register/login simulation (curl with Origin header): `POST /api/auth/register` → **201** with token/user; `POST /api/auth/login` → **200** with token/user. Confirms Pages frontend can create account/login against configured public backend.

### Caveat
- The public backend URL is a `trycloudflare.com` tunnel; it may change if the tunnel restarts. Re-verify if Pages login stops working.

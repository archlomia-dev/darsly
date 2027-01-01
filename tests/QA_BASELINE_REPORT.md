# QA Baseline Report (DARSLY)

Date: 2027-01-01
Agent: QA_TESTER
Scope: baseline audit of current repo state against new requirements + smoke checks

## Environment / what was tested
- Repo: `/home/arch/darsly` (dirty working tree; other agents actively modifying files)
- Static smoke test: `python3 tests/smoke_static.py` => PASS (57/57)
- Backend import: `.venv/bin/python -c "from backend.app import app; print('import ok')"` => PASS
- Backend functional smoke (Flask test client, fresh temp DB): register/login blocked by schema mismatch (see B1)

## New requirements status (current baseline)

1. **Phone-friendly / responsive UI** — PARTIAL (code audit only)
   - Viewport meta present (`frontend/index.html`).
   - CSS has breakpoints (`@media max-width: 900px/700px`), flex-wrap on nav/toolbars/forms.
   - Risk: schedule tables use `min-width: 860px/980px` => horizontal scrolling on phones (acceptable for data tables, but needs real-device verification).
   - New student/admin panels need mobile verification once functional.

2. **Student login screen** — UI PRESENT, BACKEND BROKEN
   - Frontend has student login/register views and nav (`#studentLoginView`, `#studentRegisterView`, `#studentLoginForm`).
   - Backend `/api/auth/register` + `/api/auth/login` return 500 on fresh DB due schema mismatch (B1).

3. **Student chooses his teachers (clean personal timetable)** — PARTIALLY IMPLEMENTED, UNTESTABLE E2E
   - Frontend has "My teachers" selection UI + "My timetable" tab.
   - Backend has `backend/routes/timetable.py` endpoints (`/api/student/teachers`, selection/timetable logic) but uses `teacher_schedules` table name; schema defines `teacher_schedule_slots` (B3). Needs integration verification.

4. **Students cannot add teachers; students can see timetables** — PARTIAL
   - No student "add teacher" UI observed. Public schedule view exists.
   - Must be re-verified after auth/roles are wired end-to-end.

5. **Student profile: picture, bio, "student qr number"** — UI PRESENT, BACKEND BROKEN
   - Frontend profile tab includes bio, QR number, profile picture upload, QR image upload/display.
   - Backend routes exist (`/api/me`, `/api/me/profile-picture`, `/api/me/qr-image` in students.py) but depend on broken user/profile schema contract (B1/B2).

6. **Student uploads QR picture manually and can access it for real-life presence registration** — PARTIALLY IMPLEMENTED, BROKEN
   - Frontend shows QR number + QR image preview/access.
   - `backend/routes/presence.py` exists, but has model/path mismatches (B2/B3) and frontend/admin wiring appears inconsistent (`/api/admin/students*` vs `/api/presence/*`).

## Blocking bugs (report)

### B1 — CRITICAL: auth/profile schema mismatch breaks register/login
- **Where:** `backend/routes/auth.py`, `backend/routes/students.py`, `backend/db.py`, `database/schema.sql`
- **Expected:** Fresh DB init supports register/login/profile fields consistently.
- **Actual:** `auth.py` and `students.py` SELECT/INSERT `users.bio, profile_picture, qr_number, qr_image`, but `schema.sql` defines `student_profiles` table (different columns) and `db.py run_migrations()` does NOT add those columns to `users`.
- **Repro (fresh temp DB):**
  1. Init app with clean DB.
  2. `POST /api/auth/register` JSON `{name,email,password}`.
  3. Observe 500 `sqlite3.OperationalError: table users has no column named bio`.
  4. `POST /api/auth/login` also fails with `no such column: bio`.
- **Impact:** Blocks student account creation/login and all profile/selection/QR flows.

### B2 — HIGH: uploaded image storage path mismatch (images will 404)
- **Where:** `backend/routes/students.py` saves to `frontend/uploads/...` and returns `/uploads/...`; `backend/app.py` serves `/uploads/<path>` from `database/uploads` (`UPLOADS_DIR`).
- **Expected:** saved upload path and served path must match.
- **Actual:** file saved under frontend/uploads but server looks under database/uploads.
- **Impact:** profile picture / QR image upload likely returns URL that 404s.

### B3 — HIGH: table/model name mismatches across backend modules
- **Where:** `timetable.py` uses/creates `teacher_schedules`; schema/db use `teacher_schedule_slots`.
- **Where:** `presence.py` uses `presence_records` and looks up `student_profiles.profile_image_path/qr_image_path`; schema defines `presence_logs` and students.py stores on `users.profile_picture/qr_image`.
- **Impact:** timetable selection/presence flows inconsistent/broken depending on which table is actually populated.

### B4 — MEDIUM: `/api/auth/me` returns incomplete profile (legacy shape)
- **Where:** `backend/auth.py:get_current_user()` selects only `id,name,email,role,created_at`.
- **Impact:** clients calling `/api/auth/me` won't get bio/qr/profile fields; `/api/me` (students.py) does. Frontend must be consistent.

### B5 — MEDIUM: run/docs still static-server mode
- **Where:** `run.sh` runs `python -m http.server frontend`; README still describes static site.
- **Impact:** conflicts with new backend-required features; easy to run wrong mode.

### B6 — LOW: smoke test is stale / false confidence
- **Where:** `tests/smoke_static.py` still asserts old static-only assumptions (e.g. no API refs / no "My timetable" exact string checks that miss current UI) and passes despite new API-driven frontend.
- **Impact:** CI/smoke can pass while new requirements are broken.

## Notes / evidence
- Existing static smoke still passes (57/57) but does not cover new requirements.
- Backend import passes.
- New frontend UI sections exist (student login/register/profile/teacher selection/QR upload).
- New backend route files exist (`students.py`, `timetable.py`, `presence.py`) but are not integration-consistent yet.

## Recommended next fixes (for dev agents)
1. Pick ONE profile data model: either `users` columns OR `student_profiles` table; align schema.sql, db.py migrations, auth.py, students.py, presence.py, frontend.
2. Align uploads: save + serve from same root (`database/uploads`) and return `/uploads/...` URLs.
3. Align schedule/presence table names to schema (`teacher_schedule_slots`, `presence_logs`) or update schema consistently.
4. Make `/api/auth/me` return the same public user shape as `/api/me`.
5. Update run.sh/README to run Flask backend; update smoke tests to cover real new flows.

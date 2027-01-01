# DARSLY — Project Report (Detailed)

**Date:** 2026-12-31 / 2027-01-01 (work session)  
**Workspace:** `/home/arch/darsly`  
**GitHub repo:** https://github.com/archlomia-dev/darsly  
**Live site (GitHub Pages):** https://archlomia-dev.github.io/darsly/

---

## 1) Project summary

DARSLY started as a v0.1 educational scheduling platform prototype for tutoring/support centres (Algeria). The original MVP design (from `docs/ai-team/*`) was:

- **Frontend:** HTML/CSS/JavaScript (single-page app)
- **Backend:** Python Flask + SQLite
- **Roles:** Student and Admin
- **Core features:** register/login, browse classes, request enrollment, admin approvals, personal timetable, notifications, announcements, schedule-change propagation

During the session, the project was first built as the Flask + SQLite MVP by multiple agents, then **reset/simplified** by user request into a **static GitHub Pages-compatible website** (no Flask, no tunnel) with a much smaller scope:

- Public page shows **teachers + weekly working schedule**
- **Admin** adds/edits/deletes teachers and working times
- **No student registration**, no enrollment requests, no notifications
- **No fake/seed teachers**
- Data stored in browser **localStorage**
- Works on **GitHub Pages**

---

## 2) Final (current) product (static site)

### What the live site does
- Shows a **weekly schedule table** (days as columns: Sunday–Saturday)
- Shows **clock times** (HH:MM – HH:MM) for each teacher/day
- Admin can sign in and manage teachers:
  - Add teacher
  - Edit teacher
  - Delete teacher
  - Set working time per day (start/end time)
  - Mark day as “Day off”
  - Copy Sunday hours to Monday–Thursday
  - Clear all days
- Search teachers by name
- Teacher count display
- No backend/API required

### What was intentionally removed (per user request)
- Student registration/login
- Enrollment requests/approvals
- Notifications
- Personal student timetable
- Fake seeded teachers/names
- Flask/tunnel dependency for the website

### Admin access (static site)
- Admin button on top right
- Password: `admin123` (configured in `frontend/config.js`)
- Session stored in browser session storage (with safe fallback)

### Data storage
- Teachers are saved in browser `localStorage` key: `darsly_teachers_v2` (configurable)
- This means data is per-browser/per-device (static site, no central DB)

---

## 3) Final technical structure

### Main frontend files (current)
- `frontend/index.html` — static SPA markup (schedule view + admin login + admin editor)
- `frontend/styles.css` — styling (responsive table/editor)
- `frontend/app.js` — static app logic (localStorage CRUD, rendering, validation)
- `frontend/config.js` — static config (`adminPassword`, `storageKey`)
- `frontend/manifest.json` — PWA manifest
- `frontend/sw.js` — service worker (cache)
- `frontend/assets/icon.svg` — icon

### Legacy/backend files still in repo (from MVP phase)
The repo still contains backend/MVP-era files (Flask app, DB schema, some routes/docs/tests). The **live GitHub Pages site** does not use them.

Examples:
- `backend/` (Flask app, auth, db, routes)
- `database/schema.sql`
- `run.sh`, `requirements.txt`
- `tests/` (static smoke test and docs)

---

## 4) Team / agents and coordination

### Team Hub
- Team Hub used: `http://127.0.0.1:3000`
- Agent role used in this session: **AGENT_05 (Frontend Shell & Design System)**
- Also acted as a worker/fixer and handled GitHub deploy/push tasks when needed.

### Agents involved (as tracked in Team Hub)
- AGENT_01 Lead Integrator / Architect
- AGENT_02 Backend Core & Auth
- AGENT_03 Catalog & Admin API
- AGENT_04 Enrollment/Timetable/Notifications API
- AGENT_05 Frontend Shell & Design System (this agent)
- AGENT_06 Student Frontend
- AGENT_07 Admin Frontend
- AGENT_08 QA / Seed / Tests

### Coordination notes
- Shared-file ownership was defined in `docs/ai-team/INTEGRATION_RULES.md`.
- In practice, some agents overwrote shared frontend files (especially `frontend/app.js` / `frontend/index.html`), which caused regressions later. These were fixed and redeployed.

---

## 5) Timeline / major phases

### Phase A — Initial MVP build (Flask + SQLite)
- Read AGENT_05 brief and project docs.
- Registered in Team Hub and claimed AGENT_05 slot/task.
- Built frontend shell/design system foundation (layout, styles, routing/helpers).
- Other agents implemented backend routes and admin/student frontend flows.
- Smoke tests and seed/tests were added by QA agent(s).

### Phase B — GitHub publish + Pages deployment
- Initialized local git repo and pushed to GitHub.
- Created/deployed GitHub Pages (gh-pages branch) for static frontend.
- Encountered GitHub Pages limitation: backend API not available on static hosting.

### Phase C — Bug report: login 405 on GitHub Pages
- User tested Pages site and got `Request failed (405)` on login.
- Root cause: static Pages had no Flask backend; frontend called `/api/*` on Pages.
- Temporary mitigation: exposed local backend via Cloudflare tunnel and configured frontend API base.
- This was later superseded by full static reset.

### Phase D — Full reset to static GitHub Pages site (final direction)
- User requested no Flask/tunnel, no fake teachers, no registration/enrollment.
- Rebuilt app as static teacher schedule (localStorage).
- Deployed static version to GitHub Pages.

### Phase E — UI/UX fixes (schedule table + login/cache/save bugs)
- Replaced free-text working time with weekly day columns + clock time inputs.
- Fixed stale service worker cache issues.
- Fixed admin login/storage crash.
- Fixed schedule save behavior so entered times appear.

---

## 6) Bugs / issues found and fixes

## 6.1 Login failed on GitHub Pages with `Request failed (405)`
**Reported by user:** “Request failed (405)” when trying to log in on GitHub Pages.

**Cause:**  
The site was deployed as static GitHub Pages, but the frontend still called Flask API endpoints (`/api/auth/login`, etc.). GitHub Pages cannot handle backend POST/API routes, so requests failed (405).

**Fix (intermediate):**
- Added configurable API base support (`window.DARSLY_API_BASE` / localStorage / config) in frontend code.
- Improved error messages for static hosting / missing backend.
- Used a temporary public tunnel to local Flask backend for testing.

**Final fix (chosen by user direction):**
- Rebuilt the site as a fully static app (no backend required), removing the need for API/login backend on Pages.

**Status:** Resolved by static reset.

---

## 6.2 Static Pages + backend CORS/split-deploy issues (intermediate phase)
**Issue:** If frontend (Pages) calls a backend on another origin, CORS must allow the Pages origin.

**Fixes applied during intermediate phase:**
- Backend CORS logic was updated to allow localhost and GitHub Pages origins (`*.github.io`) and configurable origins.
- Frontend API base made configurable.

**Status:** Relevant only to intermediate Flask+Pages split setup; final site is static.

---

## 6.3 Shared frontend file overwrite conflicts
**Issue:** Multiple agents edited/overwrote shared files (`frontend/app.js`, `frontend/index.html`, `frontend/styles.css`), causing mismatches/regressions.

**Examples:**
- AGENT_05 shell/app structure overwritten by AGENT_06 integrated version.
- Later fixes were overwritten by subsequent agent edits.

**Fix:**
- Re-integrated IDs/script order and compatibility.
- Reapplied critical fixes after overwrites.
- Redeployed clean gh-pages builds.

**Status:** Mitigated; final static version deployed.

---

## 6.4 Stale Service Worker cache (old broken files served)
**Symptoms reported by user:**
- Admin login appeared to do nothing.
- Old behavior persisted after deploy.
- Wrong password showed old message style; correct password gave no visible effect.

**Cause:**  
Old service worker cached previous site files and kept serving stale JS/HTML.

**Fixes:**
- Added cache-clearing logic (unregister service workers + clear caches).
- Bumped service worker cache version (`darsly-static-v1` → `v2`/later).
- Added script version query (`app.js?v=...`, `config.js?v=...`) and visible footer version (`v4` → `v5` → `v6` → `v7` → `v8`).
- Removed SW registration from final static page (to avoid sticky cache issues).

**User action needed in some cases:** hard refresh / Incognito to drop already-controlled SW.

**Status:** Resolved (with cache-bust/deploy).

---

## 6.5 Admin login error: `setItem` storage crash
**Reported by user:**  
`Error: Uncaught TypeError: Failed to execute 'setItem' on 'Storage': 2 arguments required, but only 1 present.`

**Cause (actual deployed regression):**  
A broken/overwritten `setAdmin()` implementation reappeared in deployed JS (agent overwrite/regression), causing storage/login handling to fail.

**Fix:**
- Replaced with safe `setAdmin()` / `isAdmin()` using try/catch and proper `setItem(key, value)`.
- Added fallback in-memory admin flag (`window.__darsly_admin`) when storage is blocked.
- Made `saveTeachers()` resilient to storage errors.

**Status:** Resolved (v5+ / v7 redeploy).

---

## 6.6 Times not shown in table after saving
**Reported by user:** saved entries showed empty times / dashes / “Day off” unexpectedly.

**Causes:**
- Default schedule rows were ambiguous (empty times + off not clearly enforced).
- Old saved records could contain empty time values.
- UI behavior allowed confusion around “Day off” checkbox and entered times.
- Agent overwrite reverted earlier fixes.

**Fixes:**
- Changed defaults to **Day off = checked** for new rows.
- Required at least one valid working day before save.
- Made time display clearer (`Day off` / `HH:MM – HH:MM`).
- Improved save logic to accept entered start/end times correctly.
- Stopped clearing typed values in a confusing way; treated a row with both start+end as working time.
- Reapplied fixes after overwrite and redeployed.

**Status:** Resolved (v6–v8).

---

## 6.7 “Day off checked but times entered” confusion
**Reported by user:** entered times for Tuesday/Saturday but got validation error because “Day off” was still checked.

**Cause:** validation treated checked “Day off” as off, even if user had entered both times.

**Fix:**
- Save logic now treats a row with both start and end times as a working day.
- Validation message clarified.
- Form behavior made less destructive/confusing.

**Status:** Resolved (v8).

---

## 6.8 GitHub push/workflow scope issue (intermediate)
**Issue:** pushing GitHub Actions workflow failed due token missing `workflow` scope.

**Fix:**
- Pushed main without workflow commit.
- Deployed Pages via `gh-pages` branch instead.

**Status:** Resolved.

---

## 6.9 GitHub Pages path issues (intermediate)
**Issue:** absolute paths (`/styles.css`) can break on project Pages path.

**Fix:**
- Switched to relative paths (`./styles.css`, `./app.js`, etc.) and relative manifest/SW paths.

**Status:** Resolved.

---

## 7) Deployment details

### GitHub
- Repository: `https://github.com/archlomia-dev/darsly`
- Main branch: `main`
- Pages branch: `gh-pages` (static site deploy)

### Live site
- `https://archlomia-dev.github.io/darsly/`

### Deploy method used
- Build static frontend in `frontend/`
- Copy `frontend/*` to a clean `gh-pages` branch and force push
- (Also pushed source to `main`)

### Notes about localStorage on Pages
- Data is stored per browser/device (not shared globally).
- This is expected for a static no-backend site.

---

## 8) Security / limitations (current static version)

### Current limitations
- No real backend auth (static site)
- Admin password is client-side (`frontend/config.js`)
- Data is local to browser (`localStorage`), not centralized
- No multi-user sync

### Why this is acceptable for current request
User requested a GitHub Pages-compatible site with no Flask/tunnel and simple admin-managed teacher schedule.

---

## 9) Files changed/created during reset (key)
- Rebuilt: `frontend/index.html`, `frontend/styles.css`, `frontend/app.js`, `frontend/config.js`, `frontend/sw.js`, `frontend/manifest.json`
- Updated: `README.md`, `docs/ai-team/TESTING.md`, `docs/ai-team/STATUS.md`
- Removed old static test files later: `tests/smoke_api.py`, `tests/smoke_local.py`
- Added: `tests/smoke_static.py` (by agent)
- Added this report: `docs/PROJECT_REPORT.md`

---

## 10) Current status

- Static GitHub Pages site is deployed.
- Teacher weekly schedule table (day columns + clock times) implemented.
- Admin add/edit/delete flow implemented.
- Major reported bugs (405 on Pages, stale cache, login crash, schedule not showing) fixed.
- If user sees old behavior, they should open Incognito or hard refresh to clear old SW cache and confirm latest version footer.

---

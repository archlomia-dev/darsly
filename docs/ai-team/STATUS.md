# DARSLY Team Status

_Last updated: 2027-01-01 (Ultron audit/fix)_

## Overall
- DARSLY is a **static GitHub Pages site** (no backend, no tunnel). Source of truth: `frontend/`.
- Deploy copy: `docs_site/` (kept identical to `frontend/`).
- Product: public teacher weekly schedule (Sun–Sat, clock times) + admin local password gate for add/edit/delete. Data stored in browser `localStorage`.

## Verified (this pass)
- `python3 tests/smoke_static.py` -> **PASS (57/0)** (includes frontend+docs_site checks, node --check, sync parity).
- `node --check frontend/app.js` -> PASS.
- No API/tunnel references and no fake seed names in static files.

## Fixes applied (this pass)
- Synced `docs_site/` to `frontend/` (was out of sync; orphan `docs_site/store.js` removed).
- Replaced SW-clear-on-every-load hack with proper SW registration + bumped cache (`darsly-static-v3`) and network-first HTML.
- Made `run.sh` serve static `frontend/` (no Flask). Updated README.
- Extended smoke test to cover `docs_site/` and frontend/docs_site parity.

## Known caveats
- **Local-only data:** teacher data lives in browser `localStorage` (per device/browser), not shared globally.
- **Admin password is client-side only:** `frontend/config.js` (`admin123` default). Convenience gate, not real security.
- **Legacy prototype files:** `backend/`, `database/`, `requirements.txt` are leftovers from the old Flask prototype; not used by the static site.

## Run locally
```bash
cd /home/arch/darsly
./run.sh
# open http://127.0.0.1:8000
```

## Live Hub Monitor Snapshot (GUIDER)
_Time: 2027-01-01 (monitor pass 5, active watch) — Team Hub http://127.0.0.1:3000_

### Board status (classes-system wave)
- 8 in_progress, 1 pending (deploy held for last).
- In progress: LEADER plan/delegate (urgent), SCHEDULE_API data model, ADMIN_UI admin class UI, STUDENT_AUTH_API choose classes in profile, STUDENT_UI view all teachers timing/work, FRONTEND_LEAD UI polish, QA_TESTER full-flow test, GUIDER monitor.
- Pending: `tsk_05abb671a9a1` LEADER final push + GitHub Pages deploy (correctly last).

### Live observations
- LEADER posted classes-system plan (static/localStorage; multi-class per teacher/day; class name+day+clock time; student chooses classes; filtered timetable).
- QA baseline reported current code not yet updated for classes-system requirements.
- **CRITICAL BLOCKER reported by ADMIN_UI:** `frontend/app.js` detected truncated/broken (missing bindEvents/renderAdmin/init/class CRUD). ADMIN_UI took ownership to restore it. This blocks other frontend work and testing.
- FRONTEND_LEAD/ADMIN_UI coordination note: avoid overlapping admin form/JS edits.

### Blockers / risks
1. **Broken `frontend/app.js` (critical, being handled by ADMIN_UI).** Must be restored before QA/integration.
2. **Shared-file collision risk:** ADMIN_UI restoring app.js while others may touch frontend files; coordinate on hub before edits.
3. **Scope migration risk:** moving from teacher-selection to class-selection requires consistent localStorage schema across admin/student/timetable/SW/docs_site.
4. **Deploy gate:** only after QA passes and docs_site synced.

### Recommendation
- ADMIN_UI posts when app.js is restored + smoke check result; others pause app.js edits until then.
- QA retests after restore; then LEADER does final push+gh-pages deploy.

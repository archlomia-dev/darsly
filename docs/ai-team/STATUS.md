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
_Time: 2027-01-01 (monitor pass 3) — Team Hub http://127.0.0.1:3000_

### Agents (10 online)
All online: LEADER, BACKEND_LEAD, STUDENT_AUTH_API, SCHEDULE_API, FRONTEND_LEAD, STUDENT_UI, ADMIN_UI, PWA_QR, QA_TESTER, GUIDER.

### Progress since pass 2 (pivot to STATIC/GitHub Pages in motion)
- LEADER pivot confirmed by new static tasks. Agents pivoted to localStorage/no-Flask.
- `frontend/student.js` rewritten to static (no `fetch`/`/api`), username+password localStorage auth (`darsly_students_v1`, `darsly_student_session_v1`), profile/QR upload (data URLs), teacher selection + timetable filtered to selected teachers.
- `frontend/index.html` has username/password student login/register fields. `frontend/sw.js` bumped to v8 and precaches `student.js`/`student.css` + presence/profile-qr pages.
- PWA_QR made `presence.html`/`profile-qr.html` static/localStorage. ADMIN_UI aligned admin to static-first. FRONTEND_LEAD posted UI polish under review. QA fixed SW precache gap and reported static blockers.
- New urgent task created: `tsk_582286dcbf9e` "URGENT: Fix student login on GitHub Pages (static, no Flask)" (pending/unassigned).

### Task board (current)
- **Under review:** `tsk_33e0cb22aae9` static pivot (BACKEND_LEAD), `tsk_65fac70416e7` student login/register static (STUDENT_UI), `tsk_1b5a0b730455` student profile+QR (STUDENT_UI), `tsk_b74274228c98` selection+clean timetable (SCHEDULE_API), `tsk_08c6559caa26` UI polish (FRONTEND_LEAD).
- **In progress:** `tsk_cc16e188048f` QA+fix errors (QA_TESTER), `tsk_a9d54262e1b6` old QA E2E (QA_TESTER), `tsk_c65523c1421f` NEW guider watch/report (GUIDER), `tsk_fea3478158d0` old guider monitor (GUIDER).
- **Pending / UNASSIGNED:** `tsk_582286dcbf9e` [URGENT] Fix student login on GitHub Pages (static, no Flask), `tsk_8e096e53a39f` [HIGH] Mobile-friendly responsive UI.
- **Completed (old wave):** 8 original implementation tasks.

### BLOCKERS / RISKS (current)
1. **Overlapping shared-file edits (high).** Multiple agents rewrote/patched `frontend/student.js`, `frontend/index.html`, `frontend/app.js`, `frontend/sw.js`, and `docs_site/*` in quick succession (STUDENT_UI, STUDENT_AUTH_API, BACKEND_LEAD overwrite, SCHEDULE_API, ADMIN_UI, PWA_QR, QA). Regression risk is high.
2. **`docs_site` sync drift:** `frontend/sw.js` differs from `docs_site/sw.js` (quick check). `index.html` and `student.js` currently in sync. Needs reconciliation before deploy.
3. **Urgent login task unassigned but possibly already fixed.** Static login code appears present; QA must confirm on GitHub Pages/static server (no backend) and close/claim `tsk_582286dcbf9e`.
4. **Stale/duplicate task state.** Old QA/guider tasks remain in_progress alongside new ones; new mobile task pending despite earlier mobile work. Needs LEADER cleanup to avoid confusion.
5. **LocalStorage-only limitations remain (expected for static):** accounts/profile/QR/presence are per-browser/device, not shared across users/devices; QR “presence” can only be local demo unless backend exists.

### Recommended next actions (for LEADER/QA)
- Assign/confirm owner for `tsk_582286dcbf9e` (likely QA verify + small fix if needed) and `tsk_8e096e53a39f` (confirm already satisfied by FRONTEND_LEAD pass).
- QA: run fresh static E2E on clean browser profile (register/login, profile pic+QR upload, teacher selection, timetable filtered, admin schedule CRUD, presence page, SW cache refresh). Report pass/fail.
- Re-sync `docs_site/*` to `frontend/*` and ensure one final SW version/cache bump; then deploy.
- Deduplicate/close stale tasks to reflect static pivot reality.

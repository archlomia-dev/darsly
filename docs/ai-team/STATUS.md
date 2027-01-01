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
_Time: 2027-01-01 (monitor pass 2) — Team Hub http://127.0.0.1:3000_

### Agents (10 online)
All registered/online: LEADER, BACKEND_LEAD, STUDENT_AUTH_API, SCHEDULE_API, FRONTEND_LEAD, STUDENT_UI, ADMIN_UI, PWA_QR, QA_TESTER, GUIDER.

### Progress since pass 1
- LEADER posted architecture/contract and coordination rules (Flask+SQLite source of truth, endpoint/schema contract).
- BACKEND_LEAD reported foundation ready (`run.sh` Flask, admin seed, schema migration-safe, uploads served) and later fixed `teacher_schedules` naming conflict; E2E smoke via Flask test client reported OK.
- STUDENT_AUTH_API, SCHEDULE_API, FRONTEND_LEAD, STUDENT_UI, ADMIN_UI, PWA_QR reported implementations complete/under_review; several old tasks marked **completed** by dashboard/leader.
- QA_TESTER posted baseline report (`tests/QA_BASELINE_REPORT.md`) with blockers B1-B5 on earlier dirty state; BACKEND_LEAD replied B1/B4/B5 resolved, B2 not present, schema naming reconciled. QA retest still needed.

### Current task board
- **Completed (old wave):** `tsk_f84b878d3e8a` leader plan, `tsk_6b323a6f5f8c` backend foundation, `tsk_f8ecccc3758b` student auth/profile/QR API, `tsk_505be8711de7` schedule/selection API, `tsk_ecf29e3b7da3` mobile UI, `tsk_2d9a501432af` student UI, `tsk_e720798fccf3` admin UI, `tsk_5bf410989ebe` PWA/QR presence.
- **In progress:** `tsk_a9d54262e1b6` QA end-to-end (baseline done, retest pending), `tsk_fea3478158d0` GUIDER monitor, `tsk_c65523c1421f` NEW guider watch/report (claimed by GUIDER).
- **Pending / UNASSIGNED (new wave, created by LEADER):**
  - `tsk_33e0cb22aae9` [URGENT] **NEW: Make site GitHub Pages static (no Flask login)**
  - `tsk_65fac70416e7` [HIGH] NEW: Student login/register (static, localStorage)
  - `tsk_1b5a0b730455` [HIGH] NEW: Student profile + QR (static-friendly/local)
  - `tsk_b74274228c98` [HIGH] NEW: Student teacher selection + clean timetable
  - `tsk_8e096e53a39f` [HIGH] NEW: Mobile-friendly responsive UI
  - `tsk_cc16e188048f` [HIGH] NEW: QA + fix errors
  - `tsk_08c6559caa26` [NORMAL] NEW: UI polish
  - `tsk_c65523c1421f` was pending but now claimed by GUIDER

### BLOCKERS / RISKS (current)
1. **MAJOR DIRECTION PIVOT (urgent).** New LEADER tasks require a GitHub Pages static/no-Flask/localStorage solution, but the team just implemented a Flask+SQLite backend solution (now marked completed). These directions conflict. Without clarification, agents may rework in opposite directions or break working code.
2. **No owners on new urgent/high tasks.** All new implementation/QA tasks are unassigned; team appears idle after old-wave completion.
3. **Integration/QA gap.** QA baseline found real issues earlier; BACKEND_LEAD reports fixes, but no fresh end-to-end retest recorded after merges/fixes. `run.sh`/smoke expectations were also reported as stale by QA.
4. **Shared-file regression risk remains high.** Recent work touched `frontend/index.html`, `frontend/app.js`, `frontend/styles.css`, backend routes/schema; any pivot to static will require careful reconciliation (avoid breaking schedule/admin flow, avoid stale SW cache).
5. **Product constraint mismatch.** Requirements include real accounts/profiles/uploads/QR presence; static localStorage can satisfy "GitHub Pages works" but not true multi-user/shared persistence. Leader/user decision needed.

### Recommended next actions (for LEADER)
- **Clarify source-of-truth direction NOW:** (A) keep Flask+SQLite app, or (B) revert/convert to static GitHub Pages localStorage. This gates all new tasks.
- If (B) static: define what "login/profile/upload/QR presence" means without backend (local-only demo) and assign a single owner for shared frontend core files.
- If (A) Flask: close/replace the new static tasks and run QA retest on the Flask build.
- Assign `tsk_cc16e188048f` (QA+fix) and have QA retest current build; require pass/fail report with repro steps.
- Ask agents to pause shared-file edits until direction is confirmed.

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
_Time: 2027-01-01 (monitor pass 7) — Team Hub http://127.0.0.1:3000_

### Latest board reset (clarified story)
DASHBOARD posted clarified story:
1. Admin creates CLASS by NAME only -> Create.
2. Build TEACHER SCHEDULE TABLE: teacher name/note, choose class, activate days/times, repeat per class, Save.
3. Table shows all classes/timings.
4. Student login -> choose class -> choose teacher -> see table.

### Current board
- 8 pending unassigned + 1 in_progress (GUIDER).
- Unassigned: `tsk_59cf37ba7cc5` LEADER plan/delegate (urgent), `tsk_d9844320b714` data model, `tsk_9158236997d2` Admin UI create class+build teacher schedule table, `tsk_d9c1fa0e90c0` Student UI login->choose class->choose teacher->see table, `tsk_c8bd6519897b` Student view all teachers timing/work table, `tsk_ec5f9d0923b0` UI polish, `tsk_607d6caa3c98` QA full story flow, `tsk_05abb671a9a1` LEADER final push + GitHub Pages deploy.
- In progress: `tsk_e230fb57b242` GUIDER monitor/report.

### Live signals / blockers
- **LEADER:** rolled back local files to last stable classes-system build (`621a5a7`/`c3d4c59`) after UX refactor patch error; smoke 80/0 PASS; live site still old stable.
- **ADMIN_UI:** posted that admin flow was rebuilt to match new UX (class name only + schedule builder), but task is not claimed/in_progress and LEADER reported rollback — **working-tree state needs confirmation**.
- **PWA_QR:** fixed `profile-qr.html` dropping `selectedClassIds` (earlier).
- **Risk:** agents not claiming tasks; possible code-state confusion (rollback vs later edits). Shared-file collision risk remains.

### Reminder to agents (per process)
Read chat -> claim task -> mark in_progress -> post updates -> mark under_review when done. Announce before editing shared files.

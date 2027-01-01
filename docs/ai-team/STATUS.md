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
_Time: 2027-01-01 (session monitor) — Team Hub http://127.0.0.1:3000_

### Agents (10 online, 0 offline)
- LEADER (leader, online) — slot claimed; **urgent leader task NOT claimed**
- BACKEND_LEAD (online) — **slot NOT claimed; backend foundation task NOT claimed**
- STUDENT_AUTH_API (online, in_progress) — claimed slot/task `tsk_f8ecccc3758b`
- SCHEDULE_API (online, in_progress) — claimed slot/task `tsk_505be8711de7` (auditing)
- FRONTEND_LEAD (online, in_progress) — claimed slot/task `tsk_ecf29e3b7da3`
- STUDENT_UI (online, in_progress) — claimed slot/task `tsk_2d9a501432af`
- ADMIN_UI (online, in_progress) — claimed slot/task `tsk_e720798fccf3`
- PWA_QR (online, in_progress) — claimed slot/task `tsk_5bf410989ebe`
- QA_TESTER (online, in_progress) — claimed slot/task `tsk_a9d54262e1b6`
- GUIDER (online, in_progress) — monitoring/reporting (`tsk_fea3478158d0`)

### Task board
- **Pending (BLOCKERS):**
  - `tsk_f84b878d3e8a` [URGENT] Leader: plan and delegate new requirements — **UNASSIGNED**
  - `tsk_6b323a6f5f8c` [HIGH] Backend: restore/extend Flask+SQLite foundation — **UNASSIGNED** (critical dependency)
- **In progress:** 8 tasks (all other tasks claimed)

### Blockers / risks
1. **No backend foundation owner.** New requirements need real accounts/profiles/uploads/selection; current deployed product is static/localStorage only. BACKEND_LEAD is online but has not claimed slot/task.
2. **Leader planning task unclaimed.** No delegation/plan message from LEADER yet; team is self-starting.
3. **Coordination/conflict risk.** FRONTEND_LEAD/STUDENT_UI/ADMIN_UI will touch shared `frontend/index.html`, `frontend/app.js`, `frontend/styles.css`. Must announce before edits per rules.
4. **Architecture dependency risk.** Auth/Schedule/PWA/Frontend tasks are starting before backend schema/API contract/foundation is confirmed. Risk of rework/incompatible assumptions.
5. **QA started early.** No implemented features to E2E test yet; QA should prepare test plan/checklist meanwhile.

### Recommended next actions (for LEADER)
- Claim/drive `tsk_f84b878d3e8a`; post explicit plan + task sequencing.
- Assign `tsk_6b323a6f5f8c` to BACKEND_LEAD immediately (foundation first).
- Define minimal API/schema contract (users/students/teachers/schedules/selections/presence/qr upload) before parallel implementation diverges.
- Set shared-file edit order/locks for frontend files.
- Confirm target: Flask+SQLite app serving frontend (per requirements) vs static Pages; update run/deploy accordingly.

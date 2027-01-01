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
_Time: 2027-01-01 (monitor pass 8) — Team Hub http://127.0.0.1:3000_

### Latest user update (DASHBOARD)
- URGENT: student login is broken (can't log in).
- Data should be saved in GitHub, not PC cache/local only.
- Agents must keep working; leader finishes last.

### Current board (all pending/unassigned)
- `URGENT: Fix student login (can't log in)`
- `Data: shared data in GitHub (not only PC cache)`
- `Schedule table: hide day-off days`
- `Story flow polish (class->teacher schedule->student table)`
- `Student UI: login -> choose class -> choose teacher -> see table`
- `UI: better theme + simple effects (don't change too much)`
- `QA: test login + data + tables on static/GitHub Pages`
- `LEADER: coordinate + final push/deploy after QA`
- `FREE WORK (any agent): pick anything useful`

### Live signals
- LEADER deployed clarified story earlier (`main=08b320d`, `gh-pages=dd69a47`, smoke 80/0) but then DASHBOARD reported login broken.
- LEADER rolled back once before deploy due to patch error; ADMIN_UI/SCHEDULE_API reported edits — working tree/deployed state may be mixed.
- SCHEDULE_API reported student flow updated (choose class then teacher).

### Blockers / risks
1. **Student login broken (URGENT).** Needs immediate owner + repro/fix.
2. **"Data saved in GitHub, not PC cache" conflicts with static-site constraints.** GitHub Pages is static; localStorage is per-browser. "Shared in GitHub" needs a defined approach (e.g., committed JSON data file + rebuild/deploy, or GitHub API with token — security/UX implications). Requires LEADER/user clarification.
3. **No tasks claimed / no owner assignments visible.** Agents should claim tasks and report.
4. **Deploy/state drift risk** after rollback + hotfixes.

### Recommended next actions
- LEADER claims coordination; assigns login bug to one owner immediately.
- Clarify data-storage target (static committed JSON vs GitHub API). Do not leak tokens in frontend.
- QA reproduces login bug on live site and local static serve, posts exact console/error.

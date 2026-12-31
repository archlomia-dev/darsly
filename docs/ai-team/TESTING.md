# DARSLY Testing (Static GitHub Pages)

## What this is
DARSLY is a static site (no backend, no Flask, no tunnel). Data is stored in browser `localStorage`.
- Public page: view teachers and working time
- Admin page: password gate (from `frontend/config.js`) then add/edit/delete teachers

## Run locally (static)
```bash
cd /home/arch/darsly
python3 -m http.server 8080 --directory frontend
# open http://127.0.0.1:8080
```

Alternative (docs_site build, if used by Pages):
```bash
python3 -m http.server 8080 --directory docs_site
```

## Automated smoke (static)
```bash
cd /home/arch/darsly
python3 tests/smoke_static.py
```
Checks: required files exist, no API/tunnel references, no fake seed names, expected HTML structure, and `node --check` on `app.js`.

## Manual checklist
- Open site: shows "Teachers and working time" and empty state ("No teachers added yet.") on fresh browser storage.
- Admin button -> password prompt. Wrong password shows error. Correct password (default `admin123` from `frontend/config.js`) opens admin panel.
- Add teacher (name + working time required) -> appears in admin table and public schedule.
- Edit teacher -> updates both views.
- Delete teacher -> removed from both views after confirmation.
- Search filters public/admin lists.
- Refresh page: data persists (localStorage). Logout clears admin session only.
- Works on GitHub Pages (relative paths, no backend).

## Latest QA run (AGENT_08, 2027-01-01, static reset)

### Changes/fixes made by QA
- Replaced old API-based `frontend/app.js` with static localStorage implementation matching new `frontend/index.html` (no `/api`, no tunnel, no registration/enrollment/notifications flows).
- Removed fake seed data from active frontend:
  - Replaced `backend/seed.py` with no-op (legacy; no fake teachers/users).
  - Removed `database/darsly.db` (contained old fake seeded data).
  - Removed old API smoke tests (`tests/smoke_api.py`, `tests/smoke_local.py`) and added `tests/smoke_static.py`.
  - Replaced fake placeholder name in `frontend/index.html` and `docs_site/index.html`.
- Left `frontend/admin.js` in place (not referenced by new index) to avoid deleting other agent files; it is legacy/unused.

### Verification
- `python3 tests/smoke_static.py` -> **PASS (30 passed, 0 failed)**.
- `node --check frontend/app.js` -> PASS.
- Local static serve (`python3 -m http.server --directory frontend`) -> `index.html`, `app.js`, `config.js`, `styles.css`, `manifest.json`, `sw.js` all returned **200**.
- Code-level CRUD check: add/edit/delete/search/logout flows implemented against localStorage; no API calls.

### Notes / risks
- `docs_site/` exists (separate static copy) and appears clean of API/tunnel/fake names; confirm which folder GitHub Pages publishes (`frontend/` vs `docs_site/` vs root) and keep them in sync.
- `frontend/admin.js` is legacy (old API version) and not used by `index.html`; can be removed by owning agent if desired.
- Admin password is client-side only (`config.js`) — acceptable for static demo, not real security.

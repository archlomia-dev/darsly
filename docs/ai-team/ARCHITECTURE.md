# DARSLY Architecture (Current - Static)

## Stack
- Static HTML/CSS/JS (no backend, no build step).
- Hosting: GitHub Pages compatible (relative paths).
- Data: browser `localStorage` (per browser/device).
- PWA: `manifest.json` + `sw.js` (cache v3, network-first for HTML).

## Directory layout
```
/home/arch/darsly
  run.sh                 # serves frontend/ statically
  README.md
  frontend/              # SOURCE OF TRUTH
    index.html
    styles.css
    app.js               # monolithic app (render + CRUD + localStorage)
    config.js            # adminPassword + storageKey
    manifest.json
    sw.js
    assets/icon.svg
  docs_site/             # deploy copy (must stay identical to frontend/)
  tests/
    smoke_static.py
  docs/ai-team/
  backend/, database/     # legacy Flask prototype (unused by static site)
```

## Data model (localStorage)
Key: `darsly_teachers_v2` (configurable). Value: array of teachers.

Teacher:
```json
{
  "id": "t_...",
  "name": "Teacher Name",
  "notes": "optional",
  "schedule": {
    "Sun": {"start":"HH:MM","end":"HH:MM","off":false},
    "Mon": {"start":"","end":"","off":false},
    "Tue": "...", "Wed": "...", "Thu": "...", "Fri": "...", "Sat": "..."
  }
}
```
- Backward compatible on read with old `working_time` string records (migrated/kept as legacy note in-memory; saved back as schedule).
- No fake/demo seed data.

## Main flows
- **Public:** view weekly schedule table, search by name/notes/time.
- **Admin:** client-side password gate (`config.js`) -> add/edit/delete teachers, set per-day start/end or Day off, validation (both times required; end > start).
- **Persistence:** CRUD writes localStorage; admin session flag in sessionStorage.

## Notes / constraints
- No real auth/security (static site). Password is only a UI gate.
- Data is not shared across devices/browsers.
- Keep `frontend/` and `docs_site/` in sync; smoke test enforces parity.

# DARSLY (v0.1 prototype)

DARSLY is an educational scheduling platform for tutoring/support centres in Algeria.
Students can browse classes, request enrollment, and view a personal timetable containing only their approved classes. Admins manage the catalogue, approvals, and announcements. When an admin changes/cancels a class, affected students receive in-app notifications and their timetable reflects the current class data automatically.

> **Status:** functional local prototype (not an officially authorized platform for a real centre).

## Stack
- Backend: Python + Flask (REST JSON API)
- Database: SQLite (`database/darsly.db`, auto-created)
- Frontend: static HTML/CSS/JS served by Flask (single shared app)

## Run locally (one command)
```bash
cd /home/arch/darsly
./run.sh
```
Then open http://127.0.0.1:5000

`run.sh` creates a local `.venv`, installs `requirements.txt`, initializes the SQLite schema, and starts the Flask app.

Environment variables (optional):
- `PORT` (default `5000`)
- `DARSLY_SECRET_KEY` (default dev secret; set a real value for any non-local use)

## Default/admin access
- Students can self-register from the login page.
- Admin accounts are not self-registered. For local testing, use the seed script:
```bash
cd /home/arch/darsly
.venv/bin/python -m backend.seed
```
Seeded accounts:
- Admin: `admin@darsly.local` / `admin123`
- Student: `student@darsly.local` / `student123`

## GitHub Pages / static hosting note (important)
The GitHub Pages URL (`https://archlomia-dev.github.io/darsly/`) serves **frontend files only** (static hosting). It does **not** run the Flask backend, so API calls like `/api/auth/login` will fail (e.g. `405` / "Request failed"). This is expected on static hosting.

To make the Pages frontend work:
1. Deploy the Flask backend to a Python host (Render/Railway/Fly/VPS/local tunnel).
2. Set the frontend API base to that backend URL:
   - edit `frontend/config.js`: `window.DARSLY_API_BASE = "https://your-backend.example.com";`
   - or set in browser console/localStorage: `localStorage.setItem('darsly_api_base','https://your-backend.example.com')` then reload.
3. Ensure the backend allows CORS for the Pages origin (the app already allows localhost origins; configure/deploy accordingly for production).

For local/full functionality, run the app with `./run.sh` and use `http://127.0.0.1:5000`.

## Project structure
```
backend/        Flask app, auth, routes
database/       schema.sql (+ runtime darsly.db)
frontend/       static SPA (index.html, styles.css, app.js, admin.js, config.js)
docs/ai-team/   architecture, roles, integration rules
tests/          smoke tests
run.sh          one-command local runner
```

## API (v0.1)
See `docs/ai-team/ARCHITECTURE.md` for the full contract. Key endpoints:
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/subjects|teachers|classes`
- `POST /api/enrollments`, `GET /api/enrollments/mine`, `GET /api/timetable`
- `GET /api/notifications`, `POST /api/notifications/{id}/read`, `GET /api/announcements`
- Admin: `/api/admin/subjects|teachers|classes|enrollments|announcements` (+ approve/reject)

## Tests / smoke
```bash
cd /home/arch/darsly
.venv/bin/python -m backend.seed
.venv/bin/python tests/smoke_local.py
# with server running:
.venv/bin/python tests/smoke_api.py
```

## Manual smoke check
1. Start the app with `./run.sh`.
2. Register a student and log in (or use seeded student).
3. As admin, create subject/teacher/class and approve an enrollment.
4. Confirm the student timetable shows the approved class.
5. Edit/cancel the class as admin and confirm the student sees a notification and updated timetable.

## Notes
- Passwords are hashed (Werkzeug). Admin endpoints require admin role. SQL uses parameters.
- Students cannot modify official class information.

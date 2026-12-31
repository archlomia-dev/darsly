# DARSLY (v0.1 prototype)

DARSLY is an educational scheduling platform for tutoring/support centres in Algeria.
Students can browse classes, request enrollment, and view a personal timetable containing only their approved classes. Admins manage the catalogue, approvals, and announcements. When an admin changes/cancels a class, affected students receive in-app notifications and their timetable reflects the current class data automatically.

> **Status:** functional local prototype (not an officially authorized platform for a real centre).

## Stack
- Backend: Python + Flask (REST JSON API)
- Database: SQLite (`database/darsly.db`, auto-created)
- Frontend: static HTML/CSS/JS served by Flask (single shared app)

## Run (one command)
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
- Admin accounts are not self-registered. For local testing, create an admin user via the seed script (if present) or directly in SQLite. Example:
```bash
.venv/bin/python - <<'PY'
from werkzeug.security import generate_password_hash
from backend.db import get_db, utc_now, init_db
init_db()
conn=get_db()
conn.execute("INSERT OR IGNORE INTO users(name,email,password_hash,role,created_at) VALUES (?,?,?,?,?)",
             ("Admin","admin@darsly.local", generate_password_hash("admin123"), "admin", utc_now()))
conn.commit(); conn.close(); print("ok")
PY
```

## Project structure
```
backend/        Flask app, auth, routes
database/       schema.sql (+ runtime darsly.db)
frontend/       static SPA (index.html, styles.css, app.js)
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

## Manual smoke check
1. Start the app with `./run.sh`.
2. Register a student and log in.
3. As admin, create subject/teacher/class and approve an enrollment.
4. Confirm the student timetable shows the approved class.
5. Edit/cancel the class as admin and confirm the student sees a notification and updated timetable.

## Notes
- Passwords are hashed (Werkzeug). Admin endpoints require admin role. SQL uses parameters.
- Students cannot modify official class information.

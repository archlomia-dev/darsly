# DARSLY Architecture

## Stack
- Backend: Python 3 + Flask
- DB: SQLite (`database/darsly.db`)
- Frontend: static HTML/CSS/JS served by Flask (or same origin)
- API: JSON REST under `/api/*`
- Auth: session token (Bearer) stored in localStorage on client; passwords hashed with Werkzeug.

## Directory layout
```
/home/arch/darsly
  run.sh
  requirements.txt
  README.md
  database/
    schema.sql
    darsly.db            (runtime)
  backend/
    app.py                # Flask app factory / entry
    db.py                 # connection + init
    auth.py               # auth helpers / decorators
    routes/
      auth.py
      catalog.py          # subjects/teachers/classes public browse
      enrollments.py
      timetable.py
      announcements.py
      admin.py            # admin CRUD/approval
  frontend/
    index.html            # single-page app shell
    styles.css
    app.js                # main client logic
    manifest.json         # PWA basics
    sw.js                 # simple service worker (optional cache shell)
    assets/
  docs/ai-team/
  tests/
```

## Database schema (v0.1)

### users
- id INTEGER PK
- name TEXT NOT NULL
- email TEXT UNIQUE NOT NULL
- password_hash TEXT NOT NULL
- role TEXT NOT NULL CHECK(role IN ('student','admin'))
- created_at TEXT NOT NULL

### teachers
- id INTEGER PK
- name TEXT NOT NULL
- bio TEXT DEFAULT ''
- created_at TEXT NOT NULL

### subjects
- id INTEGER PK
- name TEXT NOT NULL UNIQUE
- description TEXT DEFAULT ''
- created_at TEXT NOT NULL

### classes
- id INTEGER PK
- subject_id INTEGER NOT NULL FK subjects(id)
- teacher_id INTEGER NOT NULL FK teachers(id)
- title TEXT NOT NULL
- room TEXT DEFAULT ''
- day_of_week TEXT NOT NULL  (Mon..Sun)
- start_time TEXT NOT NULL   (HH:MM 24h)
- end_time TEXT NOT NULL     (HH:MM 24h)
- capacity INTEGER DEFAULT 30
- status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled'))
- notes TEXT DEFAULT ''
- created_at TEXT NOT NULL
- updated_at TEXT NOT NULL

### enrollments
- id INTEGER PK
- student_id INTEGER NOT NULL FK users(id)
- class_id INTEGER NOT NULL FK classes(id)
- status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled'))
- created_at TEXT NOT NULL
- updated_at TEXT NOT NULL
- UNIQUE(student_id, class_id)

### announcements
- id INTEGER PK
- title TEXT NOT NULL
- body TEXT NOT NULL
- created_by INTEGER FK users(id)
- created_at TEXT NOT NULL

### notifications
- id INTEGER PK
- user_id INTEGER NOT NULL FK users(id)
- type TEXT NOT NULL   (e.g. schedule_change, enrollment_status, announcement)
- message TEXT NOT NULL
- related_class_id INTEGER FK classes(id)
- is_read INTEGER NOT NULL DEFAULT 0
- created_at TEXT NOT NULL

## API contracts (v0.1)

All JSON. Authenticated endpoints require `Authorization: Bearer <token>`.

### Auth
- `POST /api/auth/register` {name,email,password} -> creates student
- `POST /api/auth/login` {email,password} -> {token,user}
- `GET /api/auth/me` -> current user
- `POST /api/auth/logout` (optional; client can discard token)

### Public/student catalog
- `GET /api/subjects`
- `GET /api/teachers`
- `GET /api/classes` (includes subject/teacher names, status)

### Student
- `POST /api/enrollments` {class_id} -> creates pending request
- `GET /api/enrollments/mine`
- `GET /api/timetable` -> approved/enrolled active classes for current student
- `GET /api/notifications`
- `POST /api/notifications/{id}/read`
- `GET /api/announcements`

### Admin (role=admin required)
- `POST/PUT/DELETE /api/admin/subjects`
- `POST/PUT/DELETE /api/admin/teachers`
- `POST/PUT/DELETE /api/admin/classes`
- `GET /api/admin/enrollments` (optional status filter)
- `POST /api/admin/enrollments/{id}/approve`
- `POST /api/admin/enrollments/{id}/reject`
- `GET /api/admin/classes/{id}/students`
- `POST /api/admin/announcements`
- `DELETE /api/admin/announcements/{id}`

## Schedule-change propagation rule
When admin updates or cancels a class (`PUT/DELETE /api/admin/classes/{id}` or status change):
1. Update class row.
2. Find all enrollments for class with status `approved` (and pending if relevant).
3. Create a notification for each affected student (`schedule_change` or `class_cancelled`).
4. Timetable endpoint reads current class data, so students see updated schedule automatically.

## Security rules
- Hash passwords (werkzeug). Never store plaintext.
- Validate inputs (required fields, email format, role checks).
- Admin endpoints require admin role.
- Students can only access their own enrollments/timetable/notifications.
- Students cannot create/update/delete classes/subjects/teachers/announcements.
- Use parameterized SQL only.

## Design system (simple)
- Neutral light UI, clean typography, no heavy shadows/gradients.
- Colors: background #f7f7f5, surface #ffffff, border #d9d9d4, text #1f2933, accent #2f6f62.
- Responsive layout: sidebar/topbar on desktop, stacked on mobile.
- Clear forms, tables/cards, visible status badges.

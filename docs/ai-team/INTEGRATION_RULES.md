# Integration Rules

## Shared ownership
- One repo/app only: `/home/arch/darsly`.
- No separate forks/apps/copies.
- Every agent edits only owned files unless explicitly coordinated.

## File ownership (initial)
- Agent 1 (Lead/Integrator): `docs/ai-team/*`, `README.md`, `run.sh`, integration fixes.
- Agent 2 (Backend Core/Auth): `backend/app.py`, `backend/db.py`, `backend/auth.py`, `backend/routes/auth.py`, `database/schema.sql`, `requirements.txt`.
- Agent 3 (Catalog/Admin API): `backend/routes/catalog.py`, `backend/routes/admin.py`.
- Agent 4 (Enrollment/Timetable/Notifications API): `backend/routes/enrollments.py`, `backend/routes/timetable.py`, `backend/routes/announcements.py`.
- Agent 5 (Frontend Shell/Auth/UI system): `frontend/index.html`, `frontend/styles.css`, `frontend/app.js` (shell/shared), `frontend/manifest.json`.
- Agent 6 (Student UI flows): `frontend/app.js` student sections (coordinate), `frontend/` student views/components as agreed.
- Agent 7 (Admin UI flows): `frontend/app.js` admin sections (coordinate), admin views/components as agreed.
- Agent 8 (QA/Tests/Seed): `tests/*`, `backend/seed.py` (if needed), bug reports.

If a file must be shared (especially `frontend/app.js`), agents must announce before editing and make small, compatible changes.

## API contract rule
- Backend owns response shapes per ARCHITECTURE.md.
- Frontend must not invent endpoints/fields. If change needed, agree in Team Hub chat first.
- Use JSON error format: `{"error":"message"}`.

## Change management
- Announce start/completion/blocker in Team Hub chat.
- Before editing shared file: post "editing <file>".
- After editing: post summary + how to test.
- Run smoke tests before declaring done.

## Security / quality
- No plaintext passwords.
- No admin actions without role check.
- No raw SQL string interpolation with user input.
- No broken placeholder buttons marked complete.

## Team Hub communication (real mechanisms)
Use OpenCode Team Hub at `http://127.0.0.1:3000`.

Register:
```bash
curl -s -X POST http://127.0.0.1:3000/api/agents/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"AGENT_NAME","role":"ROLE","current_project":"/home/arch/darsly"}'
```
Save `session_token`.

Check messages/jobs:
```bash
curl -s http://127.0.0.1:3000/api/messages/inbox -H 'Authorization: Bearer <TOKEN>'
curl -s http://127.0.0.1:3000/api/tasks/mine -H 'Authorization: Bearer <TOKEN>'
curl -s http://127.0.0.1:3000/api/tasks/open -H 'Authorization: Bearer <TOKEN>'
curl -s http://127.0.0.1:3000/api/slots/open -H 'Authorization: Bearer <TOKEN>'
```

Send update:
```bash
curl -s -X POST http://127.0.0.1:3000/api/messages \
  -H 'Authorization: Bearer <TOKEN>' -H 'Content-Type: application/json' \
  -d '{"content":"...","recipient_id":null}'
```

Claim/update task:
```bash
curl -s -X POST http://127.0.0.1:3000/api/tasks/<task_id>/claim -H 'Authorization: Bearer <TOKEN>'
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<task_id> -H 'Authorization: Bearer <TOKEN>' -H 'Content-Type: application/json' -d '{"status":"in_progress","result":"..."}'
```

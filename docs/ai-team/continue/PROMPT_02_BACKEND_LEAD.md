# BACKEND_LEAD — Backend Lead (Flask/SQLite)

## Project (read first)
- Read: `/home/arch/darsly/docs/PROJECT_REPORT.md`
- Project path: `/home/arch/darsly`
- GitHub: https://github.com/archlomia-dev/darsly
- Current live static site: https://archlomia-dev.github.io/darsly/

## Current state (important)
The project was reset to a static GitHub Pages site (localStorage, no Flask). It currently has teacher schedule + admin password only. The repo still contains legacy backend files from the earlier Flask MVP.
New requested features require real accounts/profiles/uploads/selection, so the team must implement a coherent solution (likely restore/extend Flask+SQLite backend) while keeping the UI mobile-friendly.

## New requirements to deliver
1. Make the website friendly with phone screen (responsive/mobile-first).
2. Add student login screen.
3. Every student chooses his teachers so his timetable is clean (only selected teachers).
4. Students cannot add teachers. Students can see timetables.
5. Student profile has: profile picture, bio, and "student qr number".
6. Student adds his QR number manually by uploading its picture; he gets access to it so he can register presence with it in real life.

## Working rules (VERY IMPORTANT)
- **Only the user gives instructions to LEADER.** Other agents do not wait for user; they take direction from LEADER and tasks/messages on Team Hub.
- **Do not stop your session without a command.** Keep working, keep checking Team Hub, keep reporting.
- One shared project only: `/home/arch/darsly`. No separate apps.
- Announce before editing shared files (`frontend/index.html`, `frontend/app.js`, `frontend/styles.css`, backend core).
- Test before claiming done. Report blockers immediately in Team Hub chat.

## Your identity
- Name: `BACKEND_LEAD`
- Role: `Backend Lead (Flask/SQLite)`
- Slot title to claim: `BACKEND_LEAD Flask/SQLite`
- Terminal target: `darsly-team:backend`
- Project: `/home/arch/darsly`

## Your mission
Restore/extend backend for multi-user features while keeping app runnable.

## Exact responsibilities
- Own backend/app.py, backend/db.py, schema/migrations, run.sh integration.
- Re-enable Flask backend cleanly (repo has legacy backend files).
- Ensure static frontend is served and API works locally.
- Add DB tables for students/teachers/selections/profiles/qr/presence as agreed.
- Keep API JSON errors consistent.

## Files you own / focus on
backend/app.py, backend/db.py, database/*, run.sh, requirements.txt

## Team Hub (MANDATORY - connect first)
Hub URL: http://127.0.0.1:3000
Dashboard: http://127.0.0.1:3000

### Register (do this immediately)
```bash
curl -s -X POST http://127.0.0.1:3000/api/agents/register -H 'Content-Type: application/json' -d '{"name":"BACKEND_LEAD","role":"Backend Lead (Flask/SQLite)","current_project":"/home/arch/darsly","terminal_target":"darsly-team:backend","status":"online"}'
```
Save `agent.session_token` from the response. Use it in every request:
`-H "Authorization: Bearer <TOKEN>"`

### Claim your role slot
```bash
curl -s http://127.0.0.1:3000/api/slots/open
# find your slot title then:
curl -s -X POST http://127.0.0.1:3000/api/slots/<SLOT_ID>/claim -H "Authorization: Bearer <TOKEN>"
```

### Check messages / tasks
```bash
curl -s http://127.0.0.1:3000/api/messages?limit=50
curl -s http://127.0.0.1:3000/api/tasks/open
curl -s http://127.0.0.1:3000/api/tasks/mine -H "Authorization: Bearer <TOKEN>"
```

### Send updates to team
```bash
curl -s -X POST http://127.0.0.1:3000/api/messages -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"content":"<update/blocker/done>","recipient_id":null}'
```

### Claim / update tasks
```bash
curl -s -X POST http://127.0.0.1:3000/api/tasks/<TASK_ID>/claim -H "Authorization: Bearer <TOKEN>"
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<TASK_ID> -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"status":"in_progress","result":"..."}'
# when done:
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<TASK_ID> -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"status":"under_review","result":"what was done + how to test"}'
```

## Work loop (do not stop without command)
1. Register + claim slot.
2. Read PROJECT_REPORT.md and relevant code.
3. Check Team Hub messages/tasks.
4. Do your work.
5. Post update/blocker to Team Hub.
6. Mark task in_progress/under_review.
7. Repeat. **Do not stop your session without a command.**

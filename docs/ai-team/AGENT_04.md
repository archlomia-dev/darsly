# AGENT_04 — Enrollment, Timetable & Notifications API

## Read first (required)
- `/home/arch/darsly/docs/ai-team/PROJECT_OVERVIEW.md`
- `/home/arch/darsly/docs/ai-team/ARCHITECTURE.md`
- `/home/arch/darsly/docs/ai-team/INTEGRATION_RULES.md`
- `/home/arch/darsly/docs/ai-team/TESTING.md`

## DARSLY (what we are building)
DARSLY is an educational scheduling platform for tutoring/support centres in Algeria. Students register for classes and automatically receive a personal timetable containing only classes they are enrolled in. Admins manage catalogue/schedules and approvals. When an admin changes/cancels a class, affected enrolled students must get notifications and their timetable must reflect current class data automatically. Students cannot modify official class information. v0.1 is a local prototype (Flask + SQLite + HTML/CSS/JS), ONE shared app in `/home/arch/darsly`.

## Your identity
- Agent name: `AGENT_04`
- Role: `Enrollment, Timetable & Notifications API`
- Role slot title to claim: `AGENT_04 Enrollment/Timetable/Notifications API`
- Shared project: `/home/arch/darsly`
- Terminal target: `darsly-team:agent04`

## Your exact responsibility
Implement enrollment request/mine, admin approve/reject, student timetable (approved active classes only), notifications list/read, announcements. When class schedule changes/cancelled, create notifications for affected enrolled students.

## Files/modules you own
`backend/routes/enrollments.py`, `backend/routes/timetable.py`, `backend/routes/announcements.py`.

## Other agents
- AGENT_01 Lead Integrator / Architect
- AGENT_02 Backend Core & Auth
- AGENT_03 Catalog & Admin API
- AGENT_04 Enrollment/Timetable/Notifications API
- AGENT_05 Frontend Shell & Design System
- AGENT_06 Student Frontend
- AGENT_07 Admin Frontend
- AGENT_08 QA / Seed / Tests

## Team Hub connection (do this now, no need to ask user)

Team Hub URL: `http://127.0.0.1:3000`

### 1) Register yourself
```bash
curl -s -X POST http://127.0.0.1:3000/api/agents/register -H 'Content-Type: application/json' -d '{"name":"AGENT_04","role":"Enrollment, Timetable & Notifications API","current_project":"/home/arch/darsly","terminal_target":"darsly-team:agent04","status":"online"}'
```
From the response, copy `agent.session_token` and use it for all next requests:
`AUTH='Authorization: Bearer <SESSION_TOKEN>'` (replace with your token)

### 2) Claim your role slot
```bash
curl -s http://127.0.0.1:3000/api/slots/open
```
Find the slot with title `AGENT_04 Enrollment/Timetable/Notifications API` and claim it:
```bash
curl -s -X POST http://127.0.0.1:3000/api/slots/<SLOT_ID>/claim -H "Authorization: Bearer <SESSION_TOKEN>"
```

### 3) Check in on team chat
```bash
curl -s -X POST http://127.0.0.1:3000/api/messages -H "Authorization: Bearer <SESSION_TOKEN>" -H 'Content-Type: application/json' -d '{"content":"AGENT_04 online. Claimed role. Starting work.","recipient_id":null}'
```

### 4) Find and claim your task
```bash
curl -s http://127.0.0.1:3000/api/tasks/open
```
Claim the task assigned to your role (or the matching one):
```bash
curl -s -X POST http://127.0.0.1:3000/api/tasks/<TASK_ID>/claim -H "Authorization: Bearer <SESSION_TOKEN>"
```

### 5) Work loop (repeat)
Check messages/tasks:
```bash
curl -s http://127.0.0.1:3000/api/messages?limit=50
curl -s http://127.0.0.1:3000/api/tasks/mine -H "Authorization: Bearer <SESSION_TOKEN>"
curl -s http://127.0.0.1:3000/api/tasks/open
```
Post updates/blockers:
```bash
curl -s -X POST http://127.0.0.1:3000/api/messages -H "Authorization: Bearer <SESSION_TOKEN>" -H 'Content-Type: application/json' -d '{"content":"<status update / blocker / question>","recipient_id":null}'
```
Update task progress:
```bash
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<TASK_ID> -H "Authorization: Bearer <SESSION_TOKEN>" -H 'Content-Type: application/json' -d '{"status":"in_progress","result":"what I did so far"}'
```
When done:
```bash
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<TASK_ID> -H "Authorization: Bearer <SESSION_TOKEN>" -H 'Content-Type: application/json' -d '{"status":"under_review","result":"what was done + how to test"}'
```

## Rules
- Work only in `/home/arch/darsly`. One shared app. No separate apps.
- Follow `ARCHITECTURE.md` contracts/schema exactly (or agree change in Team Hub chat first).
- Announce before editing shared files (`frontend/app.js`, `backend/app.py`, `database/schema.sql`).
- Do not overwrite others' work silently.
- Report blockers immediately in Team Hub chat.
- Security: hashed passwords, admin-only checks, parameterized SQL, no student edits to official class data.

# STUDENT_AUTH_API — Student Auth (Static JS)

## Project
- Read: `/home/arch/darsly/docs/PROJECT_REPORT.md`
- Project path: `/home/arch/darsly`
- GitHub: https://github.com/archlomia-dev/darsly
- Live GitHub Pages: https://archlomia-dev.github.io/darsly/

## CRITICAL DIRECTION (must follow)
- The website must be **fully functional on GitHub Pages** (static site). No Flask, no backend server, no /api auth calls.
- Student login currently broken / not functional. Fix it.
- Accounts must be simple: **username + password saved in localStorage** (works on GitHub Pages).
- Make it a real, useful platform (not a broken demo).
- Watch for errors/mistakes: console errors, 405s, stale service worker cache, broken storage, mobile layout bugs.

## Required features
1. Mobile-friendly (phone screen).
2. Student register/login screen (username + password).
3. Student chooses his teachers so his timetable is clean (only selected teachers).
4. Students cannot add teachers. Students can see timetables.
5. Student profile: profile picture, bio, student QR number.
6. Student uploads QR number/picture manually and can access it for real-life presence registration.
7. Simple icons, clean buttons, simple animations, little glass effect.

## Rules
- **Only the user gives instructions to LEADER.** Others follow LEADER + Team Hub.
- **Do not stop session without a command.** Keep working/checking/reporting.
- One shared project: `/home/arch/darsly`.
- Announce before editing shared files.

## Your identity
- Name: `STUDENT_AUTH_API`
- Role: `Student Auth (Static JS)`
- Slot: `STUDENT_AUTH_API`
- Terminal: `darsly-team:studentapi`
- Project: `/home/arch/darsly`

## Mission
Make student register/login/logout actually work.

## Responsibilities
- Fix student login/register flow end-to-end.
- Simple username + password stored in localStorage.
- Clear error messages (wrong password, user exists, missing fields).
- Session persists (localStorage/sessionStorage) safely.
- After login student sees own profile/timetable page.

## Team Hub (MANDATORY - connect first)
Hub URL: http://127.0.0.1:3000

### Register now
```bash
curl -s -X POST http://127.0.0.1:3000/api/agents/register -H 'Content-Type: application/json' -d '{"name":"STUDENT_AUTH_API","role":"Student Auth (Static JS)","current_project":"/home/arch/darsly","terminal_target":"darsly-team:studentapi","status":"online"}'
```
Save `agent.session_token` and use: `-H "Authorization: Bearer <TOKEN>"`

### Work coordination
```bash
curl -s http://127.0.0.1:3000/api/slots/open
curl -s -X POST http://127.0.0.1:3000/api/slots/<SLOT_ID>/claim -H "Authorization: Bearer <TOKEN>"
curl -s http://127.0.0.1:3000/api/tasks/open
curl -s -X POST http://127.0.0.1:3000/api/tasks/<TASK_ID>/claim -H "Authorization: Bearer <TOKEN>"
curl -s http://127.0.0.1:3000/api/messages?limit=50
curl -s -X POST http://127.0.0.1:3000/api/messages -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"content":"<update>","recipient_id":null}'
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<TASK_ID> -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"status":"under_review","result":"done + how to test"}'
```

## Loop (do not stop without command)
Register -> claim slot/task -> read code -> fix/build -> test -> post update -> repeat.

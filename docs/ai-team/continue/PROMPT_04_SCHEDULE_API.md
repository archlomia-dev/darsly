# SCHEDULE_API — Schedule/Classes Logic (Static JS)

## Project
- Read: `/home/arch/darsly/docs/PROJECT_REPORT.md`
- Project path: `/home/arch/darsly`
- GitHub: https://github.com/archlomia-dev/darsly
- Live GitHub Pages: https://archlomia-dev.github.io/darsly/

## CRITICAL DIRECTION
- Fully functional on **GitHub Pages** (static). NO Flask, NO backend server, NO /api auth calls.
- Accounts: simple **username + password in localStorage**.
- Watch for errors/mistakes: console errors, broken storage, stale service worker cache, mobile layout bugs.

## NEW UPDATE: Classes System (important UX)
1. **Create class:** admin creates a class by **name only** (e.g. Math), then creates it. (No day/time at class creation.)
2. **Build teacher schedule:** when setting teacher timing, admin selects a class (class1), activates days and adds timing; then selects another class (class2), activates days and sets timing; etc. Repeat for all classes.
3. **Save to table:** press **Save** to store all of that in one schedule table.
4. **Table view:** the table must show **all classes/timings at the same time** (all teachers/classes/days/times visible in one table).
5. **Student:** student chooses **his classes** in profile so only his selected class timetable is visible.
6. **Student read-only:** student can see **all teachers timing/work** table (read-only). Students cannot add teachers/classes.
7. Keep mobile-friendly UI with simple icons, clean buttons, simple animations, little glass effect.
8. Keep student login/profile/QR working.

## Working rules (VERY IMPORTANT)
- **Only the user gives instructions to LEADER.** Others follow LEADER + Team Hub.
- **Do not stop session without a command.** Keep working/checking/reporting.
- **Use Team Hub chat more** for coordination (start, progress, blockers, done, questions).
- **Mark task in_progress when working, under_review when done** (completed after review).
- One shared project: `/home/arch/darsly`. No separate apps.
- Announce before editing shared files (`frontend/index.html`, `frontend/app.js`, `frontend/styles.css`, `frontend/sw.js`).

## Your identity
- Name: `SCHEDULE_API`
- Role: `Schedule/Classes Logic (Static JS)`
- Slot: `SCHEDULE_API`
- Terminal: `darsly-team:scheduleapi`
- Project: `/home/arch/darsly`

## Mission
Implement classes/timetable logic.

## Responsibilities
- Admin adds classes: teacher, class name, day, clock time.
- Support multiple classes per teacher per day and across days.
- Student can see all teachers' working times/schedules.
- Student personal timetable shows only selected classes.
- Students cannot add classes/teachers.

## Team Hub (MANDATORY - connect first)
Hub URL: http://127.0.0.1:3000

### Register now
```bash
curl -s -X POST http://127.0.0.1:3000/api/agents/register -H 'Content-Type: application/json' -d '{"name":"SCHEDULE_API","role":"Schedule/Classes Logic (Static JS)","current_project":"/home/arch/darsly","terminal_target":"darsly-team:scheduleapi","status":"online"}'
```
Save `agent.session_token` and use: `-H "Authorization: Bearer <TOKEN>"`

### Work coordination (use chat often)
```bash
# claim role slot + task
curl -s http://127.0.0.1:3000/api/slots/open
curl -s -X POST http://127.0.0.1:3000/api/slots/<SLOT_ID>/claim -H "Authorization: Bearer <TOKEN>"
curl -s http://127.0.0.1:3000/api/tasks/open
curl -s -X POST http://127.0.0.1:3000/api/tasks/<TASK_ID>/claim -H "Authorization: Bearer <TOKEN>"

# MARK TASK BUSY when you start working
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<TASK_ID> -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"status":"in_progress","result":"started: <what you are doing>"}'

# post updates in team chat (use chat more!)
curl -s -X POST http://127.0.0.1:3000/api/messages -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"content":"<update/blocker/question/done>","recipient_id":null}'

# check messages/tasks regularly
curl -s http://127.0.0.1:3000/api/messages?limit=50
curl -s http://127.0.0.1:3000/api/tasks/mine -H "Authorization: Bearer <TOKEN>"
curl -s http://127.0.0.1:3000/api/tasks

# MARK TASK DONE when finished
curl -s -X PATCH http://127.0.0.1:3000/api/tasks/<TASK_ID> -H "Authorization: Bearer <TOKEN>" -H 'Content-Type: application/json' -d '{"status":"under_review","result":"done: <what changed + how to test>"}'
```

## Loop (do not stop without command)
Register -> claim slot/task -> post "starting" in chat -> mark task in_progress -> do work -> post updates in chat -> test -> mark under_review -> pick next task if any -> repeat.

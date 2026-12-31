# DARSLY v0.1 — Project Overview

## What DARSLY is
DARSLY is an educational scheduling platform for tutoring and support centres in Algeria. It lets students register for classes and automatically receive a personal timetable containing only the classes they are enrolled in.

This first version is a **functional prototype**, not an officially authorized platform for a real support centre.

## Core users
- **Student**: browses classes, requests enrollment, sees personal timetable and announcements.
- **Admin**: manages teachers/subjects/classes, approves/rejects enrollments, publishes announcements.

## MVP features (v0.1)

### Student
- Create account and log in.
- Browse available subjects, teachers, and classes.
- Request registration for a class.
- View personal timetable (only enrolled/approved classes).
- Receive updates when a class changes (visible notification/in-app update marker).
- View announcements.

### Admin
- Log in as admin.
- Add, edit, and remove teachers, subjects, and classes.
- Assign teachers to classes.
- Set classroom, day, and time.
- Approve or reject student registration requests.
- View enrolled students per class.
- Edit or cancel classes.
- Publish announcements.

## Critical rule
When an admin changes a class schedule, every enrolled student's timetable must update automatically. Students must never be able to modify official class information.

## Shared project
- One shared application: `/home/arch/darsly`
- Frontend: HTML/CSS/JavaScript (responsive PWA-friendly)
- Backend: Python Flask + SQLite (REST API)
- No separate disconnected apps.

## Definition of done (v0.1)
- App runs locally with one command.
- Student can register/login, browse, request enrollment, see personal timetable, see announcements/updates.
- Admin can manage catalogue, approve/reject requests, see enrolled students, publish announcements.
- Schedule change propagates to enrolled students' timetable and creates an update/notification.
- Basic auth/security: hashed passwords, session/token auth, admin-only protection.
- Tested end-to-end.

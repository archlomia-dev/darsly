# QA Checklist — Classes System (Static / GitHub Pages)

## A. Static / no-backend constraints
- [ ] No `/api/` fetch calls required for core flows (login, admin, selection, timetable)
- [ ] Works on local static server / GitHub Pages
- [ ] No console errors on load

## B. Admin: classes management
- [ ] Admin can add a class with: class name (e.g. Math), teacher, day, clock time
- [ ] Admin can add multiple classes for same teacher on same day (different times/names)
- [ ] Admin can add classes on different days
- [ ] Admin can edit/delete class
- [ ] Students cannot add/edit/delete teachers/classes

## C. Student: class selection + timetable
- [ ] Student can log in (username+password, localStorage)
- [ ] Student chooses their classes in profile/selection UI
- [ ] Personal timetable shows ONLY selected classes
- [ ] Timetable updates after selection changes
- [ ] Selection persists after refresh/logout-login

## D. Student: all teachers timing/work (read-only)
- [ ] Student can view all teachers timing/work (all classes/schedule) read-only
- [ ] Student cannot modify teacher/class data from this view

## E. Profile / QR
- [ ] Profile has picture, bio, student QR number
- [ ] QR image upload works and is accessible for real-life presence
- [ ] Data persists locally

## F. Mobile / UI / cache
- [ ] Phone layout usable (no broken overflow/buttons)
- [ ] Simple icons/clean buttons/simple animations/little glass effect present (visual sanity)
- [ ] Service worker does not serve stale broken assets after update (cache version bump)
- [ ] docs_site synced with frontend

## Bug report format
- Steps to reproduce
- Expected
- Actual
- Severity/blocker

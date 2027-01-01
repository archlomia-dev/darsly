# QA Plan — Shared Data (Multi-device)

## Constraint (must be acknowledged)
GitHub Pages is static hosting (no writable DB/server). "GitHub as DB" is NOT possible from frontend-only code safely.
Real shared data across devices requires one of:
- External DB/API (Firebase/Supabase/Neon/etc.) with auth rules
- A hosted backend (Flask/API) + DB
- GitHub API writes from frontend (NOT SAFE: exposes token)

## What to test once implemented
1. Clean browser/profile A creates class/schedule -> browser/profile B sees same data.
2. Student registers on device A -> logs in on device B with same credentials.
3. Admin sees student accounts created from other devices.
4. Student selection (class+teacher) persists across devices for same account.
5. QR/profile picture/bio persist across devices (if stored server-side).
6. No secrets/tokens committed in frontend source.
7. Errors handled: offline, permission denied, invalid token/config, concurrent edits.
8. Static Pages still loads (no broken build) and mobile UI remains usable.

## Current state (2027-01-01)
- Frontend uses localStorage + reads static `data.json` (read-only).
- `data.json` is empty; no writable backend configured.
- Therefore cross-device shared accounts/data is currently impossible.

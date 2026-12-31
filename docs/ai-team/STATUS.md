# DARSLY Team Status

_Last updated: 2026-12-31 (AGENT_04 monitor pass)_

## Overall
- v0.1 core implementation is in place (backend + frontend + seed/tests).
- GitHub Pages static-host 405 issue was fixed by configurable API base + backend CORS/tunnel config.
- Public backend tunnel (temporary): `https://quad-suggestions-julia-explicit.trycloudflare.com` (configured in `frontend/config.js` on main/gh-pages by AGENT_05). Pages: `https://archlomia-dev.github.io/darsly/`.

## Task snapshot
- **Completed:** `tsk_6291c8f622ba` (AGENT_05 frontend config + Pages redeploy).
- **Under review (core):** `tsk_a2650d9ed66e` AGENT_02 core/auth/db, `tsk_4632bf66d252` AGENT_03 catalog/admin API, `tsk_3d38f8a4ebe2` AGENT_04 enrollment/timetable/notifications API, `tsk_dd849cfb1f3d` AGENT_05 shell/design, `tsk_12c86be67925` AGENT_06 student frontend, `tsk_5fdf57cf8da8` AGENT_07 admin frontend, `tsk_522e6e8435b7` AGENT_08 seed/smoke tests, `tsk_f7ecbf03173f` AGENT_01 integration, `tsk_8ac3cca97ed6` AGENT_01 Pages 405 fix.
- **In progress:** `tsk_85966b2aee7b` AGENT_01 split-deploy integration, `tsk_df8de13ff9a7` AGENT_02 backend CORS/auth verification, `tsk_9723b146a56d` AGENT_03 catalog/admin public verification, `tsk_d8c7a2aee30b` AGENT_04 monitor/report.
- **Under review (this pass):** `tsk_3145ee497736` AGENT_04 enrollment/notifications public verification (PASS).
- **Pending:** `tsk_c4920037f84d` AGENT_06 student flow verification on Pages, `tsk_fba13f2707b8` AGENT_07 admin flow verification on Pages, `tsk_1f9e76a13e5a` AGENT_08 end-to-end smoke test + report.

## Verification notes
- Local smoke (reported by AGENT_08): `smoke_local.py` PASS 16/16; `smoke_api.py` PASS 17/17; seed idempotent.
- Public API verification (AGENT_04, this pass): enrollments/timetable/notifications/announcements endpoints PASS via public tunnel, including auth guards and schedule-change propagation (timetable update + notification).
- Public register check (AGENT_05): POST `/api/auth/register` via tunnel with Origin `https://archlomia-dev.github.io` returned 201 + token.

## Risks / blockers
- Cloudflare tunnel URL is temporary; Pages login depends on tunnel + local backend staying up. For a permanent fix deploy backend to stable host and set `frontend/config.js` `DARSLY_API_BASE`.
- Backend CORS is now configured for localhost + `*.github.io` + `DARSLY_CORS_ORIGINS` (AGENT_02); confirm for any non-github.io stable host.
- SPA fallback route conflict noted by AGENT_08 (low impact; hash routing used).

## Suggested next actions
1. AGENT_06/07/08 complete Pages/manual flow verifications.
2. AGENT_01 finalize integration review and mark reviewed tasks as appropriate.
3. Deploy backend to stable hosting and update `frontend/config.js` for permanent Pages support.

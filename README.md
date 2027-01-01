# DARSLY (Static Teacher Schedule)

Simple static website for a tutoring/support centre:
- Public page shows **teacher names** and their **weekly schedule** (day + start/end time)
- Admin can **add / edit / delete** teachers and set day/time schedule
- No student registration, no enrollment requests
- No backend, no tunnel required
- Works on **GitHub Pages**

## Run locally

Open `frontend/index.html` in a browser, or serve the folder:

```bash
cd /home/arch/darsly
./run.sh
# or: python3 -m http.server 8000 --directory frontend
```

Then open `http://127.0.0.1:8000`.


## Shared data (GitHub Pages static-safe)
GitHub Pages is static (no writable backend), so the site cannot "save to GitHub" automatically.

- Shared schedule data lives in `frontend/data.json` (and `docs_site/data.json`).
- On first load (no local data), the site reads `./data.json`.
- Admin can use **Export JSON** to download the current data, then commit/replace `frontend/data.json` (and `docs_site/data.json`) in GitHub to publish shared updates.
- Admin can use **Import JSON** to load a saved file locally.
- Student login/session/selection stays in browser localStorage (personal device data). No secrets/tokens are stored in frontend.

## Admin

- Click **Admin**
- Default password: `admin123`
- Change password in `frontend/config.js` (`adminPassword`)

## Data

Teacher data is saved in the browser `localStorage` (on the device/browser where admin edits it). No fake/demo teachers are included. Schedule is stored per day with clock start/end times.

## GitHub Pages

This repo is compatible with GitHub Pages static hosting.
- Deploy the `frontend/` folder contents (or use the `gh-pages` branch).
- `docs_site/` is kept in sync as a static deploy copy.

## Notes

`backend/` and `database/` are legacy prototype files from the earlier Flask version and are **not required** for the static GitHub Pages site.

## Shared GitHub DB (multi-device, no token in frontend)
- Static GitHub Pages cannot write to GitHub directly. Use `worker/worker.js` (Cloudflare Worker).
- Worker secrets: `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCH`, `DB_PATH=frontend/data/db.json`, `ADMIN_KEY`.
- Frontend Admin panel: set API URL + Admin key (saved on that device only), then Sync shared DB.
- Shared DB file: `frontend/data/db.json`. Worker endpoints: `GET/PUT /db` (admin key for write), `POST /register`, `POST /login`, `POST /profile`.
- Never commit tokens. Frontend contains no GitHub token.

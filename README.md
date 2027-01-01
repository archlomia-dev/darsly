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

# Shared DB Setup (GitHub as DB, safe for static GitHub Pages)

GitHub Pages is static, so the browser cannot write to GitHub directly without exposing a token.
**Never put a GitHub token in frontend code.**

## Recommended safe design
Use a small Cloudflare Worker as a proxy:
- Worker keeps `GITHUB_TOKEN` as a secret
- Worker reads/writes `frontend/data/db.json` in this repo via GitHub Contents API
- Frontend calls the Worker URL (public URL only, no secret)

## Worker
File: `cloudflare/github-db-worker.js`

### Worker environment variables / secrets
- `GITHUB_TOKEN` (secret): fine-grained PAT with **Contents: Read and write** for `archlomia-dev/darsly`
- `GITHUB_REPO`: `archlomia-dev/darsly`
- `GITHUB_BRANCH`: `main`
- `DB_PATH`: `frontend/data/db.json`
- `ALLOW_ORIGIN`: `https://archlomia-dev.github.io`

## Frontend config
Set in `frontend/config.js` (and keep synced to `docs_site/config.js`):
```js
window.DARSLY_CONFIG = {
  ...
  dbApiBase: "https://YOUR-WORKER.example.workers.dev"
};
```
If `dbApiBase` is empty, site falls back to local browser storage (not shared across devices).

## Data model (`db.json`)
```json
{
  "version": 1,
  "updatedAt": "",
  "classCatalog": [],
  "teachers": [],
  "schedule": [],
  "students": []
}
```

## Notes
- This makes data shared across devices.
- Student passwords are stored as plain text in this simple project DB only if you use this model; for production use proper auth hashing/server.
- Protect the Worker (origin check + optional admin key) before real deployment.

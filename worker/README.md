# DARSLY Shared DB Worker

This worker lets the static GitHub Pages site use GitHub as a shared DB (no token in frontend).

## Setup (Cloudflare Worker)
1. Create a Cloudflare Worker.
2. Set secrets/vars:
   - `GITHUB_TOKEN` = GitHub fine-grained token with Contents: Read/Write for this repo
   - `GITHUB_REPO` = `archlomia-dev/darsly`
   - `GITHUB_BRANCH` = `main`
   - `DB_PATH` = `frontend/data/db.json`
   - `ADMIN_KEY` = a strong password you will type in admin panel
   - `CORS_ORIGIN` = `https://archlomia-dev.github.io` (or `*` for testing)
3. Deploy `worker/worker.js`.
4. In the site admin panel, set **API URL** to your worker URL (e.g. `https://darsly-db.yourname.workers.dev`) and **Admin Key**.

## Security
- GitHub token is ONLY in Worker secret.
- Frontend never contains the token.
- Writes require `x-admin-key`.

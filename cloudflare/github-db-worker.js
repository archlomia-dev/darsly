/**
 * Cloudflare Worker: GitHub JSON DB proxy (NO token in frontend)
 *
 * Env vars (Worker secrets/vars):
 * - GITHUB_TOKEN: GitHub fine-grained PAT with Contents: Read/Write for this repo
 * - GITHUB_REPO: "owner/repo" (e.g. "archlomia-dev/darsly")
 * - GITHUB_BRANCH: "main"
 * - DB_PATH: "frontend/data/db.json" (or "docs_site/data/db.json")
 * - ALLOW_ORIGIN: "https://archlomia-dev.github.io" (or "*")
 */
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowOrigin = env.ALLOW_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': allowOrigin === '*' ? '*' : allowOrigin,
      'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (allowOrigin !== '*' && origin && origin !== allowOrigin) {
      return json({ error: 'Origin not allowed' }, 403, cors);
    }

    const repo = env.GITHUB_REPO;
    const branch = env.GITHUB_BRANCH || 'main';
    const path = env.DB_PATH || 'frontend/data/db.json';
    const token = env.GITHUB_TOKEN;
    if (!repo || !token) return json({ error: 'Worker not configured' }, 500, cors);

    const apiUrl = `https://api.github.com/repos/${repo}/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}`;

    try {
      if (request.method === 'GET') {
        const file = await getFile(apiUrl, token, branch);
        if (!file) return json({ data: defaultDb() }, 200, cors);
        const data = JSON.parse(Buffer.from(file.content, file.encoding || 'base64').toString('utf8'));
        return json({ data, sha: file.sha }, 200, cors);
      }

      if (request.method === 'PUT') {
        const body = await request.json();
        const incoming = body && body.data && typeof body.data === 'object' ? body.data : null;
        if (!incoming) return json({ error: 'Missing data object' }, 400, cors);
        const safe = sanitizeDb(incoming);
        const current = await getFile(apiUrl, token, branch);
        const content = btoa(unescape(encodeURIComponent(JSON.stringify(safe, null, 2))));
        const putRes = await fetch(apiUrl, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github+json',
            'Content-Type': 'application/json',
            'User-Agent': 'darsly-db-worker'
          },
          body: JSON.stringify({
            message: `Update DARSLY DB (${new Date().toISOString()})`,
            content,
            sha: current ? current.sha : undefined,
            branch
          })
        });
        const putJson = await putRes.json();
        if (!putRes.ok) return json({ error: putJson.message || 'GitHub write failed', details: putJson }, putRes.status, cors);
        return json({ ok: true, sha: putJson.content && putJson.content.sha, data: safe }, 200, cors);
      }

      return json({ error: 'Method not allowed' }, 405, cors);
    } catch (err) {
      return json({ error: err.message || 'Worker error' }, 500, cors);
    }
  }
};

async function getFile(apiUrl, token, branch) {
  const res = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'darsly-db-worker'
    }
  });
  if (res.status === 404) return null;
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || 'GitHub read failed');
  return json;
}

function defaultDb() {
  return { version: 1, updatedAt: '', classCatalog: [], teachers: [], schedule: [], students: [] };
}

function sanitizeDb(db) {
  const out = defaultDb();
  out.updatedAt = new Date().toISOString();
  if (Array.isArray(db.classCatalog)) out.classCatalog = db.classCatalog.slice(0, 500).map(x => ({ id: String(x.id||''), name: String(x.name||'').trim() })).filter(x=>x.name);
  if (Array.isArray(db.teachers)) out.teachers = db.teachers.slice(0, 500).map(x => ({ id: String(x.id||''), name: String(x.name||'').trim(), notes: String(x.notes||'').trim() })).filter(x=>x.name);
  if (Array.isArray(db.schedule)) out.schedule = db.schedule.slice(0, 5000).map(x => ({ id:String(x.id||''), classId:String(x.classId||''), teacherId:String(x.teacherId||''), teacherName:String(x.teacherName||'').trim(), note:String(x.note||'').trim(), className:String(x.className||'').trim(), day:String(x.day||'').trim(), startTime:String(x.startTime||'').trim(), endTime:String(x.endTime||'').trim(), off:!!x.off })).filter(x=>x.className && x.day);
  if (Array.isArray(db.students)) out.students = db.students.slice(0, 5000).map(x => ({ id:String(x.id||''), username:String(x.username||'').trim().toLowerCase(), password:String(x.password||''), name:String(x.name||'').trim(), bio:String(x.bio||'').trim(), qr_number:String(x.qr_number||'').trim(), profile_picture_data:String(x.profile_picture_data||''), qr_image_data:String(x.qr_image_data||''), selectedClassName:String(x.selectedClassName||''), selectedTeacherName:String(x.selectedTeacherName||''), selectedClassIds:Array.isArray(x.selectedClassIds)?x.selectedClassIds.map(String):[], created_at:String(x.created_at||'') })).filter(x=>x.username && x.password);
  return out;
}

function json(obj, status=200, headers={}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

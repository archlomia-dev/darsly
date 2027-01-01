/**
 * DARSLY shared DB worker (Cloudflare Worker)
 * Env secrets/vars:
 *  GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH=main, DB_PATH=frontend/data/db.json
 *  ADMIN_KEY (for admin writes / full user view), CORS_ORIGIN=*
 */
export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.CORS_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,x-admin-key',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    const path = url.pathname;
    const repo = env.GITHUB_REPO;
    const branch = env.GITHUB_BRANCH || 'main';
    const dbPath = env.DB_PATH || 'frontend/data/db.json';
    if (!repo) return json({ error: 'Server missing GITHUB_REPO' }, 500, cors);

    try {
      if (path === '/db' && request.method === 'GET') {
        const cur = await githubGetFile(env, repo, dbPath, branch);
        if (!cur.ok) return json({ error: cur.error }, cur.status||500, cors);
        const isAdmin = env.ADMIN_KEY && request.headers.get('x-admin-key') === env.ADMIN_KEY;
        return json(publicDb(cur.data, isAdmin), 200, cors);
      }

      if (path === '/db' && (request.method === 'PUT' || request.method === 'POST')) {
        if (!env.ADMIN_KEY || request.headers.get('x-admin-key') !== env.ADMIN_KEY) return json({ error: 'Unauthorized' }, 401, cors);
        const body = await request.json().catch(()=>null);
        const db = sanitizeDb(body);
        db.updatedAt = new Date().toISOString();
        const cur = await githubGetFile(env, repo, dbPath, branch);
        const put = await githubPutFile(env, repo, dbPath, branch, db, cur.sha);
        if (!put.ok) return json({ error: put.error }, put.status||500, cors);
        return json({ ok:true, db: publicDb(db, true) }, 200, cors);
      }

      if (path === '/register' && request.method === 'POST') {
        const body = await request.json().catch(()=>null);
        const username = String(body?.username||'').trim().toLowerCase();
        const password = String(body?.password||'');
        const name = String(body?.name||username).trim();
        if (!/^[a-z0-9._-]{3,30}$/.test(username)) return json({ error:'Invalid username' }, 400, cors);
        if (password.length < 4) return json({ error:'Password too short' }, 400, cors);
        const cur = await githubGetFile(env, repo, dbPath, branch);
        if (!cur.ok) return json({ error: cur.error }, cur.status||500, cors);
        const db = sanitizeDb(cur.data);
        if (db.users.some(u => u.username === username)) return json({ error:'Username already exists' }, 409, cors);
        const user = { id:'u_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7), username, name, password, bio:'', qr_number:'', profile_picture_data:'', qr_image_data:'', selectedClassName:'', selectedTeacherName:'', created_at:new Date().toISOString() };
        db.users.push(user); db.updatedAt = new Date().toISOString();
        const put = await githubPutFile(env, repo, dbPath, branch, db, cur.sha);
        if (!put.ok) return json({ error: put.error }, put.status||500, cors);
        return json({ ok:true, user: safeUser(user) }, 200, cors);
      }

      if (path === '/login' && request.method === 'POST') {
        const body = await request.json().catch(()=>null);
        const username = String(body?.username||'').trim().toLowerCase();
        const password = String(body?.password||'');
        const cur = await githubGetFile(env, repo, dbPath, branch);
        if (!cur.ok) return json({ error: cur.error }, cur.status||500, cors);
        const db = sanitizeDb(cur.data);
        const user = db.users.find(u => u.username === username && u.password === password);
        if (!user) return json({ error:'Invalid username or password' }, 401, cors);
        return json({ ok:true, user: safeUser(user) }, 200, cors);
      }

      if (path === '/profile' && request.method === 'POST') {
        const body = await request.json().catch(()=>null);
        const username = String(body?.username||'').trim().toLowerCase();
        const password = String(body?.password||'');
        const cur = await githubGetFile(env, repo, dbPath, branch);
        if (!cur.ok) return json({ error: cur.error }, cur.status||500, cors);
        const db = sanitizeDb(cur.data);
        const idx = db.users.findIndex(u => u.username === username && u.password === password);
        if (idx < 0) return json({ error:'Unauthorized' }, 401, cors);
        const u = db.users[idx];
        if (body.name != null) u.name = String(body.name).trim().slice(0,80) || u.name;
        if (body.bio != null) u.bio = String(body.bio).trim().slice(0,500);
        if (body.qr_number != null) u.qr_number = String(body.qr_number).trim().slice(0,200);
        if (body.profile_picture_data != null) u.profile_picture_data = String(body.profile_picture_data).slice(0,300000);
        if (body.qr_image_data != null) u.qr_image_data = String(body.qr_image_data).slice(0,300000);
        if (body.selectedClassName != null) u.selectedClassName = String(body.selectedClassName).trim().slice(0,120);
        if (body.selectedTeacherName != null) u.selectedTeacherName = String(body.selectedTeacherName).trim().slice(0,120);
        db.users[idx] = u; db.updatedAt = new Date().toISOString();
        const put = await githubPutFile(env, repo, dbPath, branch, db, cur.sha);
        if (!put.ok) return json({ error: put.error }, put.status||500, cors);
        return json({ ok:true, user: safeUser(u) }, 200, cors);
      }

      return json({ error:'Not found' }, 404, cors);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500, cors);
    }
  }
};

function json(data, status, headers) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type':'application/json', ...(headers||{}) } }); }
function arr(v){ return Array.isArray(v)?v:[]; }
function sanitizeDb(input){
  const d = input && typeof input==='object' ? input : {};
  const classCatalog = arr(d.classCatalog).map(c=>({id:String(c.id||''),name:String(c.name||'').trim()})).filter(c=>c.name);
  const schedule = arr(d.schedule).map(e=>({id:String(e.id||''),teacherId:String(e.teacherId||''),teacherName:String(e.teacherName||'').trim(),note:String(e.note||'').trim(),classId:String(e.classId||''),className:String(e.className||'').trim(),day:String(e.day||'').trim(),startTime:String(e.startTime||''),endTime:String(e.endTime||''),off:!!e.off})).filter(e=>e.teacherName&&e.className&&(e.off||e.startTime));
  const users = arr(d.users).map(u=>({id:String(u.id||''),username:String(u.username||'').trim().toLowerCase(),name:String(u.name||'').trim(),password:String(u.password||''),bio:String(u.bio||''),qr_number:String(u.qr_number||''),profile_picture_data:String(u.profile_picture_data||''),qr_image_data:String(u.qr_image_data||''),selectedClassName:String(u.selectedClassName||''),selectedTeacherName:String(u.selectedTeacherName||''),created_at:String(u.created_at||'')})).filter(u=>u.username&&u.password);
  return { version:1, updatedAt:String(d.updatedAt||''), classCatalog, schedule, users };
}
function safeUser(u){ const {password, ...rest} = u; return rest; }
function publicDb(db, isAdmin){ return { version:1, updatedAt:db.updatedAt||'', classCatalog:db.classCatalog, schedule:db.schedule, users: isAdmin ? db.users : db.users.map(safeUser) }; }
async function githubGetFile(env, repo, path, branch){
  const url = `https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`;
  const headers = { 'Accept':'application/vnd.github+json', 'User-Agent':'darsly-worker' };
  if (env.GITHUB_TOKEN) headers['Authorization'] = `Bearer ${env.GITHUB_TOKEN}`;
  const res = await fetch(url,{headers});
  if(res.status===404) return { ok:true, data:{version:1,updatedAt:'',classCatalog:[],schedule:[],users:[]}, sha:null };
  const j = await res.json().catch(()=>null);
  if(!res.ok) return { ok:false, status:res.status, error:(j&&j.message)||'GitHub read failed' };
  const content = String(j.content||'').replace(/\n/g,'');
  let data; try { data = JSON.parse(decodeURIComponent(escape(atob(content)))); } catch { try { data = JSON.parse(atob(content)); } catch { data={}; } }
  return { ok:true, data:sanitizeDb(data), sha:j.sha };
}
async function githubPutFile(env, repo, path, branch, data, sha){
  if(!env.GITHUB_TOKEN) return { ok:false, status:500, error:'Server missing GITHUB_TOKEN' };
  const url = `https://api.github.com/repos/${repo}/contents/${path}`;
  const content = btoa(unescape(encodeURIComponent(JSON.stringify(data,null,2)+'\n')));
  const body = { message:'Update DARSLY DB', content, branch };
  if(sha) body.sha = sha;
  const res = await fetch(url,{method:'PUT',headers:{'Accept':'application/vnd.github+json','Authorization':`Bearer ${env.GITHUB_TOKEN}`,'User-Agent':'darsly-worker','Content-Type':'application/json'},body:JSON.stringify(body)});
  const j = await res.json().catch(()=>null);
  if(!res.ok) return { ok:false, status:res.status, error:(j&&j.message)||'GitHub write failed' };
  return { ok:true, sha:j.content&&j.content.sha };
}

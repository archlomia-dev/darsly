/**
 * DARSLY static (GitHub Pages) - Classes + Teacher Schedule
 * localStorage only.
 */
(function () {
  'use strict';
  const CFG = window.DARSLY_CONFIG || {};
  const TEACHERS_KEY = CFG.storageKey || 'darsly_teachers_v2';
  const CLASS_CATALOG_KEY = 'darsly_class_catalog_v1';
  const SCHEDULE_KEY = 'darsly_schedule_v1';
  const LEGACY_CLASSES_KEY = 'darsly_classes_v1';
  const ADMIN_PASSWORD = String(CFG.adminPassword || 'admin123');
  const ADMIN_SESSION_KEY = 'darsly_admin_session_v1';
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const DAY_LABELS = {Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday'};

  const $ = (id) => document.getElementById(id);
  function uid(p){ return (p||'id_')+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8); }
  function esc(s){ return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function loadJson(key,fallback){ try{ const raw=localStorage.getItem(key); if(!raw) return fallback; const v=JSON.parse(raw); return v??fallback; }catch{ return fallback; } }
  function saveJson(key,val){ try{ localStorage.setItem(key, JSON.stringify(val)); }catch(e){ console.warn('save failed',key,e);} }
  function normDay(d){ const s=String(d||'').trim(); const hit=DAYS.find(x=>x.toLowerCase()===s.slice(0,3).toLowerCase()); return hit||'Sun'; }
  function normTime(v){ const s=String(v||'').trim(); const m=s.match(/^(\d{1,2}):(\d{2})$/); if(!m) return ''; return String(Math.min(23,parseInt(m[1],10))).padStart(2,'0')+':'+String(Math.min(59,parseInt(m[2],10))).padStart(2,'0'); }
  function dayIndex(d){ const i=DAYS.indexOf(d); return i===-1?99:i; }
  function timeToMin(t){ const m=String(t||'').match(/^(\d{1,2}):(\d{2})$/); return m?(parseInt(m[1],10)*60+parseInt(m[2],10)):9999; }
  function fmtTime(e){ if(e.off) return 'Day off'; if(e.startTime && e.endTime) return e.startTime+' - '+e.endTime; if(e.startTime) return e.startTime; return '—'; }

  function loadClassCatalog(){
    const raw = loadJson(CLASS_CATALOG_KEY, null);
    let list = Array.isArray(raw) ? raw.map(c=>{ const name=String(c&& (c.name||c.className) ||'').trim(); if(!name) return null; return {id:String(c.id||uid('cls_')), name}; }).filter(Boolean) : [];
    if(!Array.isArray(raw)){
      const names=new Map();
      const legacy=loadJson(LEGACY_CLASSES_KEY,[]); (Array.isArray(legacy)?legacy:[]).forEach(c=>{ const n=String(c.className||c.name||'').trim(); if(n&&!names.has(n.toLowerCase())) names.set(n.toLowerCase(),{id:uid('cls_'),name:n}); });
      const sched=loadJson(SCHEDULE_KEY,[]); (Array.isArray(sched)?sched:[]).forEach(c=>{ const n=String(c.className||c.name||'').trim(); if(n&&!names.has(n.toLowerCase())) names.set(n.toLowerCase(),{id:uid('cls_'),name:n}); });
      list=Array.from(names.values()); if(list.length) saveClassCatalog(list);
    }
    // also ensure catalog includes any names referenced by schedule
    const sched=loadJson(SCHEDULE_KEY,[]);
    const byName=new Map(list.map(c=>[c.name.toLowerCase(),c]));
    (Array.isArray(sched)?sched:[]).forEach(e=>{ const n=String(e.className||'').trim(); if(n&&!byName.has(n.toLowerCase())){ const c={id:uid('cls_'),name:n}; list.push(c); byName.set(n.toLowerCase(),c);} });
    return list;
  }
  function saveClassCatalog(list){ saveJson(CLASS_CATALOG_KEY, list.map(c=>({id:c.id,name:c.name}))); autoSyncSharedDb(); }

  function loadTeachers(){
    const raw=loadJson(TEACHERS_KEY,[]); if(!Array.isArray(raw)) return [];
    return raw.map(t=>{ if(!t||typeof t!=='object') return null; const name=String(t.name||'').trim(); if(!name) return null; return {id:String(t.id||uid('t_')),name,notes:String(t.notes||t.note||'').trim()}; }).filter(Boolean);
  }
  function saveTeachers(list){ saveJson(TEACHERS_KEY, list.map(t=>({id:t.id,name:t.name,notes:t.notes||''}))); }

  function normalizeEntry(e){
    if(!e||typeof e!=='object') return null;
    const teacherName=String(e.teacherName||'').trim();
    const className=String(e.className||'').trim();
    const teacherId=String(e.teacherId||'').trim();
    const classId=String(e.classId||'').trim();
    const day=normDay(e.day);
    const startTime=normTime(e.startTime||e.start_time||'');
    const endTime=normTime(e.endTime||e.end_time||'');
    const off = !!e.off || (!startTime && !endTime && e.off !== false && (e.off===true));
    if(!teacherName && !teacherId) return null;
    if(!className && !classId) return null;
    if(!off && !startTime) return null;
    return {id:String(e.id||uid('sch_')), teacherId, teacherName, note:String(e.note||e.teacherNote||e.notes||'').trim(), classId, className, day, startTime, endTime, off: !!off, createdAt:e.createdAt||new Date().toISOString()};
  }
  function loadSchedule(){
    const raw = loadJson(SCHEDULE_KEY, null);
    let list = Array.isArray(raw) ? raw.map(normalizeEntry).filter(Boolean) : [];
    const teachers=loadTeachers(); const tmap=new Map(teachers.map(t=>[String(t.id),t]));
    const catalog=loadClassCatalog(); const cmap=new Map(catalog.map(c=>[String(c.id),c])); const cmapName=new Map(catalog.map(c=>[c.name.toLowerCase(),c]));
    if(!Array.isArray(raw)){
      // migrate legacy darsly_classes_v1
      const legacy=loadJson(LEGACY_CLASSES_KEY,[]);
      (Array.isArray(legacy)?legacy:[]).forEach(c=>{
        const className=String(c.className||c.name||'').trim(); const teacherId=String(c.teacherId||'').trim(); const teacherName=String(c.teacherName||'').trim(); const startTime=normTime(c.startTime||c.time||''); const endTime=normTime(c.endTime||'');
        if(!className||(!teacherId&&!teacherName)||!startTime) return;
        let cat=cmapName.get(className.toLowerCase()); if(!cat){ cat={id:uid('cls_'),name:className}; catalog.push(cat); cmapName.set(className.toLowerCase(),cat); }
        list.push({id:String(c.id||uid('sch_')), teacherId, teacherName: teacherName || (tmap.get(teacherId)||{}).name || 'Teacher', note:'', classId:cat.id, className:cat.name, day:normDay(c.day), startTime, endTime, off:false, createdAt:c.createdAt||new Date().toISOString()});
      });
      if(catalog.length) saveClassCatalog(catalog);
      saveSchedule(list);
    }
    // hydrate names
    const tmap2=new Map(loadTeachers().map(t=>[String(t.id),t]));
    const cmap2=new Map(loadClassCatalog().map(c=>[String(c.id),c]));
    const cmapName2=new Map(loadClassCatalog().map(c=>[c.name.toLowerCase(),c]));
    list=list.map(e=>{
      const t=tmap2.get(String(e.teacherId));
      const cat=cmap2.get(String(e.classId))||cmapName2.get(String(e.className||'').toLowerCase());
      return {...e, teacherName:t?t.name:(e.teacherName||'Teacher'), className:cat?cat.name:(e.className||'Class'), classId:e.classId||(cat?cat.id:'')};
    }).filter(e=>e.teacherName && e.className && (e.off || e.startTime));
    return list;
  }
  function saveSchedule(list){ saveJson(SCHEDULE_KEY, list.map(e=>({id:e.id,teacherId:e.teacherId||'',teacherName:e.teacherName,note:e.note||'',classId:e.classId||'',className:e.className,day:e.day,startTime:e.startTime||'',endTime:e.endTime||'',off:!!e.off,createdAt:e.createdAt||new Date().toISOString()}))); autoSyncSharedDb(); }
  function sortEntries(list){ return list.slice().sort((a,b)=>dayIndex(a.day)-dayIndex(b.day)||timeToMin(a.startTime)-timeToMin(b.startTime)||a.teacherName.localeCompare(b.teacherName)||a.className.localeCompare(b.className)); }

  let classCatalog=loadClassCatalog();
  let schedule=loadSchedule();
  function refresh(){ classCatalog=loadClassCatalog(); schedule=loadSchedule(); }

  // ---------- Shared repo data (GitHub Pages static-safe) ----------
  // Shared schedule is stored in frontend/data.json (commit to GitHub to publish).
  // Admin can Export JSON and commit it. Student personal session stays localStorage.
  async function loadSharedData(){
    try {
      const res = await fetch('./data.json', { cache: 'no-store' });
      if(!res.ok) return null;
      const data = await res.json();
      return (data && typeof data === 'object') ? data : null;
    } catch(e) { return null; }
  }
  function hasLocalSharedData(){
    try { return !!(localStorage.getItem(TEACHERS_KEY) || localStorage.getItem(CLASS_CATALOG_KEY) || localStorage.getItem(SCHEDULE_KEY)); }
    catch(e) { return false; }
  }
  function applySharedData(data){
    if(!data || typeof data !== 'object') return false;
    const classCatalog = Array.isArray(data.classCatalog) ? data.classCatalog : (Array.isArray(data.classNames) ? data.classNames : []);
    const teachers = Array.isArray(data.teachers) ? data.teachers : [];
    const schedule = Array.isArray(data.schedule) ? data.schedule : (Array.isArray(data.classes) ? data.classes : []);
    if(teachers.length) saveTeachers(teachers.map(normalizeTeacher).filter(Boolean));
    if(classCatalog.length) saveClassCatalog(classCatalog.map(c=>({id:String(c.id||uid('cls_')), name:String(c.name||c.className||'').trim()})).filter(c=>c.name));
    if(schedule.length) saveSchedule(schedule.map(normalizeClass).filter(Boolean));
    return !!(teachers.length || classCatalog.length || schedule.length);
  }
  function exportSharedData(){
    return JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      classCatalog: loadClassCatalog(),
      teachers: loadTeachers(),
      schedule: loadSchedule()
    }, null, 2);
  }
  function downloadExport(){
    const json = exportSharedData();
    const blob = new Blob([json], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'darsly-data.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
    return json;
  }
  async function importSharedDataFromFile(file){
    const text = await file.text();
    const data = JSON.parse(text);
    if(!data || typeof data !== 'object') throw new Error('Invalid JSON file');
    const classCatalog = Array.isArray(data.classCatalog) ? data.classCatalog : (Array.isArray(data.classNames) ? data.classNames : []);
    const teachers = Array.isArray(data.teachers) ? data.teachers : [];
    const schedule = Array.isArray(data.schedule) ? data.schedule : (Array.isArray(data.classes) ? data.classes : []);
    if(Array.isArray(data.teachers)) saveTeachers(teachers.map(normalizeTeacher).filter(Boolean));
    if(classCatalog.length || Array.isArray(data.classCatalog) || Array.isArray(data.classNames)) saveClassCatalog(classCatalog.map(c=>({id:String(c.id||uid('cls_')), name:String(c.name||c.className||'').trim()})).filter(c=>c.name));
    if(schedule.length || Array.isArray(data.schedule) || Array.isArray(data.classes)) saveSchedule(schedule.map(normalizeClass).filter(Boolean));
    refresh(); renderPublic(); renderAdmin();
    return true;
  }

  function isAdmin(){ try{ return sessionStorage.getItem(ADMIN_SESSION_KEY)==='1'; }catch{ return window.__darsly_admin===true; } }
  function setAdmin(v){ window.__darsly_admin=!!v; try{ if(v) sessionStorage.setItem(ADMIN_SESSION_KEY,'1'); else sessionStorage.removeItem(ADMIN_SESSION_KEY);}catch{} }
  function showMessage(text,type){ const el=$('globalMessage'); if(!el) return; el.textContent=text; el.className='global-message '+(type==='error'?'global-message-error':'global-message-success'); el.classList.remove('hidden'); clearTimeout(showMessage._t); showMessage._t=setTimeout(()=>el.classList.add('hidden'),3200); }
  function clearMessage(){ const el=$('globalMessage'); if(!el) return; el.textContent=''; el.className='global-message hidden'; }
  function showView(name){ const map={schedule:'scheduleView',login:'adminLoginView',admin:'adminView',student:'studentLoginView',studentLogin:'studentLoginView',studentRegister:'studentRegisterView',studentApp:'studentAppView'}; document.querySelectorAll('.view').forEach(v=>{ v.classList.remove('active'); v.classList.add('hidden'); }); const target=$(map[name]||name); if(target&&target.classList.contains('view')){ target.classList.add('active'); target.classList.remove('hidden'); } else { const fb=$('scheduleView'); if(fb){ fb.classList.add('active'); fb.classList.remove('hidden'); } } const lb=$('logoutAdminBtn'); if(lb) lb.classList.toggle('hidden',!isAdmin()); const ab=$('navAdminBtn'); if(ab) ab.textContent=isAdmin()?'Admin panel':'Admin'; clearMessage(); }
  function goAdmin(){ if(isAdmin()){ renderAdmin(); showView('admin'); showAdminPanel('schedules'); } else showView('login'); }

  function renderPublic(){
    refresh(); const body=$('publicClassesBody'); if(!body) return;
    const q=String(($('publicSearch')&&$('publicSearch').value)||'').trim().toLowerCase();
    let list=sortEntries(schedule).filter(e=>!e.off);
    if(q) list=list.filter(e=>`${e.className} ${e.teacherName} ${e.note} ${DAY_LABELS[e.day]||e.day} ${e.startTime} ${e.endTime}`.toLowerCase().includes(q));
    const count=$('publicCount'); if(count) count.textContent=list.length+(list.length===1?' entry':' entries');
    if(!list.length){ body.innerHTML='<tr><td colspan="4" class="empty-cell">No schedule entries yet.</td></tr>'; return; }
    body.innerHTML=list.map(e=>`<tr><td data-label="Day">${esc(DAY_LABELS[e.day]||e.day)}</td><td data-label="Time">${esc(fmtTime(e))}</td><td data-label="Teacher">${esc(e.teacherName)}${e.note?`<div class="muted small">${esc(e.note)}</div>`:''}</td><td data-label="Class">${esc(e.className)}</td></tr>`).join('');
  }

  function renderCatalogList(){
    const el=$('classCatalogList'); if(!el) return; refresh();
    if(!classCatalog.length){ el.innerHTML='No classes created yet.'; return; }
    el.innerHTML='<strong>Created classes:</strong> '+classCatalog.map(c=>`<span class="badge" style="margin:.15rem .25rem;display:inline-block;">${esc(c.name)}</span>`).join(' ');
  }
  function renderClassSelect(){
    const sel=$('scheduleClassSelect'); if(!sel) return; const val=sel.value; refresh();
    sel.innerHTML='<option value="">Select class...</option>'+classCatalog.map(c=>`<option value="${esc(c.id)}" data-name="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    if(val && classCatalog.some(c=>String(c.id)===String(val))) sel.value=val;
  }
  function clearBuilder(){ const form=$('scheduleBuilderForm'); if(!form) return; form.teacherName.value=''; form.teacherNote.value=''; form.classId.value=''; DAYS.forEach(d=>{ const off=form.querySelector(`[name="${d}_off"]`); const st=form.querySelector(`[name="${d}_start"]`); const en=form.querySelector(`[name="${d}_end"]`); if(off) off.checked=false; if(st) st.value=''; if(en) en.value=''; }); const err=$('scheduleBuilderError'); if(err) err.textContent=''; }
  function loadBuilderForSelection(){
    const form=$('scheduleBuilderForm'); if(!form) return;
    const teacherName=String(form.teacherName.value||'').trim().toLowerCase();
    const sel=form.classId; const classId=String(sel.value||''); const className=sel.options[sel.selectedIndex]?String(sel.options[sel.selectedIndex].getAttribute('data-name')||'').trim():'';
    // clear days only
    DAYS.forEach(d=>{ const off=form.querySelector(`[name="${d}_off"]`); const st=form.querySelector(`[name="${d}_start"]`); const en=form.querySelector(`[name="${d}_end"]`); if(off) off.checked=false; if(st) st.value=''; if(en) en.value=''; });
    if(!teacherName || (!classId && !className)) return;
    refresh();
    const entries=schedule.filter(e=>e.teacherName.toLowerCase()===teacherName && (String(e.classId)===classId || e.className.toLowerCase()===className.toLowerCase()));
    entries.forEach(e=>{ const off=form.querySelector(`[name="${e.day}_off"]`); const st=form.querySelector(`[name="${e.day}_start"]`); const en=form.querySelector(`[name="${e.day}_end"]`); if(e.off){ if(off) off.checked=true; if(st) st.value=''; if(en) en.value=''; } else { if(off) off.checked=false; if(st) st.value=e.startTime||''; if(en) en.value=e.endTime||''; } });
    const err=$('scheduleBuilderError'); if(err) err.textContent='';
  }

  function handleCreateClass(e){
    e.preventDefault(); const form=e.target; const err=$('classFormError'); if(err) err.textContent='';
    const name=String((form.className&&form.className.value)||'').trim();
    if(!name){ if(err) err.textContent='Class name is required.'; return; }
    refresh(); if(classCatalog.some(c=>c.name.toLowerCase()===name.toLowerCase())){ if(err) err.textContent='This class already exists.'; return; }
    classCatalog.push({id:uid('cls_'),name}); saveClassCatalog(classCatalog); form.reset(); renderCatalogList(); renderClassSelect(); showMessage('Class created.','success');
  }

  function handleSaveSchedule(e){
    e.preventDefault(); const form=e.target; const err=$('scheduleBuilderError'); if(err) err.textContent='';
    const teacherName=String(form.teacherName.value||'').trim(); const note=String(form.teacherNote.value||'').trim();
    const classId=String(form.classId.value||''); const className=(form.classId.options[form.classId.selectedIndex]&&form.classId.options[form.classId.selectedIndex].getAttribute('data-name'))||'';
    if(!teacherName){ if(err) err.textContent='Teacher name is required.'; return; }
    if(!classId || !className){ if(err) err.textContent='Choose a class.'; return; }
    refresh();
    const active=[];
    for(const day of DAYS){
      const off=!!(form.querySelector(`[name="${day}_off"]`) && form.querySelector(`[name="${day}_off"]`).checked);
      const st=normTime((form.querySelector(`[name="${day}_start"]`)||{}).value);
      const en=normTime((form.querySelector(`[name="${day}_end"]`)||{}).value);
      if(off){ active.push({day,off:true,startTime:'',endTime:''}); continue; }
      if(!st && !en) continue; // not set
      if(!st){ if(err) err.textContent=`Set start time for ${DAY_LABELS[day]} or mark day off.`; return; }
      if(en && timeToMin(en)<=timeToMin(st)){ if(err) err.textContent=`End time must be after start time for ${DAY_LABELS[day]}.`; return; }
      active.push({day,off:false,startTime:st,endTime:en});
    }
    if(!active.length){ if(err) err.textContent='Set at least one day timing or mark a day off.'; return; }
    // upsert teacher record
    let teachers=loadTeachers(); let teacher=teachers.find(t=>t.name.toLowerCase()===teacherName.toLowerCase());
    if(!teacher){ teacher={id:uid('t_'),name:teacherName,notes:note}; teachers.push(teacher); }
    else { teacher.name=teacherName; teacher.notes=note; }
    saveTeachers(teachers);
    // replace entries for this teacher+class
    schedule = schedule.filter(en=> !(en.teacherName.toLowerCase()===teacherName.toLowerCase() && (String(en.classId)===classId || en.className.toLowerCase()===className.toLowerCase())));
    active.forEach(d=>{ schedule.push({id:uid('sch_'),teacherId:teacher.id,teacherName:teacher.name,note, classId, className, day:d.day, startTime:d.startTime, endTime:d.endTime, off:d.off, createdAt:new Date().toISOString()}); });
    // also update teacherName/note on other entries for same teacher
    schedule = schedule.map(en=> en.teacherName.toLowerCase()===teacherName.toLowerCase() ? {...en, teacherId:teacher.id, teacherName:teacher.name, note} : en);
    saveSchedule(schedule); renderAdmin(); renderPublic();
    showMessage(`Saved schedule for ${teacherName} / ${className}. You can choose another class and save again.`,'success');
  }

  function renderAdminTable(){
    refresh(); const body=$('adminClassesBody'); if(!body) return;
    const q=String(($('adminClassSearch')&&$('adminClassSearch').value)||'').trim().toLowerCase();
    let list=sortEntries(schedule).filter(e=>!e.off);
    if(q) list=list.filter(e=>`${e.day} ${DAY_LABELS[e.day]} ${e.teacherName} ${e.note} ${e.className} ${e.startTime} ${e.endTime}`.toLowerCase().includes(q));
    const count=$('adminClassCount'); if(count) count.textContent=list.length+(list.length===1?' entry':' entries');
    if(!list.length){ body.innerHTML='<tr><td colspan="5" class="empty-cell">No schedule entries yet.</td></tr>'; return; }
    body.innerHTML=list.map(e=>`<tr>
      <td data-label="Day">${esc(DAY_LABELS[e.day]||e.day)}</td>
      <td data-label="Time">${esc(fmtTime(e))}</td>
      <td data-label="Teacher">${esc(e.teacherName)}${e.note?`<div class="muted small">${esc(e.note)}</div>`:''}</td>
      <td data-label="Class">${esc(e.className)}</td>
      <td data-label="Actions" class="actions-cell"><button class="btn btn-danger btn-sm" data-action="delete-entry" data-id="${esc(e.id)}">Delete</button></td>
    </tr>`).join('');
  }
  function deleteEntry(id){ refresh(); const e=schedule.find(x=>String(x.id)===String(id)); if(!e) return; if(!confirm(`Delete ${e.className} / ${e.teacherName} / ${DAY_LABELS[e.day]}?`)) return; schedule=schedule.filter(x=>String(x.id)!==String(id)); saveSchedule(schedule); renderAdmin(); renderPublic(); showMessage('Entry deleted.','success'); }

  function normUser(u){ return String(u||'').trim().toLowerCase(); }
  function loadStudentAccounts(){
    // Merge both keys (student.js uses both)
    const keys = [CFG.studentsKey||'darsly_students_v1', 'darsly_accounts_v1', 'darsly_students_v1'];
    const map = {};
    keys.forEach(key => {
      const raw = loadJson(key, null);
      const list = Array.isArray(raw) ? raw : (raw && typeof raw==='object' ? Object.values(raw) : []);
      list.forEach(s => {
        if(!s || typeof s!=='object') return;
        const username = normUser(s.username || s.name || s.user || '');
        if(!username) return;
        const prev = map[username] || {};
        map[username] = Object.assign({username}, prev, s, {username});
      });
    });
    return Object.values(map).sort((a,b)=>String(a.username||'').localeCompare(String(b.username||'')));
  }
  function saveStudentAccountsMapFromList(list){
    const map = {};
    (Array.isArray(list)?list:[]).forEach(s=>{ if(!s||typeof s!=='object') return; const u=normUser(s.username||s.name||''); if(!u) return; map[u]=Object.assign({},s,{username:u}); });
    saveJson(CFG.studentsKey||'darsly_students_v1', map);
    saveJson('darsly_accounts_v1', map);
    return map;
  }
  function loadPresenceLogs(){ const raw=loadJson('darsly_presence_logs_v1',[]); return Array.isArray(raw)?raw:[]; }
  function renderAdminStudents(){
    const body=$('adminStudentsPresenceBody'); if(!body) return; const status=$('adminStudentsStatus'); const q=String(($('adminStudentSearch')&&$('adminStudentSearch').value)||'').trim().toLowerCase();
    const students=loadStudentAccounts().filter(s=>s&&typeof s==='object'); const logs=loadPresenceLogs(); const lastByQr={};
    logs.forEach(l=>{ const qr=String(l.qr_number||l.qrNumber||'').trim(); if(!qr) return; const ts=l.created_at||l.createdAt||''; if(!lastByQr[qr]||String(ts)>String(lastByQr[qr])) lastByQr[qr]=ts; });
    let list=students.map(s=>({name:s.name||s.username||'Student',username:s.username||'',bio:s.bio||'',qr:s.qr_number||s.qrNumber||'',qrImage:s.qr_image_data||s.qrImageData||s.qr_image||'',last:lastByQr[String(s.qr_number||s.qrNumber||'').trim()]||'',selectedClassName:s.selectedClassName||'',selectedTeacherName:s.selectedTeacherName||''}));
    if(q) list=list.filter(s=>`${s.name} ${s.username} ${s.bio} ${s.qr} ${s.selectedClassName} ${s.selectedTeacherName}`.toLowerCase().includes(q));
    const count=$('adminStudentsCount'); if(count) count.textContent=list.length+(list.length===1?' student':' students');
    if(status) status.textContent=list.length?'Loaded from localStorage (static mode). Shared DB sync can replace this source later.':'No student accounts found on this device yet.';
    if(!list.length){ body.innerHTML='<tr><td colspan="7" class="empty-cell">No student data found.</td></tr>'; return; }
    body.innerHTML=list.map(s=>{ const qrImg=s.qrImage?`<a href="${esc(s.qrImage)}" target="_blank" rel="noopener"><img src="${s.qrImage}" alt="QR" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid #ddd;"></a>`:'<span class="muted">—</span>'; const last=s.last?esc(String(s.last).replace('T',' ').slice(0,19)):'<span class="muted">—</span>'; const presence=s.last?'<span class="badge badge-ok">Registered</span>':'<span class="badge">No record</span>'; const sel=(s.selectedClassName||s.selectedTeacherName)?`<div class="muted small">${esc(s.selectedClassName||'—')} / ${esc(s.selectedTeacherName||'—')}</div>`:''; return `<tr><td data-label="Student"><div style="font-weight:600;">${esc(s.name)}</div><div class="muted small">@${esc(s.username)}</div>${sel}</td><td data-label="Bio">${esc(s.bio||'')||'<span class="muted">—</span>'}</td><td data-label="QR number">${esc(s.qr||'')||'<span class="muted">—</span>'}</td><td data-label="QR image">${qrImg}</td><td data-label="Presence">${presence}</td><td data-label="Last registered">${last}</td><td data-label="Actions" class="actions-cell"><button class="btn btn-secondary btn-sm" data-action="reset-student-pw" data-username="${esc(s.username)}">Reset PW</button> <button class="btn btn-danger btn-sm" data-action="delete-student" data-username="${esc(s.username)}">Delete</button></td></tr>`; }).join('');
  }
  function deleteStudentAccount(username){
    username = normUser(username);
    if(!username) return;
    if(!confirm(`Delete student account @${username}? This removes local account data on this device.`)) return;
    const list = loadStudentAccounts().filter(s => normUser(s.username) !== username);
    saveStudentAccountsMapFromList(list);
    renderAdminStudents();
    showMessage('Student account deleted.', 'success');
  }
  function resetStudentPassword(username){
    username = normUser(username);
    if(!username) return;
    const next = prompt(`New password for @${username} (min 4 chars):`, '');
    if(next === null) return;
    if(String(next).length < 4){ showMessage('Password must be at least 4 characters.', 'error'); return; }
    const list = loadStudentAccounts();
    const found = list.find(s => normUser(s.username) === username);
    if(!found){ showMessage('Student not found.', 'error'); return; }
    found.password = String(next);
    saveStudentAccountsMapFromList(list);
    renderAdminStudents();
    showMessage(`Password reset for @${username}.`, 'success');
  }
  function showAdminPanel(which){ const sched=$('adminSchedulesPanel'); const studs=$('adminStudentsPanel'); const tabSched=$('adminTabSchedules'); const tabStud=$('adminTabStudents'); const showSched=which!=='students'; if(sched) sched.classList.toggle('hidden',!showSched); if(studs) studs.classList.toggle('hidden',showSched); if(tabSched){ tabSched.classList.toggle('active',showSched); tabSched.setAttribute('aria-selected',showSched?'true':'false'); } if(tabStud){ tabStud.classList.toggle('active',!showSched); tabStud.setAttribute('aria-selected',!showSched?'true':'false'); } if(!showSched) renderAdminStudents(); }
  function renderAdmin(){ refresh(); renderCatalogList(); renderClassSelect(); renderAdminTable(); }

  function getApiBase(){ return String(localStorage.getItem('darsly_api_base') || (CFG.apiBase||'') || '').trim().replace(/\/$/,''); }
  function getAdminKey(){ return String(localStorage.getItem('darsly_admin_key') || '').trim(); }
  async function apiFetch(path, opts){
    const base=getApiBase(); if(!base) throw new Error('No API configured');
    const headers = Object.assign({'Content-Type':'application/json'}, (opts&&opts.headers)||{});
    const res = await fetch(base+path, Object.assign({}, opts||{}, {headers}));
    const data = await res.json().catch(()=>null);
    if(!res.ok) throw new Error((data&&data.error)||('Request failed '+res.status));
    return data;
  }
  async function loadSharedDb(){
    const base=getApiBase(); if(!base) return null;
    try { return await apiFetch('/db', {method:'GET', headers: getAdminKey()?{'x-admin-key':getAdminKey()}:{}}); }
    catch(e){ console.warn('shared db load failed', e); return null; }
  }
  let _autoSyncTimer=null;
  function autoSyncSharedDb(){
    const base=getApiBase(); const key=getAdminKey(); if(!base||!key) return;
    clearTimeout(_autoSyncTimer);
    _autoSyncTimer=setTimeout(async function(){
      try { await saveSharedDb(true); }
      catch(e){ console.warn('Auto shared DB sync failed', e); var st=$('apiSettingsStatus'); if(st) st.textContent='Auto-sync failed: '+(e.message||'error'); }
    }, 700);
  }
  async function saveSharedDb(silent){
    const base=getApiBase(); if(!base) return null;
    const key=getAdminKey(); if(!key) { if(!silent) showMessage('Set Admin key to save shared DB.', 'error'); return null; }
    refresh();
    const db={ version:1, updatedAt:new Date().toISOString(), classCatalog, schedule, users: loadJson('darsly_shared_users_cache',[]) };
    const out = await apiFetch('/db', {method:'PUT', headers:{'x-admin-key':key}, body:JSON.stringify(db)});
    var st=$('apiSettingsStatus'); if(st) st.textContent = silent ? 'Auto-synced to GitHub.' : 'Saved to GitHub.';
    if(!silent) showMessage('Shared DB saved to GitHub.', 'success');
    return out;
  }
  async function hydrateFromSharedDb(){
    const db = await loadSharedDb();
    if(!db) return false;
    if(Array.isArray(db.classCatalog)) saveClassCatalog(db.classCatalog.map(c=>({id:String(c.id||uid('cls_')),name:String(c.name||'').trim()})).filter(c=>c.name));
    if(Array.isArray(db.schedule)) saveSchedule(db.schedule.map(normalizeEntry).filter(Boolean));
    if(Array.isArray(db.users)) saveJson('darsly_shared_users_cache', db.users);
    refresh(); renderPublic(); if(isAdmin()) renderAdmin();
    return true;
  }

  function bind(){
    const navScheduleBtn=$('navScheduleBtn'); if(navScheduleBtn) navScheduleBtn.addEventListener('click', ()=>{ renderPublic(); showView('schedule'); });
    const navAdminBtn=$('navAdminBtn'); if(navAdminBtn) navAdminBtn.addEventListener('click', goAdmin);
    const logoutAdminBtn=$('logoutAdminBtn'); if(logoutAdminBtn) logoutAdminBtn.addEventListener('click', ()=>{ setAdmin(false); showView('schedule'); showMessage('Logged out.','success'); });
    const adminLoginForm=$('adminLoginForm'); if(adminLoginForm) adminLoginForm.addEventListener('submit',(e)=>{ e.preventDefault(); const err=$('adminLoginError'); if(err) err.textContent=''; const pw=String((adminLoginForm.password&&adminLoginForm.password.value)||''); if(pw!==ADMIN_PASSWORD){ if(err) err.textContent='Wrong password.'; return; } setAdmin(true); adminLoginForm.reset(); showMessage('Admin signed in.','success'); goAdmin(); });

    const classForm=$('classForm'); if(classForm) classForm.addEventListener('submit', handleCreateClass);
    const builder=$('scheduleBuilderForm'); if(builder) builder.addEventListener('submit', handleSaveSchedule);
    const clearBtn=$('clearScheduleBuilderBtn'); if(clearBtn) clearBtn.addEventListener('click', clearBuilder);
    const classSel=$('scheduleClassSelect'); if(classSel) classSel.addEventListener('change', loadBuilderForSelection);
    const teacherNameInput = builder ? builder.querySelector('[name="teacherName"]') : null;
    if(teacherNameInput) teacherNameInput.addEventListener('blur', loadBuilderForSelection);

    const adminClassesBody=$('adminClassesBody'); if(adminClassesBody) adminClassesBody.addEventListener('click',(e)=>{ const btn=e.target.closest('button[data-action]'); if(!btn) return; if(btn.getAttribute('data-action')==='delete-entry') deleteEntry(btn.getAttribute('data-id')); });
    const publicSearch=$('publicSearch'); if(publicSearch) publicSearch.addEventListener('input', renderPublic);
    const adminClassSearch=$('adminClassSearch'); if(adminClassSearch) adminClassSearch.addEventListener('input', renderAdminTable);
    const tabSched=$('adminTabSchedules'); if(tabSched) tabSched.addEventListener('click', ()=>showAdminPanel('schedules'));
    const tabStud=$('adminTabStudents'); if(tabStud) tabStud.addEventListener('click', ()=>showAdminPanel('students'));
    const refreshStudents=$('refreshStudentsBtn'); if(refreshStudents) refreshStudents.addEventListener('click', renderAdminStudents);
    const studentSearch=$('adminStudentSearch'); if(studentSearch) studentSearch.addEventListener('input', renderAdminStudents);
    const studentsBody=$('adminStudentsPresenceBody'); if(studentsBody) studentsBody.addEventListener('click', (e)=>{ const btn=e.target.closest('button[data-action]'); if(!btn) return; const action=btn.getAttribute('data-action'); const username=btn.getAttribute('data-username')||''; if(action==='delete-student') deleteStudentAccount(username); if(action==='reset-student-pw') resetStudentPassword(username); });
    const exportBtn=$('exportDataBtn'); if(exportBtn) exportBtn.addEventListener('click', exportData);
    const importBtn=$('importDataBtn'); const importFile=$('importDataFile');
    if(importBtn && importFile){ importBtn.addEventListener('click', ()=>importFile.click()); importFile.addEventListener('change', ()=>{ if(importFile.files&&importFile.files[0]){ importDataFile(importFile.files[0]); importFile.value=''; } }); }
    const apiBaseInput=$('apiBaseInput'); const apiAdminKeyInput=$('apiAdminKeyInput'); const saveApiBtn=$('saveApiSettingsBtn'); const syncBtn=$('syncSharedDbBtn'); const apiStatus=$('apiSettingsStatus');
    if(apiBaseInput) apiBaseInput.value=getApiBase();
    if(apiAdminKeyInput) apiAdminKeyInput.value=getAdminKey();
    if(saveApiBtn) saveApiBtn.addEventListener('click', ()=>{ if(apiBaseInput) localStorage.setItem('darsly_api_base', apiBaseInput.value.trim().replace(/\/$/,'')); if(apiAdminKeyInput) localStorage.setItem('darsly_admin_key', apiAdminKeyInput.value.trim()); if(apiStatus) apiStatus.textContent='Saved.'; showMessage('API settings saved on this device.','success'); });
    if(syncBtn) syncBtn.addEventListener('click', async ()=>{ try{ if(apiStatus) apiStatus.textContent='Syncing...'; await hydrateFromSharedDb(); if(apiStatus) apiStatus.textContent='Synced.'; showMessage('Shared DB synced.','success'); }catch(e){ if(apiStatus) apiStatus.textContent='Failed.'; showMessage(e.message||'Sync failed','error'); } });
  }

  async function loadSharedData(){
    // If no local data, seed from repo data.json (shared on GitHub)
    try {
      const hasLocal = !!localStorage.getItem(SCHEDULE_KEY) || !!localStorage.getItem(CLASS_CATALOG_KEY);
      if (hasLocal) return;
      const res = await fetch('./data.json', {cache:'no-store'});
      if(!res.ok) return;
      const data = await res.json();
      if(data && Array.isArray(data.classCatalog)) saveClassCatalog(data.classCatalog.map(c=>({id:String(c.id||uid('cls_')),name:String(c.name||'').trim()})).filter(c=>c.name));
      if(data && Array.isArray(data.schedule)) saveSchedule(data.schedule.map(e=>normalizeEntry(e)).filter(Boolean));
    } catch(e) { /* ignore */ }
  }

  function exportData(){
    refresh();
    const data = { version:1, exportedAt:new Date().toISOString(), classCatalog: classCatalog, schedule: schedule.filter(e=>e && (e.startTime||e.off)) };
    const blob = new Blob([JSON.stringify(data,null,2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'darsly-data.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
    showMessage('Data exported. Commit frontend/data.json to GitHub to share it.', 'success');
  }

  function importDataFile(file){
    if(!file) return;
    const reader = new FileReader();
    reader.onload = function(){
      try {
        const data = JSON.parse(String(reader.result||''));
        const cat = Array.isArray(data.classCatalog) ? data.classCatalog : (Array.isArray(data.classes) ? [] : []);
        const sched = Array.isArray(data.schedule) ? data.schedule : (Array.isArray(data.classes) ? data.classes : []);
        if(Array.isArray(cat) && cat.length) saveClassCatalog(cat.map(c=>({id:String(c.id||uid('cls_')),name:String(c.name||c.className||'').trim()})).filter(c=>c.name));
        if(Array.isArray(sched)) saveSchedule(sched.map(e=>normalizeEntry(e)).filter(Boolean));
        // also merge catalog names from schedule
        const merged = loadClassCatalog(); const names=new Map(merged.map(c=>[c.name.toLowerCase(),c]));
        loadSchedule().forEach(e=>{ if(e.className && !names.has(e.className.toLowerCase())){ merged.push({id:uid('cls_'),name:e.className}); names.set(e.className.toLowerCase(),true);} });
        saveClassCatalog(merged);
        renderAdmin(); renderPublic();
        showMessage('Data imported.', 'success');
      } catch(err) { showMessage('Invalid JSON file.', 'error'); }
    };
    reader.readAsText(file);
  }

  function init(){
    bind();
    loadSharedData().then(function(data){
      if(!hasLocalSharedData() && data) applySharedData(data);
      refresh(); renderPublic(); if(isAdmin()) renderAdmin();
    }).catch(function(){ refresh(); renderPublic(); if(isAdmin()) renderAdmin(); });
    window.DARSLY_APP = { getClasses: function(){ refresh(); return sortEntries(schedule).filter(e=>!e.off).map(e=>({id:e.id, classId:e.classId, className:e.className, teacherId:e.teacherId, teacherName:e.teacherName, day:e.day, startTime:e.startTime, endTime:e.endTime, off:e.off, note:e.note})); }, getClassCatalog: function(){ refresh(); return classCatalog.slice(); }, getTeachers: function(){ refresh(); const map={}; schedule.forEach(e=>{ const k=(e.teacherName||'').toLowerCase(); if(!map[k]) map[k]={id:e.teacherId||k,name:e.teacherName,notes:e.note||''}; }); return Object.values(map); }, refresh: function(){ refresh(); renderPublic(); renderAdmin(); }, exportSharedData: exportSharedData, importSharedDataFromFile: importSharedDataFromFile, days:DAYS.slice(), dayLabels:DAY_LABELS };
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

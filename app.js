/**
 * DARSLY static app (GitHub Pages compatible)
 * Classes system: teachers + classes (multiple per day). No backend.
 */
(function () {
  'use strict';

  const CFG = window.DARSLY_CONFIG || {};
  const TEACHERS_KEY = CFG.storageKey || 'darsly_teachers_v2';
  const CLASSES_KEY = 'darsly_classes_v1';
  const ADMIN_PASSWORD = String(CFG.adminPassword || 'admin123');
  const ADMIN_SESSION_KEY = 'darsly_admin_session_v1';
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const DAY_LABELS = {Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday'};

  const $ = (id) => document.getElementById(id);
  function uid(p) { return (p||'id_') + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8); }
  function escapeHtml(str) { return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function loadJson(key, fallback) { try { const raw = localStorage.getItem(key); if (!raw) return fallback; const v = JSON.parse(raw); return v ?? fallback; } catch { return fallback; } }
  function saveJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { console.warn('save failed', key, e); } }

  function normalizeTeacher(t) {
    if (!t || typeof t !== 'object') return null;
    const name = String(t.name || '').trim();
    if (!name) return null;
    return { id: String(t.id || uid('t_')), name, notes: String(t.notes || t.note || '').trim() };
  }
  function loadTeachers() {
    const raw = loadJson(TEACHERS_KEY, []);
    return Array.isArray(raw) ? raw.map(normalizeTeacher).filter(Boolean) : [];
  }
  function saveTeachers(list) { saveJson(TEACHERS_KEY, list.map(t => ({ id: t.id, name: t.name, notes: t.notes || '' }))); }

  function normalizeDay(d) { const s = String(d || '').trim(); const hit = DAYS.find(x => x.toLowerCase() === s.slice(0,3).toLowerCase()); return hit || 'Sun'; }
  function normalizeTime(v) { const s = String(v || '').trim(); const m = s.match(/^(\d{1,2}):(\d{2})$/); if (!m) return ''; const hh = String(Math.min(23, parseInt(m[1],10))).padStart(2,'0'); const mm = String(Math.min(59, parseInt(m[2],10))).padStart(2,'0'); return hh+':'+mm; }
  function dayIndex(day) { const i = DAYS.indexOf(day); return i === -1 ? 99 : i; }
  function timeToMin(t) { const m = String(t||'').match(/^(\d{1,2}):(\d{2})$/); return m ? (parseInt(m[1],10)*60+parseInt(m[2],10)) : 9999; }
  function fmtTime(c) { return c.endTime ? `${c.startTime} - ${c.endTime}` : c.startTime; }

  function normalizeClass(c) {
    if (!c || typeof c !== 'object') return null;
    const className = String(c.className || c.name || c.title || '').trim();
    const teacherId = String(c.teacherId || c.teacher_id || '').trim();
    const startTime = normalizeTime(c.startTime || c.start_time || c.time || '');
    if (!className || !teacherId || !startTime) return null;
    return { id: String(c.id || uid('c_')), teacherId, teacherName: String(c.teacherName || c.teacher_name || '').trim(), className, day: normalizeDay(c.day || c.day_of_week), startTime, endTime: normalizeTime(c.endTime || c.end_time || ''), createdAt: c.createdAt || c.created_at || new Date().toISOString() };
  }
  function migrateLegacyClasses(teachers) {
    const migrated = [];
    const rawTeachers = loadJson(TEACHERS_KEY, []);
    (Array.isArray(rawTeachers)?rawTeachers:[]).forEach(src => {
      const t = normalizeTeacher(src); if (!t) return;
      const sched = src && src.schedule && typeof src.schedule === 'object' ? src.schedule : null;
      if (!sched) return;
      DAYS.forEach(day => {
        const v = sched[day]; if (!v || v.off) return;
        const st = normalizeTime(v.start || v.start_time); const en = normalizeTime(v.end || v.end_time);
        if (st) migrated.push({ id: uid('c_'), teacherId: t.id, teacherName: t.name, className: t.notes || 'Class', day, startTime: st, endTime: en, createdAt: new Date().toISOString() });
      });
    });
    return migrated;
  }
  function loadClasses() {
    const raw = loadJson(CLASSES_KEY, null);
    let classes = Array.isArray(raw) ? raw.map(normalizeClass).filter(Boolean) : [];
    const teachers = loadTeachers();
    const tmap = new Map(teachers.map(t => [String(t.id), t]));
    if (!Array.isArray(raw)) {
      classes = migrateLegacyClasses(teachers);
      if (classes.length) saveClasses(classes);
    }
    classes = classes.map(c => { const t = tmap.get(String(c.teacherId)); return { ...c, teacherName: t ? t.name : (c.teacherName || 'Unknown teacher') }; }).filter(c => c.className && c.teacherId && c.startTime);
    return classes;
  }
  function saveClasses(list) { saveJson(CLASSES_KEY, list.map(c => ({ id:c.id, teacherId:c.teacherId, teacherName:c.teacherName||'', className:c.className, day:c.day, startTime:c.startTime, endTime:c.endTime||'', createdAt:c.createdAt||new Date().toISOString() }))); }
  function sortClasses(list) { return list.slice().sort((a,b) => dayIndex(a.day)-dayIndex(b.day) || timeToMin(a.startTime)-timeToMin(b.startTime) || a.className.localeCompare(b.className) || a.teacherName.localeCompare(b.teacherName)); }

  let teachers = loadTeachers();
  let classes = loadClasses();
  let editingTeacherId = null;
  let editingClassId = null;
  function refreshState(){ teachers = loadTeachers(); classes = loadClasses(); }
  function teacherById(id){ return teachers.find(t => String(t.id) === String(id)) || null; }

  function isAdmin() { try { return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1'; } catch { return window.__darsly_admin === true; } }
  function setAdmin(v) { window.__darsly_admin = !!v; try { if (v) sessionStorage.setItem(ADMIN_SESSION_KEY,'1'); else sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch {} }

  function showMessage(text, type) { const el=$('globalMessage'); if(!el) return; el.textContent=text; el.className='global-message '+(type==='error'?'global-message-error':'global-message-success'); el.classList.remove('hidden'); clearTimeout(showMessage._t); showMessage._t=setTimeout(()=>el.classList.add('hidden'),3200); }
  function clearMessage(){ const el=$('globalMessage'); if(!el) return; el.textContent=''; el.className='global-message hidden'; }

  function showView(name) {
    const map = { schedule:'scheduleView', login:'adminLoginView', admin:'adminView', student:'studentLoginView', studentLogin:'studentLoginView', studentRegister:'studentRegisterView', studentApp:'studentAppView' };
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const target = $(map[name] || name);
    if (target && target.classList.contains('view')) target.classList.add('active'); else { const fb=$('scheduleView'); if (fb) fb.classList.add('active'); }
    const logoutBtn = $('logoutAdminBtn'); if (logoutBtn) logoutBtn.classList.toggle('hidden', !isAdmin());
    const navAdminBtn = $('navAdminBtn'); if (navAdminBtn) navAdminBtn.textContent = isAdmin() ? 'Admin panel' : 'Admin';
    clearMessage();
  }
  function goAdmin(){ if (isAdmin()) { renderAdmin(); showView('admin'); showAdminPanel('schedules'); } else showView('login'); }

  function renderPublic() {
    refreshState();
    const body = $('publicClassesBody'); if (!body) return;
    const q = String(($('publicSearch') && $('publicSearch').value) || '').trim().toLowerCase();
    let list = sortClasses(classes);
    if (q) list = list.filter(c => (`${c.className} ${c.teacherName} ${c.day} ${DAY_LABELS[c.day]||''} ${c.startTime} ${c.endTime||''}`).toLowerCase().includes(q));
    const count = $('publicCount'); if (count) count.textContent = list.length + (list.length === 1 ? ' class' : ' classes');
    if (!list.length) { body.innerHTML = '<tr><td colspan="4" class="empty-cell">No classes added yet.</td></tr>'; return; }
    body.innerHTML = list.map(c => `<tr>
      <td data-label="Class">${escapeHtml(c.className)}</td>
      <td data-label="Teacher">${escapeHtml(c.teacherName || (teacherById(c.teacherId)||{}).name || 'Unknown')}</td>
      <td data-label="Day">${escapeHtml(DAY_LABELS[c.day] || c.day)}</td>
      <td data-label="Time">${escapeHtml(fmtTime(c))}</td>
    </tr>`).join('');
  }

  function renderTeacherSelect() {
    const sel = $('classTeacherSelect'); if (!sel) return;
    const val = sel.value;
    sel.innerHTML = '<option value="">Select teacher...</option>' + teachers.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');
    if (val && teachers.some(t => String(t.id) === String(val))) sel.value = val;
  }
  function renderAdminTeachers() {
    const body = $('adminTeachersBody'); if (!body) return;
    const count = $('adminTeacherCount'); if (count) count.textContent = teachers.length + (teachers.length === 1 ? ' teacher' : ' teachers');
    if (!teachers.length) { body.innerHTML = '<tr><td colspan="3" class="empty-cell">No teachers added yet.</td></tr>'; return; }
    body.innerHTML = teachers.map(t => `<tr>
      <td data-label="Teacher">${escapeHtml(t.name)}</td>
      <td data-label="Notes">${escapeHtml(t.notes || '')}</td>
      <td data-label="Actions" class="actions-cell">
        <button class="btn btn-secondary btn-sm" data-action="edit-teacher" data-id="${escapeHtml(t.id)}">Edit</button>
        <button class="btn btn-danger btn-sm" data-action="delete-teacher" data-id="${escapeHtml(t.id)}">Delete</button>
      </td>
    </tr>`).join('');
  }
  function resetTeacherForm() { const form=$('teacherForm'); if(form) form.reset(); editingTeacherId=null; const title=$('teacherFormTitle'); if(title) title.textContent='Add teacher'; const cancel=$('teacherCancelBtn'); if(cancel) cancel.classList.add('hidden'); const err=$('teacherFormError'); if(err) err.textContent=''; }
  function startEditTeacher(id) { const t=teacherById(id); if(!t) return; editingTeacherId=t.id; const form=$('teacherForm'); if(!form) return; form.name.value=t.name; form.notes.value=t.notes||''; const title=$('teacherFormTitle'); if(title) title.textContent='Edit teacher'; const cancel=$('teacherCancelBtn'); if(cancel) cancel.classList.remove('hidden'); form.scrollIntoView({behavior:'smooth',block:'nearest'}); }
  function deleteTeacher(id) {
    const t=teacherById(id); if(!t) return; if(!confirm(`Delete teacher "${t.name}" and all their classes?`)) return;
    teachers = teachers.filter(x => String(x.id)!==String(id));
    classes = classes.filter(c => String(c.teacherId)!==String(id));
    saveTeachers(teachers); saveClasses(classes); cleanupStudentSelections();
    if (editingTeacherId === id) resetTeacherForm(); renderAdmin(); renderPublic(); showMessage('Teacher deleted.','success');
  }
  function handleTeacherSubmit(e) {
    e.preventDefault(); const form=e.target; const err=$('teacherFormError'); if(err) err.textContent='';
    const name=String(form.name.value||'').trim(); const notes=String(form.notes.value||'').trim();
    if(!name){ if(err) err.textContent='Teacher name is required.'; return; }
    refreshState();
    if (editingTeacherId) {
      const idx=teachers.findIndex(t=>String(t.id)===String(editingTeacherId)); if(idx===-1){ if(err) err.textContent='Teacher not found.'; return; }
      teachers[idx] = { ...teachers[idx], name, notes };
      classes = classes.map(c => String(c.teacherId)===String(editingTeacherId) ? { ...c, teacherName:name } : c);
      saveTeachers(teachers); saveClasses(classes); showMessage('Teacher updated.','success');
    } else {
      teachers.push({ id: uid('t_'), name, notes }); saveTeachers(teachers); showMessage('Teacher added.','success');
    }
    resetTeacherForm(); renderAdmin(); renderPublic();
  }

  function cleanupStudentSelections() {
    try {
      const key = CFG.studentsKey || 'darsly_students_v1';
      const map = loadJson(key, {}); if (!map || typeof map !== 'object' || Array.isArray(map)) return;
      const valid = new Set(classes.map(c => String(c.id))); let changed=false;
      Object.keys(map).forEach(k => { const s=map[k]; if(!s||typeof s!=='object') return; if(Array.isArray(s.selectedClassIds)){ const next=s.selectedClassIds.map(String).filter(id=>valid.has(id)); if(next.length!==s.selectedClassIds.length){ s.selectedClassIds=next; changed=true; } } });
      if (changed) saveJson(key, map);
    } catch {}
  }

  function renderAdminClasses() {
    const body=$('adminClassesBody'); if(!body) return;
    const q = String(($('adminClassSearch') && $('adminClassSearch').value) || '').trim().toLowerCase();
    let list = sortClasses(classes);
    if (q) list = list.filter(c => (`${c.className} ${c.teacherName} ${DAY_LABELS[c.day]||c.day} ${c.startTime} ${c.endTime||''}`).toLowerCase().includes(q));
    const count=$('adminClassCount'); if(count) count.textContent = classes.length + (classes.length===1?' class':' classes');
    if (!list.length) { body.innerHTML = '<tr><td colspan="5" class="empty-cell">No classes added yet.</td></tr>'; return; }
    body.innerHTML = list.map(c => `<tr>
      <td data-label="Class">${escapeHtml(c.className)}</td>
      <td data-label="Teacher">${escapeHtml(c.teacherName || (teacherById(c.teacherId)||{}).name || 'Unknown')}</td>
      <td data-label="Day">${escapeHtml(DAY_LABELS[c.day] || c.day)}</td>
      <td data-label="Time">${escapeHtml(fmtTime(c))}</td>
      <td data-label="Actions" class="actions-cell">
        <button class="btn btn-secondary btn-sm" data-action="edit-class" data-id="${escapeHtml(c.id)}">Edit</button>
        <button class="btn btn-danger btn-sm" data-action="delete-class" data-id="${escapeHtml(c.id)}">Delete</button>
      </td>
    </tr>`).join('');
  }
  function resetClassForm(){ const form=$('classForm'); if(form) form.reset(); editingClassId=null; const title=$('classFormTitle'); if(title) title.textContent='Add class'; const cancel=$('classCancelBtn'); if(cancel) cancel.classList.add('hidden'); const err=$('classFormError'); if(err) err.textContent=''; }
  function startEditClass(id){ const c=classes.find(x=>String(x.id)===String(id)); if(!c) return; editingClassId=c.id; const form=$('classForm'); if(!form) return; form.className.value=c.className; form.teacherId.value=c.teacherId; form.day.value=c.day; form.startTime.value=c.startTime; form.endTime.value=c.endTime||''; const title=$('classFormTitle'); if(title) title.textContent='Edit class'; const cancel=$('classCancelBtn'); if(cancel) cancel.classList.remove('hidden'); form.scrollIntoView({behavior:'smooth',block:'nearest'}); }
  function deleteClass(id){ const c=classes.find(x=>String(x.id)===String(id)); if(!c) return; if(!confirm(`Delete class "${c.className}" (${c.teacherName}, ${DAY_LABELS[c.day]||c.day} ${fmtTime(c)})?`)) return; classes = classes.filter(x=>String(x.id)!==String(id)); saveClasses(classes); cleanupStudentSelections(); if(editingClassId===id) resetClassForm(); renderAdmin(); renderPublic(); showMessage('Class deleted.','success'); }
  function handleClassSubmit(e){
    e.preventDefault(); const form=e.target; const err=$('classFormError'); if(err) err.textContent='';
    const className=String(form.className.value||'').trim(); const teacherId=String(form.teacherId.value||'').trim(); const day=normalizeDay(form.day.value); const startTime=normalizeTime(form.startTime.value); const endTime=normalizeTime(form.endTime.value);
    if(!className){ if(err) err.textContent='Class name is required (e.g. Math).'; return; }
    if(!teacherId){ if(err) err.textContent='Please select a teacher.'; return; }
    if(!startTime){ if(err) err.textContent='Start time is required.'; return; }
    if(endTime && timeToMin(endTime) <= timeToMin(startTime)){ if(err) err.textContent='End time must be after start time.'; return; }
    refreshState(); const teacher=teacherById(teacherId); if(!teacher){ if(err) err.textContent='Selected teacher not found.'; return; }
    if(editingClassId){ const idx=classes.findIndex(c=>String(c.id)===String(editingClassId)); if(idx===-1){ if(err) err.textContent='Class not found.'; return; } classes[idx]={...classes[idx], className, teacherId, teacherName:teacher.name, day, startTime, endTime}; saveClasses(classes); showMessage('Class updated.','success'); }
    else { classes.push({id:uid('c_'), teacherId, teacherName:teacher.name, className, day, startTime, endTime, createdAt:new Date().toISOString()}); saveClasses(classes); showMessage('Class added.','success'); }
    cleanupStudentSelections(); resetClassForm(); renderAdmin(); renderPublic();
  }

  function loadStudentAccounts() { const key=CFG.studentsKey||'darsly_students_v1'; const raw=loadJson(key,{}); if(Array.isArray(raw)) return raw; if(raw&&typeof raw==='object') return Object.values(raw); return []; }
  function loadPresenceLogs() { const raw=loadJson('darsly_presence_logs_v1',[]); return Array.isArray(raw)?raw:[]; }
  function renderAdminStudents() {
    const body=$('adminStudentsPresenceBody'); if(!body) return;
    const status=$('adminStudentsStatus'); const q=String(($('adminStudentSearch')&&$('adminStudentSearch').value)||'').trim().toLowerCase();
    const students=loadStudentAccounts().filter(s=>s&&typeof s==='object');
    const logs=loadPresenceLogs(); const lastByQr={};
    logs.forEach(l=>{ const qr=String(l.qr_number||l.qrNumber||'').trim(); if(!qr) return; const ts=l.created_at||l.createdAt||''; if(!lastByQr[qr]||String(ts)>String(lastByQr[qr])) lastByQr[qr]=ts; });
    let list=students.map(s=>({ name:s.name||s.username||'Student', username:s.username||'', bio:s.bio||'', qr:s.qr_number||s.qrNumber||'', qrImage:s.qr_image_data||s.qrImageData||s.qr_image||'', last:lastByQr[String(s.qr_number||s.qrNumber||'').trim()]||'' }));
    if(q) list=list.filter(s=>(`${s.name} ${s.username} ${s.bio} ${s.qr}`).toLowerCase().includes(q));
    const count=$('adminStudentsCount'); if(count) count.textContent=list.length+(list.length===1?' student':' students');
    if(status) status.textContent = list.length ? 'Loaded from localStorage (static mode).' : 'No student accounts found on this device yet.';
    if(!list.length){ body.innerHTML='<tr><td colspan="6" class="empty-cell">No student data found.</td></tr>'; return; }
    body.innerHTML=list.map(s=>{ const qrImg=s.qrImage?`<a href="${s.qrImage}" target="_blank" rel="noopener"><img src="${s.qrImage}" alt="QR" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid #ddd;"></a>`:'<span class="muted">—</span>'; const last=s.last?escapeHtml(String(s.last).replace('T',' ').slice(0,19)):'<span class="muted">—</span>'; const presence=s.last?'<span class="badge badge-ok">Registered</span>':'<span class="badge">No record</span>'; return `<tr>
      <td data-label="Student"><div style="font-weight:600;">${escapeHtml(s.name)}</div><div class="muted small">@${escapeHtml(s.username)}</div></td>
      <td data-label="Bio">${escapeHtml(s.bio||'')||'<span class="muted">—</span>'}</td>
      <td data-label="QR number">${escapeHtml(s.qr||'')||'<span class="muted">—</span>'}</td>
      <td data-label="QR image">${qrImg}</td>
      <td data-label="Presence">${presence}</td>
      <td data-label="Last registered">${last}</td>
    </tr>`; }).join('');
  }
  function showAdminPanel(which){ const sched=$('adminSchedulesPanel'); const studs=$('adminStudentsPanel'); const tabSched=$('adminTabSchedules'); const tabStud=$('adminTabStudents'); const showSched=which!=='students'; if(sched) sched.classList.toggle('hidden', !showSched); if(studs) studs.classList.toggle('hidden', showSched); if(tabSched){ tabSched.classList.toggle('active', showSched); tabSched.setAttribute('aria-selected', showSched?'true':'false'); } if(tabStud){ tabStud.classList.toggle('active', !showSched); tabStud.setAttribute('aria-selected', !showSched?'true':'false'); } if(!showSched) renderAdminStudents(); }
  function renderAdmin(){ refreshState(); renderTeacherSelect(); renderAdminTeachers(); renderAdminClasses(); }

  function bindEvents() {
    const navScheduleBtn=$('navScheduleBtn'); if(navScheduleBtn) navScheduleBtn.addEventListener('click', ()=>{ renderPublic(); showView('schedule'); });
    const navAdminBtn=$('navAdminBtn'); if(navAdminBtn) navAdminBtn.addEventListener('click', goAdmin);
    const logoutAdminBtn=$('logoutAdminBtn'); if(logoutAdminBtn) logoutAdminBtn.addEventListener('click', ()=>{ setAdmin(false); showView('schedule'); showMessage('Logged out.','success'); });
    const adminLoginForm=$('adminLoginForm'); if(adminLoginForm) adminLoginForm.addEventListener('submit', (e)=>{ e.preventDefault(); const err=$('adminLoginError'); if(err) err.textContent=''; const pw=String((adminLoginForm.password&&adminLoginForm.password.value)||''); if(pw!==ADMIN_PASSWORD){ if(err) err.textContent='Wrong password.'; return; } setAdmin(true); adminLoginForm.reset(); showMessage('Admin signed in.','success'); goAdmin(); });

    const teacherForm=$('teacherForm'); if(teacherForm) teacherForm.addEventListener('submit', handleTeacherSubmit);
    const teacherCancel=$('teacherCancelBtn'); if(teacherCancel) teacherCancel.addEventListener('click', resetTeacherForm);
    const classForm=$('classForm'); if(classForm) classForm.addEventListener('submit', handleClassSubmit);
    const classCancel=$('classCancelBtn'); if(classCancel) classCancel.addEventListener('click', resetClassForm);

    const teachersBody=$('adminTeachersBody'); if(teachersBody) teachersBody.addEventListener('click', (e)=>{ const btn=e.target.closest('button[data-action]'); if(!btn) return; const id=btn.getAttribute('data-id'); const action=btn.getAttribute('data-action'); if(action==='edit-teacher') startEditTeacher(id); if(action==='delete-teacher') deleteTeacher(id); });
    const classesBody=$('adminClassesBody'); if(classesBody) classesBody.addEventListener('click', (e)=>{ const btn=e.target.closest('button[data-action]'); if(!btn) return; const id=btn.getAttribute('data-id'); const action=btn.getAttribute('data-action'); if(action==='edit-class') startEditClass(id); if(action==='delete-class') deleteClass(id); });

    const publicSearch=$('publicSearch'); if(publicSearch) publicSearch.addEventListener('input', renderPublic);
    const adminClassSearch=$('adminClassSearch'); if(adminClassSearch) adminClassSearch.addEventListener('input', renderAdminClasses);
    const tabSched=$('adminTabSchedules'); if(tabSched) tabSched.addEventListener('click', ()=>showAdminPanel('schedules'));
    const tabStud=$('adminTabStudents'); if(tabStud) tabStud.addEventListener('click', ()=>showAdminPanel('students'));
    const refreshStudents=$('refreshStudentsBtn'); if(refreshStudents) refreshStudents.addEventListener('click', renderAdminStudents);
    const studentSearch=$('adminStudentSearch'); if(studentSearch) studentSearch.addEventListener('input', renderAdminStudents);
  }

  function init(){
    bindEvents(); renderPublic();
    if (isAdmin()) showAdminPanel('schedules');
    window.DARSLY_APP = { getTeachers: function(){ refreshState(); return teachers.slice(); }, getClasses: function(){ refreshState(); return sortClasses(classes); }, refresh: function(){ renderPublic(); }, dayLabels: DAY_LABELS, days: DAYS.slice() };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

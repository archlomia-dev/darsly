/**
 * DARSLY Student UI (STATIC / GitHub Pages)
 */
(function () {
  'use strict';
  var CFG = window.DARSLY_CONFIG || {};
  var STUDENTS_KEY = 'darsly_students_v1';
  var ACCOUNTS_KEY = (CFG.accountsKey || 'darsly_accounts_v1');
  var SESSION_KEY = CFG.sessionKey || 'darsly_student_session_v1';
  var SCHEDULE_KEY = 'darsly_schedule_v1';
  var LEGACY_CLASSES_KEY = 'darsly_classes_v1';
  var CLASS_CATALOG_KEY = 'darsly_class_catalog_v1';
  var TEACHERS_KEY = CFG.storageKey || 'darsly_teachers_v2';
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var DAY_LABELS = {Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday'};

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function uid(){ return 's_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8); }
  function normUser(u){ return String(u||'').trim().toLowerCase(); }
  function loadJson(key,fallback){
    try{
      var raw = localStorage.getItem(key);
      if(raw==null){ try{ raw = sessionStorage.getItem(key); }catch(e2){} }
      var v = JSON.parse(raw||'null');
      return v==null?fallback:v;
    }catch(e){
      try{ var v2=JSON.parse(sessionStorage.getItem(key)||'null'); return v2==null?fallback:v2; }catch(e3){ return fallback; }
    }
  }
  function saveJson(key,val){
    var raw = JSON.stringify(val);
    try { localStorage.setItem(key, raw); return true; }
    catch(e){
      // Fallback: try sessionStorage so login still works in restricted contexts
      try { sessionStorage.setItem(key, raw); return true; } catch(e2) {}
      return false;
    }
  }
  function storageAvailable(){
    try{ var k='__darsly_test__'; localStorage.setItem(k,'1'); localStorage.removeItem(k); return true; }catch(e){ return false; }
  }
  function normDay(d){ var s=String(d||'').trim(); var hit=DAYS.find(function(x){ return x.toLowerCase()===s.slice(0,3).toLowerCase(); }); return hit||'Sun'; }
  function normTime(v){ var s=String(v||'').trim(); var m=s.match(/^(\d{1,2}):(\d{2})$/); if(!m) return ''; var hh=('0'+Math.min(23,parseInt(m[1],10))).slice(-2); var mm=('0'+Math.min(59,parseInt(m[2],10))).slice(-2); return hh+':'+mm; }
  function dayIndex(d){ var i=DAYS.indexOf(d); return i===-1?99:i; }
  function timeToMin(t){ var m=String(t||'').match(/^(\d{1,2}):(\d{2})$/); return m?(parseInt(m[1],10)*60+parseInt(m[2],10)):9999; }
  function fmtTime(e){ if(e.off) return 'Day off'; if(e.startTime&&e.endTime) return e.startTime+' - '+e.endTime; if(e.startTime) return e.startTime; return '—'; }

  function normalizeAccountRecord(a){
    if(!a || typeof a!=='object') return null;
    var username = normUser(a.username || a.email || a.name || '');
    if(!username) return null;
    return {
      id: a.id || uid(),
      username: username,
      name: String(a.name || a.full_name || a.username || username),
      password: String(a.password || ''),
      bio: String(a.bio || ''),
      qr_number: String(a.qr_number || a.qrNumber || ''),
      profile_picture_data: a.profile_picture_data || a.profile_picture || a.profilePicture || '',
      qr_image_data: a.qr_image_data || a.qr_image || a.qrImage || '',
      selectedClassName: String(a.selectedClassName || ''),
      selectedTeacherName: String(a.selectedTeacherName || ''),
      selectedClassIds: Array.isArray(a.selectedClassIds) ? a.selectedClassIds : [],
      selectedTeacherIds: Array.isArray(a.selectedTeacherIds) ? a.selectedTeacherIds : [],
      created_at: a.created_at || new Date().toISOString()
    };
  }
  function loadStudentsMap(){
    var out = {};
    function addRecord(rec){
      var n = normalizeAccountRecord(rec); if(!n) return;
      var k = normUser(n.username); if(!k) return;
      out[k] = Object.assign({}, out[k] || {}, n);
    }
    var map = loadJson(STUDENTS_KEY,{});
    if(map && typeof map==='object' && !Array.isArray(map)){
      Object.keys(map).forEach(function(k){ addRecord(Object.assign({username:k}, map[k]||{})); });
    } else if(Array.isArray(map)) { map.forEach(addRecord); }
    var acc = loadJson(ACCOUNTS_KEY,null);
    if(Array.isArray(acc)) acc.forEach(addRecord);
    else if(acc && typeof acc==='object') Object.values(acc).forEach(addRecord);
    return out;
  }
  function saveStudentsMap(map){
    var ok = saveJson(STUDENTS_KEY, map||{});
    try {
      var arr = Object.keys(map||{}).map(function(k){ return map[k]; }).filter(Boolean);
      saveJson(ACCOUNTS_KEY, arr);
    } catch(e){}
    return ok;
  }
  function getSession(){
    var s=loadJson(SESSION_KEY,null);
    // Also check sessionStorage fallback
    if(!s){ try{ s=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null'); }catch(e){ s=null; } }
    if(!s) return null;
    if(typeof s==='string') return {usernameLower:normUser(s)};
    if(s.usernameLower) return {usernameLower:normUser(s.usernameLower)};
    if(s.username) return {usernameLower:normUser(s.username)};
    return null;
  }
  function setSession(usernameLower){
    if(!usernameLower){
      try{localStorage.removeItem(SESSION_KEY);}catch(e){} try{sessionStorage.removeItem(SESSION_KEY);}catch(e2){}
      return true;
    }
    return saveJson(SESSION_KEY,{usernameLower:normUser(usernameLower)});
  }
  function clearSession(){ try{localStorage.removeItem(SESSION_KEY);}catch(e){} try{sessionStorage.removeItem(SESSION_KEY);}catch(e2){} }
  function getCurrentStudent(){ var sess=getSession(); if(!sess||!sess.usernameLower) return null; return loadStudentsMap()[sess.usernameLower]||null; }
  function isLoggedIn(){ return !!getCurrentStudent(); }
  function saveCurrentStudent(patch){ var sess=getSession(); if(!sess||!sess.usernameLower) return null; var map=loadStudentsMap(); if(!map[sess.usernameLower]) return null; map[sess.usernameLower]=Object.assign({},map[sess.usernameLower],patch||{}); saveStudentsMap(map); return map[sess.usernameLower]; }

  function loadEntries(){
    var raw = loadJson(SCHEDULE_KEY, null);
    var list = [];
    if(Array.isArray(raw)){
      list = raw.map(function(e){ if(!e||typeof e!=='object') return null; var teacherName=String(e.teacherName||'').trim(); var className=String(e.className||'').trim(); var startTime=normTime(e.startTime||''); var off=!!e.off; if(!teacherName||!className) return null; if(!off && !startTime) return null; return {id:String(e.id||uid()), teacherId:String(e.teacherId||''), teacherName:teacherName, note:String(e.note||'').trim(), classId:String(e.classId||''), className:className, day:normDay(e.day), startTime:startTime, endTime:normTime(e.endTime||''), off:off}; }).filter(Boolean);
    } else {
      var legacy=loadJson(LEGACY_CLASSES_KEY,[]); (Array.isArray(legacy)?legacy:[]).forEach(function(c){ var className=String(c.className||c.name||'').trim(); var teacherName=String(c.teacherName||'').trim(); var startTime=normTime(c.startTime||c.time||''); if(!className||!teacherName||!startTime) return; list.push({id:String(c.id||uid()),teacherId:String(c.teacherId||''),teacherName:teacherName,note:'',classId:String(c.classId||''),className:className,day:normDay(c.day),startTime:startTime,endTime:normTime(c.endTime||''),off:false}); });
    }
    // fill names from catalog/teachers if missing
    var catalog=loadJson(CLASS_CATALOG_KEY,[]); var cmap={}; (Array.isArray(catalog)?catalog:[]).forEach(function(c){ cmap[String(c.id)]=c.name; });
    list=list.map(function(e){ if(!e.className && e.classId && cmap[e.classId]) e.className=cmap[e.classId]; return e; });
    list = list.filter(function(e){ return !e.off; });
    list.sort(function(a,b){ return dayIndex(a.day)-dayIndex(b.day)||timeToMin(a.startTime)-timeToMin(b.startTime)||a.teacherName.localeCompare(b.teacherName)||a.className.localeCompare(b.className); });
    return list;
  }

  function getSelected(){
    var acc=getCurrentStudent();
    return { className: String((acc&&acc.selectedClassName)||''), teacherName: String((acc&&acc.selectedTeacherName)||'') };
  }

  function showView(id){
    // Use .active for views (matches app.js/CSS). Do NOT add .hidden to .view elements because .hidden is !important and breaks .view.active.
    document.querySelectorAll('.view').forEach(function(v){ v.classList.remove('active'); });
    var el=$(id); if(el){ el.classList.add('active'); el.classList.remove('hidden'); }
    var logoutBtn=$('logoutAdminBtn'); if(logoutBtn) logoutBtn.classList.add('hidden');
    clearGlobalMessage();
  }
  function clearGlobalMessage(){ var el=$('globalMessage'); if(!el) return; el.textContent=''; el.className='global-message hidden'; }
  function showGlobalMessage(text,type){ var el=$('globalMessage'); if(!el) return; el.textContent=text; el.className='global-message '+(type==='error'?'global-message-error':'global-message-success'); el.classList.remove('hidden'); clearTimeout(showGlobalMessage._t); showGlobalMessage._t=setTimeout(function(){el.classList.add('hidden');},3200); }
  function setFormError(id,msg){ var el=$(id); if(el) el.textContent=msg||''; }
  function setInlineMsg(id,msg,type){ var el=$(id); if(!el) return; el.textContent=msg||''; el.className=(type==='error'?'form-error':'muted small'); }

  function renderProfile(){
    var acc=getCurrentStudent(); if(!acc) return;
    var name=acc.name||acc.username||'Student'; var initial=(name.trim().charAt(0)||'S').toUpperCase();
    var avatar=$('studentProfileAvatar'); var fallback=$('studentProfileAvatarFallback'); var pic=acc.profile_picture_data||'';
    if(avatar&&fallback){ if(pic){ avatar.src=pic; avatar.style.display='block'; fallback.style.display='none'; } else { if(avatar.removeAttribute) avatar.removeAttribute('src'); else avatar.src=''; avatar.style.display='none'; fallback.style.display='flex'; fallback.textContent=initial; } }
    var n=$('studentProfileName'); if(n) n.textContent=name;
    var u=$('studentProfileUsername'); if(u) u.textContent='@'+(acc.username||'');
    var title=$('studentWelcomeTitle'); if(title) title.textContent='Hello, '+name;
    var form=$('studentProfileForm'); if(form){ if(form.name) form.name.value=acc.name||''; if(form.bio) form.bio.value=acc.bio||''; if(form.qr_number) form.qr_number.value=acc.qr_number||''; }
    var qrNum=$('studentQrNumberDisplay'); if(qrNum) qrNum.textContent=acc.qr_number||'—';
    var qrPrev=$('studentQrPreview'); var qrEmpty=$('studentQrEmpty'); var qrImg=acc.qr_image_data||'';
    if(qrPrev&&qrEmpty){ if(qrImg){ qrPrev.src=qrImg; qrPrev.style.display='block'; qrEmpty.style.display='none'; } else { if(qrPrev.removeAttribute) qrPrev.removeAttribute('src'); else qrPrev.src=''; qrPrev.style.display='none'; qrEmpty.style.display='block'; } }
    var picPrev=$('studentPicturePreview'); var picEmpty=$('studentPictureEmpty');
    if(picPrev&&picEmpty){ if(pic){ picPrev.src=pic; picPrev.style.display='block'; picEmpty.style.display='none'; } else { if(picPrev.removeAttribute) picPrev.removeAttribute('src'); else picPrev.src=''; picPrev.style.display='none'; picEmpty.style.display='block'; } }
  }

  function renderTableBody(bodyId, list, emptyMsg){
    var body=$(bodyId); if(!body) return;
    if(!list.length){ body.innerHTML='<tr><td colspan="4" class="empty-cell">'+esc(emptyMsg)+'</td></tr>'; return; }
    body.innerHTML=list.map(function(e){ return '<tr><td data-label="Day">'+esc(DAY_LABELS[e.day]||e.day)+'</td><td data-label="Time">'+esc(fmtTime(e))+'</td><td data-label="Teacher">'+esc(e.teacherName)+'</td><td data-label="Class">'+esc(e.className)+'</td></tr>'; }).join('');
  }

  function renderMyTimetable(){
    var sel=getSelected();
    var list=loadEntries().filter(function(e){ return !e.off; });
    if(sel.className) list=list.filter(function(e){ return e.className.toLowerCase()===sel.className.toLowerCase(); });
    if(sel.teacherName) list=list.filter(function(e){ return e.teacherName.toLowerCase()===sel.teacherName.toLowerCase(); });
    if(!sel.className && !sel.teacherName) list=[];
    var count=$('studentTimetableCount'); if(count) count.textContent=list.length+(list.length===1?' entry':' entries');
    if(!sel.className || !sel.teacherName) setInlineMsg('studentTimetableMsg','Choose a class and a teacher in "Choose class & teacher" to see your table.','info');
    else if(!list.length) setInlineMsg('studentTimetableMsg','No schedule found for this class/teacher yet.','info');
    else setInlineMsg('studentTimetableMsg','Showing your table for '+sel.className+' / '+sel.teacherName+'.','');
    renderTableBody('studentTimetableBody', list, 'Choose a class and teacher to see your timetable.');
  }

  function renderAllClasses(){
    renderTableBody('studentAllClassesBody', loadEntries(), 'No schedule entries yet.');
  }

  function renderSelection(opts){
    opts = opts || {};
    var entries=loadEntries();
    var sel=getSelected();
    var classSel=$('studentClassSelect'); var teacherSel=$('studentTeacherSelect');
    var currentClass = (classSel && classSel.value) ? String(classSel.value) : '';
    var currentTeacher = (teacherSel && teacherSel.value) ? String(teacherSel.value) : '';
    var chosenClass = currentClass || (sel && sel.className) || '';
    if(classSel){
      var classNames=[]; var seen={};
      entries.forEach(function(e){ var k=String(e.className||'').toLowerCase(); if(!k||seen[k]) return; seen[k]=true; classNames.push(e.className); });
      var catalog=loadJson(CLASS_CATALOG_KEY,[]); (Array.isArray(catalog)?catalog:[]).forEach(function(c){ var n=String(c.name||'').trim(); var k=n.toLowerCase(); if(n&&!seen[k]){ seen[k]=true; classNames.push(n);} });
      classNames.sort(function(a,b){ return a.localeCompare(b); });
      classSel.innerHTML='<option value="">Select class...</option>'+classNames.map(function(n){ return '<option value="'+esc(n)+'"'+(String(n).toLowerCase()===String(chosenClass).toLowerCase()?' selected':'')+'>'+esc(n)+'</option>'; }).join('');
      if(chosenClass && !classNames.some(function(n){ return n.toLowerCase()===chosenClass.toLowerCase(); })){
        var opt=document.createElement('option'); opt.value=chosenClass; opt.textContent=chosenClass; opt.selected=true; classSel.appendChild(opt);
      }
    }
    if(teacherSel){
      var activeClass = classSel ? String(classSel.value||'') : chosenClass;
      var teachers=[]; var seenT={};
      entries.forEach(function(e){ if(activeClass && String(e.className||'').toLowerCase()!==activeClass.toLowerCase()) return; var k=String(e.teacherName||'').toLowerCase(); if(!k||seenT[k]) return; seenT[k]=true; teachers.push(e.teacherName); });
      if(!teachers.length && !activeClass){ entries.forEach(function(e){ var k=String(e.teacherName||'').toLowerCase(); if(!k||seenT[k]) return; seenT[k]=true; teachers.push(e.teacherName); }); }
      teachers.sort(function(a,b){ return a.localeCompare(b); });
      var teacherToSelect = opts.classChanged ? '' : (currentTeacher || (sel&&sel.teacherName) || '');
      teacherSel.innerHTML='<option value="">Select teacher...</option>'+teachers.map(function(n){ return '<option value="'+esc(n)+'"'+(String(n).toLowerCase()===String(teacherToSelect).toLowerCase()?' selected':'')+'>'+esc(n)+'</option>'; }).join('');
      if(teacherToSelect && !teachers.some(function(n){ return n.toLowerCase()===teacherToSelect.toLowerCase(); })){
        var opt2=document.createElement('option'); opt2.value=teacherToSelect; opt2.textContent=teacherToSelect; opt2.selected=true; teacherSel.appendChild(opt2);
      }
      if(opts.classChanged && teachers.length===1){ teacherSel.value = teachers[0]; }
    }
  }

  function saveSelection(){
    var classSel=$('studentClassSelect'); var teacherSel=$('studentTeacherSelect');
    var className=classSel?String(classSel.value||'').trim():'';
    var teacherName=teacherSel?String(teacherSel.value||'').trim():'';
    if(!className){ showGlobalMessage('Choose a class.','error'); return; }
    if(!teacherName){ showGlobalMessage('Choose a teacher.','error'); return; }
    var acc=saveCurrentStudent({selectedClassName:className, selectedTeacherName:teacherName});
    if(!acc){ showGlobalMessage('Please sign in again.','error'); showView('studentLoginView'); return; }
    renderMyTimetable();
    setActiveTab('timetable');
    var status=$('studentTeachersSaveStatus'); if(status){ status.textContent='Saved.'; setTimeout(function(){ status.textContent=''; },2000); }
    showGlobalMessage('Selection saved. Showing your timetable.','success');
  }

  function setActiveTab(tab){
    ['timetable','teachers','all','profile'].forEach(function(name){
      var btn=document.querySelector('.student-tab[data-student-tab="'+name+'"]');
      var panel=$('studentTab'+name.charAt(0).toUpperCase()+name.slice(1));
      var active=name===tab;
      if(btn) { btn.classList.toggle('active',active); btn.setAttribute('aria-selected', active ? 'true' : 'false'); }
      if(panel) { panel.classList.toggle('hidden',!active); panel.classList.toggle('active',active); }
    });
  }
  async function ensureSharedData(){
    try {
      var localScheduleRaw = localStorage.getItem(SCHEDULE_KEY);
      var localCatalogRaw = localStorage.getItem(CLASS_CATALOG_KEY);
      var localSchedule = []; try { localSchedule = localScheduleRaw ? JSON.parse(localScheduleRaw) : []; } catch(e) { localSchedule = []; }
      var localCatalog = []; try { localCatalog = localCatalogRaw ? JSON.parse(localCatalogRaw) : []; } catch(e) { localCatalog = []; }
      var hasLocal = (Array.isArray(localSchedule) && localSchedule.length > 0) || (Array.isArray(localCatalog) && localCatalog.length > 0);
      if (hasLocal) return;
      const res = await fetch('./data.json', {cache:'no-store'});
      if(!res.ok) return;
      const data = await res.json();
      if(data && Array.isArray(data.classCatalog) && data.classCatalog.length) localStorage.setItem(CLASS_CATALOG_KEY, JSON.stringify(data.classCatalog));
      if(data && Array.isArray(data.schedule) && data.schedule.length) localStorage.setItem(SCHEDULE_KEY, JSON.stringify(data.schedule));
      // also accept legacy keys / alternate names
      if(data && Array.isArray(data.teachers) && data.teachers.length && !localStorage.getItem(TEACHERS_KEY)) localStorage.setItem(TEACHERS_KEY, JSON.stringify(data.teachers));
      var legacy = Array.isArray(data && data.classes) ? data.classes : [];
      if(legacy.length && !localStorage.getItem(LEGACY_CLASSES_KEY) && !(Array.isArray(data.schedule) && data.schedule.length)) localStorage.setItem(LEGACY_CLASSES_KEY, JSON.stringify(legacy));
    } catch(e) { /* ignore */ }
  }

  async function loadStudentDashboard(){
    if(!isLoggedIn()){ showView('studentLoginView'); return; }
    showView('studentAppView');
    await ensureSharedData();
    try { renderProfile(); } catch(e) { console.warn('profile render error', e); }
    try { renderSelection(); } catch(e) { console.warn('selection render error', e); }
    try { renderMyTimetable(); } catch(e) { console.warn('timetable render error', e); }
    try { renderAllClasses(); } catch(e) { console.warn('all classes render error', e); }
    var sel = (typeof getSelected==='function') ? getSelected() : {className:'',teacherName:''};
    try { setActiveTab((sel && sel.className && sel.teacherName) ? 'timetable' : 'teachers'); } catch(e) { try{ setActiveTab('timetable'); }catch(e2){} }
  }

  function handleRegister(e){
    e.preventDefault(); setFormError('studentRegisterError','');
    var form=e.target;
    var username=normUser(form.username&&form.username.value);
    var password=String((form.password&&form.password.value)||'');
    if(!username){ setFormError('studentRegisterError','Username is required.'); return; }
    if(!/^[a-z0-9._-]{3,30}$/.test(username)){ setFormError('studentRegisterError','Username must be 3-30 chars (letters, numbers, dot, _ or -).'); return; }
    if(password.length<4){ setFormError('studentRegisterError','Password must be at least 4 characters.'); return; }
    var map=loadStudentsMap();
    if(map[username]){ setFormError('studentRegisterError','This username is already taken.'); return; }
    map[username]={id:uid(),username:username,name:username,password:password,bio:'',qr_number:'',profile_picture_data:'',qr_image_data:'',selectedClassName:'',selectedTeacherName:'',created_at:new Date().toISOString()};
    var saved = saveStudentsMap(map);
    var sessionSaved = setSession(username);
    if(!saved || !sessionSaved){ setFormError('studentRegisterError','Could not save account on this device. Please allow storage/cookies and try again.'); return; }
    form.reset();
    showGlobalMessage('Account created. Welcome!','success');
    loadStudentDashboard();
  }
  function handleLogin(e){
    e.preventDefault(); setFormError('studentLoginError','');
    var form=e.target;
    var username=normUser(form.username&&form.username.value);
    var password=String((form.password&&form.password.value)||'');
    if(!username||!password){ setFormError('studentLoginError','Username and password are required.'); return; }
    var map=loadStudentsMap();
    var acc=map[username];
    if(!acc){
      // Helpful message if storage is empty/blocked
      if(!storageAvailable()) { setFormError('studentLoginError','Storage is blocked on this browser. Allow site storage/cookies, then register again.'); return; }
      setFormError('studentLoginError','Account not found. Please register first.'); return;
    }
    if(String(acc.password)!==password){ setFormError('studentLoginError','Incorrect password.'); return; }
    var sessionSaved = setSession(username);
    if(!sessionSaved){ setFormError('studentLoginError','Could not save login session. Please allow storage/cookies and try again.'); return; }
    form.reset();
    showGlobalMessage('Signed in successfully.','success');
    loadStudentDashboard();
  }
  function handleLogout(){ clearSession(); showView('studentLoginView'); showGlobalMessage('You have been logged out.','success'); }

  function handleSaveProfile(e){ e.preventDefault(); setFormError('studentProfileError',''); var form=e.target; var name=String((form.name&&form.name.value)||'').trim(); var bio=String((form.bio&&form.bio.value)||'').trim(); var qrNumber=String((form.qr_number&&form.qr_number.value)||'').trim(); if(!name){ setFormError('studentProfileError','Name is required.'); return; } var acc=saveCurrentStudent({name:name,bio:bio,qr_number:qrNumber}); if(!acc){ setFormError('studentProfileError','Please sign in again.'); showView('studentLoginView'); return; } renderProfile(); var status=$('studentProfileSaveStatus'); if(status){ status.textContent='Saved.'; setTimeout(function(){status.textContent='';},2000);} showGlobalMessage('Profile saved.','success'); }
  function readFileAsDataUrl(file,maxBytes){ return new Promise(function(resolve,reject){ if(!file){ reject(new Error('No file')); return; } if(file.size>maxBytes){ reject(new Error('File too large (max 2MB).')); return; } var reader=new FileReader(); reader.onload=function(){ resolve(String(reader.result||'')); }; reader.onerror=function(){ reject(new Error('Could not read file')); }; reader.readAsDataURL(file); }); }
  async function handlePictureUpload(e){ e.preventDefault(); var status=$('studentPictureStatus'); var input=$('studentPictureInput'); var file=input&&input.files&&input.files[0]; if(!file){ if(status) status.textContent='Choose an image first.'; return; } if(status) status.textContent='Uploading...'; try{ var dataUrl=await readFileAsDataUrl(file,2*1024*1024); saveCurrentStudent({profile_picture_data:dataUrl}); renderProfile(); if(input) input.value=''; if(status) status.textContent='Uploaded.'; showGlobalMessage('Profile picture saved.','success'); }catch(err){ if(status) status.textContent=err.message||'Upload failed.'; } setTimeout(function(){ if(status&&status.textContent==='Uploaded.') status.textContent=''; },2000); }
  async function handleQrUpload(e){ e.preventDefault(); var status=$('studentQrStatus'); var input=$('studentQrInput'); var file=input&&input.files&&input.files[0]; if(!file){ if(status) status.textContent='Choose an image first.'; return; } if(status) status.textContent='Uploading...'; try{ var dataUrl=await readFileAsDataUrl(file,2*1024*1024); saveCurrentStudent({qr_image_data:dataUrl}); renderProfile(); if(input) input.value=''; if(status) status.textContent='Uploaded.'; showGlobalMessage('QR image saved. You can use it to register presence.','success'); }catch(err){ if(status) status.textContent=err.message||'Upload failed.'; } setTimeout(function(){ if(status&&status.textContent==='Uploaded.') status.textContent=''; },2000); }

  function bindEvents(){
    var navStudentBtn=$('navStudentBtn'); if(navStudentBtn) navStudentBtn.addEventListener('click', function(){ if(isLoggedIn()) loadStudentDashboard(); else showView('studentLoginView'); });
    var showReg=$('showStudentRegisterBtn'); if(showReg) showReg.addEventListener('click', function(){ showView('studentRegisterView'); setFormError('studentRegisterError',''); });
    var showLogin=$('showStudentLoginBtn'); if(showLogin) showLogin.addEventListener('click', function(){ showView('studentLoginView'); setFormError('studentLoginError',''); });
    var loginForm=$('studentLoginForm'); if(loginForm) loginForm.addEventListener('submit', handleLogin);
    var regForm=$('studentRegisterForm'); if(regForm) regForm.addEventListener('submit', handleRegister);
    var logoutBtn=$('studentLogoutBtn'); if(logoutBtn) logoutBtn.addEventListener('click', handleLogout);
    function renderSelectionUI(){ if(typeof renderSelection==='function') return renderSelection(); if(typeof renderClassSelection==='function') return renderClassSelection(); if(typeof renderTeacherSelection==='function') return renderTeacherSelection(); }
    function renderAllUI(){ if(typeof renderAllClasses==='function') return renderAllClasses(); if(typeof renderAllTeachers==='function') return renderAllTeachers(); }
    function renderMyUI(){ if(typeof renderMyTimetable==='function') return renderMyTimetable(); if(typeof renderTimetable==='function') return renderTimetable(); }
    function saveSelectionUI(){ if(typeof saveSelection==='function') return saveSelection(); if(typeof saveSelectedClasses==='function') return saveSelectedClasses(); if(typeof handleSaveClasses==='function') return handleSaveClasses(); }
    document.querySelectorAll('.student-tab[data-student-tab]').forEach(function(btn){
      btn.addEventListener('click', function(){ var tab=btn.getAttribute('data-student-tab'); setActiveTab(tab); if(tab==='timetable') renderMyUI(); if(tab==='teachers') renderSelectionUI(); if(tab==='all') renderAllUI(); if(tab==='profile') renderProfile(); });
    });
    var profileForm=$('studentProfileForm'); if(profileForm) profileForm.addEventListener('submit', handleSaveProfile);
    var picForm=$('studentPictureForm'); if(picForm) picForm.addEventListener('submit', handlePictureUpload);
    var qrForm=$('studentQrForm'); if(qrForm) qrForm.addEventListener('submit', handleQrUpload);
    var saveBtn=$('saveStudentTeachersBtn'); if(saveBtn) saveBtn.addEventListener('click', saveSelectionUI);
    var search=$('studentTeacherSearch'); if(search) search.addEventListener('input', function(){ renderSelectionUI(); });
    var allSearch=$('studentAllSearch'); if(allSearch) allSearch.addEventListener('input', function(){ renderAllUI(); });
    var refreshBtn=$('studentRefreshTimetableBtn'); if(refreshBtn) refreshBtn.addEventListener('click', function(){ loadStudentDashboard(); showGlobalMessage('Refreshed.','success'); });
    var goChoose=$('goChooseClassesBtn'); if(goChoose) goChoose.addEventListener('click', function(){ setActiveTab('teachers'); renderSelectionUI(); });
    var classSel=$('studentClassSelect'); if(classSel) classSel.addEventListener('change', function(){ if(typeof renderSelection==='function') return renderSelection({classChanged:true}); return renderSelectionUI(); });
  }

  function init(){ bindEvents(); if(location.hash==='#student'){ if(isLoggedIn()) loadStudentDashboard(); else showView('studentLoginView'); } }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

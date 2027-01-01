/**
 * DARSLY Student (Static / GitHub Pages)
 * - username+password localStorage auth
 * - profile: name,bio,qr number + profile picture + QR image upload (local data URLs)
 * - choose classes (darsly_classes_v1) + personal timetable (selected classes only)
 * - read-only all teachers/classes view
 */
(function () {
  'use strict';
  var CFG = window.DARSLY_CONFIG || {};
  var STUDENTS_KEY = 'darsly_students_v1';
  var SESSION_KEY = 'darsly_student_session_v1';
  var TEACHERS_KEY = CFG.storageKey || 'darsly_teachers_v2';
  var CLASSES_KEY = CFG.classesStorageKey || 'darsly_classes_v1';
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var DAY_LABELS = {Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday'};

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function loadJson(key, fallback){ try{ var raw=localStorage.getItem(key); return raw?JSON.parse(raw):fallback; }catch(e){ return fallback; } }
  function saveJson(key,val){ localStorage.setItem(key, JSON.stringify(val)); }
  function normUser(u){ return String(u||'').trim().toLowerCase(); }
  function uid(){ return 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8); }

  function loadStudentsMap(){ var m=loadJson(STUDENTS_KEY,{}); return (m&&typeof m==='object'&&!Array.isArray(m))?m:{}; }
  function saveStudentsMap(m){ saveJson(STUDENTS_KEY,m); }
  function getSession(){ var s=loadJson(SESSION_KEY,null); if(!s) return null; if(typeof s==='string') return {usernameLower:normUser(s)}; if(s.usernameLower) return {usernameLower:normUser(s.usernameLower)}; return null; }
  function setSession(u){ if(!u){ try{localStorage.removeItem(SESSION_KEY);}catch(e){} return;} saveJson(SESSION_KEY,{usernameLower:normUser(u)}); }
  function clearSession(){ try{localStorage.removeItem(SESSION_KEY);}catch(e){} }
  function getCurrentStudent(){ var sess=getSession(); if(!sess||!sess.usernameLower) return null; var m=loadStudentsMap(); return m[sess.usernameLower]||null; }
  function isLoggedIn(){ return !!getCurrentStudent(); }
  function saveCurrentStudent(patch){ var sess=getSession(); if(!sess||!sess.usernameLower) return null; var m=loadStudentsMap(); var cur=m[sess.usernameLower]; if(!cur) return null; var next=Object.assign({},cur,patch||{}, {updated_at:new Date().toISOString()}); m[sess.usernameLower]=next; saveStudentsMap(m); return next; }

  // ---------- UI helpers ----------
  function showView(id){
    document.querySelectorAll('.view').forEach(function(v){ v.classList.remove('active'); });
    var el=$(id); if(el) el.classList.add('active');
    var logoutBtn=$('logoutAdminBtn'); if(logoutBtn) logoutBtn.classList.add('hidden');
    clearGlobalMessage();
  }
  function clearGlobalMessage(){ var el=$('globalMessage'); if(!el) return; el.textContent=''; el.className='global-message hidden'; }
  function showGlobalMessage(text,type){ var el=$('globalMessage'); if(!el) return; el.textContent=text; el.className='global-message '+(type==='error'?'global-message-error':'global-message-success'); el.classList.remove('hidden'); clearTimeout(showGlobalMessage._t); showGlobalMessage._t=setTimeout(function(){el.classList.add('hidden');},3200); }
  function setFormError(id,msg){ var el=$(id); if(!el) return; el.textContent=msg||''; el.classList.toggle('visible', !!msg); }
  function setInlineMsg(id,msg,type){ var el=$(id); if(!el) return; if(!msg){ el.textContent=''; el.className='inline-notice hidden'; return;} el.textContent=msg; el.className='inline-notice ' + (type==='error'?'inline-notice-error':type==='success'?'inline-notice-success':'inline-notice-info'); }
  function setActiveTab(tab){
    document.querySelectorAll('.student-tab').forEach(function(btn){ var on=btn.getAttribute('data-student-tab')===tab; btn.classList.toggle('active', on); btn.classList.toggle('is-active', on); btn.setAttribute('aria-selected', on?'true':'false'); });
    document.querySelectorAll('.student-tab-panel').forEach(function(p){ p.classList.add('hidden'); p.classList.remove('active'); });
    var map = {timetable:'studentTabTimetable', teachers:'studentTabTeachers', all:'studentTabAll', profile:'studentTabProfile'};
    var panel=$(map[tab] || ('studentTab-' + tab)); if(panel){ panel.classList.remove('hidden'); panel.classList.add('active'); }
  }


  function normalizeDay(day){ var d=String(day||'').trim(); var k=DAYS.find(function(x){return x.toLowerCase()===d.slice(0,3).toLowerCase();}); return k||''; }
  function normalizeTime(t){ var m=String(t||'').trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/); if(!m) return ''; return ('0'+m[1]).slice(-2)+':'+m[2]; }
  function loadTeachers(){
    var arr=loadJson(TEACHERS_KEY,[]); if(!Array.isArray(arr)) return [];
    return arr.map(function(t){ if(!t||typeof t!=='object') return null; var name=String(t.name||'').trim(); if(!name) return null; return {id:String(t.id||('t_'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_'))), name:name, notes:String(t.notes||t.note||'').trim()}; }).filter(Boolean);
  }
  function loadClasses(){
    var teachers=loadTeachers(); var tById={}; teachers.forEach(function(t){ tById[String(t.id)]=t; });
    var arr=loadJson(CLASSES_KEY,[]); var out=[];
    if(Array.isArray(arr)){
      arr.forEach(function(c){
        if(!c||typeof c!=='object') return;
        var className=String(c.className||c.name||c.title||c.subject||'').trim();
        var day=normalizeDay(c.day||c.day_of_week||c.dayOfWeek);
        var start=normalizeTime(c.start||c.start_time||c.startTime||c.time||c.clock);
        var end=normalizeTime(c.end||c.end_time||c.endTime||'');
        var teacherId=String(c.teacherId||c.teacher_id||'').trim();
        var teacherName=String(c.teacherName||c.teacher_name||'').trim();
        if(!teacherName && teacherId && tById[teacherId]) teacherName=tById[teacherId].name;
        if(!className || !day || !start) return;
        out.push({id:String(c.id||('c_'+[className,teacherId||teacherName,day,start].join('_').toLowerCase().replace(/[^a-z0-9]+/g,'_'))), className:className, day:day, start:start, end:end, teacherId:teacherId, teacherName:teacherName||'Teacher'});
      });
    }
    // fallback: migrate from legacy teacher.schedule if no classes exist
    if(!out.length){
      var rawTeachers=loadJson(TEACHERS_KEY,[]);
      if(Array.isArray(rawTeachers)){
        rawTeachers.forEach(function(t){
          if(!t||typeof t!=='object') return;
          var tid=String(t.id||''); var tname=String(t.name||'').trim(); var notes=String(t.notes||'Class').trim()||'Class';
          var sched=t.schedule && typeof t.schedule==='object' ? t.schedule : null;
          if(!sched) return;
          DAYS.forEach(function(day){
            var slot=sched[day]; if(!slot||slot.off) return;
            var start=normalizeTime(slot.start||slot.start_time); var end=normalizeTime(slot.end||slot.end_time);
            if(!start) return;
            out.push({id:'legacy_'+tid+'_'+day+'_'+start, className:notes, day:day, start:start, end:end, teacherId:tid, teacherName:tname||'Teacher'});
          });
        });
      }
    }
    var dayOrder={}; DAYS.forEach(function(d,i){dayOrder[d]=i;});
    out.sort(function(a,b){ return (dayOrder[a.day]-dayOrder[b.day]) || a.start.localeCompare(b.start) || (a.end||'').localeCompare(b.end||'') || a.teacherName.localeCompare(b.teacherName) || a.className.localeCompare(b.className); });
    return out;
  }

  function getSelectedClassIds(){
    var acc=getCurrentStudent();
    if(acc && Array.isArray(acc.selectedClassIds)) return acc.selectedClassIds.map(String);
    // backward compat from selectedTeacherIds
    var teacherIds = acc && Array.isArray(acc.selectedTeacherIds) ? acc.selectedTeacherIds.map(String) : [];
    if(!teacherIds.length) return [];
    var set=new Set(teacherIds);
    return loadClasses().filter(function(c){ return set.has(String(c.teacherId)); }).map(function(c){ return String(c.id); });
  }
  function getSelectedClasses(){
    var ids=new Set(getSelectedClassIds());
    return loadClasses().filter(function(c){ return ids.has(String(c.id)); });
  }

  function showView(id){
    document.querySelectorAll('.view').forEach(function(v){ v.classList.remove('active'); v.classList.add('hidden'); });
    var el=$(id); if(el){ el.classList.add('active'); el.classList.remove('hidden'); }
    var logoutBtn=$('logoutAdminBtn'); if(logoutBtn) logoutBtn.classList.add('hidden');
    clearGlobalMessage();
  }
  function clearGlobalMessage(){ var el=$('globalMessage'); if(!el) return; el.textContent=''; el.className='global-message hidden'; }
  function showGlobalMessage(text,type){ var el=$('globalMessage'); if(!el) return; el.textContent=text; el.className='global-message '+(type==='error'?'global-message-error':'global-message-success'); el.classList.remove('hidden'); clearTimeout(showGlobalMessage._t); showGlobalMessage._t=setTimeout(function(){el.classList.add('hidden');},3200); }
  function setFormError(id,msg){ var el=$(id); if(!el) return; el.textContent=msg||''; el.classList.toggle('visible', !!msg); }
  function setInlineMsg(id,msg,type){ var el=$(id); if(!el) return; if(!msg){ el.textContent=''; el.className='muted small'; return; } el.textContent=msg; el.className='muted small ' + (type==='error'?'text-error':''); }

  function setActiveTab(tab){
    document.querySelectorAll('.student-tab[data-student-tab]').forEach(function(btn){
      var on = btn.getAttribute('data-student-tab')===tab;
      btn.classList.toggle('active', on);
      btn.classList.toggle('btn-primary', on);
      btn.classList.toggle('btn-secondary', !on);
      btn.setAttribute('aria-selected', on?'true':'false');
    });
    var map={timetable:'studentTabTimetable', teachers:'studentTabTeachers', all:'studentTabAll', profile:'studentTabProfile'};
    document.querySelectorAll('.student-tab-panel').forEach(function(p){
      var want = map[tab] || ('studentTab-'+tab);
      var on = p.id === want || p.id.toLowerCase() === want.toLowerCase() || p.id === ('studentTab-' + tab);
      p.classList.toggle('hidden', !on);
      p.classList.toggle('active', on);
    });
  }

  function fmtTime(c){ var s=String(c.start||'').slice(0,5); var e=String(c.end||'').slice(0,5); return s ? (e ? (s+' - '+e) : s) : '—'; }

  function renderTimetable(){
    var body=$('studentTimetableBody'); if(!body) return;
    var classes=getSelectedClasses();
    var count=$('studentTimetableCount'); if(count) count.textContent=classes.length + (classes.length===1?' class':' classes');
    if(!classes.length){ body.innerHTML='<tr><td colspan="4" class="empty-cell">No classes selected yet. Go to "Choose classes" to build your personal timetable.</td></tr>'; return; }
    body.innerHTML = classes.map(function(c){
      return '<tr>' +
        '<td data-label="Class"><div class="teacher-name">'+esc(c.className)+'</div></td>' +
        '<td data-label="Teacher">'+esc(c.teacherName||'Teacher')+'</td>' +
        '<td data-label="Day">'+esc(DAY_LABELS[c.day]||c.day)+'</td>' +
        '<td data-label="Time">'+esc(fmtTime(c))+'</td>' +
      '</tr>';
    }).join('');
  }

  function renderTeacherSelection(){
    var wrap=$('studentTeacherList'); if(!wrap) return;
    var q=(($('studentTeacherSearch') && $('studentTeacherSearch').value)||'').trim().toLowerCase();
    var classes=loadClasses();
    var selected=new Set(getSelectedClassIds());
    var visible=classes.filter(function(c){
      if(!q) return true;
      return c.className.toLowerCase().indexOf(q)!==-1 || (c.teacherName||'').toLowerCase().indexOf(q)!==-1 || (DAY_LABELS[c.day]||'').toLowerCase().indexOf(q)!==-1;
    });
    if(!classes.length){ wrap.innerHTML='<div class="empty-cell">No classes available yet. Ask the admin to add classes.</div>'; return; }
    if(!visible.length){ wrap.innerHTML='<div class="empty-cell">No classes match your search.</div>'; return; }
    // group by teacher
    var groups={}; var order=[];
    visible.forEach(function(c){ var k=c.teacherId||c.teacherName||'t'; if(!groups[k]){ groups[k]={teacherName:c.teacherName||'Teacher', classes:[]}; order.push(k);} groups[k].classes.push(c); });
    wrap.innerHTML = order.map(function(k){
      var g=groups[k];
      var items=g.classes.map(function(c){
        var checked=selected.has(String(c.id))?' checked':'';
        var meta=(DAY_LABELS[c.day]||c.day) + ' • ' + fmtTime(c);
        return '<label class="teacher-pick class-pick-item">' +
          '<input type="checkbox" class="class-pick-check" data-class-id="'+esc(String(c.id))+'"'+checked+'>' +
          '<span class="teacher-pick-body">' +
            '<span class="teacher-pick-name">'+esc(c.className)+'</span>' +
            '<span class="teacher-pick-meta">'+esc(meta)+'</span>' +
          '</span></label>';
      }).join('');
      return '<div class="teacher-pick-group"><div class="teacher-name" style="margin:.25rem 0 .5rem 0;">'+esc(g.teacherName)+'</div><div class="class-pick-list">'+items+'</div></div>';
    }).join('');
  }

  function syncSelectionFromUI(){
    var checks=document.querySelectorAll('.class-pick-check');
    var ids=[]; var rendered=new Set();
    checks.forEach(function(ch){ var id=String(ch.getAttribute('data-class-id')||''); if(!id) return; rendered.add(id); if(ch.checked) ids.push(id); });
    getSelectedClassIds().forEach(function(id){ id=String(id); if(!rendered.has(id) && ids.indexOf(id)===-1) ids.push(id); });
    return ids;
  }

  function renderAllTeachers(){
    var body=$('studentAllClassesBody') || $('studentAllTeachersBody'); if(!body) return;
    var q=(($('studentAllSearch') && $('studentAllSearch').value)||'').trim().toLowerCase();
    var classes=loadClasses().filter(function(c){
      if(!q) return true;
      return c.className.toLowerCase().indexOf(q)!==-1 || (c.teacherName||'').toLowerCase().indexOf(q)!==-1 || (DAY_LABELS[c.day]||'').toLowerCase().indexOf(q)!==-1;
    });
    var count=$('studentAllCount'); if(count) count.textContent = loadClasses().length + (loadClasses().length===1?' class':' classes');
    if(!classes.length){ body.innerHTML='<tr><td colspan="4" class="empty-cell">'+esc(loadClasses().length?'No classes match your search.':'No classes added yet.')+'</td></tr>'; return; }
    body.innerHTML = classes.map(function(c){
      return '<tr>' +
        '<td data-label="Class"><div class="teacher-name">'+esc(c.className)+'</div></td>' +
        '<td data-label="Teacher">'+esc(c.teacherName||'Teacher')+'</td>' +
        '<td data-label="Day">'+esc(DAY_LABELS[c.day]||c.day)+'</td>' +
        '<td data-label="Time">'+esc(fmtTime(c))+'</td>' +
      '</tr>';
    }).join('');
  }

  function renderProfile(){
    var acc=getCurrentStudent()||{};
    var name=acc.name||acc.username||'Student';
    var username=acc.username||'';
    var bio=acc.bio||'';
    var qr=acc.qr_number||'';
    var pic=acc.profile_picture_data||'';
    var qrImg=acc.qr_image_data||'';
    var nameEl=$('studentProfileName'); if(nameEl) nameEl.textContent=name;
    var uEl=$('studentProfileUsername')||$('studentProfileEmail'); if(uEl) uEl.textContent = username ? ('@'+username) : '';
    var welcome=$('studentWelcomeTitle'); if(welcome) welcome.textContent = name ? ('Hi, '+String(name).split(/\s+/)[0]) : 'My account';
    var avatar=$('studentProfileAvatar'); var fallback=$('studentProfileAvatarFallback');
    if(avatar && fallback){ if(pic){ avatar.src=pic; avatar.style.display='block'; fallback.style.display='none'; } else { avatar.removeAttribute('src'); avatar.style.display='none'; fallback.style.display='flex'; fallback.textContent=(name||'S').trim().charAt(0).toUpperCase(); } }
    var form=$('studentProfileForm');
    if(form){ if(form.name) form.name.value=name||''; if(form.bio) form.bio.value=bio||''; if(form.qr_number) form.qr_number.value=qr||''; }
    var qrNum=$('studentQrNumberDisplay'); if(qrNum) qrNum.textContent = qr || '—';
    var picPrev=$('studentPicturePreview'); var picEmpty=$('studentPictureEmpty');
    if(picPrev&&picEmpty){ if(pic){ picPrev.src=pic; picPrev.style.display='block'; picEmpty.style.display='none'; } else { picPrev.removeAttribute('src'); picPrev.style.display='none'; picEmpty.style.display='block'; } }
    var qrPrev=$('studentQrPreview'); var qrEmpty=$('studentQrEmpty');
    if(qrPrev&&qrEmpty){ if(qrImg){ qrPrev.src=qrImg; qrPrev.style.display='block'; qrEmpty.style.display='none'; } else { qrPrev.removeAttribute('src'); qrPrev.style.display='none'; qrEmpty.style.display='block'; } }
  }

  function readImageAsDataUrl(file, maxDim, quality){
    return new Promise(function(resolve,reject){
      if(!file){ reject(new Error('No file selected.')); return; }
      if(!/^image\//i.test(file.type||'')){ reject(new Error('Please choose an image file.')); return; }
      var reader=new FileReader();
      reader.onerror=function(){ reject(new Error('Could not read the image file.')); };
      reader.onload=function(){
        var dataUrl=String(reader.result||'');
        var img=new Image();
        img.onerror=function(){ if(dataUrl.indexOf('data:image/')===0) resolve(dataUrl); else reject(new Error('Invalid image file.')); };
        img.onload=function(){
          try{
            var w=img.width||1,h=img.height||1,scale=Math.min(1,(maxDim||900)/Math.max(w,h));
            var cw=Math.max(1,Math.round(w*scale)), ch=Math.max(1,Math.round(h*scale));
            var c=document.createElement('canvas'); c.width=cw; c.height=ch; var ctx=c.getContext('2d');
            if(!ctx){ resolve(dataUrl); return; }
            ctx.fillStyle='#fff'; ctx.fillRect(0,0,cw,ch); ctx.drawImage(img,0,0,cw,ch);
            var out=c.toDataURL('image/jpeg', typeof quality==='number'?quality:0.82);
            resolve(out||dataUrl);
          }catch(e){ resolve(dataUrl); }
        };
        img.src=dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function loadStudentDashboard(){
    if(!isLoggedIn()){ showView('studentLoginView'); return; }
    showView('studentAppView');
    renderProfile();
    renderTeacherSelection();
    renderAllTeachers();
    renderTimetable();
    var n=getSelectedClassIds().length;
    setInlineMsg('studentTimetableMsg', n? '' : 'You have not selected any classes yet. Open "Choose classes" to build your personal timetable.', n?null:'info');
  }

  function handleRegister(e){
    e.preventDefault(); setFormError('studentRegisterError','');
    var form=e.target; var username=normUser(form.username && form.username.value); var password=String((form.password && form.password.value)||'');
    if(!username){ setFormError('studentRegisterError','Username is required.'); return; }
    if(!/^[a-z0-9._-]{3,30}$/.test(username)){ setFormError('studentRegisterError','Username must be 3-30 chars (letters, numbers, dot, _ or -).'); return; }
    if(password.length<4){ setFormError('studentRegisterError','Password must be at least 4 characters.'); return; }
    var map=loadStudentsMap(); if(map[username]){ setFormError('studentRegisterError','This username is already taken.'); return; }
    map[username]={id:uid(), username:username, name:username, password:password, bio:'', qr_number:'', profile_picture_data:'', qr_image_data:'', selectedClassIds:[], selectedTeacherIds:[], created_at:new Date().toISOString()};
    try{ saveStudentsMap(map); }catch(err){ setFormError('studentRegisterError','Could not save account (storage full).'); return; }
    setSession(username); form.reset(); showGlobalMessage('Account created. Welcome!','success'); loadStudentDashboard();
  }
  function handleLogin(e){
    e.preventDefault(); setFormError('studentLoginError','');
    var form=e.target; var username=normUser(form.username && form.username.value); var password=String((form.password && form.password.value)||'');
    if(!username||!password){ setFormError('studentLoginError','Username and password are required.'); return; }
    var map=loadStudentsMap(); var acc=map[username];
    if(!acc || String(acc.password)!==password){ setFormError('studentLoginError','Incorrect username or password.'); return; }
    setSession(username); form.reset(); showGlobalMessage('Signed in successfully.','success'); loadStudentDashboard();
  }
  function handleLogout(){ clearSession(); showView('studentLoginView'); showGlobalMessage('You have been logged out.','success'); }

  function handleSaveProfile(e){
    e.preventDefault(); setFormError('studentProfileError','');
    var form=e.target; var name=String((form.name&&form.name.value)||'').trim(); var bio=String((form.bio&&form.bio.value)||'').trim(); var qr=String((form.qr_number&&form.qr_number.value)||'').trim();
    if(!name){ setFormError('studentProfileError','Name is required.'); return; }
    var acc=saveCurrentStudent({name:name,bio:bio,qr_number:qr});
    if(!acc){ setFormError('studentProfileError','Please sign in again.'); showView('studentLoginView'); return; }
    renderProfile(); var status=$('studentProfileSaveStatus'); if(status){ status.textContent='Saved.'; setTimeout(function(){status.textContent='';},2000);} showGlobalMessage('Profile saved.','success');
  }
  function handlePictureUpload(e){
    e.preventDefault(); var status=$('studentPictureStatus'); var input=$('studentPictureInput'); var file=input&&input.files&&input.files[0];
    if(!file){ if(status) status.textContent='Choose an image first.'; return; }
    if(status) status.textContent='Uploading...';
    readImageAsDataUrl(file,900,0.82).then(function(dataUrl){
      var acc=saveCurrentStudent({profile_picture_data:dataUrl}); if(!acc) throw new Error('Please sign in again.');
      if(input) input.value=''; renderProfile(); if(status) status.textContent='Uploaded.'; showGlobalMessage('Profile picture saved.','success');
      setTimeout(function(){ if(status && status.textContent==='Uploaded.') status.textContent=''; },2000);
    }).catch(function(err){ if(status) status.textContent=err.message||'Upload failed.'; });
  }
  function handleQrUpload(e){
    e.preventDefault(); var status=$('studentQrStatus'); var input=$('studentQrInput'); var file=input&&input.files&&input.files[0];
    if(!file){ if(status) status.textContent='Choose an image first.'; return; }
    if(status) status.textContent='Uploading...';
    readImageAsDataUrl(file,1000,0.85).then(function(dataUrl){
      var acc=saveCurrentStudent({qr_image_data:dataUrl}); if(!acc) throw new Error('Please sign in again.');
      if(input) input.value=''; renderProfile(); if(status) status.textContent='Uploaded.'; showGlobalMessage('QR image saved. You can access it here.','success');
      setTimeout(function(){ if(status && status.textContent==='Uploaded.') status.textContent=''; },2000);
    }).catch(function(err){ if(status) status.textContent=err.message||'Upload failed.'; });
  }
  function handleSaveClasses(){
    var ids=syncSelectionFromUI();
    var acc=saveCurrentStudent({selectedClassIds:ids});
    if(!acc){ showGlobalMessage('Please sign in again.','error'); showView('studentLoginView'); return; }
    renderTeacherSelection(); renderAllTeachers(); renderTimetable();
    var status=$('studentTeachersSaveStatus'); if(status){ status.textContent='Saved.'; setTimeout(function(){status.textContent='';},2000); }
    setInlineMsg('studentTimetableMsg', ids.length? '' : 'You have not selected any classes yet. Open "Choose classes" to build your personal timetable.', ids.length?null:'info');
    showGlobalMessage('Your class selection was saved.','success');
  }

  function bindEvents(){
    var navStudentBtn=$('navStudentBtn'); if(navStudentBtn) navStudentBtn.addEventListener('click', function(){ if(isLoggedIn()) loadStudentDashboard(); else showView('studentLoginView'); });
    var showReg=$('showStudentRegisterBtn'); if(showReg) showReg.addEventListener('click', function(){ showView('studentRegisterView'); setFormError('studentRegisterError',''); });
    var showLogin=$('showStudentLoginBtn'); if(showLogin) showLogin.addEventListener('click', function(){ showView('studentLoginView'); setFormError('studentLoginError',''); });
    var loginForm=$('studentLoginForm'); if(loginForm) loginForm.addEventListener('submit', handleLogin);
    var regForm=$('studentRegisterForm'); if(regForm) regForm.addEventListener('submit', handleRegister);
    var logoutBtn=$('studentLogoutBtn'); if(logoutBtn) logoutBtn.addEventListener('click', handleLogout);
    document.querySelectorAll('.student-tab[data-student-tab]').forEach(function(btn){
      btn.addEventListener('click', function(){ var tab=btn.getAttribute('data-student-tab'); setActiveTab(tab); if(tab==='timetable') renderTimetable(); if(tab==='teachers') renderTeacherSelection(); if(tab==='all') renderAllTeachers(); if(tab==='profile') renderProfile(); });
    });
    var profileForm=$('studentProfileForm'); if(profileForm) profileForm.addEventListener('submit', handleSaveProfile);
    var picForm=$('studentPictureForm'); if(picForm) picForm.addEventListener('submit', handlePictureUpload);
    var qrForm=$('studentQrForm'); if(qrForm) qrForm.addEventListener('submit', handleQrUpload);
    var saveBtn=$('saveStudentTeachersBtn'); if(saveBtn) saveBtn.addEventListener('click', handleSaveClasses);
    var search=$('studentTeacherSearch'); if(search) search.addEventListener('input', function(){ renderTeacherSelection(); });
    var allSearch=$('studentAllSearch'); if(allSearch) allSearch.addEventListener('input', function(){ renderAllTeachers(); });
    var refreshBtn=$('studentRefreshTimetableBtn'); if(refreshBtn) refreshBtn.addEventListener('click', function(){ loadStudentDashboard(); showGlobalMessage('Refreshed.','success'); });
  }

  function init(){
    bindEvents();
    // expose for debugging/integration
    window.DarslyStudent = { loadStudentDashboard: loadStudentDashboard, getCurrentStudent: getCurrentStudent };
    if(location.hash==='#student'){ if(isLoggedIn()) loadStudentDashboard(); else showView('studentLoginView'); }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

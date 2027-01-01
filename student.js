/**
 * DARSLY Student UI (STATIC / GitHub Pages)
 * - Simple username + password accounts in localStorage (no server)
 * - Profile: name, bio, QR number, profile picture upload, QR image upload/display
 * - Teacher selection (student chooses teachers; cannot add teachers)
 * - Personal timetable (only selected teachers)
 */
(function () {
  'use strict';

  var CFG = window.DARSLY_CONFIG || {};
  var STUDENTS_KEY = 'darsly_students_v1';
  var SESSION_KEY = CFG.sessionKey || 'darsly_student_session_v1';
  var TEACHERS_KEY = CFG.storageKey || 'darsly_teachers_v2';
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var DAY_LABELS = {Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday'};

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function uid() { return 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8); }
  function normUser(u) { return String(u || '').trim().toLowerCase(); }

  function loadJson(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function saveJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }

  function loadStudentsMap() {
    var map = loadJson(STUDENTS_KEY, {});
    return (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
  }
  function saveStudentsMap(map) { saveJson(STUDENTS_KEY, map || {}); }

  function getSession() {
    var s = loadJson(SESSION_KEY, null);
    if (!s) return null;
    if (typeof s === 'string') return { usernameLower: normUser(s) };
    if (s.usernameLower) return { usernameLower: normUser(s.usernameLower) };
    if (s.username) return { usernameLower: normUser(s.username) };
    return null;
  }
  function setSession(usernameLower) {
    if (!usernameLower) { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} return; }
    saveJson(SESSION_KEY, { usernameLower: normUser(usernameLower) });
  }
  function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} }

  function getCurrentStudent() {
    var sess = getSession();
    if (!sess || !sess.usernameLower) return null;
    var map = loadStudentsMap();
    return map[sess.usernameLower] || null;
  }
  function isLoggedIn() { return !!getCurrentStudent(); }

  function saveCurrentStudent(patch) {
    var sess = getSession();
    if (!sess || !sess.usernameLower) return null;
    var map = loadStudentsMap();
    if (!map[sess.usernameLower]) return null;
    map[sess.usernameLower] = Object.assign({}, map[sess.usernameLower], patch || {});
    saveStudentsMap(map);
    return map[sess.usernameLower];
  }

  // ---------- teachers (from admin localStorage) ----------
  function normalizeSchedule(raw) {
    var base = {};
    DAYS.forEach(function (d) { base[d] = { start:'', end:'', off:true }; });
    if (!raw || typeof raw !== 'object') return base;
    if (Array.isArray(raw)) {
      raw.forEach(function (item) {
        if (!item) return;
        var k = String(item.day || '').slice(0,3);
        var day = DAYS.find(function (d) { return d.toLowerCase() === k.toLowerCase(); });
        if (!day) return;
        base[day] = { start: String(item.start||item.start_time||'').slice(0,5), end: String(item.end||item.end_time||'').slice(0,5), off: !!item.off || !!item.day_off };
      });
      return base;
    }
    DAYS.forEach(function (d) {
      var v = raw[d] || raw[DAY_LABELS[d]] || raw[d.toLowerCase()] || null;
      if (v && typeof v === 'object') {
        var start = String(v.start || v.start_time || v.from || '').slice(0,5);
        var end = String(v.end || v.end_time || v.to || '').slice(0,5);
        var off = !!(v.off || v.day_off || v.closed);
        if (start && end) off = false;
        base[d] = { start: start, end: end, off: off || (!start && !end) };
      } else if (typeof v === 'string') {
        var sv = v.trim();
        if (/^off|day off|closed|-|—$/i.test(sv) || !sv) base[d] = {start:'',end:'',off:true};
        else {
          var m = sv.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
          if (m) base[d] = { start: m[1], end: m[2], off: false };
        }
      }
    });
    return base;
  }
  function normalizeTeacher(t) {
    if (!t || typeof t !== 'object') return null;
    var name = String(t.name || '').trim();
    if (!name) return null;
    return {
      id: String(t.id || uid()),
      name: name,
      notes: String(t.notes || t.note || t.bio || t.subject || '').trim(),
      schedule: normalizeSchedule(t.schedule || t.working_hours || t.days || null)
    };
  }
  function loadTeachers() {
    try {
      var raw = localStorage.getItem(TEACHERS_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr.map(normalizeTeacher).filter(Boolean);
    } catch (e) { return []; }
  }

  // ---------- selection ----------
  function getSelectedIds() {
    var acc = getCurrentStudent();
    var ids = acc && Array.isArray(acc.selectedTeacherIds) ? acc.selectedTeacherIds : [];
    return ids.map(String);
  }
  function getExistingTeacherIdSet() {
    var set = new Set();
    loadTeachers().forEach(function (t) { set.add(String(t.id)); });
    return set;
  }
  function getSelectedTeachers() {
    var ids = new Set(getSelectedIds());
    return loadTeachers().filter(function (t) { return ids.has(String(t.id)); });
  }

  function showView(id) {
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    var el = $(id); if (el) el.classList.add('active');
    var logoutBtn = $('logoutAdminBtn'); if (logoutBtn) logoutBtn.classList.add('hidden');
    clearGlobalMessage();
  }
  function clearGlobalMessage() {
    var el = $('globalMessage'); if (!el) return;
    el.textContent = ''; el.className = 'global-message hidden';
  }
  function showGlobalMessage(text, type) {
    var el = $('globalMessage'); if (!el) return;
    el.textContent = text;
    el.className = 'global-message ' + (type === 'error' ? 'global-message-error' : 'global-message-success');
    el.classList.remove('hidden');
    clearTimeout(showGlobalMessage._t);
    showGlobalMessage._t = setTimeout(function(){ el.classList.add('hidden'); }, 3200);
  }
  function setFormError(id, msg) {
    var el = $(id); if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('visible', !!msg);
  }
  function setInlineMsg(id, msg, type) {
    var el = $(id); if (!el) return;
    if (!msg) { el.textContent = ''; el.className = 'inline-notice hidden'; return; }
    el.textContent = msg;
    el.className = 'inline-notice ' + (type === 'error' ? 'inline-notice-error' : type === 'success' ? 'inline-notice-success' : 'inline-notice-info');
  }
  function setActiveTab(tab) {
    document.querySelectorAll('.student-tab').forEach(function (btn) {
      var on = btn.getAttribute('data-student-tab') === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.student-tab-panel').forEach(function (p) { p.classList.toggle('active', p.id === 'studentTab-' + tab); });
  }

  function fmtDayCell(v) {
    if (!v || v.off || (!v.start && !v.end)) return '<span class="time-off">Day off</span>';
    if (v.start && v.end) return '<span class="time-range">' + esc(v.start) + ' - ' + esc(v.end) + '</span>';
    return '<span class="time-range">' + esc(v.start || '?') + ' - ' + esc(v.end || '?') + '</span>';
  }

  function renderTimetable(teachers) {
    var body = $('studentTimetableBody');
    var count = $('studentTimetableCount');
    if (count) count.textContent = (teachers.length) + (teachers.length === 1 ? ' teacher' : ' teachers');
    if (!body) return;
    if (!teachers || teachers.length === 0) {
      body.innerHTML = '<tr><td colspan="8" class="empty-cell">No teachers selected yet. Go to "Choose teachers" to build your personal timetable.</td></tr>';
      return;
    }
    body.innerHTML = teachers.map(function (t) {
      var note = t.notes ? '<div class="teacher-note">' + esc(t.notes) + '</div>' : '';
      var nameCell = '<div class="teacher-name">' + esc(t.name) + '</div>' + note;
      var dayCells = DAYS.map(function (d) { return '<td class="day-cell" data-label="' + DAY_LABELS[d] + '">' + fmtDayCell(t.schedule[d]) + '</td>'; }).join('');
      return '<tr><td class="teacher-cell" data-label="Teacher">' + nameCell + '</td>' + dayCells + '</tr>';
    }).join('');
  }

  function renderTeacherSelection() {
    var wrap = $('studentTeacherList');
    if (!wrap) return;
    var q = ($('studentTeacherSearch') ? $('studentTeacherSearch').value : '').trim().toLowerCase();
    var teachers = loadTeachers();
    var list = teachers.filter(function (t) {
      if (!q) return true;
      return t.name.toLowerCase().indexOf(q) !== -1 || (t.notes || '').toLowerCase().indexOf(q) !== -1;
    });
    if (!teachers.length) {
      wrap.innerHTML = '<div class="empty-cell">No teachers available yet. Ask the admin to add teachers.</div>';
      return;
    }
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-cell">No teachers match your search.</div>';
      return;
    }
    var selected = new Set(getSelectedIds());
    wrap.innerHTML = list.map(function (t) {
      var checked = selected.has(String(t.id)) ? ' checked' : '';
      var note = t.notes ? '<div class="teacher-pick-note">' + esc(t.notes) + '</div>' : '';
      var workingDays = DAYS.filter(function (d) { var v = t.schedule[d]; return v && !v.off && v.start && v.end; }).length;
      var meta = workingDays ? (workingDays + ' working day' + (workingDays === 1 ? '' : 's')) : 'No schedule set';
      return '<label class="teacher-pick">' +
        '<input type="checkbox" class="teacher-pick-check" data-teacher-id="' + esc(String(t.id)) + '"' + checked + '>' +
        '<span class="teacher-pick-body">' +
          '<span class="teacher-pick-name">' + esc(t.name) + '</span>' +
          note +
          '<span class="teacher-pick-meta">' + esc(meta) + '</span>' +
        '</span>' +
      '</label>';
    }).join('');
  }

  function syncSelectionFromUI() {
    var checks = document.querySelectorAll('.teacher-pick-check');
    var ids = [];
    var rendered = new Set();
    checks.forEach(function (ch) {
      var id = String(ch.getAttribute('data-teacher-id'));
      rendered.add(id);
      if (ch.checked) ids.push(id);
    });
    // keep previously selected IDs that are not currently rendered due to search filter
    getSelectedIds().forEach(function (id) {
      if (!rendered.has(String(id)) && ids.indexOf(String(id)) === -1) ids.push(String(id));
    });
    return ids;
  }

  function renderProfile() {
    var acc = getCurrentStudent() || {};
    var name = acc.name || acc.username || 'Student';
    var username = acc.username || '';
    var bio = acc.bio || '';
    var qrNumber = acc.qr_number || '';
    var picUrl = acc.profile_picture_data || '';
    var qrUrl = acc.qr_image_data || '';

    var nameEl = $('studentProfileName'); if (nameEl) nameEl.textContent = name;
    var emailEl = $('studentProfileEmail'); if (emailEl) emailEl.textContent = username ? ('@' + username) : '';
    var welcome = $('studentWelcomeTitle'); if (welcome) welcome.textContent = name ? ('Hi, ' + name.split(/\s+/)[0]) : 'My space';
    var signedIn = $('studentSignedInAs'); if (signedIn) signedIn.textContent = username ? ('Signed in as @' + username) : '';

    var avatar = $('studentProfileAvatar');
    var fallback = $('studentProfileAvatarFallback');
    if (avatar && fallback) {
      if (picUrl) { avatar.src = picUrl; avatar.style.display = 'block'; fallback.style.display = 'none'; }
      else { avatar.removeAttribute('src'); avatar.style.display = 'none'; fallback.style.display = 'flex'; fallback.textContent = (name || 'S').trim().charAt(0).toUpperCase(); }
    }

    var form = $('studentProfileForm');
    if (form) {
      if (form.name) form.name.value = acc.name || '';
      if (form.bio) form.bio.value = bio || '';
      if (form.qr_number) form.qr_number.value = qrNumber || '';
    }

    var qrNumDisplay = $('studentQrNumberDisplay');
    if (qrNumDisplay) qrNumDisplay.textContent = qrNumber || '—';

    var picPrev = $('studentPicturePreview');
    var picEmpty = $('studentPictureEmpty');
    if (picPrev && picEmpty) {
      if (picUrl) { picPrev.src = picUrl; picPrev.style.display = 'block'; picEmpty.style.display = 'none'; }
      else { picPrev.removeAttribute('src'); picPrev.style.display = 'none'; picEmpty.style.display = 'block'; }
    }
    var qrPrev = $('studentQrPreview');
    var qrEmpty = $('studentQrEmpty');
    if (qrPrev && qrEmpty) {
      if (qrUrl) { qrPrev.src = qrUrl; qrPrev.style.display = 'block'; qrEmpty.style.display = 'none'; }
      else { qrPrev.removeAttribute('src'); qrPrev.style.display = 'none'; qrEmpty.style.display = 'block'; }
    }
  }

  function readFileAsDataUrl(file, maxBytes) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('No file selected')); return; }
      if (maxBytes && file.size > maxBytes) { reject(new Error('Image is too large. Please use a smaller image.')); return; }
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Could not read file')); };
      reader.readAsDataURL(file);
    });
  }

  function loadStudentDashboard() {
    if (!isLoggedIn()) { showView('studentLoginView'); return; }
    showView('studentAppView');
    renderProfile();
    renderTeacherSelection();
    renderTimetable(getSelectedTeachers());
    setInlineMsg('studentTimetableMsg', getSelectedIds().length ? '' : 'You have not selected any teachers yet. Open "Choose teachers" to pick them.', getSelectedIds().length ? null : 'info');
  }

  function handleRegister(e) {
    e.preventDefault();
    setFormError('studentRegisterError', '');
    var form = e.target;
    var username = normUser(form.username && form.username.value);
    var password = String((form.password && form.password.value) || '');
    if (!username) { setFormError('studentRegisterError', 'Username is required.'); return; }
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) { setFormError('studentRegisterError', 'Username must be 3-30 chars (letters, numbers, dot, _ or -).'); return; }
    if (password.length < 4) { setFormError('studentRegisterError', 'Password must be at least 4 characters.'); return; }
    var map = loadStudentsMap();
    if (map[username]) { setFormError('studentRegisterError', 'This username is already taken.'); return; }
    map[username] = {
      id: uid(),
      username: username,
      name: username,
      password: password,
      bio: '',
      qr_number: '',
      profile_picture_data: '',
      qr_image_data: '',
      selectedTeacherIds: [],
      created_at: new Date().toISOString()
    };
    saveStudentsMap(map);
    setSession(username);
    form.reset();
    showGlobalMessage('Account created. Welcome!', 'success');
    loadStudentDashboard();
  }

  function handleLogin(e) {
    e.preventDefault();
    setFormError('studentLoginError', '');
    var form = e.target;
    var username = normUser(form.username && form.username.value);
    var password = String((form.password && form.password.value) || '');
    if (!username || !password) { setFormError('studentLoginError', 'Username and password are required.'); return; }
    var map = loadStudentsMap();
    var acc = map[username];
    if (!acc || String(acc.password) !== password) { setFormError('studentLoginError', 'Incorrect username or password.'); return; }
    setSession(username);
    form.reset();
    showGlobalMessage('Signed in successfully.', 'success');
    loadStudentDashboard();
  }

  function handleLogout() {
    clearSession();
    showView('studentLoginView');
    showGlobalMessage('You have been logged out.', 'success');
  }

  function handleSaveProfile(e) {
    e.preventDefault();
    setFormError('studentProfileError', '');
    var form = e.target;
    var name = String((form.name && form.name.value) || '').trim();
    var bio = String((form.bio && form.bio.value) || '').trim();
    var qrNumber = String((form.qr_number && form.qr_number.value) || '').trim();
    if (!name) { setFormError('studentProfileError', 'Name is required.'); return; }
    var acc = saveCurrentStudent({ name: name, bio: bio, qr_number: qrNumber });
    if (!acc) { setFormError('studentProfileError', 'Please sign in again.'); showView('studentLoginView'); return; }
    renderProfile();
    var status = $('studentProfileSaveStatus');
    if (status) { status.textContent = 'Saved.'; setTimeout(function(){ status.textContent = ''; }, 2000); }
    showGlobalMessage('Profile saved.', 'success');
  }

  async function handlePictureUpload(e) {
    e.preventDefault();
    var status = $('studentPictureStatus');
    var input = $('studentPictureInput');
    var file = input && input.files && input.files[0];
    if (!file) { if (status) status.textContent = 'Choose an image first.'; return; }
    if (status) status.textContent = 'Uploading...';
    try {
      var dataUrl = await readFileAsDataUrl(file, 2 * 1024 * 1024);
      saveCurrentStudent({ profile_picture_data: dataUrl });
      renderProfile();
      if (input) input.value = '';
      if (status) status.textContent = 'Uploaded.';
      showGlobalMessage('Profile picture saved.', 'success');
    } catch (err) {
      if (status) status.textContent = err.message || 'Upload failed.';
    }
    setTimeout(function(){ if (status && status.textContent === 'Uploaded.') status.textContent = ''; }, 2000);
  }

  async function handleQrUpload(e) {
    e.preventDefault();
    var status = $('studentQrStatus');
    var input = $('studentQrInput');
    var file = input && input.files && input.files[0];
    if (!file) { if (status) status.textContent = 'Choose an image first.'; return; }
    if (status) status.textContent = 'Uploading...';
    try {
      var dataUrl = await readFileAsDataUrl(file, 2 * 1024 * 1024);
      saveCurrentStudent({ qr_image_data: dataUrl });
      renderProfile();
      if (input) input.value = '';
      if (status) status.textContent = 'Uploaded.';
      showGlobalMessage('QR image saved. You can use it to register presence.', 'success');
    } catch (err) {
      if (status) status.textContent = err.message || 'Upload failed.';
    }
    setTimeout(function(){ if (status && status.textContent === 'Uploaded.') status.textContent = ''; }, 2000);
  }

  function handleSaveTeachers() {
    var ids = syncSelectionFromUI();
    var existing = getExistingTeacherIdSet();
    ids = ids.filter(function (id) { return existing.has(String(id)); });
    var acc = saveCurrentStudent({ selectedTeacherIds: ids });
    if (!acc) { showGlobalMessage('Please sign in again.', 'error'); showView('studentLoginView'); return; }
    renderTeacherSelection();
    renderTimetable(getSelectedTeachers());
    setInlineMsg('studentTimetableMsg', ids.length ? '' : 'You have not selected any teachers yet. Open "Choose teachers" to pick them.', ids.length ? null : 'info');
    var status = $('studentTeachersSaveStatus');
    if (status) { status.textContent = 'Saved.'; setTimeout(function(){ status.textContent = ''; }, 2000); }
    showGlobalMessage(ids.length ? 'Your teacher selection was saved.' : 'Selection cleared. Your timetable is now empty.', 'success');
  }

  function bindEvents() {
    var navStudentBtn = $('navStudentBtn');
    if (navStudentBtn) navStudentBtn.addEventListener('click', function () {
      if (isLoggedIn()) loadStudentDashboard(); else showView('studentLoginView');
    });
    var showReg = $('showStudentRegisterBtn');
    if (showReg) showReg.addEventListener('click', function () { showView('studentRegisterView'); setFormError('studentRegisterError',''); });
    var showLogin = $('showStudentLoginBtn');
    if (showLogin) showLogin.addEventListener('click', function () { showView('studentLoginView'); setFormError('studentLoginError',''); });

    var loginForm = $('studentLoginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLogin);
    var regForm = $('studentRegisterForm');
    if (regForm) regForm.addEventListener('submit', handleRegister);
    var logoutBtn = $('studentLogoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

    document.querySelectorAll('.student-tab[data-student-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-student-tab');
        setActiveTab(tab);
        if (tab === 'timetable') renderTimetable(getSelectedTeachers());
        if (tab === 'teachers') renderTeacherSelection();
        if (tab === 'profile') renderProfile();
      });
    });

    var profileForm = $('studentProfileForm');
    if (profileForm) profileForm.addEventListener('submit', handleSaveProfile);
    var picForm = $('studentPictureForm');
    if (picForm) picForm.addEventListener('submit', handlePictureUpload);
    var qrForm = $('studentQrForm');
    if (qrForm) qrForm.addEventListener('submit', handleQrUpload);
    var saveTeachersBtn = $('saveStudentTeachersBtn');
    if (saveTeachersBtn) saveTeachersBtn.addEventListener('click', handleSaveTeachers);

    var search = $('studentTeacherSearch');
    if (search) search.addEventListener('input', function () { renderTeacherSelection(); });
    var refreshBtn = $('studentRefreshTimetableBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', function () { loadStudentDashboard(); showGlobalMessage('Timetable refreshed.', 'success'); });

    var list = $('studentTeacherList');
    if (list) list.addEventListener('change', function (e) {
      if (e.target && e.target.classList.contains('teacher-pick-check')) {
        // just keep count fresh visually by re-rendering timetable count
        var count = $('studentTimetableCount');
        if (count) { var c = getSelectedTeachers().length; count.textContent = c + (c === 1 ? ' teacher' : ' teachers'); }
      }
    });
  }

  function init() {
    bindEvents();
    if (location.hash === '#student') {
      if (isLoggedIn()) loadStudentDashboard(); else showView('studentLoginView');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();

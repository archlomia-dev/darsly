/**
 * DARSLY Student UI
 * - Student login/register
 * - Profile (name, bio, QR number, profile picture upload, QR image upload/display)
 * - Teacher selection (student chooses teachers; cannot add teachers)
 * - Personal timetable (only selected teachers)
 *
 * Works with Flask API when available. Shows friendly errors when backend is missing.
 */
(function () {
  'use strict';

  var CFG = window.DARSLY_CONFIG || {};
  var TOKEN_KEY = 'darsly_student_token';
  var USER_KEY = 'darsly_student_user';
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var DAY_LABELS = {Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday'};

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }

  function apiBase() {
    var fromCfg = (CFG.apiBase || '').toString().trim();
    var fromLs = '';
    try { fromLs = (localStorage.getItem('darsly_api_base') || '').trim(); } catch (e) {}
    var base = fromLs || fromCfg || '';
    return base.replace(/\/+$/, '');
  }

  function apiUrl(path) {
    var p = path.charAt(0) === '/' ? path : '/' + path;
    var b = apiBase();
    return b ? (b + p) : p;
  }

  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return window.__darsly_student_token || ''; } }
  function setToken(t) {
    window.__darsly_student_token = t || '';
    try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }
  function getCachedUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { return null; }
  }
  function setCachedUser(u) {
    try { if (u) localStorage.setItem(USER_KEY, JSON.stringify(u)); else localStorage.removeItem(USER_KEY); } catch (e) {}
  }

  async function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({}, opts.headers || {});
    var token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    var body = opts.body;
    var isForm = (typeof FormData !== 'undefined' && body instanceof FormData);
    if (body && !isForm && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    if (isForm) {
      // Let browser set multipart boundary
      delete headers['Content-Type'];
    }
    var res;
    try {
      res = await fetch(apiUrl(path), Object.assign({}, opts, { headers: headers, body: body }));
    } catch (e) {
      var err = new Error('Cannot connect to server. Make sure the backend is running.');
      err.network = true;
      throw err;
    }
    var text = await res.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = { raw: text }; }
    if (!res.ok) {
      var msg = (data && (data.error || data.message)) || ('Request failed (' + res.status + ')');
      var error = new Error(msg);
      error.status = res.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  // ---------- state ----------
  var state = {
    user: getCachedUser(),
    profile: null,
    teachers: [],
    selectedTeacherIds: [],
    activeTab: 'timetable',
    loading: false
  };

  // ---------- view helpers ----------
  function showView(id) {
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    var el = $(id);
    if (el) el.classList.add('active');
    // hide admin logout when in student views
    var logoutBtn = $('logoutAdminBtn');
    if (logoutBtn) logoutBtn.classList.add('hidden');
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
    showGlobalMessage._t = setTimeout(function(){ el.classList.add('hidden'); }, 3500);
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

  function isLoggedIn() { return !!getToken(); }

  function setActiveTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.student-tab').forEach(function (btn) {
      var on = btn.getAttribute('data-student-tab') === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.student-tab-panel').forEach(function (p) { p.classList.remove('active'); });
    var panel = $('studentTab-' + tab);
    if (panel) panel.classList.add('active');
  }

  // ---------- data normalization ----------
  function normalizeTeacher(t) {
    if (!t || typeof t !== 'object') return null;
    var name = String(t.name || '').trim();
    if (!name) return null;
    var schedule = t.schedule || t.working_hours || t.days || null;
    // normalize schedule to {Sun:{start,end,off},...}
    var norm = {};
    DAYS.forEach(function (d) {
      norm[d] = { start: '', end: '', off: true };
      var v = null;
      if (schedule && typeof schedule === 'object') {
        v = schedule[d] || schedule[DAY_LABELS[d]] || schedule[d.toLowerCase()] || null;
      }
      if (v && typeof v === 'object') {
        var start = String(v.start || v.start_time || v.from || '').slice(0,5);
        var end = String(v.end || v.end_time || v.to || '').slice(0,5);
        var off = !!(v.off || v.day_off || v.closed);
        if (start && end) off = false;
        norm[d] = { start: start, end: end, off: off || (!start && !end) };
      } else if (typeof v === 'string') {
        var s = v.trim();
        if (/^off|day off|closed|-|—$/i.test(s) || !s) norm[d] = {start:'',end:'',off:true};
        else {
          var m = s.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
          if (m) norm[d] = { start: m[1], end: m[2], off: false };
        }
      }
    });
    return {
      id: t.id,
      name: name,
      notes: String(t.notes || t.note || t.bio || t.subject || '').trim(),
      schedule: norm
    };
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

  function getSelectedTeachers() {
    var ids = new Set((state.selectedTeacherIds || []).map(function (x) { return String(x); }));
    return state.teachers.filter(function (t) { return ids.has(String(t.id)); });
  }

  function renderTeacherSelection() {
    var wrap = $('studentTeacherList');
    if (!wrap) return;
    var q = ($('studentTeacherSearch') ? $('studentTeacherSearch').value : '').trim().toLowerCase();
    var list = state.teachers.filter(function (t) {
      if (!q) return true;
      return t.name.toLowerCase().indexOf(q) !== -1 || (t.notes || '').toLowerCase().indexOf(q) !== -1;
    });
    if (!state.teachers.length) {
      wrap.innerHTML = '<div class="empty-cell">No teachers available yet. Ask the admin to add teachers.</div>';
      return;
    }
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-cell">No teachers match your search.</div>';
      return;
    }
    var selected = new Set((state.selectedTeacherIds || []).map(function (x) { return String(x); }));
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
    checks.forEach(function (ch) { if (ch.checked) ids.push(ch.getAttribute('data-teacher-id')); });
    // Also keep any selected ids that are not currently rendered due to search filter
    var rendered = new Set();
    checks.forEach(function (ch) { rendered.add(String(ch.getAttribute('data-teacher-id'))); });
    (state.selectedTeacherIds || []).forEach(function (id) {
      var sid = String(id);
      if (!rendered.has(sid) && ids.indexOf(sid) === -1) ids.push(sid);
    });
    state.selectedTeacherIds = ids;
  }

  function renderProfile() {
    var p = state.profile || {};
    var user = state.user || {};
    var name = p.name || user.name || 'Student';
    var email = p.email || user.email || '';
    var bio = p.bio || '';
    var qrNumber = p.qr_number || p.qrNumber || p.student_qr_number || '';
    var picUrl = p.profile_picture_url || p.profilePictureUrl || p.avatar_url || p.picture_url || '';
    var qrUrl = p.qr_image_url || p.qrImageUrl || p.qr_code_url || p.qr_url || '';

    var nameEl = $('studentProfileName'); if (nameEl) nameEl.textContent = name;
    var emailEl = $('studentProfileEmail'); if (emailEl) emailEl.textContent = email;
    var welcome = $('studentWelcomeTitle'); if (welcome) welcome.textContent = name ? ('Hi, ' + name.split(/\s+/)[0]) : 'My space';
    var signedIn = $('studentSignedInAs'); if (signedIn) signedIn.textContent = email ? ('Signed in as ' + email) : '';

    var avatar = $('studentProfileAvatar');
    var fallback = $('studentProfileAvatarFallback');
    if (avatar && fallback) {
      if (picUrl) {
        avatar.src = resolveMediaUrl(picUrl);
        avatar.style.display = 'block';
        fallback.style.display = 'none';
      } else {
        avatar.removeAttribute('src');
        avatar.style.display = 'none';
        fallback.style.display = 'flex';
        fallback.textContent = (name || 'S').trim().charAt(0).toUpperCase();
      }
    }

    var form = $('studentProfileForm');
    if (form) {
      if (form.name) form.name.value = name || '';
      if (form.bio) form.bio.value = bio || '';
      if (form.qr_number) form.qr_number.value = qrNumber || '';
    }

    var qrNumDisplay = $('studentQrNumberDisplay');
    if (qrNumDisplay) qrNumDisplay.textContent = qrNumber || '—';

    var picPrev = $('studentPicturePreview');
    var picEmpty = $('studentPictureEmpty');
    if (picPrev && picEmpty) {
      if (picUrl) { picPrev.src = resolveMediaUrl(picUrl); picPrev.style.display = 'block'; picEmpty.style.display = 'none'; }
      else { picPrev.removeAttribute('src'); picPrev.style.display = 'none'; picEmpty.style.display = 'block'; }
    }

    var qrPrev = $('studentQrPreview');
    var qrEmpty = $('studentQrEmpty');
    if (qrPrev && qrEmpty) {
      if (qrUrl) { qrPrev.src = resolveMediaUrl(qrUrl); qrPrev.style.display = 'block'; qrEmpty.style.display = 'none'; }
      else { qrPrev.removeAttribute('src'); qrPrev.style.display = 'none'; qrEmpty.style.display = 'block'; }
    }
  }

  function resolveMediaUrl(url) {
    if (!url) return '';
    if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
    var b = apiBase();
    if (url.startsWith('/')) return b ? (b + url) : url;
    return b ? (b + '/' + url) : url;
  }

  // ---------- API calls ----------
  async function fetchMe() {
    var data = await api('/api/auth/me');
    return data && (data.user || data);
  }

  function profileStorageKey() {
    var u = state.user || getCachedUser() || {};
    return 'darsly_student_profile_' + String(u.id || u.email || 'anon');
  }
  function loadLocalProfile() {
    try { return JSON.parse(localStorage.getItem(profileStorageKey()) || 'null') || {}; } catch (e) { return {}; }
  }
  function saveLocalProfile(patch) {
    try {
      var cur = loadLocalProfile();
      var next = Object.assign({}, cur, patch || {});
      localStorage.setItem(profileStorageKey(), JSON.stringify(next));
      return next;
    } catch (e) { return patch || {}; }
  }

  async function fetchProfile() {
    // Try student profile endpoint; fall back to /api/auth/me
    try {
      var data;
      try { data = await api('/api/student/profile'); }
      catch (e1) { if (e1.status===404) data = await api('/api/profile'); else throw e1; }
      var p = (data && (data.profile || data.user || data)) || {};
      return Object.assign({}, loadLocalProfile(), p);
    } catch (e) {
      if (e.status === 404 || e.network) {
        try { var me = await fetchMe(); return Object.assign({}, loadLocalProfile(), me || {}); } catch (e2) { return Object.assign({}, getCachedUser() || {}, loadLocalProfile()); }
      }
      throw e;
    }
  }

  async function saveProfile(payload) {
    // Try PUT /api/student/profile, fallback to /api/auth/profile
    try {
      var data = await api('/api/student/profile', { method: 'PUT', body: payload });
      var p = (data && (data.profile || data.user || data)) || payload;
      saveLocalProfile(payload);
      return p;
    } catch (e) {
      if (e.status === 404) {
        try {
          var data2 = await api('/api/auth/profile', { method: 'PUT', body: payload });
          saveLocalProfile(payload);
          return (data2 && (data2.profile || data2.user || data2)) || payload;
        } catch (e2) {
          if (e2.status === 404 || e2.network) { return saveLocalProfile(payload); }
          throw e2;
        }
      }
      if (e.network) { return saveLocalProfile(payload); }
      throw e;
    }
  }

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Could not read file')); };
      reader.readAsDataURL(file);
    });
  }

  async function uploadProfilePicture(file) {
    var fd = new FormData();
    fd.append('picture', file);
    fd.append('photo', file);
    fd.append('file', file);
    var paths = ['/api/student/profile/picture', '/api/profile/photo', '/api/student/profile/avatar', '/api/me/avatar'];
    for (var i = 0; i < paths.length; i++) {
      try {
        var data = await api(paths[i], { method: 'POST', body: fd });
        var p = (data && (data.profile || data.user || data)) || {};
        if (!p.profile_picture_url && (data && data.url)) p.profile_picture_url = data.url;
        saveLocalProfile(p);
        return p;
      } catch (e) {
        if (e.status === 404 || e.status === 405) continue;
        if (e.network) { var url = await fileToDataUrl(file); return saveLocalProfile({ profile_picture_url: url }); }
        throw e;
      }
    }
    var url2 = await fileToDataUrl(file);
    return saveLocalProfile({ profile_picture_url: url2 });
  }

  async function uploadQrImage(file) {
    var fd = new FormData();
    fd.append('qr_image', file);
    fd.append('qr', file);
    fd.append('file', file);
    var paths = ['/api/student/profile/qr-image', '/api/profile/qr-image', '/api/student/profile/qr', '/api/me/qr-image'];
    for (var i = 0; i < paths.length; i++) {
      try {
        var data = await api(paths[i], { method: 'POST', body: fd });
        var p = (data && (data.profile || data.user || data)) || {};
        if (!p.qr_image_url && (data && data.url)) p.qr_image_url = data.url;
        saveLocalProfile(p);
        return p;
      } catch (e) {
        if (e.status === 404 || e.status === 405) continue;
        if (e.network) { var url = await fileToDataUrl(file); return saveLocalProfile({ qr_image_url: url }); }
        throw e;
      }
    }
    var url2 = await fileToDataUrl(file);
    return saveLocalProfile({ qr_image_url: url2 });
  }

  function localTeachersFallback() {
    try {
      var raw = localStorage.getItem((window.DARSLY_CONFIG && window.DARSLY_CONFIG.storageKey) || 'darsly_teachers_v2');
      var parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeTeacher).filter(Boolean);
    } catch (e) { return []; }
  }

  async function fetchTeachers() {
    // Prefer public teachers endpoint; fallback to admin/public variants
    var paths = ['/api/teachers', '/api/schedule/teachers', '/api/catalog/teachers', '/api/public/teachers'];
    var lastErr = null;
    for (var i = 0; i < paths.length; i++) {
      try {
        var data = await api(paths[i]);
        var list = Array.isArray(data) ? data : (data && (data.teachers || data.items || data.data)) || [];
        return list.map(normalizeTeacher).filter(Boolean);
      } catch (e) {
        lastErr = e;
        if (e.status === 404) continue;
        // Network/backend unavailable: fallback to local static teachers
        if (e.network) return localTeachersFallback();
        throw e;
      }
    }
    // No API endpoint found - use local static teachers
    return localTeachersFallback();
  }

  function selectionStorageKey() {
    var u = state.user || getCachedUser() || {};
    var id = u.id || u.email || 'anon';
    return 'darsly_student_selection_' + String(id);
  }
  function loadLocalSelection() {
    try { var raw = localStorage.getItem(selectionStorageKey()); var v = raw ? JSON.parse(raw) : []; return Array.isArray(v) ? v.map(String) : []; } catch (e) { return []; }
  }
  function saveLocalSelection(ids) {
    try { localStorage.setItem(selectionStorageKey(), JSON.stringify(ids || [])); } catch (e) {}
  }

  async function fetchSelectedTeacherIds() {
    var paths = ['/api/student/teachers/selected', '/api/student/selections', '/api/student/selected-teachers'];
    for (var i = 0; i < paths.length; i++) {
      try {
        var data = await api(paths[i]);
        var ids = Array.isArray(data) ? data : (data && (data.teacher_ids || data.selected_teacher_ids || data.ids || data.teachers));
        if (Array.isArray(ids)) {
          return ids.map(function (x) { return (x && typeof x === 'object') ? String(x.id || x.teacher_id) : String(x); }).filter(function (x) { return x && x !== 'undefined' && x !== 'null'; });
        }
        return [];
      } catch (e) {
        if (e.status === 404) continue;
        if (e.network) return loadLocalSelection();
        throw e;
      }
    }
    return loadLocalSelection();
  }

  async function saveSelectedTeacherIds(ids) {
    var payload = { teacher_ids: ids };
    var paths = [
      ['/api/student/teachers/selected', 'PUT'],
      ['/api/student/selections', 'PUT'],
      ['/api/student/selected-teachers', 'PUT'],
      ['/api/student/teachers/selected', 'POST']
    ];
    var lastErr = null;
    for (var i = 0; i < paths.length; i++) {
      try {
        var data = await api(paths[i][0], { method: paths[i][1], body: payload });
        saveLocalSelection(ids);
        return data;
      } catch (e) {
        lastErr = e;
        if (e.status === 404 || e.status === 405) continue;
        if (e.network) { saveLocalSelection(ids); return { ok: true, local: true }; }
        throw e;
      }
    }
    // No backend endpoint yet - persist locally so UI works
    saveLocalSelection(ids);
    return { ok: true, local: true };
  }

  async function fetchMyTimetable() {
    // Try dedicated endpoint first
    try {
      var data = await api('/api/student/timetable');
      var list = Array.isArray(data) ? data : (data && (data.teachers || data.items || data.timetable)) || [];
      var normalized = list.map(normalizeTeacher).filter(Boolean);
      if (normalized.length || (data && data.ok)) return normalized;
      // if empty array returned, it's valid (no selection)
      return normalized;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    // Fallback: fetch teachers + selection and filter client-side
    var teachers = await fetchTeachers();
    state.teachers = teachers;
    var ids = await fetchSelectedTeacherIds();
    state.selectedTeacherIds = ids;
    return getSelectedTeachers();
  }

  // ---------- flows ----------
  async function loadStudentDashboard(opts) {
    opts = opts || {};
    if (!isLoggedIn()) { showView('studentLoginView'); return; }
    showView('studentAppView');
    setInlineMsg('studentTimetableMsg', 'Loading...', 'info');
    setInlineMsg('studentTeachersMsg', '', null);

    try {
      // Load profile
      try {
        var profile = await fetchProfile();
        if (profile) {
          state.profile = profile;
          if (profile.name || profile.email) {
            state.user = Object.assign({}, state.user || {}, { name: profile.name || (state.user||{}).name, email: profile.email || (state.user||{}).email, id: profile.id || (state.user||{}).id });
            setCachedUser(state.user);
          }
        }
      } catch (e) {
        if (e.status === 401) { handleAuthExpired(); return; }
        console.warn('Profile load failed:', e);
      }
      renderProfile();

      // Load teachers and selection in parallel
      var teachers = [];
      var selectedIds = [];
      var timetableTeachers = null;
      try {
        var results = await Promise.allSettled([fetchTeachers(), fetchSelectedTeacherIds()]);
        if (results[0].status === 'fulfilled') teachers = results[0].value;
        else throw results[0].reason;
        if (results[1].status === 'fulfilled') selectedIds = results[1].value;
        else if (results[1].reason && results[1].reason.status === 401) { handleAuthExpired(); return; }
        else console.warn('Selection load failed:', results[1].reason);
        state.teachers = teachers;
        state.selectedTeacherIds = selectedIds;
      } catch (e) {
        if (e.status === 401) { handleAuthExpired(); return; }
        setInlineMsg('studentTeachersMsg', 'Could not load teachers: ' + e.message, 'error');
        setInlineMsg('studentTimetableMsg', 'Could not load timetable: ' + e.message, 'error');
        renderTeacherSelection();
        renderTimetable([]);
        return;
      }

      renderTeacherSelection();
      renderTimetable(getSelectedTeachers());
      setInlineMsg('studentTimetableMsg', '', null);
      if (!state.selectedTeacherIds.length) {
        setInlineMsg('studentTimetableMsg', 'You have not selected any teachers yet. Open "Choose teachers" to pick them.', 'info');
      }
    } catch (e) {
      if (e.status === 401) { handleAuthExpired(); return; }
      showGlobalMessage(e.message || 'Failed to load student data.', 'error');
    }
  }

  function handleAuthExpired() {
    setToken('');
    setCachedUser(null);
    state.user = null;
    state.profile = null;
    state.selectedTeacherIds = [];
    showView('studentLoginView');
    showGlobalMessage('Your session expired. Please sign in again.', 'error');
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setFormError('studentLoginError', '');
    var form = e.target;
    var email = (form.email.value || '').trim().toLowerCase();
    var password = (form.password.value || '').toString();
    if (!email || !password) { setFormError('studentLoginError', 'Email and password are required.'); return; }
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }
    try {
      var data = await api('/api/auth/login', { method: 'POST', body: { email: email, password: password } });
      var token = data && (data.token || data.access_token);
      var user = data && (data.user || data.student || null);
      if (!token) throw new Error('Login failed: no token returned.');
      setToken(token);
      state.user = user;
      setCachedUser(user);
      form.reset();
      showGlobalMessage('Signed in successfully.', 'success');
      await loadStudentDashboard();
    } catch (err) {
      setFormError('studentLoginError', err.message || 'Login failed.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Sign in'; }
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setFormError('studentRegisterError', '');
    var form = e.target;
    var name = (form.name.value || '').trim();
    var email = (form.email.value || '').trim().toLowerCase();
    var password = (form.password.value || '').toString();
    if (!name) { setFormError('studentRegisterError', 'Name is required.'); return; }
    if (!email) { setFormError('studentRegisterError', 'Email is required.'); return; }
    if (password.length < 6) { setFormError('studentRegisterError', 'Password must be at least 6 characters.'); return; }
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Creating account...'; }
    try {
      var data = await api('/api/auth/register', { method: 'POST', body: { name: name, email: email, password: password } });
      var token = data && (data.token || data.access_token);
      var user = data && (data.user || data.student || null);
      if (!token) throw new Error('Registration failed: no token returned.');
      setToken(token);
      state.user = user;
      setCachedUser(user);
      form.reset();
      showGlobalMessage('Account created. Welcome!', 'success');
      await loadStudentDashboard();
    } catch (err) {
      setFormError('studentRegisterError', err.message || 'Registration failed.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Create account'; }
    }
  }

  async function handleLogout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    setToken('');
    setCachedUser(null);
    state.user = null;
    state.profile = null;
    state.teachers = [];
    state.selectedTeacherIds = [];
    showView('studentLoginView');
    showGlobalMessage('You have been logged out.', 'success');
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setFormError('studentProfileError', '');
    var status = $('studentProfileSaveStatus');
    var form = e.target;
    var payload = {
      name: (form.name.value || '').trim(),
      bio: (form.bio.value || '').trim(),
      qr_number: (form.qr_number.value || '').trim()
    };
    if (!payload.name) { setFormError('studentProfileError', 'Name is required.'); return; }
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
    if (status) status.textContent = 'Saving...';
    try {
      var updated = await saveProfile(payload);
      state.profile = Object.assign({}, state.profile || {}, updated || {}, payload);
      if (state.profile.name) { state.user = Object.assign({}, state.user || {}, { name: state.profile.name }); setCachedUser(state.user); }
      renderProfile();
      if (status) status.textContent = 'Saved.';
      showGlobalMessage('Profile saved.', 'success');
    } catch (err) {
      if (err.status === 401) { handleAuthExpired(); return; }
      setFormError('studentProfileError', err.message || 'Could not save profile.');
      if (status) status.textContent = '';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Save profile'; }
      setTimeout(function(){ if (status) status.textContent = ''; }, 2500);
    }
  }

  async function handleUploadPicture(e) {
    e.preventDefault();
    var status = $('studentPictureStatus');
    var input = $('studentPictureInput');
    var file = input && input.files && input.files[0];
    if (!file) { if (status) status.textContent = 'Choose an image first.'; return; }
    var btn = e.target.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Uploading...'; }
    if (status) status.textContent = 'Uploading...';
    try {
      var updated = await uploadProfilePicture(file);
      state.profile = Object.assign({}, state.profile || {}, updated || {});
      if (!state.profile.profile_picture_url && updated && updated.url) state.profile.profile_picture_url = updated.url;
      renderProfile();
      if (input) input.value = '';
      if (status) status.textContent = 'Uploaded.';
      showGlobalMessage('Profile picture uploaded.', 'success');
    } catch (err) {
      if (err.status === 401) { handleAuthExpired(); return; }
      if (status) status.textContent = err.message || 'Upload failed.';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Upload picture'; }
      setTimeout(function(){ if (status && status.textContent === 'Uploaded.') status.textContent = ''; }, 2500);
    }
  }

  async function handleUploadQr(e) {
    e.preventDefault();
    var status = $('studentQrStatus');
    var input = $('studentQrInput');
    var file = input && input.files && input.files[0];
    if (!file) { if (status) status.textContent = 'Choose an image first.'; return; }
    var btn = e.target.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Uploading...'; }
    if (status) status.textContent = 'Uploading...';
    try {
      var updated = await uploadQrImage(file);
      state.profile = Object.assign({}, state.profile || {}, updated || {});
      if (!state.profile.qr_image_url && updated && updated.url) state.profile.qr_image_url = updated.url;
      renderProfile();
      if (input) input.value = '';
      if (status) status.textContent = 'Uploaded.';
      showGlobalMessage('QR image uploaded.', 'success');
    } catch (err) {
      if (err.status === 401) { handleAuthExpired(); return; }
      if (status) status.textContent = err.message || 'Upload failed.';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Upload QR image'; }
      setTimeout(function(){ if (status && status.textContent === 'Uploaded.') status.textContent = ''; }, 2500);
    }
  }

  async function handleSaveTeacherSelection() {
    syncSelectionFromUI();
    var btn = $('saveStudentTeachersBtn');
    var status = $('studentTeachersSaveStatus');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
    if (status) status.textContent = 'Saving...';
    try {
      await saveSelectedTeacherIds(state.selectedTeacherIds);
      renderTimetable(getSelectedTeachers());
      if (status) status.textContent = 'Saved.';
      setInlineMsg('studentTimetableMsg', state.selectedTeacherIds.length ? '' : 'You have not selected any teachers yet. Open "Choose teachers" to pick them.', state.selectedTeacherIds.length ? null : 'info');
      showGlobalMessage('Your teacher selection was saved.', 'success');
    } catch (err) {
      if (err.status === 401) { handleAuthExpired(); return; }
      if (status) status.textContent = '';
      showGlobalMessage(err.message || 'Could not save teacher selection.', 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Save my teachers'; }
      setTimeout(function(){ if (status) status.textContent = ''; }, 2500);
    }
  }

  // ---------- events / init ----------
  function bindEvents() {
    var navStudentBtn = $('navStudentBtn');
    if (navStudentBtn) navStudentBtn.addEventListener('click', function () {
      if (isLoggedIn()) loadStudentDashboard();
      else showView('studentLoginView');
    });

    var showReg = $('showStudentRegisterBtn');
    if (showReg) showReg.addEventListener('click', function () { showView('studentRegisterView'); setFormError('studentRegisterError',''); });
    var showLogin = $('showStudentLoginBtn');
    if (showLogin) showLogin.addEventListener('click', function () { showView('studentLoginView'); setFormError('studentLoginError',''); });

    var loginForm = $('studentLoginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);
    var regForm = $('studentRegisterForm');
    if (regForm) regForm.addEventListener('submit', handleRegisterSubmit);

    var logoutBtn = $('studentLogoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

    // Tabs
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
    if (picForm) picForm.addEventListener('submit', handleUploadPicture);

    var qrForm = $('studentQrForm');
    if (qrForm) qrForm.addEventListener('submit', handleUploadQr);

    var saveTeachersBtn = $('saveStudentTeachersBtn');
    if (saveTeachersBtn) saveTeachersBtn.addEventListener('click', handleSaveTeacherSelection);

    var search = $('studentTeacherSearch');
    if (search) search.addEventListener('input', function () { renderTeacherSelection(); });

    var refreshBtn = $('studentRefreshTimetableBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', function () { loadStudentDashboard({ force: true }); });

    // Keep selection in sync when checkboxes change
    var list = $('studentTeacherList');
    if (list) list.addEventListener('change', function (e) {
      if (e.target && e.target.classList.contains('teacher-pick-check')) {
        syncSelectionFromUI();
        // live update timetable preview count
        var count = $('studentTimetableCount');
        if (count) count.textContent = getSelectedTeachers().length + (getSelectedTeachers().length === 1 ? ' teacher' : ' teachers');
      }
    });

    // When other nav buttons are used (schedule/admin), app.js will show their views.
    // No extra work needed because app.js showView hides all .view.
  }

  function init() {
    bindEvents();
    // If the page loads with a #student hash, open student area.
    if (location.hash === '#student') {
      if (isLoggedIn()) loadStudentDashboard();
      else showView('studentLoginView');
    }
    // If logged in, gently refresh user/profile in background (non-blocking)
    if (isLoggedIn()) {
      fetchMe().then(function (user) {
        if (user) { state.user = Object.assign({}, state.user || {}, user); setCachedUser(state.user); renderProfile(); }
      }).catch(function () { /* ignore */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();

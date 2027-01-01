
/**
 * DARSLY static app (GitHub Pages compatible)
 * Weekly teacher schedule. No backend/API/tunnel.
 * localStorage only. Admin password gate from config.js (static convenience).
 */
(function () {
  'use strict';

  const CFG = window.DARSLY_CONFIG || {};
  const STORAGE_KEY = CFG.storageKey || 'darsly_teachers_v2';
  const ADMIN_PASSWORD = String(CFG.adminPassword || 'admin123');
  const ADMIN_SESSION_KEY = 'darsly_admin_session_v1';
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const DAY_LABELS = {Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday'};

  const $ = (id) => document.getElementById(id);

  function uid() { return 't_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8); }

  function emptySchedule() {
    const s = {};
    DAYS.forEach(d => { s[d] = { start:'', end:'', off:false }; });
    return s;
  }

  function normalizeSchedule(raw) {
    const base = emptySchedule();
    if (!raw || typeof raw !== 'object') return base;
    // support array format [{day,start,end,off}]
    if (Array.isArray(raw)) {
      raw.forEach(item => {
        if (!item) return;
        const d = String(item.day || '').slice(0,3);
        const key = DAYS.find(x => x.toLowerCase() === d.toLowerCase());
        if (!key) return;
        base[key] = {
          start: String(item.start || item.start_time || '').slice(0,5),
          end: String(item.end || item.end_time || '').slice(0,5),
          off: !!item.off || !!item.day_off
        };
      });
      return base;
    }
    DAYS.forEach(d => {
      const v = raw[d] || raw[DAY_LABELS[d]] || raw[d.toLowerCase()] || null;
      if (v && typeof v === 'object') {
        base[d] = {
          start: String(v.start || v.start_time || v.from || '').slice(0,5),
          end: String(v.end || v.end_time || v.to || '').slice(0,5),
          off: !!v.off || !!v.day_off || !!v.closed
        };
      } else if (typeof v === 'string') {
        // "09:00-15:00" or "off"
        const s = v.trim();
        if (/^off|day off|closed$/i.test(s)) base[d] = {start:'',end:'',off:true};
        else {
          const m = s.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
          if (m) base[d] = {start:m[1], end:m[2], off:false};
        }
      }
    });
    return base;
  }

  function normalizeTeacher(t) {
    if (!t || typeof t !== 'object') return null;
    const name = String(t.name || '').trim();
    if (!name) return null;
    const notes = String(t.notes || t.note || '').trim();
    let schedule = null;
    if (t.schedule && typeof t.schedule === 'object') schedule = normalizeSchedule(t.schedule);
    else if (t.working_hours && typeof t.working_hours === 'object') schedule = normalizeSchedule(t.working_hours);
    else if (t.days && typeof t.days === 'object') schedule = normalizeSchedule(t.days);

    // backward compat: old working_time string
    const legacy = String(t.working_time || t.workingTime || '').trim();
    if (!schedule) {
      schedule = emptySchedule();
      // try to parse legacy lines like "Sun 09:00-12:00" or "Sunday 09:00-12:00"
      if (legacy) {
        let parsedAny = false;
        legacy.split(/\n+/).forEach(line => {
          const l = line.trim();
          if (!l) return;
          const m = l.match(/^(Sun(?:day)?|Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?)\s*[:\-]?\s*(off|day off|closed|(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2}))$/i);
          if (m) {
            const key = DAYS.find(d => d.toLowerCase() === m[1].slice(0,3).toLowerCase());
            if (!key) return;
            if (/off|day off|closed/i.test(m[2])) { schedule[key] = {start:'',end:'',off:true}; parsedAny=true; }
            else if (m[3] && m[4]) { schedule[key] = {start:m[3].padStart(5,'0'), end:m[4].padStart(5,'0'), off:false}; parsedAny=true; }
          }
        });
        if (!parsedAny) {
          // can't parse - store as note/legacy on all days? Better keep as __legacy
          schedule.__legacy = legacy;
        }
      }
    } else if (legacy && !schedule.__legacy) {
      // keep none
    }
    return { id: String(t.id || uid()), name, notes, schedule, legacy: legacy || (schedule && schedule.__legacy) || '' };
  }

  function loadTeachers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeTeacher).filter(Boolean);
    } catch { return []; }
  }

  function saveTeachers(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.map(t => ({
        id: t.id, name: t.name, notes: t.notes || '', schedule: serializeSchedule(t.schedule)
      }))));
    } catch (e) { console.warn('Could not save teachers:', e); }
  }

  let useApiTeachers = false;

  async function refreshTeachersFromApi(opts) {
    const options = opts || {};
    // Static-first (GitHub Pages). Only try API when an explicit apiBase is configured.
    if (!API_BASE) {
      if (!options.keepExistingOnFail) teachers = loadTeachers();
      useApiTeachers = false;
      return { ok: false, source: 'local', error: 'static mode' };
    }
    try {
      const data = await apiFetch('/api/teachers', { method: 'GET' });
      const raw = Array.isArray(data) ? data : (Array.isArray(data && data.teachers) ? data.teachers : null);
      if (!raw) throw new Error('Invalid teachers response');
      teachers = raw.map(normalizeTeacher).filter(Boolean);
      useApiTeachers = true;
      return { ok: true, source: 'api' };
    } catch (err) {
      // fallback to localStorage (static mode / backend not ready)
      if (!options.keepExistingOnFail) teachers = loadTeachers();
      useApiTeachers = false;
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  function serializeSchedule(schedule) {
    const out = {};
    DAYS.forEach(d => {
      const v = (schedule && schedule[d]) || {start:'',end:'',off:false};
      out[d] = { start: v.start || '', end: v.end || '', off: !!v.off };
    });
    return out;
  }

  function hasAnyTime(t) {
    const s = t.schedule || {};
    if (s.__legacy) return true;
    return DAYS.some(d => {
      const v = s[d]; return v && !v.off && v.start && v.end;
    }) || DAYS.some(d => { const v=s[d]; return v && v.off; });
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }

  function fmtDayTime(day, schedule) {
    const v = (schedule || {})[day];
    if (!v) return '<span class="time-off">Day off</span>';
    if (v.off) return '<span class="time-off">Day off</span>';
    if (v.start && v.end) return `<span class="time-range">${escapeHtml(v.start)} - ${escapeHtml(v.end)}</span>`;
    if (v.start || v.end) return `<span class="time-range">${escapeHtml(v.start || '?')} - ${escapeHtml(v.end || '?')}</span>`;
    return '<span class="time-off">Day off</span>';
  }

  function legacySummary(t) {
    const leg = t.legacy || (t.schedule && t.schedule.__legacy) || '';
    return leg ? escapeHtml(leg) : '';
  }

  // ---------- state ----------
  let teachers = loadTeachers();
  let editingId = null;

  function isAdmin() { try { return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1'; } catch { return window.__darsly_admin === true; } }
  function setAdmin(v) {
    window.__darsly_admin = !!v;
    try {
      if (v) sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
      else sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch (e) { /* storage blocked */ }
  }

  // ---------- routing/views ----------
  function showView(name) {
    const map = {
      schedule: 'scheduleView',
      login: 'adminLoginView',
      admin: 'adminView',
      student: 'studentLoginView',
      studentLogin: 'studentLoginView',
      studentRegister: 'studentRegisterView',
      studentApp: 'studentAppView'
    };
    // Hide all views (including student views added by student.js)
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const targetId = map[name] || name;
    const target = $(targetId);
    if (target && target.classList.contains('view')) {
      target.classList.add('active');
    } else {
      const fallback = $('scheduleView');
      if (fallback) fallback.classList.add('active');
    }
    const logoutBtn = $('logoutAdminBtn');
    if (logoutBtn) logoutBtn.classList.toggle('hidden', !isAdmin());
    const navAdminBtn = $('navAdminBtn');
    if (navAdminBtn) navAdminBtn.textContent = isAdmin() ? 'Admin panel' : 'Admin';
    clearMessage();
  }

  async function goAdmin() {
    if (isAdmin()) {
      renderAdmin();
      showView('admin');
      showAdminPanel('schedules');
      const r = await refreshTeachersFromApi({ keepExistingOnFail: true });
      if (r.ok) renderAdmin();
    } else {
      showView('login');
    }
  }

  function showMessage(text, type) {
    const el = $('globalMessage'); if (!el) return;
    el.textContent = text;
    el.className = 'global-message ' + (type === 'error' ? 'global-message-error' : 'global-message-success');
    el.classList.remove('hidden');
    clearTimeout(showMessage._t);
    showMessage._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }
  function clearMessage() { const el=$('globalMessage'); if(!el) return; el.textContent=''; el.className='global-message hidden'; }

  // ---------- rendering ----------
  function filteredTeachers(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return teachers.slice();
    return teachers.filter(t => {
      if (t.name.toLowerCase().includes(q)) return true;
      if ((t.notes||'').toLowerCase().includes(q)) return true;
      const s = t.schedule || {};
      if ((s.__legacy||'').toLowerCase().includes(q)) return true;
      return DAYS.some(d => { const v=s[d]; if(!v) return false; return (v.start||'').includes(q) || (v.end||'').includes(q); });
    });
  }

  function renderPublic() {
    const body = $('publicTeachersBody'); if (!body) return;
    const q = $('publicSearch') ? $('publicSearch').value : '';
    const list = filteredTeachers(q);
    const c = $('publicCount'); if (c) c.textContent = teachers.length + (teachers.length === 1 ? ' teacher' : ' teachers');

    if (list.length === 0) {
      const msg = teachers.length === 0
        ? 'No teachers have been added yet. Please check back later.'
        : 'No teachers match your search.';
      body.innerHTML = `<tr><td colspan="8" class="empty-cell">${escapeHtml(msg)}</td></tr>`;
      return;
    }

    body.innerHTML = list.map(t => {
      const leg = legacySummary(t);
      const note = t.notes ? `<div class="teacher-note">${escapeHtml(t.notes)}</div>` : '';
      const nameCell = `<div class="teacher-name">${escapeHtml(t.name)}</div>${note}${leg ? `<div class="teacher-note">${leg}</div>` : ''}`;
      const dayCells = DAYS.map(d => `<td class="day-cell" data-label="${DAY_LABELS[d]}">${fmtDayTime(d, t.schedule)}</td>`).join('');
      return `<tr><td class="teacher-cell" data-label="Teacher">${nameCell}</td>${dayCells}</tr>`;
    }).join('');
  }

  function renderAdmin() {
    const body = $('adminTeachersBody'); if (!body) return;
    const q = $('adminSearch') ? $('adminSearch').value : '';
    const list = filteredTeachers(q);
    const c = $('adminCount'); if (c) c.textContent = teachers.length + (teachers.length === 1 ? ' teacher' : ' teachers');

    if (list.length === 0) {
      const msg = teachers.length === 0 ? 'No teachers added yet.' : 'No teachers match your search.';
      body.innerHTML = `<tr><td colspan="9" class="empty-cell">${escapeHtml(msg)}</td></tr>`;
      return;
    }

    body.innerHTML = list.map(t => {
      const note = t.notes ? `<div class="teacher-note">${escapeHtml(t.notes)}</div>` : '';
      const nameCell = `<div class="teacher-name">${escapeHtml(t.name)}</div>${note}`;
      const dayCells = DAYS.map(d => `<td class="day-cell" data-label="${DAY_LABELS[d]}">${fmtDayTime(d, t.schedule)}</td>`).join('');
      return `<tr>
        <td class="teacher-cell" data-label="Teacher">${nameCell}</td>
        ${dayCells}
        <td class="col-actions" data-label="Actions">
          <div class="table-actions">
            <button type="button" class="btn btn-sm btn-secondary" data-action="edit" data-id="${escapeHtml(t.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${escapeHtml(t.id)}">Delete</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function renderAll() { renderPublic(); if (isAdmin()) renderAdmin(); }

  // ---------- admin tabs / students & presence (API-backed when available) ----------
  const API_BASE = String((CFG.apiBase || '')).replace(/\/$/, '');

  function apiUrl(path) {
    if (!path.startsWith('/')) path = '/' + path;
    return API_BASE ? (API_BASE + path) : path;
  }

  function getAuthToken() {
    try {
      return localStorage.getItem('darsly_auth_token')
        || localStorage.getItem('darsly_token')
        || localStorage.getItem('token')
        || '';
    } catch { return ''; }
  }

  async function apiFetch(path, opts) {
    const token = getAuthToken();
    const headers = { 'Accept': 'application/json', ...(opts && opts.headers ? opts.headers : {}) };
    if (token && !headers['Authorization']) headers['Authorization'] = 'Bearer ' + token;
    const res = await fetch(apiUrl(path), {
      headers,
      credentials: 'same-origin',
      ...opts
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    if (!res.ok) {
      const msg = (data && (data.error || data.message)) || ('Request failed (' + res.status + ')');
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function showAdminPanel(name) {
    const sched = $('adminSchedulesPanel');
    const studs = $('adminStudentsPanel');
    const tabSched = $('adminTabSchedules');
    const tabStud = $('adminTabStudents');
    const showStudents = name === 'students';
    if (sched) sched.classList.toggle('hidden', showStudents);
    if (studs) studs.classList.toggle('hidden', !showStudents);
    if (tabSched) {
      tabSched.classList.toggle('is-active', !showStudents);
      tabSched.classList.toggle('btn-secondary', !showStudents);
      tabSched.classList.toggle('btn-ghost', showStudents);
      tabSched.setAttribute('aria-selected', String(!showStudents));
    }
    if (tabStud) {
      tabStud.classList.toggle('is-active', showStudents);
      tabStud.classList.toggle('btn-secondary', showStudents);
      tabStud.classList.toggle('btn-ghost', !showStudents);
      tabStud.setAttribute('aria-selected', String(showStudents));
    }
    if (showStudents) loadAdminStudents();
  }

  function normalizeStudentRow(s) {
    if (!s || typeof s !== 'object') return null;
    const name = String(s.name || s.full_name || s.student_name || '').trim();
    const email = String(s.email || '').trim();
    const qrNumber = String(s.qr_number || s.student_qr_number || s.qr || s.qr_code || '').trim();
    const bio = String(s.bio || s.profile_bio || '').trim();
    const profilePic = String(s.profile_picture || s.profile_picture_url || s.avatar_url || s.photo_url || '').trim();
    const qrImage = String(s.qr_image || s.qr_image_url || s.qr_picture || s.qr_photo_url || '').trim();
    const presenceStatus = String(s.presence_status || s.status || (s.present === true ? 'present' : (s.present === false ? 'absent' : '')) || '').trim();
    const lastSeen = String(s.last_registered_at || s.last_presence_at || s.presence_time || s.updated_at || '').trim();
    if (!name && !email && !qrNumber) return null;
    return { id: s.id, name, email, qrNumber, bio, profilePic, qrImage, presenceStatus, lastSeen, raw: s };
  }

  function presenceBadge(status) {
    const s = String(status || '').toLowerCase();
    if (!s) return '<span class="muted">Unknown</span>';
    if (s.includes('present') || s === 'registered' || s === 'checked_in') return '<span class="badge badge-ok">Present</span>';
    if (s.includes('absent') || s === 'not_registered') return '<span class="badge badge-warn">Not registered</span>';
    return `<span class="badge">${escapeHtml(status)}</span>`;
  }

  function renderAdminStudents(list, meta) {
    const body = $('adminStudentsBody');
    const count = $('adminStudentsCount');
    const statusEl = $('adminStudentsStatus');
    if (count) count.textContent = list.length + (list.length === 1 ? ' student' : ' students');
    if (statusEl) statusEl.textContent = meta && meta.message ? meta.message : '';
    if (!body) return;
    if (!list.length) {
      const msg = (meta && meta.emptyMessage) || 'No student data found.';
      body.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHtml(msg)}</td></tr>`;
      return;
    }
    const q = String(($('adminStudentSearch') && $('adminStudentSearch').value) || '').trim().toLowerCase();
    const filtered = !q ? list : list.filter(s => {
      return (s.name||'').toLowerCase().includes(q)
        || (s.email||'').toLowerCase().includes(q)
        || (s.qrNumber||'').toLowerCase().includes(q)
        || (s.bio||'').toLowerCase().includes(q)
        || (s.presenceStatus||'').toLowerCase().includes(q);
    });
    if (!filtered.length) {
      body.innerHTML = `<tr><td colspan="6" class="empty-cell">No students match your search.</td></tr>`;
      return;
    }
    body.innerHTML = filtered.map(s => {
      const avatar = s.profilePic
        ? `<img class="avatar-sm" src="${escapeHtml(s.profilePic)}" alt="${escapeHtml(s.name || 'Student')} profile picture" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="avatar-sm avatar-fallback" aria-hidden="true" style="display:none">${escapeHtml((s.name||'?').trim().charAt(0).toUpperCase() || '?')}</div>`
        : `<div class="avatar-sm avatar-fallback" aria-hidden="true">${escapeHtml((s.name||'?').trim().charAt(0).toUpperCase() || '?')}</div>`;
      const nameCell = `<div class="student-cell">
        ${avatar}
        <div>
          <div class="teacher-name">${escapeHtml(s.name || 'Unnamed student')}</div>
          <div class="teacher-note">${escapeHtml(s.email || '')}</div>
        </div>
      </div>`;
      const bio = s.bio ? escapeHtml(s.bio) : '<span class="muted">-</span>';
      const qr = s.qrNumber ? `<code>${escapeHtml(s.qrNumber)}</code>` : '<span class="muted">Not set</span>';
      const qrImg = s.qrImage
        ? `<a href="${escapeHtml(s.qrImage)}" target="_blank" rel="noopener" class="qr-thumb-link"><img class="qr-thumb" src="${escapeHtml(s.qrImage)}" alt="QR image for ${escapeHtml(s.name || 'student')}" loading="lazy" onerror="this.outerHTML='<span class=\'muted\'>Image unavailable</span>'"></a>`
        : '<span class="muted">No image</span>';
      const presence = presenceBadge(s.presenceStatus);
      const last = s.lastSeen ? escapeHtml(s.lastSeen) : '<span class="muted">-</span>';
      return `<tr>
        <td data-label="Student">${nameCell}</td>
        <td class="bio-cell" data-label="Bio">${bio}</td>
        <td data-label="QR number">${qr}</td>
        <td data-label="QR image">${qrImg}</td>
        <td data-label="Presence">${presence}</td>
        <td data-label="Last registered">${last}</td>
      </tr>`;
    }).join('');
  }

  let _adminStudentsCache = [];

  function readLocalStudents() {
    // Static/GitHub Pages mode: student accounts are stored in localStorage.
    // Support a few likely key names used by student-auth implementations.
    const keys = [
      'darsly_students',
      'darsly_users',
      'darsly_accounts',
      'darsly_student_accounts',
      'darsly_auth_users'
    ];
    let list = [];
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const arr = Array.isArray(parsed) ? parsed
          : (parsed && Array.isArray(parsed.students) ? parsed.students
          : (parsed && Array.isArray(parsed.users) ? parsed.users : null));
        if (Array.isArray(arr) && arr.length) { list = arr; break; }
      } catch (e) { /* ignore */ }
    }

    // Also merge single-profile records saved by student UI (common pattern)
    const profileKeys = ['darsly_student_profile', 'darsly_profile', 'darsly_student_user'];
    const seen = new Set();
    const merged = [];
    function add(item) {
      const n = normalizeStudentRow(item);
      if (!n) return;
      const k = String(n.id || n.email || n.name || n.qrNumber || JSON.stringify(n.raw)).toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      merged.push(n);
    }
    list.forEach(add);
    // If no account list, try per-user profile objects
    if (merged.length === 0) {
      for (const key of profileKeys) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) add(parsed);
        } catch (e) {}
      }
    }
    // Attach presence info from localStorage if present
    try {
      const presRaw = localStorage.getItem('darsly_presence') || localStorage.getItem('darsly_presence_logs') || localStorage.getItem('darsly_checkins');
      if (presRaw) {
        const pres = JSON.parse(presRaw);
        const arr = Array.isArray(pres) ? pres : (pres && Array.isArray(pres.items) ? pres.items : []);
        const byId = new Map();
        arr.forEach(p => {
          if (!p || typeof p !== 'object') return;
          const id = String(p.student_id || p.user_id || p.id || p.email || p.username || '');
          const prev = byId.get(id);
          const ts = String(p.created_at || p.time || p.timestamp || p.last_registered_at || '');
          if (!prev || ts >= (prev.ts || '')) byId.set(id, { status: p.status || p.presence_status || (p.present ? 'present' : ''), ts });
        });
        merged.forEach(s => {
          const k = String(s.id || s.email || s.name || '');
          const hit = byId.get(k) || byId.get(String(s.id || '')) || byId.get(String(s.email || ''));
          if (hit) {
            if (!s.presenceStatus) s.presenceStatus = hit.status || 'registered';
            if (!s.lastSeen) s.lastSeen = hit.ts || '';
          }
        });
      }
    } catch (e) {}

    // Ensure QR image/number from common local profile storage shapes
    merged.forEach(s => {
      if (s.qrImage && s.qrImage.startsWith('data:')) { /* ok */ }
    });
    return merged;
  }

  async function loadAdminStudents() {
    const statusEl = $('adminStudentsStatus');
    if (statusEl) statusEl.textContent = 'Loading students...';

    // Static/localStorage first (GitHub Pages direction)
    const local = readLocalStudents();
    if (local.length > 0) {
      _adminStudentsCache = local;
      renderAdminStudents(local, { message: 'Loaded from local browser storage (static mode).' });
      return;
    }

    // Optional API fallback only when explicitly configured (dev mode)
    if (API_BASE) {
      const candidates = [
        '/api/admin/students',
        '/api/admin/students/presence',
        '/api/students',
        '/api/admin/users'
      ];
      for (const path of candidates) {
        try {
          const data = await apiFetch(path, { method: 'GET' });
          const rawList = Array.isArray(data) ? data
            : (Array.isArray(data && data.students) ? data.students
            : (Array.isArray(data && data.users) ? data.users
            : (Array.isArray(data && data.items) ? data.items : [])));
          const list = rawList.map(normalizeStudentRow).filter(Boolean);
          _adminStudentsCache = list;
          renderAdminStudents(list, { message: `Loaded from ${path}.` });
          return;
        } catch (err) {
          if (err && err.status === 404) continue;
          _adminStudentsCache = [];
          renderAdminStudents([], { message: '', emptyMessage: 'No local student data found. (API unavailable: ' + (err.message || 'error') + ')' });
          return;
        }
      }
    }
    _adminStudentsCache = [];
    renderAdminStudents([], {
      message: 'Static mode: no backend required.',
      emptyMessage: 'No student accounts found in this browser yet. Student accounts/profiles will appear here after students register on this device.'
    });
  }

  // ---------- form ----------
  function resetTeacherForm() {
    editingId = null;
    const form = $('teacherForm');
    if (form) form.reset();
    const idInput = form ? form.querySelector('input[name="id"]') : null;
    if (idInput) idInput.value = '';
    const title = $('teacherFormTitle');
    if (title) title.textContent = 'Add teacher';
    const saveBtn = $('teacherSaveBtn');
    if (saveBtn) saveBtn.textContent = 'Save teacher';
    const cancelBtn = $('teacherCancelBtn');
    if (cancelBtn) cancelBtn.classList.add('hidden');
    const err = $('teacherFormError');
    if (err) { err.textContent = ''; err.classList.remove('visible'); }
    // reset day inputs (default: day off, admin picks working days)
    DAYS.forEach(d => setDayInputs(d, {start:'',end:'',off:true}));
  }

  function getDayInputs(day) {
    const form = $('teacherForm'); if (!form) return {start:'',end:'',off:false};
    const start = form.querySelector(`[name="${day}_start"]`);
    const end = form.querySelector(`[name="${day}_end"]`);
    const off = form.querySelector(`[name="${day}_off"]`);
    const startVal = start ? start.value : '';
    const endVal = end ? end.value : '';
    const offChecked = off ? !!off.checked : false;
    // If both times are set, treat as working day even if "off" was left checked.
    const isOff = offChecked && !(startVal && endVal);
    return { start: startVal, end: endVal, off: isOff };
  }

  function setDayInputs(day, v) {
    const form = $('teacherForm'); if (!form) return;
    const start = form.querySelector(`[name="${day}_start"]`);
    const end = form.querySelector(`[name="${day}_end"]`);
    const off = form.querySelector(`[name="${day}_off"]`);
    if (start) start.value = v && v.start ? v.start : '';
    if (end) end.value = v && v.end ? v.end : '';
    if (off) off.checked = !!(v && v.off);
    syncDayDisabled(day);
  }

  function syncDayDisabled(day) {
    const form = $('teacherForm'); if (!form) return;
    const off = form.querySelector(`[name="${day}_off"]`);
    const start = form.querySelector(`[name="${day}_start"]`);
    const end = form.querySelector(`[name="${day}_end"]`);
    const row = form.querySelector(`.schedule-editor-row[data-day="${day}"]`);
    const isOff = off && off.checked;
    if (start) { start.disabled = isOff; }
    if (end) { end.disabled = isOff; }
    if (row) row.classList.toggle('is-off', isOff);
  }

  function readScheduleFromForm() {
    const schedule = {};
    DAYS.forEach(d => { schedule[d] = getDayInputs(d); });
    return schedule;
  }

  function fillFormFromTeacher(t) {
    const form = $('teacherForm'); if (!form) return;
    form.querySelector('input[name="id"]').value = t.id;
    form.querySelector('input[name="name"]').value = t.name || '';
    const notes = form.querySelector('input[name="notes"]');
    if (notes) notes.value = t.notes || '';
    const s = t.schedule || emptySchedule();
    DAYS.forEach(d => setDayInputs(d, s[d] || {start:'',end:'',off:false}));
  }

  function startEdit(id) {
    const t = teachers.find(x => x.id === id);
    if (!t) return;
    editingId = id;
    fillFormFromTeacher(t);
    const title = $('teacherFormTitle'); if (title) title.textContent = 'Edit teacher';
    const saveBtn = $('teacherSaveBtn'); if (saveBtn) saveBtn.textContent = 'Update teacher';
    const cancelBtn = $('teacherCancelBtn'); if (cancelBtn) cancelBtn.classList.remove('hidden');
    const err = $('teacherFormError'); if (err) { err.textContent=''; err.classList.remove('visible'); }
    const name = $('teacherForm') ? $('teacherForm').querySelector('input[name="name"]') : null;
    if (name) name.focus();
    showView('admin');
  }

  function validateSchedule(schedule) {
    for (const d of DAYS) {
      const v = schedule[d] || {};
      if (v.off) continue;
      if ((v.start && !v.end) || (!v.start && v.end)) {
        return `Please set both start and end time for ${DAY_LABELS[d]}, or mark it as day off.`;
      }
      if (v.start && v.end && v.start >= v.end) {
        return `End time must be after start time for ${DAY_LABELS[d]}.`;
      }
    }
    return '';
  }

  async function upsertTeacher(payload) {
    const name = String(payload.name || '').trim();
    const notes = String(payload.notes || '').trim();
    const schedule = payload.schedule || emptySchedule();
    if (!name) return { ok:false, error:'Teacher name is required.' };

    const schedErr = validateSchedule(schedule);
    if (schedErr) return { ok:false, error:schedErr };

    const hasAny = DAYS.some(d => { const v=schedule[d]||{}; return !v.off && v.start && v.end; });
    if (!hasAny) {
      return { ok:false, error:'Please set working time for at least one day: uncheck "Day off", then enter start and end time.' };
    }

    const body = { name, notes, schedule: serializeSchedule(schedule) };

    // Use backend API only when explicitly configured; default is static/localStorage.
    if (API_BASE || useApiTeachers) {
      try {
        if (editingId) {
          const data = await apiFetch('/api/admin/teachers/' + encodeURIComponent(editingId), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          const saved = normalizeTeacher((data && (data.teacher || data)) || { ...body, id: editingId });
          const idx = teachers.findIndex(t => String(t.id) === String(editingId));
          if (idx !== -1) teachers[idx] = saved || { ...teachers[idx], ...body, schedule };
          useApiTeachers = true;
          return { ok:true, message:'Teacher updated.' };
        } else {
          const data = await apiFetch('/api/admin/teachers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          const saved = normalizeTeacher((data && (data.teacher || data)) || { ...body, id: uid() });
          if (saved) teachers.push(saved);
          useApiTeachers = true;
          return { ok:true, message:'Teacher added.' };
        }
      } catch (err) {
        if (err && err.status === 404) {
          // endpoint missing -> fall through to localStorage
        } else if (err && err.status && [400,401,403,409,422].includes(err.status)) {
          return { ok:false, error: err.message || 'Could not save teacher.' };
        } else if (useApiTeachers) {
          return { ok:false, error: err.message || 'Could not save teacher.' };
        }
        // network/other error in optional API mode -> fall through to localStorage
      }
    }

    // Static/localStorage mode (default for GitHub Pages)
    if (editingId) {
      const idx = teachers.findIndex(t => String(t.id) === String(editingId));
      if (idx === -1) return { ok:false, error:'Teacher not found.' };
      teachers[idx] = { ...teachers[idx], name, notes, schedule };
      saveTeachers(teachers);
      return { ok:true, message:'Teacher updated.' };
    }
    teachers.push({ id: uid(), name, notes, schedule, legacy:'' });
    saveTeachers(teachers);
    return { ok:true, message:'Teacher added.' };
  }

  async function deleteTeacher(id) {
    const t = teachers.find(x => String(x.id) === String(id)); if (!t) return;
    const ok = window.confirm(`Delete "${t.name}" from the schedule?`);
    if (!ok) return;
    if (API_BASE || useApiTeachers) {
      try {
        await apiFetch('/api/admin/teachers/' + encodeURIComponent(id), { method: 'DELETE' });
        teachers = teachers.filter(x => String(x.id) !== String(id));
        useApiTeachers = true;
        if (String(editingId) === String(id)) resetTeacherForm();
        renderAll();
        showMessage('Teacher deleted.', 'success');
        return;
      } catch (err) {
        if (err && err.status && err.status !== 404) {
          if (useApiTeachers || [400,401,403,500].includes(err.status)) {
            showMessage('Delete failed: ' + (err.message || 'error'), 'error');
            return;
          }
        }
        // fallback to localStorage
      }
    }
    teachers = teachers.filter(x => String(x.id) !== String(id));
    saveTeachers(teachers);
    if (String(editingId) === String(id)) resetTeacherForm();
    renderAll();
    showMessage('Teacher deleted.', 'success');
  }

  // ---------- events ----------
  function bindEvents() {
    const navScheduleBtn = $('navScheduleBtn');
    if (navScheduleBtn) navScheduleBtn.addEventListener('click', () => { showView('schedule'); renderPublic(); });

    const navAdminBtn = $('navAdminBtn');
    if (navAdminBtn) navAdminBtn.addEventListener('click', goAdmin);

    const logoutBtn = $('logoutAdminBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => {
      setAdmin(false); resetTeacherForm(); showView('schedule'); showMessage('Admin logged out.', 'success');
    });

    const loginForm = $('adminLoginForm');
    if (loginForm) loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = $('adminLoginError'); if (err) { err.textContent=''; err.classList.remove('visible'); }
      const pw = (new FormData(loginForm).get('password') || '').toString().trim();
      if (!pw) { if (err) { err.textContent='Password is required.'; err.classList.add('visible'); } return; }
      if (pw !== ADMIN_PASSWORD) { if (err) { err.textContent='Incorrect password. Default password is admin123 (change in config.js).'; err.classList.add('visible'); } return; }
      setAdmin(true); loginForm.reset(); renderAdmin(); showView('admin'); showAdminPanel('schedules'); showMessage('Admin access granted.', 'success');
    });

    const teacherForm = $('teacherForm');
    if (teacherForm) teacherForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('teacherFormError'); if (err) { err.textContent=''; err.classList.remove('visible'); }
      const fd = new FormData(teacherForm);
      const saveBtn = $('teacherSaveBtn');
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving...'; }
      try {
        const result = await upsertTeacher({ name: fd.get('name'), notes: fd.get('notes'), schedule: readScheduleFromForm() });
        if (!result.ok) { if (err) { err.textContent = result.error; err.classList.add('visible'); } return; }
        resetTeacherForm(); renderAll(); showMessage(result.message, 'success');
      } finally {
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = editingId ? 'Update teacher' : 'Save teacher'; }
      }
    });

    const cancelBtn = $('teacherCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetTeacherForm);

    const adminBody = $('adminTeachersBody');
    if (adminBody) adminBody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]'); if (!btn) return;
      const id = btn.getAttribute('data-id'); const action = btn.getAttribute('data-action');
      if (action === 'edit') startEdit(id);
      if (action === 'delete') deleteTeacher(id);
    });

    const publicSearch = $('publicSearch');
    if (publicSearch) publicSearch.addEventListener('input', renderPublic);
    const adminSearch = $('adminSearch');
    if (adminSearch) adminSearch.addEventListener('input', renderAdmin);

    const adminTabSchedules = $('adminTabSchedules');
    if (adminTabSchedules) adminTabSchedules.addEventListener('click', () => showAdminPanel('schedules'));
    const adminTabStudents = $('adminTabStudents');
    if (adminTabStudents) adminTabStudents.addEventListener('click', () => showAdminPanel('students'));
    const refreshStudentsBtn = $('refreshStudentsBtn');
    if (refreshStudentsBtn) refreshStudentsBtn.addEventListener('click', () => loadAdminStudents());
    const adminStudentSearch = $('adminStudentSearch');
    if (adminStudentSearch) adminStudentSearch.addEventListener('input', () => renderAdminStudents(_adminStudentsCache, { message: $('adminStudentsStatus') ? $('adminStudentsStatus').textContent : '' }));

    // day off toggles
    DAYS.forEach(d => {
      const form = $('teacherForm'); if (!form) return;
      const off = form.querySelector(`[name="${d}_off"]`);
      if (off) off.addEventListener('change', () => syncDayDisabled(d));
    });

    const copyBtn = $('copyWeekdaysBtn');
    if (copyBtn) copyBtn.addEventListener('click', () => {
      const form = $('teacherForm'); if (!form) return;
      const sun = { start: form.querySelector('[name="Sun_start"]')?.value || '', end: form.querySelector('[name="Sun_end"]')?.value || '', off: !!form.querySelector('[name="Sun_off"]')?.checked };
      ['Mon','Tue','Wed','Thu'].forEach((d) => {
        const s = form.querySelector(`[name="${d}_start"]`); if (s) s.value = sun.start;
        const e = form.querySelector(`[name="${d}_end"]`); if (e) e.value = sun.end;
        const o = form.querySelector(`[name="${d}_off"]`); if (o) o.checked = sun.off;
        syncDayDisabled(d);
      });
      showMessage('Sunday hours copied to Monday–Thursday.', 'success');
    });

    const clearBtn = $('clearScheduleBtn');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      const form = $('teacherForm'); if (!form) return;
      DAYS.forEach((d) => {
        const s = form.querySelector(`[name="${d}_start"]`); if (s) s.value = '';
        const e = form.querySelector(`[name="${d}_end"]`); if (e) e.value = '';
        const o = form.querySelector(`[name="${d}_off"]`); if (o) o.checked = true;
        syncDayDisabled(d);
      });
      showMessage('All days cleared.', 'success');
    });

    const exportBtn = $('exportTeachersBtn');
    if (exportBtn) exportBtn.addEventListener('click', () => {
      const data = JSON.stringify(teachers.map(t => ({ id: t.id, name: t.name, notes: t.notes || '', schedule: serializeSchedule(t.schedule) })), null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'darsly-teachers.json';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      showMessage('Teachers exported.', 'success');
    });

    const importBtn = $('importTeachersBtn');
    const importFile = $('importTeachersFile');
    if (importBtn && importFile) {
      importBtn.addEventListener('click', () => importFile.click());
      importFile.addEventListener('change', async () => {
        const file = importFile.files && importFile.files[0];
        importFile.value = '';
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          if (!Array.isArray(parsed)) throw new Error('JSON must be an array');
          const imported = parsed.map(normalizeTeacher).filter(Boolean);
          if (imported.length === 0) { showMessage('No valid teachers found in file.', 'error'); return; }
          const replace = confirm(`Import ${imported.length} teacher(s).\n\nOK = replace current list.\nCancel = merge (add/update by id).`);
          if (replace) {
            teachers = imported;
          } else {
            const byId = new Map(teachers.map(t => [t.id, t]));
            imported.forEach(t => { byId.set(t.id, t); });
            teachers = Array.from(byId.values());
          }
          saveTeachers(teachers);
          renderAll();
          showMessage(`Imported ${imported.length} teacher(s).`, 'success');
        } catch (err) {
          showMessage('Import failed: ' + (err && err.message ? err.message : 'invalid file'), 'error');
        }
      });
    }
  }

  // ---------- init ----------
  async function init() {
    bindEvents();
    resetTeacherForm();
    await refreshTeachersFromApi();
    renderPublic();
    showView('schedule');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/**
 * SCHEDULE_API (static): schedule/selection helpers.
 * - Source of truth for teachers: localStorage (DARSLY_CONFIG.storageKey / darsly_teachers_v2)
 * - Student selections are stored per student account in darsly_student_accounts_v1 (by STUDENT_UI).
 * This module exposes read-only helpers for timetable/selection consistency.
 */
(function () {
  'use strict';
  var CFG = window.DARSLY_CONFIG || {};
  var TEACHERS_KEY = CFG.storageKey || 'darsly_teachers_v2';
  var ACCOUNTS_KEY = 'darsly_student_accounts_v1';
  var SESSION_KEY = 'darsly_student_session_v1';
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  function safeJsonParse(raw, fallback) { try { return JSON.parse(raw); } catch (e) { return fallback; } }
  function loadTeachers() {
    var arr = safeJsonParse(localStorage.getItem(TEACHERS_KEY) || '[]', []);
    return Array.isArray(arr) ? arr : [];
  }
  function loadAccounts() {
    var v = safeJsonParse(localStorage.getItem(ACCOUNTS_KEY) || '{}', {});
    return v && typeof v === 'object' ? v : {};
  }
  function getSession() { return safeJsonParse(localStorage.getItem(SESSION_KEY) || 'null', null); }
  function getCurrentStudent() {
    var sess = getSession();
    if (!sess || !sess.username) return null;
    var accounts = loadAccounts();
    return accounts[String(sess.username).toLowerCase()] || null;
  }
  function getSelectedTeacherIdsForCurrentStudent() {
    var acc = getCurrentStudent();
    var ids = (acc && Array.isArray(acc.selectedTeacherIds)) ? acc.selectedTeacherIds : [];
    var out = []; var seen = new Set();
    ids.forEach(function (id) {
      var sid = String(id == null ? '' : id).trim();
      if (!sid || seen.has(sid)) return; seen.add(sid); out.push(sid);
    });
    return out;
  }
  function getCleanSelectedTeacherIdsForCurrentStudent() {
    var teachers = loadTeachers();
    var existing = new Set(teachers.map(function (t) { return String(t && t.id); }));
    return getSelectedTeacherIdsForCurrentStudent().filter(function (id) { return existing.has(String(id)); });
  }
  function getSelectedTeachersForCurrentStudent() {
    var ids = new Set(getCleanSelectedTeacherIdsForCurrentStudent());
    return loadTeachers().filter(function (t) { return ids.has(String(t && t.id)); });
  }
  function getPublicTimetable() {
    return { days: DAYS.slice(), teachers: loadTeachers() };
  }
  function getStudentTimetable() {
    // Clean timetable: ONLY selected teachers.
    return { days: DAYS.slice(), teacherIds: getCleanSelectedTeacherIdsForCurrentStudent(), teachers: getSelectedTeachersForCurrentStudent() };
  }

  window.DARSLY_SCHEDULE = {
    DAYS: DAYS.slice(),
    loadTeachers: loadTeachers,
    getCurrentStudent: getCurrentStudent,
    getSelectedTeacherIdsForCurrentStudent: getSelectedTeacherIdsForCurrentStudent,
    getCleanSelectedTeacherIdsForCurrentStudent: getCleanSelectedTeacherIdsForCurrentStudent,
    getSelectedTeachersForCurrentStudent: getSelectedTeachersForCurrentStudent,
    getPublicTimetable: getPublicTimetable,
    getStudentTimetable: getStudentTimetable
  };
})();

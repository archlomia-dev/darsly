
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.map(t => ({
      id: t.id, name: t.name, notes: t.notes || '', schedule: serializeSchedule(t.schedule)
    }))));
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
    if (!v) return '<span class="time-empty">—</span>';
    if (v.off) return '<span class="time-off">Day off</span>';
    if (v.start && v.end) return `<span class="time-range">${escapeHtml(v.start)} - ${escapeHtml(v.end)}</span>`;
    if (v.start || v.end) return `<span class="time-range">${escapeHtml(v.start || '?')} - ${escapeHtml(v.end || '?')}</span>`;
    return '<span class="time-empty">—</span>';
  }

  function legacySummary(t) {
    const leg = t.legacy || (t.schedule && t.schedule.__legacy) || '';
    return leg ? escapeHtml(leg) : '';
  }

  // ---------- state ----------
  let teachers = loadTeachers();
  let editingId = null;

  function isAdmin() { return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1'; }
  function setAdmin(v) { if (v) sessionStorage.setItem(ADMIN_SESSION_KEY)='1'; else sessionStorage.removeItem(ADMIN_SESSION_KEY); }

  // ---------- routing/views ----------
  function showView(name) {
    const map = { schedule:'scheduleView', login:'adminLoginView', admin:'adminView' };
    Object.values(map).forEach(id => { const el=$(id); if (el) el.classList.toggle('active', id===map[name]); });
    const logoutBtn = $('logoutAdminBtn');
    if (logoutBtn) logoutBtn.classList.toggle('hidden', !isAdmin());
    const navAdminBtn = $('navAdminBtn');
    if (navAdminBtn) navAdminBtn.textContent = isAdmin() ? 'Admin panel' : 'Admin';
    clearMessage();
  }

  function goAdmin() {
    if (isAdmin()) { renderAdmin(); showView('admin'); }
    else { showView('login'); }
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
      const dayCells = DAYS.map(d => `<td class="day-cell">${fmtDayTime(d, t.schedule)}</td>`).join('');
      return `<tr><td class="teacher-cell">${nameCell}</td>${dayCells}</tr>`;
    }).join('');
  }

  function renderAdmin() {
    const body = $('adminTeachersBody'); if (!body) return;
    const q = $('adminSearch') ? $('adminSearch').value : '';
    const list = filteredTeachers(q);

    if (list.length === 0) {
      const msg = teachers.length === 0 ? 'No teachers added yet.' : 'No teachers match your search.';
      body.innerHTML = `<tr><td colspan="9" class="empty-cell">${escapeHtml(msg)}</td></tr>`;
      return;
    }

    body.innerHTML = list.map(t => {
      const note = t.notes ? `<div class="teacher-note">${escapeHtml(t.notes)}</div>` : '';
      const nameCell = `<div class="teacher-name">${escapeHtml(t.name)}</div>${note}`;
      const dayCells = DAYS.map(d => `<td class="day-cell">${fmtDayTime(d, t.schedule)}</td>`).join('');
      return `<tr>
        <td class="teacher-cell">${nameCell}</td>
        ${dayCells}
        <td class="col-actions">
          <div class="table-actions">
            <button type="button" class="btn btn-sm btn-secondary" data-action="edit" data-id="${escapeHtml(t.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${escapeHtml(t.id)}">Delete</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function renderAll() { renderPublic(); if (isAdmin()) renderAdmin(); }

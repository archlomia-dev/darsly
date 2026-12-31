/**
 * DARSLY v0.1 frontend
 * Shared shell + student flows.
 * - AGENT_05: shell/auth/routing/design hooks (baseline)
 * - AGENT_06: student flows (browse/enroll/timetable/enrollments/notifications/announcements)
 * - AGENT_07: admin flows (plug into DarslyAdmin handlers)
 */
(() => {
  'use strict';

  const TOKEN_KEY = 'darsly_token';
  const USER_KEY = 'darsly_user';

  function resolveApiBase() {
    const fromWindow = typeof window.DARSLY_API_BASE === 'string' ? window.DARSLY_API_BASE : '';
    const fromStorage = localStorage.getItem('darsly_api_base') || '';
    const meta = document.querySelector('meta[name="darsly-api-base"]');
    const fromMeta = meta ? (meta.getAttribute('content') || '') : '';
    const host = location.hostname || '';
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';

    // Explicit overrides (query/localStorage) always win.
    let base = (fromStorage || '').trim();
    try {
      const q = new URLSearchParams(location.search);
      const fromQuery = (q.get('api') || '').trim();
      if (fromQuery) {
        base = fromQuery;
        localStorage.setItem('darsly_api_base', fromQuery);
      }
    } catch (_) { /* ignore */ }

    if (!base) {
      // On local Flask dev, default to same-origin unless explicitly overridden.
      // On static hosts (e.g. GitHub Pages), use configured window/meta base.
      if (isLocal) {
        base = '';
      } else {
        base = (fromWindow || fromMeta || '').trim();
      }
    }
    return base.replace(/\/+$/, '');
  }
  const API_BASE = resolveApiBase();

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
    currentView: null,
    classes: [],
    subjects: [],
    teachers: [],
    myEnrollments: [],
    timetable: [],
    notifications: [],
    announcements: [],
    loading: {},
  };

  // ---------- Utilities ----------
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function fmtDay(day) {
    const map = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
    return map[day] || day || '';
  }

  function fmtTime(t) {
    if (!t) return '';
    // expects HH:MM
    return String(t).slice(0, 5);
  }

  function timeRange(start, end) {
    const s = fmtTime(start);
    const e = fmtTime(end);
    if (s && e) return `${s} - ${e}`;
    return s || e || '';
  }

  function showGlobalMessage(text, type = 'info') {
    const el = $('globalMessage');
    if (!el) return;
    el.textContent = text || '';
    el.className = `global-message ${type}`;
    el.classList.toggle('hidden', !text);
    if (text) {
      clearTimeout(showGlobalMessage._t);
      showGlobalMessage._t = setTimeout(() => {
        if (el.textContent === text) el.classList.add('hidden');
      }, 4000);
    }
  }

  function setFormError(id, msg) {
    const el = $(id);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('visible', !!msg);
  }
  function setFormSuccess(id, msg) {
    const el = $(id);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('visible', !!msg);
  }

  function normalizeList(payload, keys) {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === 'object') {
      for (const k of keys) if (Array.isArray(payload[k])) return payload[k];
      // fallback: first array value
      for (const v of Object.values(payload)) if (Array.isArray(v)) return v;
    }
    return [];
  }

  // ---------- API ----------
  // API_BASE is resolved once at app startup (supports ?api=, window.DARSLY_API_BASE, localStorage, meta).

  function isStaticHostWithoutApi() {
    const host = location.hostname || '';
    const staticHost = host.endsWith('github.io') || host.endsWith('netlify.app') || host.endsWith('vercel.app');
    return staticHost && !API_BASE;
  }

  function staticHostApiMessage() {
    return 'This frontend is running on static hosting without a configured backend API. ' +
      'Set window.DARSLY_API_BASE (or localStorage "darsly_api_base") to your deployed Flask backend URL, then reload.';
  }

  function resolveApiPath(path) {
    if (typeof path !== 'string') return path;
    if (/^https?:\/\//i.test(path)) return path;
    if (API_BASE && path.startsWith('/')) return API_BASE + path;
    return path;
  }

  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const hasBody = options.body !== undefined;
    if (hasBody && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;

    const url = resolveApiPath(path);
    let res;
    try {
      res = await fetch(url, { ...options, headers });
    } catch (e) {
      if (isStaticHostWithoutApi()) throw new Error(staticHostApiMessage());
      throw new Error('Network error. Is the server running?');
    }

    const text = await res.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = { raw: text }; }
    }

    if (!res.ok) {
      if (res.status === 401) {
        // token invalid/expired: clear session but keep message
        clearSession(false);
        showAuthView();
        const msg = (data && (data.error || data.message)) || 'Session expired. Please log in again.';
        setFormError('loginError', msg);
        throw new Error(msg);
      }
      if (isStaticHostWithoutApi() && (res.status === 404 || res.status === 405)) {
        const err = new Error(staticHostApiMessage());
        err.status = res.status;
        err.data = data;
        throw err;
      }
      const msg = (data && (data.error || data.message)) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  const apiGet = (path) => api(path);
  const apiPost = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body ?? {}) });
  const apiPut = (path, body) => api(path, { method: 'PUT', body: JSON.stringify(body ?? {}) });
  const apiPatch = (path, body) => api(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) });
  const apiDel = (path) => api(path, { method: 'DELETE' });

  // ---------- Session ----------
  function saveSession(token, user) {
    state.token = token || '';
    state.user = user || null;
    if (state.token) localStorage.setItem(TOKEN_KEY, state.token);
    else localStorage.removeItem(TOKEN_KEY);
    if (state.user) localStorage.setItem(USER_KEY, JSON.stringify(state.user));
    else localStorage.removeItem(USER_KEY);
  }

  function clearSession(removeStorage = true) {
    state.token = '';
    state.user = null;
    if (removeStorage) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  }

  function isLoggedIn() { return !!(state.token && state.user); }
  function isAdmin() { return state.user?.role === 'admin'; }
  function isStudent() { return state.user?.role === 'student'; }

  // ---------- Auth UI ----------
  function showAuthView() {
    $('authView').classList.remove('hidden');
    $('appShell').classList.add('hidden');
    $('userBadge').classList.add('hidden');
    $('logoutBtn').classList.add('hidden');
    setFormError('loginError', '');
    setFormError('registerError', '');
    // keep register success visible if set
  }

  function showAppShell() {
    $('authView').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
    const badge = $('userBadge');
    badge.classList.remove('hidden');
    $('userBadgeName').textContent = state.user?.name || '';
    const roleEl = $('userBadgeRole');
    const role = state.user?.role || '';
    roleEl.textContent = role;
    roleEl.className = `pill ${role === 'admin' ? 'pill-admin' : 'pill-student'}`;

    // nav visibility by role
    qsa('.nav-item[data-role]').forEach((btn) => {
      const r = btn.getAttribute('data-role');
      btn.classList.toggle('hidden', r !== role);
    });
  }

  function setAuthTab(tab) {
    const login = tab === 'login';
    qsa('.tab[data-auth-tab]').forEach((btn) => {
      const active = btn.getAttribute('data-auth-tab') === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('loginForm').classList.toggle('hidden', !login);
    $('registerForm').classList.toggle('hidden', login);
    setFormError('loginError', '');
    setFormError('registerError', '');
    if (login) setFormSuccess('registerSuccess', '');
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setFormError('loginError', '');
    const form = e.currentTarget;
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || !password) {
      setFormError('loginError', 'Email and password are required.');
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const data = await apiPost('/api/auth/login', { email, password });
      const token = data?.token;
      const user = data?.user;
      if (!token || !user) throw new Error('Invalid login response from server.');
      saveSession(token, user);
      form.reset();
      await enterApp();
    } catch (err) {
      setFormError('loginError', err.message || 'Login failed.');
    } finally {
      submit.disabled = false;
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setFormError('registerError', '');
    setFormSuccess('registerSuccess', '');
    const form = e.currentTarget;
    const name = form.name.value.trim();
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!name || !email || !password) {
      setFormError('registerError', 'Name, email, and password are required.');
      return;
    }
    if (password.length < 6) {
      setFormError('registerError', 'Password must be at least 6 characters.');
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const data = await apiPost('/api/auth/register', { name, email, password });
      const token = data?.token;
      const user = data?.user;
      if (token && user) {
        // auto-login
        saveSession(token, user);
        form.reset();
        await enterApp();
        showGlobalMessage('Account created. Welcome to DARSLY.', 'success');
        return;
      }
      // fallback: ask to login
      form.reset();
      setAuthTab('login');
      setFormSuccess('registerSuccess', 'Account created. You can now log in.');
    } catch (err) {
      setFormError('registerError', err.message || 'Registration failed.');
    } finally {
      submit.disabled = false;
    }
  }

  async function logout() {
    try { await apiPost('/api/auth/logout', {}); } catch { /* ignore */ }
    clearSession(true);
    showAuthView();
    setAuthTab('login');
    showGlobalMessage('You have been logged out.', 'info');
  }

  function showStaticHostNoticeIfNeeded() {
    if (!isStaticHostWithoutApi()) return;
    const msg = staticHostApiMessage();
    setFormError('loginError', msg);
    // Also show a persistent top banner if present
    const banner = document.getElementById('staticHostNotice');
    if (banner) { banner.textContent = msg; banner.classList.remove('hidden'); }
    console.warn('[DARSLY] ' + msg);
  }

  async function bootstrap() {
    bindEvents();
    showStaticHostNoticeIfNeeded();
    if (!state.token) {
      showAuthView();
      return;
    }
    try {
      const data = await apiGet('/api/auth/me');
      const user = data?.user || data;
      if (!user || !user.role) throw new Error('Invalid session');
      state.user = user;
      localStorage.setItem(USER_KEY, JSON.stringify(user));
      await enterApp();
    } catch {
      clearSession(true);
      showAuthView();
    }
  }
  // ---------- Routing ----------
  const STUDENT_DEFAULT_VIEW = 'browse';
  const ADMIN_DEFAULT_VIEW = 'admin-dashboard';

  function defaultViewForRole(role) {
    return role === 'admin' ? ADMIN_DEFAULT_VIEW : STUDENT_DEFAULT_VIEW;
  }

  function viewAllowed(view, role) {
    const el = document.querySelector(`.view[data-view-id="${view}"]`) || document.querySelector(`#view-${view}`);
    if (!el) return false;
    const r = el.getAttribute('data-role');
    if (!r) return true;
    return r === role;
  }

  function parseHashView() {
    const h = (location.hash || '').replace(/^#/, '').trim();
    return h || null;
  }

  async function enterApp() {
    showAppShell();
    const role = state.user?.role;
    const requested = parseHashView();
    const target = (requested && viewAllowed(requested, role)) ? requested : defaultViewForRole(role);
    await navigate(target, { replaceHash: true });
    refreshNotifBadge().catch(() => {});
  }

  async function navigate(view, opts = {}) {
    const role = state.user?.role;
    if (!viewAllowed(view, role)) {
      view = defaultViewForRole(role);
    }
    state.currentView = view;

    // update hash
    if (opts.replaceHash) {
      history.replaceState(null, '', `#${view}`);
    } else if (location.hash !== `#${view}`) {
      location.hash = `#${view}`;
    }

    // nav active
    qsa('.nav-item[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });

    // show view
    qsa('.view').forEach((sec) => {
      const id = sec.id.replace(/^view-/, '');
      sec.classList.toggle('active', id === view);
    });

    // close mobile nav
    $('sidebar').classList.remove('open');
    $('mobileNavToggle').setAttribute('aria-expanded', 'false');

    await loadView(view);
  }

  async function loadView(view) {
    // Student views
    switch (view) {
      case 'browse': return loadBrowseView();
      case 'my-timetable': return loadTimetableView();
      case 'my-enrollments': return loadMyEnrollmentsView();
      case 'notifications': return loadNotificationsView();
      case 'announcements': return loadAnnouncementsView();
      default: break;
    }

    // Admin views delegated to AGENT_07 module if present
    if (view.startsWith('admin-') && window.DarslyAdmin && typeof window.DarslyAdmin.loadView === 'function') {
      return window.DarslyAdmin.loadView(view, ctx());
    }

    // Fallback admin placeholders (no-op but safe)
    if (view.startsWith('admin-')) {
      const el = document.getElementById(`view-${view}`);
      if (el && !el.dataset.placeholderReady) {
        // leave existing static content; dashboard may be hydrated by admin module
      }
    }
  }

  function ctx() {
    // context exposed to admin/student extension modules
    return {
      api, apiGet, apiPost, apiPut, apiPatch, apiDel,
      state,
      esc, fmtDate, fmtDay, timeRange,
      showGlobalMessage, setFormError, setFormSuccess,
      normalizeList, navigate, refreshNotifBadge,
      $, qsa,
    };
  }

  // ---------- Student: Browse / Enroll ----------
  async function loadBrowseView() {
    const container = $('browseClassesContainer');
    const subjectSel = $('browseSubjectFilter');
    const teacherSel = $('browseTeacherFilter');
    container.innerHTML = '<div class="loading">Loading classes...</div>';

    try {
      const [classesData, subjectsData, teachersData, enrollData] = await Promise.all([
        apiGet('/api/classes'),
        apiGet('/api/subjects'),
        apiGet('/api/teachers'),
        state.user?.role === 'student' ? apiGet('/api/enrollments/mine').catch(() => ({ enrollments: [] })) : Promise.resolve({ enrollments: [] }),
      ]);

      state.classes = normalizeList(classesData, ['classes', 'items', 'data']);
      state.subjects = normalizeList(subjectsData, ['subjects', 'items', 'data']);
      state.teachers = normalizeList(teachersData, ['teachers', 'items', 'data']);
      state.myEnrollments = normalizeList(enrollData, ['enrollments', 'items', 'data']);

      populateBrowseFilters();
      renderBrowseClasses();
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p class="empty-state-title">Could not load classes</p><p>${esc(err.message)}</p></div>`;
    }
  }

  function populateBrowseFilters() {
    const subjectSel = $('browseSubjectFilter');
    const teacherSel = $('browseTeacherFilter');
    const prevSubject = subjectSel.value;
    const prevTeacher = teacherSel.value;

    subjectSel.innerHTML = '<option value="">All subjects</option>' +
      state.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
    teacherSel.innerHTML = '<option value="">All teachers</option>' +
      state.teachers.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');

    if (prevSubject) subjectSel.value = prevSubject;
    if (prevTeacher) teacherSel.value = prevTeacher;
  }

  function getEnrollmentForClass(classId) {
    // returns latest/most relevant enrollment for this class
    const items = state.myEnrollments.filter(e => Number(e.class_id) === Number(classId));
    if (!items.length) return null;
    // prefer pending/approved over rejected/cancelled
    const priority = { pending: 3, approved: 4, rejected: 1, cancelled: 0 };
    items.sort((a, b) => (priority[b.status] ?? 0) - (priority[a.status] ?? 0) || (b.id || 0) - (a.id || 0));
    return items[0];
  }

  function renderBrowseClasses() {
    const container = $('browseClassesContainer');
    const q = ($('browseSearch')?.value || '').trim().toLowerCase();
    const subjectId = $('browseSubjectFilter')?.value || '';
    const teacherId = $('browseTeacherFilter')?.value || '';
    const showCancelled = $('browseShowCancelled')?.checked;

    let items = state.classes.slice();
    if (!showCancelled) items = items.filter(c => (c.status || 'active') === 'active');
    if (subjectId) items = items.filter(c => String(c.subject_id) === String(subjectId));
    if (teacherId) items = items.filter(c => String(c.teacher_id) === String(teacherId));
    if (q) {
      items = items.filter(c => {
        const hay = [
          c.title, c.subject_name, c.teacher_name, c.room, c.day_of_week, c.notes, c.description
        ].filter(Boolean).join(' ').toLowerCase();
        return hay.includes(q);
      });
    }

    // sort by day/time
    const dayOrder = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
    items.sort((a, b) => (dayOrder[a.day_of_week] || 99) - (dayOrder[b.day_of_week] || 99)
      || String(a.start_time || '').localeCompare(String(b.start_time || ''))
      || String(a.title || '').localeCompare(String(b.title || '')));

    if (!items.length) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">No classes found</p>
          <p>Try adjusting your filters, or check back later when the centre adds classes.</p>
        </div>`;
      return;
    }

    container.innerHTML = `<div class="cards-grid">${items.map(c => renderClassCard(c)).join('')}</div>`;

    // wire enroll buttons
    qsa('[data-enroll-class-id]', container).forEach(btn => {
      btn.addEventListener('click', () => handleEnroll(btn.getAttribute('data-enroll-class-id')));
    });
  }

  function renderClassCard(c) {
    const status = c.status || 'active';
    const statusBadge = status === 'cancelled'
      ? '<span class="badge badge-cancelled">Cancelled</span>'
      : '<span class="badge badge-active">Active</span>';

    const enrollment = isStudent() ? getEnrollmentForClass(c.id) : null;
    let actionHtml = '';
    if (isStudent()) {
      if (status === 'cancelled') {
        actionHtml = '<span class="note-inline">This class is cancelled.</span>';
      } else if (!enrollment) {
        actionHtml = `<button class="btn btn-primary btn-sm" data-enroll-class-id="${esc(c.id)}">Request enrollment</button>`;
      } else if (enrollment.status === 'pending') {
        actionHtml = '<span class="badge badge-pending">Enrollment pending</span>';
      } else if (enrollment.status === 'approved') {
        actionHtml = '<span class="badge badge-approved">Enrolled</span>';
      } else if (enrollment.status === 'rejected') {
        actionHtml = `<span class="badge badge-rejected">Rejected</span> <button class="btn btn-secondary btn-sm" data-enroll-class-id="${esc(c.id)}">Request again</button>`;
      } else if (enrollment.status === 'cancelled') {
        actionHtml = `<button class="btn btn-secondary btn-sm" data-enroll-class-id="${esc(c.id)}">Request enrollment</button>`;
      } else {
        actionHtml = `<span class="badge badge-muted">${esc(enrollment.status)}</span>`;
      }
    }

    const subject = c.subject_name || c.subject || '';
    const teacher = c.teacher_name || c.teacher || '';
    const room = c.room || 'TBA';
    const schedule = `${fmtDay(c.day_of_week)} ${timeRange(c.start_time, c.end_time)}`.trim();
    const notes = c.notes ? `<div class="meta-row"><span class="meta-label">Notes</span><span class="meta-value">${esc(c.notes)}</span></div>` : '';

    return `
      <article class="class-card">
        <div class="class-card-top">
          <div style="min-width:0;">
            <p class="class-card-title">${esc(c.title || 'Untitled class')}</p>
            <p class="class-card-subject">${esc(subject || 'Subject')}</p>
          </div>
          ${statusBadge}
        </div>
        <div class="class-meta">
          <div class="meta-row"><span class="meta-label">Teacher</span><span class="meta-value">${esc(teacher || 'TBA')}</span></div>
          <div class="meta-row"><span class="meta-label">Schedule</span><span class="meta-value">${esc(schedule || 'TBA')}</span></div>
          <div class="meta-row"><span class="meta-label">Room</span><span class="meta-value">${esc(room)}</span></div>
          ${notes}
        </div>
        <div class="class-card-actions">
          ${actionHtml}
        </div>
      </article>`;
  }

  async function handleEnroll(classId) {
    if (!classId) return;
    const btn = document.querySelector(`[data-enroll-class-id="${CSS.escape(String(classId))}"]`);
    if (btn) btn.disabled = true;
    try {
      await apiPost('/api/enrollments', { class_id: Number(classId) });
      showGlobalMessage('Enrollment request sent. Waiting for admin approval.', 'success');
      // refresh my enrollments and rerender
      const enrollData = await apiGet('/api/enrollments/mine').catch(() => null);
      if (enrollData) state.myEnrollments = normalizeList(enrollData, ['enrollments', 'items', 'data']);
      renderBrowseClasses();
      refreshNotifBadge().catch(() => {});
    } catch (err) {
      showGlobalMessage(err.message || 'Could not request enrollment.', 'error');
      if (btn) btn.disabled = false;
    }
  }
  // ---------- Student: My Enrollments ----------
  async function loadMyEnrollmentsView() {
    const body = $('myEnrollmentsBody');
    body.innerHTML = '<tr><td colspan="6" class="empty-cell">Loading enrollments...</td></tr>';
    try {
      const [enrollData, classesData] = await Promise.all([
        apiGet('/api/enrollments/mine'),
        state.classes.length ? Promise.resolve({ classes: state.classes }) : apiGet('/api/classes').catch(() => ({ classes: [] })),
      ]);
      state.myEnrollments = normalizeList(enrollData, ['enrollments', 'items', 'data']);
      if (!state.classes.length) state.classes = normalizeList(classesData, ['classes', 'items', 'data']);
      renderMyEnrollments();
    } catch (err) {
      body.innerHTML = `<tr><td colspan="6" class="empty-cell">${esc(err.message || 'Could not load enrollments.')}</td></tr>`;
    }
  }

  function renderMyEnrollments() {
    const body = $('myEnrollmentsBody');
    const items = state.myEnrollments.slice().sort((a, b) => {
      const pr = { pending: 0, approved: 1, rejected: 2, cancelled: 3 };
      return (pr[a.status] ?? 9) - (pr[b.status] ?? 9) || (b.id || 0) - (a.id || 0);
    });

    if (!items.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty-cell">You have not requested any enrollments yet. <button class="btn btn-ghost btn-sm" data-goto="browse" style="margin-left:6px;">Browse classes</button></td></tr>';
      bindGotoButtons(body);
      return;
    }

    body.innerHTML = items.map((e) => {
      const cls = state.classes.find(c => Number(c.id) === Number(e.class_id)) || {};
      const title = e.class_title || cls.title || `Class #${e.class_id}`;
      const subject = e.subject_name || cls.subject_name || '';
      const teacher = e.teacher_name || cls.teacher_name || '';
      const schedule = e.day_of_week
        ? `${fmtDay(e.day_of_week)} ${timeRange(e.start_time, e.end_time)}`
        : (cls.day_of_week ? `${fmtDay(cls.day_of_week)} ${timeRange(cls.start_time, cls.end_time)}` : '');
      const status = e.status || 'pending';
      const badge = statusBadge(status);
      const when = fmtDate(e.created_at || e.updated_at);
      return `
        <tr>
          <td>
            <div style="font-weight:600; color:var(--text);">${esc(title)}</div>
            <div class="muted small">${esc(subject)}</div>
          </td>
          <td>${esc(teacher || '—')}</td>
          <td>${esc(schedule || '—')}</td>
          <td>${badge}</td>
          <td>${esc(when || '—')}</td>
          <td class="col-actions">
            ${status === 'approved' ? '<span class="note-inline">In timetable</span>' : '<span class="note-inline">—</span>'}
          </td>
        </tr>`;
    }).join('');
  }

  function statusBadge(status) {
    const s = String(status || '').toLowerCase();
    const map = {
      pending: 'badge-pending',
      approved: 'badge-approved',
      rejected: 'badge-rejected',
      cancelled: 'badge-cancelled',
      active: 'badge-active',
    };
    const cls = map[s] || 'badge-muted';
    const label = s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Unknown';
    return `<span class="badge ${cls}">${esc(label)}</span>`;
  }

  // ---------- Student: Timetable ----------
  async function loadTimetableView() {
    const container = $('timetableContainer');
    container.innerHTML = '<div class="loading">Loading your timetable...</div>';
    try {
      const data = await apiGet('/api/timetable');
      state.timetable = normalizeList(data, ['timetable', 'classes', 'items', 'data']);
      renderTimetable();
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p class="empty-state-title">Could not load timetable</p><p>${esc(err.message)}</p></div>`;
    }
  }

  function renderTimetable() {
    const container = $('timetableContainer');
    const items = state.timetable.filter(c => ((c.status || c.class_status) || 'active') === 'active');

    if (!items.length) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">No classes in your timetable yet</p>
          <p>Your timetable shows only classes you are enrolled in and that have been approved by the centre.</p>
          <p style="margin-top:12px;"><button class="btn btn-secondary btn-sm" data-goto="browse">Browse classes</button></p>
        </div>`;
      bindGotoButtons(container);
      return;
    }

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const byDay = Object.fromEntries(days.map(d => [d, []]));
    for (const c of items) {
      const d = c.day_of_week;
      if (byDay[d]) byDay[d].push(c);
      else {
        // unknown day, shove into Mon? better show in a fallback
        if (!byDay.__other) byDay.__other = [];
        byDay.__other.push(c);
      }
    }
    for (const d of days) {
      byDay[d].sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')) || String(a.title || '').localeCompare(String(b.title || '')));
    }

    const rows = days.map(day => {
      const list = byDay[day];
      const cell = list.length
        ? list.map(c => renderTimetableItem(c)).join('')
        : '<div class="timetable-empty">—</div>';
      return `
        <tr>
          <td class="timetable-day">${esc(fmtDay(day))}</td>
          <td class="timetable-cell">${cell}</td>
        </tr>`;
    }).join('');

    // Summary
    const total = items.length;
    const next = getNextClassHint(items);

    container.innerHTML = `
      <div style="padding: 14px 20px; border-bottom: 1px solid var(--border-light); display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; align-items:center;">
        <p class="muted small"><strong style="color:var(--text);">${total}</strong> approved class${total === 1 ? '' : 'es'} in your timetable.</p>
        <p class="muted small">${esc(next)}</p>
      </div>
      <div class="timetable-wrap">
        <table class="timetable">
          <thead>
            <tr>
              <th style="width:140px;">Day</th>
              <th>Classes</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }

  function renderTimetableItem(c) {
    const subject = c.subject_name || c.subject || '';
    const teacher = c.teacher_name || c.teacher || '';
    const room = c.room ? ` · Room ${c.room}` : '';
    const time = timeRange(c.start_time, c.end_time);
    const title = c.title || c.class_title || 'Class';
    return `
      <div class="tt-item">
        <div class="tt-time">${esc(time || 'Time TBA')}</div>
        <div class="tt-title">${esc(title)}</div>
        <div class="tt-meta">${esc(subject)}${subject && teacher ? ' · ' : ''}${esc(teacher)}${esc(room)}</div>
      </div>`;
  }

  function getNextClassHint(items) {
    // simple hint based on current day/time
    const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']; // JS order
    const now = new Date();
    const today = days[now.getDay()];
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const toMin = (t) => {
      const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
      if (!m) return null;
      return Number(m[1]) * 60 + Number(m[2]);
    };
    const todayItems = items
      .filter(c => c.day_of_week === today)
      .map(c => ({ c, m: toMin(c.start_time) }))
      .filter(x => x.m !== null && x.m >= nowMin)
      .sort((a,b) => a.m - b.m);
    if (todayItems.length) {
      const c = todayItems[0].c;
      const title = c.title || c.class_title || 'Class';
      return `Next today: ${title} at ${fmtTime(c.start_time)}.`;
    }
    return 'Schedule updates automatically when the centre changes a class.';
  }
  // ---------- Student: Notifications ----------
  async function loadNotificationsView() {
    const container = $('notificationsContainer');
    container.innerHTML = '<div class="loading">Loading notifications...</div>';
    try {
      const data = await apiGet('/api/notifications');
      state.notifications = normalizeList(data, ['notifications', 'items', 'data']);
      renderNotifications();
      refreshNotifBadge().catch(() => {});
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p class="empty-state-title">Could not load notifications</p><p>${esc(err.message)}</p></div>`;
    }
  }

  function renderNotifications() {
    const container = $('notificationsContainer');
    const items = state.notifications.slice().sort((a, b) => {
      // unread first, then newest
      const au = a.is_read ? 1 : 0;
      const bu = b.is_read ? 1 : 0;
      if (au !== bu) return au - bu;
      return (b.id || 0) - (a.id || 0);
    });

    if (!items.length) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">No notifications</p>
          <p>When the centre changes a class schedule or updates your enrollment, you'll see it here.</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="notif-list">
        ${items.map(n => renderNotificationItem(n)).join('')}
      </div>`;

    qsa('[data-read-notif]', container).forEach(btn => {
      btn.addEventListener('click', () => markNotificationRead(btn.getAttribute('data-read-notif')));
    });
  }

  function renderNotificationItem(n) {
    const unread = !n.is_read && n.is_read !== 1 && n.is_read !== true ? !Boolean(n.is_read) : !(n.is_read === 1 || n.is_read === true);
    // normalize unread logic carefully (SQLite may return 0/1)
    const isUnread = Number(n.is_read) === 0 || n.is_read === false || n.is_read === null || n.is_read === undefined;
    const typeLabel = formatNotifType(n.type);
    const when = fmtDate(n.created_at);
    return `
      <div class="notif-item ${isUnread ? 'unread' : ''}">
        <div class="notif-main">
          <div class="notif-top">
            <span class="notif-type">${esc(typeLabel)}</span>
            ${isUnread ? '<span class="badge badge-pending">New</span>' : ''}
          </div>
          <p class="notif-message">${esc(n.message || '')}</p>
          <p class="notif-time">${esc(when || '')}</p>
        </div>
        <div class="notif-actions">
          ${isUnread ? `<button class="btn btn-secondary btn-sm" data-read-notif="${esc(n.id)}">Mark read</button>` : '<span class="note-inline">Read</span>'}
        </div>
      </div>`;
  }

  function formatNotifType(type) {
    const map = {
      schedule_change: 'Schedule change',
      class_cancelled: 'Class cancelled',
      enrollment_status: 'Enrollment update',
      announcement: 'Announcement',
    };
    if (map[type]) return map[type];
    return String(type || 'Notification').replace(/_/g, ' ');
  }

  async function markNotificationRead(id) {
    if (!id) return;
    const btn = document.querySelector(`[data-read-notif="${CSS.escape(String(id))}"]`);
    if (btn) btn.disabled = true;
    try {
      await apiPost(`/api/notifications/${encodeURIComponent(id)}/read`, {});
      // update local state
      const n = state.notifications.find(x => String(x.id) === String(id));
      if (n) n.is_read = 1;
      renderNotifications();
      refreshNotifBadge().catch(() => {});
    } catch (err) {
      showGlobalMessage(err.message || 'Could not mark notification as read.', 'error');
      if (btn) btn.disabled = false;
    }
  }

  async function markAllNotificationsRead() {
    const unread = state.notifications.filter(n => Number(n.is_read) === 0 || n.is_read === false || n.is_read == null);
    if (!unread.length) {
      showGlobalMessage('No unread notifications.', 'info');
      return;
    }
    const btn = $('markAllNotifsReadBtn');
    if (btn) btn.disabled = true;
    try {
      for (const n of unread) {
        await apiPost(`/api/notifications/${encodeURIComponent(n.id)}/read`, {});
        n.is_read = 1;
      }
      renderNotifications();
      refreshNotifBadge().catch(() => {});
      showGlobalMessage('All notifications marked as read.', 'success');
    } catch (err) {
      showGlobalMessage(err.message || 'Could not mark all notifications as read.', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function refreshNotifBadge() {
    if (!isStudent() || !state.token) return;
    try {
      const data = await apiGet('/api/notifications');
      const items = normalizeList(data, ['notifications', 'items', 'data']);
      state.notifications = items;
      const unread = items.filter(n => Number(n.is_read) === 0 || n.is_read === false || n.is_read == null).length;
      const badge = $('notifCountBadge');
      if (!badge) return;
      badge.textContent = String(unread);
      badge.classList.toggle('hidden', unread === 0);
    } catch {
      // silent
    }
  }
  // ---------- Student: Announcements ----------
  async function loadAnnouncementsView() {
    const container = $('announcementsContainer');
    container.innerHTML = '<div class="loading">Loading announcements...</div>';
    try {
      const data = await apiGet('/api/announcements');
      state.announcements = normalizeList(data, ['announcements', 'items', 'data']);
      renderAnnouncements();
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p class="empty-state-title">Could not load announcements</p><p>${esc(err.message)}</p></div>`;
    }
  }

  function renderAnnouncements() {
    const container = $('announcementsContainer');
    const items = state.announcements.slice().sort((a, b) => (b.id || 0) - (a.id || 0));
    if (!items.length) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">No announcements yet</p>
          <p>Announcements from the centre will appear here.</p>
        </div>`;
      return;
    }
    container.innerHTML = `
      <div class="announce-list">
        ${items.map(a => `
          <article class="announce-item">
            <h3 class="announce-title">${esc(a.title || 'Announcement')}</h3>
            <p class="announce-meta">${esc(fmtDate(a.created_at))}${a.created_by_name ? ` · ${esc(a.created_by_name)}` : ''}</p>
            <div class="announce-body">${esc(a.body || '')}</div>
          </article>
        `).join('')}
      </div>`;
  }

  // ---------- Events / wiring ----------
  function bindGotoButtons(root = document) {
    qsa('[data-goto]', root).forEach(btn => {
      btn.addEventListener('click', (e) => {
        const view = btn.getAttribute('data-goto');
        if (view) {
          e.preventDefault();
          navigate(view);
        }
      });
    });
  }

  function bindEvents() {
    // Auth tabs
    qsa('.tab[data-auth-tab]').forEach(btn => {
      btn.addEventListener('click', () => setAuthTab(btn.getAttribute('data-auth-tab')));
    });

    $('loginForm').addEventListener('submit', handleLoginSubmit);
    $('registerForm').addEventListener('submit', handleRegisterSubmit);
    $('logoutBtn').addEventListener('click', logout);

    // Nav
    qsa('.nav-item[data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.getAttribute('data-view');
        if (view) navigate(view);
      });
    });

    // Mobile nav toggle
    const toggle = $('mobileNavToggle');
    const sidebar = $('sidebar');
    toggle.addEventListener('click', () => {
      const open = sidebar.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });

    // Hash routing
    window.addEventListener('hashchange', () => {
      if (!isLoggedIn()) return;
      const view = parseHashView();
      if (view && view !== state.currentView) navigate(view, { replaceHash: true });
    });

    // Global goto
    bindGotoButtons(document);

    // Browse filters
    const browseSearch = $('browseSearch');
    const browseSubject = $('browseSubjectFilter');
    const browseTeacher = $('browseTeacherFilter');
    const browseCancelled = $('browseShowCancelled');
    if (browseSearch) browseSearch.addEventListener('input', debounce(renderBrowseClasses, 200));
    if (browseSubject) browseSubject.addEventListener('change', renderBrowseClasses);
    if (browseTeacher) browseTeacher.addEventListener('change', renderBrowseClasses);
    if (browseCancelled) browseCancelled.addEventListener('change', renderBrowseClasses);
    const browseRefresh = $('refreshBrowseBtn');
    if (browseRefresh) browseRefresh.addEventListener('click', loadBrowseView);

    // Timetable/enrollments/notifications/announcements refresh
    const ttRefresh = $('refreshTimetableBtn');
    if (ttRefresh) ttRefresh.addEventListener('click', loadTimetableView);
    const enRefresh = $('refreshEnrollmentsBtn');
    if (enRefresh) enRefresh.addEventListener('click', loadMyEnrollmentsView);
    const notifRefresh = $('refreshNotificationsBtn');
    if (notifRefresh) notifRefresh.addEventListener('click', loadNotificationsView);
    const annRefresh = $('refreshAnnouncementsBtn');
    if (annRefresh) annRefresh.addEventListener('click', loadAnnouncementsView);
    const markAll = $('markAllNotifsReadBtn');
    if (markAll) markAll.addEventListener('click', markAllNotificationsRead);
  }

  function debounce(fn, ms) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  // Expose minimal API for other agents/modules (admin)
  window.DarslyApp = {
    ctx,
    navigate,
    loadView,
    refreshNotifBadge,
    registerAdminModule(mod) { window.DarslyAdmin = mod; },
  };

  // Shared namespace used by admin.js (and future modules)
  window.Darsly = window.Darsly || {};
  window.Darsly.api = { request: (path, options) => api(path, options) };
  window.Darsly.showMessage = showGlobalMessage;
  window.Darsly.state = state;
  window.Darsly.config = { apiBase: API_BASE };

  // Boot
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();

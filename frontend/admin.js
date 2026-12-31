/**
 * DARSLY Admin Frontend (AGENT_07)
 * Admin flows: dashboard, subjects/teachers/classes CRUD, enrollment approvals,
 * enrolled-students view, announcements publish/manage.
 *
 * Integrates with shared shell via window.Darsly.Admin.
 * Also self-initializes when DOM is ready (safe if shell calls init too).
 */
(function () {
  'use strict';

  const Darsly = (window.Darsly = window.Darsly || {});

  // ---------- tiny utilities ----------
  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString();
    } catch {
      return String(iso);
    }
  }

  function fmtTime(t) {
    if (!t) return '';
    // accept HH:MM or HH:MM:SS
    const m = String(t).match(/^(\d{1,2}):(\d{2})/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : String(t);
  }

  function dayLabel(day) {
    const map = { Mon: 'Mon', Tue: 'Tue', Wed: 'Wed', Thu: 'Thu', Fri: 'Fri', Sat: 'Sat', Sun: 'Sun',
      Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };
    return map[day] || day || '';
  }

  function getToken() {
    return localStorage.getItem('darsly_token')
      || localStorage.getItem('token')
      || localStorage.getItem('auth_token')
      || '';
  }

  function getCurrentUser() {
    if (Darsly.state && Darsly.state.user) return Darsly.state.user;
    try {
      const raw = localStorage.getItem('darsly_user') || localStorage.getItem('user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function isAdmin() {
    const u = getCurrentUser();
    return !!u && u.role === 'admin';
  }

  function resolveApiBase() {
    if (typeof window.__DARSLY_API_BASE__ === 'string') return window.__DARSLY_API_BASE__.replace(/\/+$/, '');
    const fromWindow = typeof window.DARSLY_API_BASE === 'string' ? window.DARSLY_API_BASE : '';
    const fromStorage = localStorage.getItem('darsly_api_base') || '';
    const meta = document.querySelector('meta[name="darsly-api-base"]');
    const fromMeta = meta ? (meta.getAttribute('content') || '') : '';
    let base = (fromWindow || fromStorage || fromMeta || '').trim();
    try {
      const q = new URLSearchParams(location.search);
      const fromQuery = (q.get('api') || '').trim();
      if (fromQuery) {
        base = fromQuery;
        localStorage.setItem('darsly_api_base', fromQuery);
      }
    } catch (_) { /* ignore */ }
    return base.replace(/\/+$/, '');
  }
  const API_BASE = resolveApiBase();
  function apiUrl(path) {
    if (!path) return path;
    if (/^https?:\/\//i.test(path)) return path;
    if (API_BASE && path.startsWith('/')) return API_BASE + path;
    return path;
  }
  function isStaticHost() {
    const h = (location && location.hostname) || '';
    return h.endsWith('github.io') || h.endsWith('netlify.app') || h.endsWith('vercel.app');
  }

  async function api(path, options = {}) {
    // Prefer shared shell API if available
    if (Darsly.api && typeof Darsly.api.request === 'function') {
      return Darsly.api.request(path, options);
    }
    if (typeof Darsly.apiFetch === 'function') {
      return Darsly.apiFetch(path, options);
    }

    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    let body = options.body;
    if (body !== undefined && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    let res;
    const url = apiUrl(path);
    try {
      res = await fetch(url, { ...options, method, headers, body });
    } catch (err) {
      if (!API_BASE && isStaticHost()) {
        const e = new Error('Backend API is not available on this static host. Run the Flask backend and set ?api=http://127.0.0.1:5000 (or localStorage "darsly_api_base").');
        e.cause = err;
        throw e;
      }
      throw new Error('Network error. Please check your connection and try again.');
    }
    let data = null;
    const text = await res.text();
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    if (!res.ok) {
      const looksHtml = contentType.includes('text/html') || (typeof data?.raw === 'string' && /^\s*<!doctype html/i.test(data.raw));
      if (!API_BASE && isStaticHost() && (res.status === 404 || res.status === 405) && looksHtml) {
        const err = new Error('This static GitHub Pages site has no backend API. Start Flask locally and open with ?api=http://127.0.0.1:5000 (or deploy backend + set DARSLY_API_BASE).');
        err.status = res.status;
        err.data = data;
        throw err;
      }
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function showMessage(text, type = 'info') {
    if (typeof Darsly.showMessage === 'function') return Darsly.showMessage(text, type);
    if (Darsly.ui && typeof Darsly.ui.toast === 'function') return Darsly.ui.toast(text, type);
    const el = document.getElementById('globalMessage');
    if (!el) { console[type === 'error' ? 'error' : 'log'](text); return; }
    el.textContent = text;
    el.className = `global-message ${type}`;
    el.classList.remove('hidden');
    clearTimeout(showMessage._t);
    showMessage._t = setTimeout(() => el.classList.add('hidden'), 4000);
  }

  function showFormError(id, msg) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : '';
  }

  function setLoading(tbody, cols, label = 'Loading...') {
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="${cols}" class="empty-cell">${esc(label)}</td></tr>`;
  }

  function emptyRow(cols, label) {
    return `<tr><td colspan="${cols}" class="empty-cell">${esc(label)}</td></tr>`;
  }

  function normalizeList(data, key) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data[key])) return data[key];
    if (data && key) {
      // try common plural/singular variants
      const alt = key.endsWith('s') ? key.slice(0, -1) : key + 's';
      if (Array.isArray(data[alt])) return data[alt];
    }
    // fallback: first array value
    if (data && typeof data === 'object') {
      for (const v of Object.values(data)) if (Array.isArray(v)) return v;
    }
    return [];
  }

  function normalizeObj(data, key) {
    if (!data || typeof data !== 'object') return null;
    if (data[key] && typeof data[key] === 'object') return data[key];
    if (data.id !== undefined) return data;
    return data;
  }

  function statusBadge(status) {
    const s = String(status || '').toLowerCase();
    const map = {
      pending: 'badge-pending',
      approved: 'badge-approved',
      rejected: 'badge-rejected',
      cancelled: 'badge-cancelled',
      active: 'badge-active'
    };
    const cls = map[s] || 'badge-neutral';
    return `<span class="badge ${cls}">${esc(status || '—')}</span>`;
  }

  // ---------- state ----------
  const state = {
    subjects: [],
    teachers: [],
    classes: [],
    enrollments: [],
    announcements: [],
    classStudents: { classId: null, items: [] },
    editing: { subjectId: null, teacherId: null, classId: null },
    loading: {}
  };

  function setBusy(btn, busy, label) {
    if (!btn) return;
    if (!btn.dataset.originalLabel) btn.dataset.originalLabel = btn.textContent;
    btn.disabled = !!busy;
    btn.textContent = busy ? (label || 'Please wait...') : btn.dataset.originalLabel;
  }

  // ---------- data loaders ----------
  async function loadSubjects() {
    const data = await api('/api/subjects');
    state.subjects = normalizeList(data, 'subjects');
    return state.subjects;
  }
  async function loadTeachers() {
    const data = await api('/api/teachers');
    state.teachers = normalizeList(data, 'teachers');
    return state.teachers;
  }
  async function loadClasses() {
    const data = await api('/api/classes');
    state.classes = normalizeList(data, 'classes');
    return state.classes;
  }
  async function loadEnrollments(status) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    const data = await api(`/api/admin/enrollments${q}`);
    state.enrollments = normalizeList(data, 'enrollments');
    return state.enrollments;
  }
  async function loadAnnouncements() {
    const data = await api('/api/announcements');
    state.announcements = normalizeList(data, 'announcements');
    return state.announcements;
  }

  // ---------- dashboard ----------
  async function renderDashboard() {
    if (!isAdmin()) return;
    const pendingBody = document.getElementById('adminDashboardPendingBody');
    const statSubjects = document.getElementById('statSubjects');
    const statTeachers = document.getElementById('statTeachers');
    const statClasses = document.getElementById('statClasses');
    const statPending = document.getElementById('statPending');
    if (!pendingBody && !statSubjects) return;

    if (pendingBody) setLoading(pendingBody, 4, 'Loading dashboard...');
    try {
      const [subjects, teachers, classes, pending] = await Promise.all([
        loadSubjects(),
        loadTeachers(),
        loadClasses(),
        loadEnrollments('pending').catch(() => loadEnrollments())
      ]);

      const pendingList = (pending || []).filter(e => (e.status || 'pending') === 'pending');
      const activeClasses = (classes || []).filter(c => (c.status || 'active') === 'active');

      if (statSubjects) statSubjects.textContent = String(subjects.length);
      if (statTeachers) statTeachers.textContent = String(teachers.length);
      if (statClasses) statClasses.textContent = String(activeClasses.length);
      if (statPending) statPending.textContent = String(pendingList.length);

      if (pendingBody) {
        if (pendingList.length === 0) {
          pendingBody.innerHTML = emptyRow(4, 'No pending enrollment requests.');
        } else {
          pendingBody.innerHTML = pendingList.slice(0, 8).map(e => {
            const student = e.student_name || e.student?.name || e.name || `Student #${e.student_id || '?'}`;
            const cls = e.class_title || e.class?.title || `Class #${e.class_id || '?'}`;
            const when = fmtDate(e.created_at || e.requested_at);
            return `<tr>
              <td>${esc(student)}</td>
              <td>${esc(cls)}</td>
              <td>${esc(when)}</td>
              <td>${statusBadge(e.status || 'pending')}</td>
            </tr>`;
          }).join('');
        }
      }

      // also refresh selects used elsewhere
      syncClassFormOptions();
    } catch (err) {
      console.error('Dashboard render failed', err);
      if (pendingBody) pendingBody.innerHTML = emptyRow(4, `Could not load dashboard: ${err.message}`);
      showMessage(err.message || 'Failed to load dashboard', 'error');
    }
  }

  // ---------- subjects ----------
  function fillSubjectForm(subject) {
    const form = document.getElementById('subjectForm');
    if (!form) return;
    form.elements.id.value = subject?.id || '';
    form.elements.name.value = subject?.name || '';
    form.elements.description.value = subject?.description || '';
    const title = document.getElementById('subjectFormTitle');
    const submit = document.getElementById('subjectSubmitBtn');
    const cancel = document.getElementById('subjectCancelBtn');
    if (title) title.textContent = subject ? 'Edit subject' : 'Add subject';
    if (submit) { submit.textContent = subject ? 'Save changes' : 'Add subject'; submit.dataset.originalLabel = submit.textContent; }
    if (cancel) cancel.classList.toggle('hidden', !subject);
    showFormError('subjectFormError', '');
  }

  async function renderSubjects() {
    if (!isAdmin()) return;
    const tbody = document.getElementById('subjectsTableBody');
    if (!tbody) return;
    setLoading(tbody, 3, 'Loading subjects...');
    try {
      const subjects = await loadSubjects();
      if (!subjects.length) {
        tbody.innerHTML = emptyRow(3, 'No subjects yet. Add the first subject.');
      } else {
        tbody.innerHTML = subjects.map(s => `
          <tr data-id="${esc(s.id)}">
            <td><div class="cell-main">${esc(s.name)}</div></td>
            <td class="muted">${esc(s.description || '—')}</td>
            <td class="col-actions">
              <div class="table-actions">
                <button class="btn btn-small btn-ghost" type="button" data-action="edit-subject" data-id="${esc(s.id)}">Edit</button>
                <button class="btn btn-small btn-danger" type="button" data-action="delete-subject" data-id="${esc(s.id)}">Delete</button>
              </div>
            </td>
          </tr>`).join('');
      }
      syncClassFormOptions();
    } catch (err) {
      console.error('Subjects render failed', err);
      tbody.innerHTML = emptyRow(3, `Could not load subjects: ${err.message}`);
    }
  }

  async function submitSubjectForm(e) {
    e.preventDefault();
    if (!isAdmin()) return;
    const form = e.currentTarget;
    const id = form.elements.id.value.trim();
    const name = form.elements.name.value.trim();
    const description = form.elements.description.value.trim();
    if (!name) { showFormError('subjectFormError', 'Subject name is required.'); return; }
    const submit = document.getElementById('subjectSubmitBtn');
    showFormError('subjectFormError', '');
    setBusy(submit, true, id ? 'Saving...' : 'Adding...');
    try {
      if (id) {
        await api(`/api/admin/subjects/${encodeURIComponent(id)}`, { method: 'PUT', body: { name, description } });
        showMessage('Subject updated.', 'success');
      } else {
        await api('/api/admin/subjects', { method: 'POST', body: { name, description } });
        showMessage('Subject added.', 'success');
      }
      state.editing.subjectId = null;
      form.reset();
      fillSubjectForm(null);
      await renderSubjects();
      await refreshDashboardStatsQuiet();
    } catch (err) {
      showFormError('subjectFormError', err.message || 'Could not save subject.');
    } finally {
      setBusy(submit, false);
    }
  }

  async function handleSubjectsTableClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const subject = state.subjects.find(s => String(s.id) === String(id));
    if (action === 'edit-subject') {
      if (!subject) return;
      state.editing.subjectId = subject.id;
      fillSubjectForm(subject);
      document.getElementById('subjectForm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.querySelector('#subjectForm input[name="name"]')?.focus();
    } else if (action === 'delete-subject') {
      if (!subject) return;
      const ok = window.confirm(`Delete subject "${subject.name}"? Classes linked to it may also be affected.`);
      if (!ok) return;
      try {
        await api(`/api/admin/subjects/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showMessage('Subject deleted.', 'success');
        if (String(state.editing.subjectId) === String(id)) {
          state.editing.subjectId = null;
          const form = document.getElementById('subjectForm');
          form?.reset();
          fillSubjectForm(null);
        }
        await renderSubjects();
        await renderClasses(); // classes may reference subject
        await refreshDashboardStatsQuiet();
      } catch (err) {
        showMessage(err.message || 'Could not delete subject.', 'error');
      }
    }
  }

  // ---------- teachers ----------
  function fillTeacherForm(teacher) {
    const form = document.getElementById('teacherForm');
    if (!form) return;
    form.elements.id.value = teacher?.id || '';
    form.elements.name.value = teacher?.name || '';
    form.elements.bio.value = teacher?.bio || '';
    const title = document.getElementById('teacherFormTitle');
    const submit = document.getElementById('teacherSubmitBtn');
    const cancel = document.getElementById('teacherCancelBtn');
    if (title) title.textContent = teacher ? 'Edit teacher' : 'Add teacher';
    if (submit) { submit.textContent = teacher ? 'Save changes' : 'Add teacher'; submit.dataset.originalLabel = submit.textContent; }
    if (cancel) cancel.classList.toggle('hidden', !teacher);
    showFormError('teacherFormError', '');
  }

  async function renderTeachers() {
    if (!isAdmin()) return;
    const tbody = document.getElementById('teachersTableBody');
    if (!tbody) return;
    setLoading(tbody, 3, 'Loading teachers...');
    try {
      const teachers = await loadTeachers();
      if (!teachers.length) {
        tbody.innerHTML = emptyRow(3, 'No teachers yet. Add the first teacher.');
      } else {
        tbody.innerHTML = teachers.map(t => `
          <tr data-id="${esc(t.id)}">
            <td><div class="cell-main">${esc(t.name)}</div></td>
            <td class="muted">${esc(t.bio || '—')}</td>
            <td class="col-actions">
              <div class="table-actions">
                <button class="btn btn-small btn-ghost" type="button" data-action="edit-teacher" data-id="${esc(t.id)}">Edit</button>
                <button class="btn btn-small btn-danger" type="button" data-action="delete-teacher" data-id="${esc(t.id)}">Delete</button>
              </div>
            </td>
          </tr>`).join('');
      }
      syncClassFormOptions();
    } catch (err) {
      console.error('Teachers render failed', err);
      tbody.innerHTML = emptyRow(3, `Could not load teachers: ${err.message}`);
    }
  }

  async function submitTeacherForm(e) {
    e.preventDefault();
    if (!isAdmin()) return;
    const form = e.currentTarget;
    const id = form.elements.id.value.trim();
    const name = form.elements.name.value.trim();
    const bio = form.elements.bio.value.trim();
    if (!name) { showFormError('teacherFormError', 'Teacher name is required.'); return; }
    const submit = document.getElementById('teacherSubmitBtn');
    showFormError('teacherFormError', '');
    setBusy(submit, true, id ? 'Saving...' : 'Adding...');
    try {
      if (id) {
        await api(`/api/admin/teachers/${encodeURIComponent(id)}`, { method: 'PUT', body: { name, bio } });
        showMessage('Teacher updated.', 'success');
      } else {
        await api('/api/admin/teachers', { method: 'POST', body: { name, bio } });
        showMessage('Teacher added.', 'success');
      }
      state.editing.teacherId = null;
      form.reset();
      fillTeacherForm(null);
      await renderTeachers();
      await refreshDashboardStatsQuiet();
    } catch (err) {
      showFormError('teacherFormError', err.message || 'Could not save teacher.');
    } finally {
      setBusy(submit, false);
    }
  }

  async function handleTeachersTableClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const teacher = state.teachers.find(t => String(t.id) === String(id));
    if (action === 'edit-teacher') {
      if (!teacher) return;
      state.editing.teacherId = teacher.id;
      fillTeacherForm(teacher);
      document.getElementById('teacherForm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.querySelector('#teacherForm input[name="name"]')?.focus();
    } else if (action === 'delete-teacher') {
      if (!teacher) return;
      const ok = window.confirm(`Delete teacher "${teacher.name}"? Classes linked to them may also be affected.`);
      if (!ok) return;
      try {
        await api(`/api/admin/teachers/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showMessage('Teacher deleted.', 'success');
        if (String(state.editing.teacherId) === String(id)) {
          state.editing.teacherId = null;
          const form = document.getElementById('teacherForm');
          form?.reset();
          fillTeacherForm(null);
        }
        await renderTeachers();
        await renderClasses();
        await refreshDashboardStatsQuiet();
      } catch (err) {
        showMessage(err.message || 'Could not delete teacher.', 'error');
      }
    }
  }

  // ---------- classes ----------
  function syncClassFormOptions() {
    const subjectSel = document.querySelector('#classForm select[name="subject_id"]');
    const teacherSel = document.querySelector('#classForm select[name="teacher_id"]');
    if (subjectSel) {
      const current = subjectSel.value;
      subjectSel.innerHTML = '<option value="">Select a subject</option>' +
        state.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
      if (current) subjectSel.value = current;
    }
    if (teacherSel) {
      const current = teacherSel.value;
      teacherSel.innerHTML = '<option value="">Select a teacher</option>' +
        state.teachers.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
      if (current) teacherSel.value = current;
    }
  }

  function fillClassForm(cls) {
    const form = document.getElementById('classForm');
    if (!form) return;
    syncClassFormOptions();
    form.elements.id.value = cls?.id || '';
    if (form.elements.title) form.elements.title.value = cls?.title || '';
    if (form.elements.subject_id) form.elements.subject_id.value = cls?.subject_id ?? '';
    if (form.elements.teacher_id) form.elements.teacher_id.value = cls?.teacher_id ?? '';
    if (form.elements.room) form.elements.room.value = cls?.room || '';
    if (form.elements.day_of_week) form.elements.day_of_week.value = cls?.day_of_week || 'Mon';
    if (form.elements.start_time) form.elements.start_time.value = fmtTime(cls?.start_time) || '';
    if (form.elements.end_time) form.elements.end_time.value = fmtTime(cls?.end_time) || '';
    if (form.elements.capacity) form.elements.capacity.value = cls?.capacity ?? 30;
    if (form.elements.status) form.elements.status.value = cls?.status || 'active';
    if (form.elements.notes) form.elements.notes.value = cls?.notes || '';

    const title = document.getElementById('classFormTitle');
    const submit = document.getElementById('classSubmitBtn');
    const cancel = document.getElementById('classCancelBtn');
    if (title) title.textContent = cls ? 'Edit class' : 'Add class';
    if (submit) { submit.textContent = cls ? 'Save changes' : 'Add class'; submit.dataset.originalLabel = submit.textContent; }
    if (cancel) cancel.classList.toggle('hidden', !cls);
    showFormError('classFormError', '');
  }

  function classSubjectName(c) {
    return c.subject_name || c.subject?.name || state.subjects.find(s => String(s.id) === String(c.subject_id))?.name || `#${c.subject_id}`;
  }
  function classTeacherName(c) {
    return c.teacher_name || c.teacher?.name || state.teachers.find(t => String(t.id) === String(c.teacher_id))?.name || `#${c.teacher_id}`;
  }

  async function renderClasses() {
    if (!isAdmin()) return;
    const tbody = document.getElementById('classesTableBody');
    if (!tbody) return;
    setLoading(tbody, 8, 'Loading classes...');
    try {
      // ensure options are fresh
      if (!state.subjects.length || !state.teachers.length) {
        await Promise.allSettled([loadSubjects(), loadTeachers()]);
      }
      const classes = await loadClasses();
      syncClassFormOptions();

      const statusFilter = (document.getElementById('adminClassStatusFilter')?.value || '').trim();
      const q = (document.getElementById('adminClassSearch')?.value || '').trim().toLowerCase();
      let list = classes.slice();
      if (statusFilter) list = list.filter(c => (c.status || 'active') === statusFilter);
      if (q) {
        list = list.filter(c => {
          const hay = [c.title, classSubjectName(c), classTeacherName(c), c.room, c.notes, c.day_of_week].join(' ').toLowerCase();
          return hay.includes(q);
        });
      }

      if (!list.length) {
        tbody.innerHTML = emptyRow(8, classes.length ? 'No classes match the current filters.' : 'No classes yet. Add the first class.');
      } else {
        tbody.innerHTML = list.map(c => {
          const when = `${esc(dayLabel(c.day_of_week))} ${esc(fmtTime(c.start_time))}–${esc(fmtTime(c.end_time))}`;
          return `<tr data-id="${esc(c.id)}">
            <td>
              <div class="cell-main">${esc(c.title || 'Untitled class')}</div>
              <div class="muted small">${esc(c.notes || '')}</div>
            </td>
            <td>${esc(classSubjectName(c))}</td>
            <td>${esc(classTeacherName(c))}</td>
            <td>${when}</td>
            <td>${esc(c.room || '—')}</td>
            <td>${esc(c.capacity ?? '—')}</td>
            <td>${statusBadge(c.status || 'active')}</td>
            <td class="col-actions">
              <div class="table-actions">
                <button class="btn btn-small btn-ghost" type="button" data-action="view-class-students" data-id="${esc(c.id)}">Students</button>
                <button class="btn btn-small btn-ghost" type="button" data-action="edit-class" data-id="${esc(c.id)}">Edit</button>
                <button class="btn btn-small btn-secondary" type="button" data-action="cancel-class" data-id="${esc(c.id)}" ${c.status === 'cancelled' ? 'disabled' : ''}>Cancel</button>
                <button class="btn btn-small btn-danger" type="button" data-action="delete-class" data-id="${esc(c.id)}">Delete</button>
              </div>
            </td>
          </tr>`;
        }).join('');
      }
    } catch (err) {
      console.error('Classes render failed', err);
      tbody.innerHTML = emptyRow(8, `Could not load classes: ${err.message}`);
    }
  }

  function readClassForm(form) {
    const payload = {
      title: form.elements.title?.value.trim() || '',
      subject_id: Number(form.elements.subject_id?.value || 0),
      teacher_id: Number(form.elements.teacher_id?.value || 0),
      room: form.elements.room?.value.trim() || '',
      day_of_week: form.elements.day_of_week?.value || '',
      start_time: form.elements.start_time?.value || '',
      end_time: form.elements.end_time?.value || '',
      capacity: Number(form.elements.capacity?.value || 30),
      status: form.elements.status?.value || 'active',
      notes: form.elements.notes?.value.trim() || ''
    };
    return payload;
  }

  function validateClassPayload(p) {
    if (!p.title) return 'Class title is required.';
    if (!p.subject_id) return 'Please select a subject.';
    if (!p.teacher_id) return 'Please select a teacher.';
    if (!p.day_of_week) return 'Day of week is required.';
    if (!p.start_time || !p.end_time) return 'Start and end time are required.';
    if (p.start_time >= p.end_time) return 'End time must be after start time.';
    if (!Number.isFinite(p.capacity) || p.capacity < 1) return 'Capacity must be at least 1.';
    return null;
  }

  async function submitClassForm(e) {
    e.preventDefault();
    if (!isAdmin()) return;
    const form = e.currentTarget;
    const id = form.elements.id.value.trim();
    const payload = readClassForm(form);
    const errMsg = validateClassPayload(payload);
    if (errMsg) { showFormError('classFormError', errMsg); return; }
    const submit = document.getElementById('classSubmitBtn');
    showFormError('classFormError', '');
    setBusy(submit, true, id ? 'Saving...' : 'Adding...');
    try {
      if (id) {
        await api(`/api/admin/classes/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
        showMessage('Class updated. Enrolled students will see the latest schedule.', 'success');
      } else {
        await api('/api/admin/classes', { method: 'POST', body: payload });
        showMessage('Class added.', 'success');
      }
      state.editing.classId = null;
      form.reset();
      fillClassForm(null);
      await renderClasses();
      await refreshDashboardStatsQuiet();
    } catch (err) {
      showFormError('classFormError', err.message || 'Could not save class.');
    } finally {
      setBusy(submit, false);
    }
  }

  async function handleClassesTableClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const cls = state.classes.find(c => String(c.id) === String(id));
    if (!cls && action !== 'delete-class') return;

    if (action === 'edit-class') {
      state.editing.classId = cls.id;
      fillClassForm(cls);
      document.getElementById('classForm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (action === 'cancel-class') {
      if (!cls || cls.status === 'cancelled') return;
      const ok = window.confirm(`Cancel class "${cls.title}"? Enrolled students will be notified.`);
      if (!ok) return;
      try {
        await api(`/api/admin/classes/${encodeURIComponent(id)}`, { method: 'PUT', body: { status: 'cancelled' } });
        showMessage('Class cancelled. Affected students were notified.', 'success');
        await renderClasses();
        await refreshDashboardStatsQuiet();
      } catch (err) {
        showMessage(err.message || 'Could not cancel class.', 'error');
      }
    } else if (action === 'delete-class') {
      const ok = window.confirm(`Delete this class permanently? This cannot be undone.`);
      if (!ok) return;
      try {
        await api(`/api/admin/classes/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showMessage('Class deleted.', 'success');
        if (String(state.editing.classId) === String(id)) {
          state.editing.classId = null;
          const form = document.getElementById('classForm');
          form?.reset();
          fillClassForm(null);
        }
        await renderClasses();
        await refreshDashboardStatsQuiet();
        // clear students panel if it was showing this class
        if (String(state.classStudents.classId) === String(id)) {
          renderClassStudentsPanel(null, []);
        }
      } catch (err) {
        showMessage(err.message || 'Could not delete class.', 'error');
      }
    } else if (action === 'view-class-students') {
      await viewClassStudents(cls);
    }
  }

  function renderClassStudentsPanel(cls, students) {
    const title = document.getElementById('classStudentsTitle');
    const meta = document.getElementById('classStudentsMeta') || document.getElementById('classStudentsSubtitle');
    const body = document.getElementById('classStudentsBody') || document.getElementById('classStudentsTableBody');
    if (!body) return;
    if (!cls) {
      if (title) title.textContent = 'Enrolled students';
      if (meta) meta.textContent = 'Select "Students" on a class to see enrolled students.';
      body.innerHTML = emptyRow(4, 'No class selected.');
      return;
    }
    if (title) title.textContent = `Enrolled students — ${cls.title || 'Class'}`;
    if (meta) meta.textContent = `${classSubjectName(cls)} · ${classTeacherName(cls)} · ${dayLabel(cls.day_of_week)} ${fmtTime(cls.start_time)}-${fmtTime(cls.end_time)} · ${students.length} student(s)`;
    if (!students.length) {
      body.innerHTML = emptyRow(4, 'No students enrolled for this class yet.');
      return;
    }
    body.innerHTML = students.map(s => {
      const name = s.student_name || s.name || s.student?.name || `Student #${s.student_id || ''}`;
      const email = s.student_email || s.email || s.student?.email || '—';
      const status = s.enrollment_status || s.status || 'approved';
      const when = fmtDate(s.enrolled_at || s.created_at || s.updated_at);
      return `<tr>
        <td><div class="cell-main">${esc(name)}</div></td>
        <td>${esc(email)}</td>
        <td>${statusBadge(status)}</td>
        <td>${esc(when)}</td>
      </tr>`;
    }).join('');
  }

  async function viewClassStudents(cls) {
    if (!cls) return;
    const body = document.getElementById('classStudentsBody') || document.getElementById('classStudentsTableBody');
    if (body) setLoading(body, 4, 'Loading students...');
    // scroll panel into view if present
    document.getElementById('classStudentsPanel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    try {
      const data = await api(`/api/admin/classes/${encodeURIComponent(cls.id)}/students`);
      const students = normalizeList(data, 'students').length ? normalizeList(data, 'students')
        : normalizeList(data, 'enrollments');
      state.classStudents = { classId: cls.id, items: students };
      renderClassStudentsPanel(cls, students);
      const closeBtn = document.getElementById('closeClassStudentsBtn');
      if (closeBtn) closeBtn.classList.remove('hidden');
    } catch (err) {
      console.error('Load class students failed', err);
      if (body) body.innerHTML = emptyRow(4, `Could not load students: ${err.message}`);
      showMessage(err.message || 'Could not load enrolled students.', 'error');
    }
  }

  // ---------- enrollments (admin) ----------
  async function renderEnrollments() {
    if (!isAdmin()) return;
    const tbody = document.getElementById('adminEnrollmentsBody') || document.getElementById('adminEnrollmentsTableBody');
    if (!tbody) return;
    const filter = document.getElementById('adminEnrollmentStatusFilter');
    const status = filter ? filter.value : '';
    const q = (document.getElementById('adminEnrollmentSearch')?.value || '').trim().toLowerCase();
    // determine column count from header if possible
    const colCount = tbody.closest('table')?.querySelectorAll('thead th').length || 7;
    setLoading(tbody, colCount, 'Loading enrollment requests...');
    try {
      // load classes/subjects/teachers for name resolution if needed
      if (!state.classes.length) await loadClasses().catch(() => {});
      let enrollments = await loadEnrollments(status);
      if (q) {
        enrollments = enrollments.filter(e => {
          const student = e.student_name || e.student?.name || '';
          const email = e.student_email || e.student?.email || '';
          const cls = e.class_title || e.class?.title || state.classes.find(c => String(c.id) === String(e.class_id))?.title || '';
          const hay = `${student} ${email} ${cls}`.toLowerCase();
          return hay.includes(q);
        });
      }
      if (!enrollments.length) {
        tbody.innerHTML = emptyRow(colCount, status || q ? 'No enrollment requests match the current filters.' : 'No enrollment requests found.');
      } else {
        tbody.innerHTML = enrollments.map(e => {
          const student = e.student_name || e.student?.name || `Student #${e.student_id || '?'}`;
          const email = e.student_email || e.student?.email || '';
          const clsObj = state.classes.find(x => String(x.id) === String(e.class_id)) || e.class || null;
          const cls = e.class_title || clsObj?.title || `Class #${e.class_id || '?'}`;
          const schedule = clsObj ? `${dayLabel(clsObj.day_of_week)} ${fmtTime(clsObj.start_time)}-${fmtTime(clsObj.end_time)}` : (e.schedule || '');
          const when = fmtDate(e.created_at);
          const pending = (e.status || 'pending') === 'pending';

          if (colCount >= 7) {
            return `<tr data-id="${esc(e.id)}">
              <td><div class="cell-main">${esc(student)}</div></td>
              <td>${esc(email || '—')}</td>
              <td><div class="cell-main">${esc(cls)}</div></td>
              <td>${esc(schedule || '—')}</td>
              <td>${esc(when)}</td>
              <td>${statusBadge(e.status || 'pending')}</td>
              <td class="col-actions">
                <div class="table-actions">
                  <button class="btn btn-small btn-primary" type="button" data-action="approve-enrollment" data-id="${esc(e.id)}" ${pending ? '' : 'disabled'}>Approve</button>
                  <button class="btn btn-small btn-ghost" type="button" data-action="reject-enrollment" data-id="${esc(e.id)}" ${pending ? '' : 'disabled'}>Reject</button>
                </div>
              </td>
            </tr>`;
          }
          // fallback 6-col
          return `<tr data-id="${esc(e.id)}">
            <td><div class="cell-main">${esc(student)}</div><div class="muted small">${esc(email)}</div></td>
            <td><div class="cell-main">${esc(cls)}</div><div class="muted small">${esc(schedule)}</div></td>
            <td>${esc(when)}</td>
            <td>${statusBadge(e.status || 'pending')}</td>
            <td class="muted small">${esc(e.updated_at ? fmtDate(e.updated_at) : '—')}</td>
            <td class="col-actions">
              <div class="table-actions">
                <button class="btn btn-small btn-primary" type="button" data-action="approve-enrollment" data-id="${esc(e.id)}" ${pending ? '' : 'disabled'}>Approve</button>
                <button class="btn btn-small btn-ghost" type="button" data-action="reject-enrollment" data-id="${esc(e.id)}" ${pending ? '' : 'disabled'}>Reject</button>
              </div>
            </td>
          </tr>`;
        }).join('');
      }
    } catch (err) {
      console.error('Enrollments render failed', err);
      tbody.innerHTML = emptyRow(colCount, `Could not load enrollments: ${err.message}`);
    }
  }

  async function handleEnrollmentsTableClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (!id) return;
    if (action !== 'approve-enrollment' && action !== 'reject-enrollment') return;

    const verb = action === 'approve-enrollment' ? 'approve' : 'reject';
    const ok = window.confirm(`Are you sure you want to ${verb} this enrollment request?`);
    if (!ok) return;

    setBusy(btn, true, verb === 'approve' ? 'Approving...' : 'Rejecting...');
    try {
      await api(`/api/admin/enrollments/${encodeURIComponent(id)}/${verb}`, { method: 'POST' });
      showMessage(`Enrollment ${verb}d.`, 'success');
      await renderEnrollments();
      await refreshDashboardStatsQuiet();
      // if class students panel is open, refresh it
      if (state.classStudents.classId) {
        const cls = state.classes.find(c => String(c.id) === String(state.classStudents.classId));
        if (cls) await viewClassStudents(cls);
      }
    } catch (err) {
      showMessage(err.message || `Could not ${verb} enrollment.`, 'error');
      setBusy(btn, false);
    }
  }

  // ---------- announcements (admin) ----------
  async function renderAdminAnnouncements() {
    if (!isAdmin()) return;
    const list = document.getElementById('adminAnnouncementsList');
    const tbody = document.getElementById('adminAnnouncementsBody');
    if (!list && !tbody) return;
    try {
      const items = await loadAnnouncements();
      if (tbody) {
        if (!items.length) {
          tbody.innerHTML = emptyRow(4, 'No announcements yet.');
        } else {
          tbody.innerHTML = items.map(a => `
            <tr data-id="${esc(a.id)}">
              <td><div class="cell-main">${esc(a.title || 'Untitled')}</div></td>
              <td class="muted">${esc((a.body || '').slice(0, 120))}${(a.body || '').length > 120 ? '…' : ''}</td>
              <td>${esc(fmtDate(a.created_at))}</td>
              <td class="col-actions">
                <div class="table-actions">
                  <button class="btn btn-small btn-danger" type="button" data-action="delete-announcement" data-id="${esc(a.id)}">Delete</button>
                </div>
              </td>
            </tr>`).join('');
        }
        return;
      }
      if (list) {
        if (!items.length) {
          list.innerHTML = '<div class="empty-state">No announcements yet. Publish the first announcement.</div>';
        } else {
          list.innerHTML = items.map(a => `
            <article class="announcement-card" data-id="${esc(a.id)}">
              <div class="announcement-card-head">
                <div>
                  <h3 class="announcement-title">${esc(a.title || 'Untitled')}</h3>
                  <p class="muted small">${esc(fmtDate(a.created_at))}</p>
                </div>
                <button class="btn btn-small btn-danger" type="button" data-action="delete-announcement" data-id="${esc(a.id)}">Delete</button>
              </div>
              <p class="announcement-body">${esc(a.body || '')}</p>
            </article>`).join('');
        }
      }
    } catch (err) {
      console.error('Announcements render failed', err);
      if (tbody) tbody.innerHTML = emptyRow(4, `Could not load announcements: ${err.message}`);
      if (list) list.innerHTML = `<div class="empty-state">Could not load announcements: ${esc(err.message)}</div>`;
    }
  }

  async function submitAnnouncementForm(e) {
    e.preventDefault();
    if (!isAdmin()) return;
    const form = e.currentTarget;
    const title = form.elements.title?.value.trim() || '';
    const body = form.elements.body?.value.trim() || '';
    if (!title) { showFormError('announcementFormError', 'Title is required.'); return; }
    if (!body) { showFormError('announcementFormError', 'Message body is required.'); return; }
    const submit = document.getElementById('announcementSubmitBtn');
    showFormError('announcementFormError', '');
    setBusy(submit, true, 'Publishing...');
    try {
      await api('/api/admin/announcements', { method: 'POST', body: { title, body } });
      form.reset();
      showMessage('Announcement published.', 'success');
      await renderAdminAnnouncements();
    } catch (err) {
      showFormError('announcementFormError', err.message || 'Could not publish announcement.');
    } finally {
      setBusy(submit, false);
    }
  }

  async function handleAnnouncementsClick(e) {
    const btn = e.target.closest('[data-action="delete-announcement"]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (!id) return;
    const ok = window.confirm('Delete this announcement?');
    if (!ok) return;
    try {
      await api(`/api/admin/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showMessage('Announcement deleted.', 'success');
      await renderAdminAnnouncements();
    } catch (err) {
      showMessage(err.message || 'Could not delete announcement.', 'error');
    }
  }

  async function refreshDashboardStatsQuiet() {
    const statSubjects = document.getElementById('statSubjects');
    if (!statSubjects) return; // dashboard not present
    try {
      const [subjects, teachers, classes, enrollments] = await Promise.all([
        state.subjects.length ? Promise.resolve(state.subjects) : loadSubjects().catch(() => state.subjects),
        state.teachers.length ? Promise.resolve(state.teachers) : loadTeachers().catch(() => state.teachers),
        state.classes.length ? Promise.resolve(state.classes) : loadClasses().catch(() => state.classes),
        loadEnrollments('pending').catch(() => state.enrollments)
      ]);
      const activeClasses = (classes || []).filter(c => (c.status || 'active') === 'active');
      const pending = (enrollments || []).filter(e => (e.status || 'pending') === 'pending');
      const elS = document.getElementById('statSubjects');
      const elT = document.getElementById('statTeachers');
      const elC = document.getElementById('statClasses');
      const elP = document.getElementById('statPending');
      if (elS) elS.textContent = String((subjects || []).length);
      if (elT) elT.textContent = String((teachers || []).length);
      if (elC) elC.textContent = String(activeClasses.length);
      if (elP) elP.textContent = String(pending.length);
    } catch (e) {
      // quiet
      console.warn('Dashboard stats refresh failed', e);
    }
  }

  // ---------- routing / view rendering ----------
  function currentViewName() {
    // Try common shell conventions
    if (Darsly.state && Darsly.state.currentView) return Darsly.state.currentView;
    const hash = (location.hash || '').replace(/^#\/?/, '');
    if (hash) return hash;
    // look for visible section
    const visible = Array.from(document.querySelectorAll('.view')).find(v => !v.classList.contains('hidden') && v.style.display !== 'none');
    return visible ? visible.id.replace(/^view-/, '') : null;
  }

  async function renderView(viewName) {
    if (!isAdmin()) return;
    const v = viewName || currentViewName();
    switch (v) {
      case 'admin-dashboard': return renderDashboard();
      case 'admin-subjects': return renderSubjects();
      case 'admin-teachers': return renderTeachers();
      case 'admin-classes': return renderClasses();
      case 'admin-enrollments': return renderEnrollments();
      case 'admin-announcements': return renderAdminAnnouncements();
      default: return;
    }
  }

  async function renderAllAdmin() {
    if (!isAdmin()) return;
    await renderView(currentViewName());
  }

  // ---------- event binding ----------
  let bound = false;
  function bindEvents() {
    if (bound) return;
    bound = true;

    // Dashboard
    document.getElementById('adminRefreshDashboard')?.addEventListener('click', () => renderDashboard());
    document.addEventListener('click', (e) => {
      const goto = e.target.closest('[data-goto]');
      if (!goto) return;
      const target = goto.getAttribute('data-goto');
      if (target === 'admin-enrollments') {
        // Let shell handle if it listens; also try to trigger.
        if (typeof Darsly.navigate === 'function') {
          e.preventDefault();
          Darsly.navigate(target);
        } else if (typeof Darsly.showView === 'function') {
          e.preventDefault();
          Darsly.showView(target);
        } else {
          // fallback: click nav item
          const nav = document.querySelector(`.nav-item[data-view="${CSS.escape(target)}"]`);
          if (nav) { e.preventDefault(); nav.click(); }
        }
      }
    });

    // Subjects
    document.getElementById('subjectForm')?.addEventListener('submit', submitSubjectForm);
    document.getElementById('subjectCancelBtn')?.addEventListener('click', () => {
      state.editing.subjectId = null;
      document.getElementById('subjectForm')?.reset();
      fillSubjectForm(null);
    });
    document.getElementById('refreshSubjectsBtn')?.addEventListener('click', () => renderSubjects());
    document.getElementById('subjectsTableBody')?.addEventListener('click', handleSubjectsTableClick);

    // Teachers
    document.getElementById('teacherForm')?.addEventListener('submit', submitTeacherForm);
    document.getElementById('teacherCancelBtn')?.addEventListener('click', () => {
      state.editing.teacherId = null;
      document.getElementById('teacherForm')?.reset();
      fillTeacherForm(null);
    });
    document.getElementById('refreshTeachersBtn')?.addEventListener('click', () => renderTeachers());
    document.getElementById('teachersTableBody')?.addEventListener('click', handleTeachersTableClick);

    // Classes
    document.getElementById('classForm')?.addEventListener('submit', submitClassForm);
    document.getElementById('classCancelBtn')?.addEventListener('click', () => {
      state.editing.classId = null;
      document.getElementById('classForm')?.reset();
      fillClassForm(null);
    });
    document.getElementById('refreshClassesBtn')?.addEventListener('click', () => renderClasses());
    document.getElementById('classesTableBody')?.addEventListener('click', handleClassesTableClick);
    document.getElementById('adminClassStatusFilter')?.addEventListener('change', () => renderClasses());
    document.getElementById('adminClassSearch')?.addEventListener('input', () => {
      clearTimeout(bindEvents._classSearchT);
      bindEvents._classSearchT = setTimeout(() => renderClasses(), 200);
    });
    document.getElementById('closeClassStudentsBtn')?.addEventListener('click', () => {
      state.classStudents = { classId: null, items: [] };
      renderClassStudentsPanel(null, []);
      document.getElementById('closeClassStudentsBtn')?.classList.add('hidden');
    });

    // Enrollments
    document.getElementById('refreshEnrollmentsBtn')?.addEventListener('click', () => renderEnrollments());
    document.getElementById('adminEnrollmentStatusFilter')?.addEventListener('change', () => renderEnrollments());
    document.getElementById('adminEnrollmentSearch')?.addEventListener('input', () => {
      clearTimeout(bindEvents._enrollSearchT);
      bindEvents._enrollSearchT = setTimeout(() => renderEnrollments(), 200);
    });
    const enrollBody = document.getElementById('adminEnrollmentsBody') || document.getElementById('adminEnrollmentsTableBody');
    enrollBody?.addEventListener('click', handleEnrollmentsTableClick);

    // Announcements
    document.getElementById('announcementForm')?.addEventListener('submit', submitAnnouncementForm);
    document.getElementById('refreshAnnouncementsBtn')?.addEventListener('click', () => renderAdminAnnouncements());
    document.getElementById('refreshAdminAnnouncementsBtn')?.addEventListener('click', () => renderAdminAnnouncements());
    document.getElementById('adminAnnouncementsList')?.addEventListener('click', handleAnnouncementsClick);
    document.getElementById('adminAnnouncementsBody')?.addEventListener('click', handleAnnouncementsClick);

    // Re-render when shell emits navigation events (custom or hash)
    window.addEventListener('hashchange', () => renderView());
    document.addEventListener('darsly:view-change', (e) => {
      const view = e.detail?.view || e.detail?.name || e.detail;
      renderView(view);
    });
    document.addEventListener('darsly:auth-change', () => {
      if (isAdmin()) renderView();
    });

    // When nav items are clicked, render after a tick (in case shell handles routing)
    document.getElementById('mainNav')?.addEventListener('click', (e) => {
      const item = e.target.closest('.nav-item[data-view]');
      if (!item) return;
      const view = item.getAttribute('data-view');
      if (view && view.startsWith('admin-')) {
        setTimeout(() => renderView(view), 0);
      }
    });
  }

  function init(ctx) {
    bindEvents();
    if (ctx && ctx.api) Darsly.api = Darsly.api || ctx.api;
    // initial render for current view if admin
    if (isAdmin()) {
      // Delay slightly so shell can finish showing the view
      setTimeout(() => renderView(), 0);
    }
  }

  // Public API
  const AdminAPI = {
    init,
    // Shell hook (AGENT_05 style): loadView(view, ctx)
    loadView: async (view, ctx) => {
      if (ctx) {
        // adopt shell helpers if provided
        if (ctx.showGlobalMessage) Darsly.showMessage = ctx.showGlobalMessage;
        if (ctx.apiGet) {
          Darsly.api = Darsly.api || {};
          Darsly.api.request = Darsly.api.request || (async (path, options = {}) => {
            const method = (options.method || 'GET').toUpperCase();
            if (method === 'GET') return ctx.apiGet(path);
            if (method === 'POST') return ctx.apiPost(path, options.body);
            if (method === 'PUT') return ctx.apiPut(path, options.body);
            if (method === 'PATCH') return ctx.apiPatch(path, options.body);
            if (method === 'DELETE') return ctx.apiDel(path);
            return ctx.api(path, options);
          });
        }
        if (ctx.state) Darsly.state = Object.assign(ctx.state, Darsly.state || {});
      }
      bindEvents();
      return renderView(view);
    },
    renderView,
    renderAll: renderAllAdmin,
    renderDashboard,
    renderSubjects,
    renderTeachers,
    renderClasses,
    renderEnrollments,
    renderAnnouncements: renderAdminAnnouncements,
    viewClassStudents,
    state
  };

  Darsly.Admin = Object.assign(Darsly.Admin || {}, AdminAPI);
  // Compatibility with AGENT_05 shell (expects window.DarslyAdmin.loadView)
  window.DarslyAdmin = Object.assign(window.DarslyAdmin || {}, AdminAPI);

  // Self-init when DOM ready (safe if shell also calls init)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

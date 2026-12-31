/**
 * DARSLY static app (GitHub Pages compatible)
 * - No backend, no API calls, no tunnel
 * - Stores teachers in localStorage
 * - Admin password gate from config.js (static-site convenience only)
 */
(function () {
  'use strict';

  const CFG = window.DARSLY_CONFIG || {};
  const STORAGE_KEY = CFG.storageKey || 'darsly_teachers_v2';
  const ADMIN_PASSWORD = String(CFG.adminPassword || 'admin123');
  const ADMIN_SESSION_KEY = 'darsly_admin_session_v1';

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function uid() {
    return 't_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function loadTeachers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((t) => t && typeof t === 'object')
        .map((t) => ({
          id: String(t.id || uid()),
          name: String(t.name || '').trim(),
          working_time: String(t.working_time || '').trim(),
          notes: String(t.notes || '').trim(),
        }))
        .filter((t) => t.name && t.working_time);
    } catch {
      return [];
    }
  }

  function saveTeachers(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }


  function escapeMultiline(value) {
    return escapeHtml(value).split('\n').join('<br>');
  }
  function showMessage(text, type) {
    const el = $('globalMessage');
    if (!el) return;
    el.textContent = text;
    el.className = 'global-message ' + (type === 'error' ? 'global-message-error' : 'global-message-success');
    el.classList.remove('hidden');
    clearTimeout(showMessage._t);
    showMessage._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function clearMessage() {
    const el = $('globalMessage');
    if (!el) return;
    el.textContent = '';
    el.className = 'global-message hidden';
  }

  // ---------- state ----------
  let teachers = loadTeachers();
  let editingId = null;

  function isAdmin() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  }
  function setAdmin(v) {
    if (v) sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    else sessionStorage.removeItem(ADMIN_SESSION_KEY);
  }

  // ---------- routing/views ----------
  function showView(name) {
    const map = {
      schedule: 'scheduleView',
      login: 'adminLoginView',
      admin: 'adminView',
    };
    Object.values(map).forEach((id) => {
      const el = $(id);
      if (el) el.classList.toggle('active', id === map[name]);
    });

    // Header buttons
    const logoutBtn = $('logoutAdminBtn');
    if (logoutBtn) logoutBtn.classList.toggle('hidden', !isAdmin());

    const navAdminBtn = $('navAdminBtn');
    if (navAdminBtn) navAdminBtn.textContent = isAdmin() ? 'Admin panel' : 'Admin';

    clearMessage();
  }

  function goAdmin() {
    if (isAdmin()) {
      renderAdmin();
      showView('admin');
    } else {
      showView('login');
    }
  }

  // ---------- rendering ----------
  function filteredTeachers(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return teachers.slice();
    return teachers.filter((t) =>
      t.name.toLowerCase().includes(q) ||
      t.working_time.toLowerCase().includes(q) ||
      (t.notes || '').toLowerCase().includes(q)
    );
  }

  function renderPublic() {
    const body = $('publicTeachersBody');
    if (!body) return;
    const q = $('publicSearch') ? $('publicSearch').value : '';
    const list = filteredTeachers(q);

    if (list.length === 0) {
      const msg = teachers.length === 0
        ? 'No teachers have been added yet. Please check back later.'
        : 'No teachers match your search.';
      body.innerHTML = `<tr><td colspan="3" class="empty-cell">${escapeHtml(msg)}</td></tr>`;
      return;
    }

    body.innerHTML = list.map((t) => `
      <tr>
        <td>${escapeHtml(t.name)}</td>
        <td>${escapeMultiline(t.working_time)}</td>
        <td>${escapeHtml(t.notes || '—')}</td>
      </tr>
    `).join('');
  }

  function renderAdmin() {
    const body = $('adminTeachersBody');
    if (!body) return;
    const q = $('adminSearch') ? $('adminSearch').value : '';
    const list = filteredTeachers(q);

    if (list.length === 0) {
      const msg = teachers.length === 0
        ? 'No teachers added yet.'
        : 'No teachers match your search.';
      body.innerHTML = `<tr><td colspan="4" class="empty-cell">${escapeHtml(msg)}</td></tr>`;
      return;
    }

    body.innerHTML = list.map((t) => `
      <tr>
        <td>${escapeHtml(t.name)}</td>
        <td>${escapeMultiline(t.working_time)}</td>
        <td>${escapeHtml(t.notes || '—')}</td>
        <td class="col-actions">
          <div class="table-actions">
            <button type="button" class="btn btn-sm btn-secondary" data-action="edit" data-id="${escapeHtml(t.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${escapeHtml(t.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function renderAll() {
    renderPublic();
    if (isAdmin()) renderAdmin();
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
    if (err) err.textContent = '';
  }

  function startEdit(id) {
    const t = teachers.find((x) => x.id === id);
    if (!t) return;
    editingId = id;
    const form = $('teacherForm');
    if (!form) return;
    form.querySelector('input[name="id"]').value = t.id;
    form.querySelector('input[name="name"]').value = t.name;
    form.querySelector('input[name="working_time"]').value = t.working_time;
    form.querySelector('input[name="notes"]').value = t.notes || '';
    const title = $('teacherFormTitle');
    if (title) title.textContent = 'Edit teacher';
    const saveBtn = $('teacherSaveBtn');
    if (saveBtn) saveBtn.textContent = 'Update teacher';
    const cancelBtn = $('teacherCancelBtn');
    if (cancelBtn) cancelBtn.classList.remove('hidden');
    const err = $('teacherFormError');
    if (err) err.textContent = '';
    form.querySelector('input[name="name"]').focus();
  }

  function upsertTeacher(payload) {
    const name = String(payload.name || '').trim();
    const working_time = String(payload.working_time || '').trim();
    const notes = String(payload.notes || '').trim();

    if (!name) return { ok: false, error: 'Teacher name is required.' };
    if (!working_time) return { ok: false, error: 'Working time is required.' };

    if (editingId) {
      const idx = teachers.findIndex((t) => t.id === editingId);
      if (idx === -1) return { ok: false, error: 'Teacher not found.' };
      teachers[idx] = { ...teachers[idx], name, working_time, notes };
      saveTeachers(teachers);
      return { ok: true, message: 'Teacher updated.' };
    }

    teachers.push({ id: uid(), name, working_time, notes });
    saveTeachers(teachers);
    return { ok: true, message: 'Teacher added.' };
  }

  function deleteTeacher(id) {
    const t = teachers.find((x) => x.id === id);
    if (!t) return;
    const ok = window.confirm(`Delete "${t.name}" from the schedule?`);
    if (!ok) return;
    teachers = teachers.filter((x) => x.id !== id);
    saveTeachers(teachers);
    if (editingId === id) resetTeacherForm();
    renderAll();
    showMessage('Teacher deleted.', 'success');
  }

  // ---------- events ----------
  function bindEvents() {
    const navScheduleBtn = $('navScheduleBtn');
    if (navScheduleBtn) navScheduleBtn.addEventListener('click', () => {
      showView('schedule');
      renderPublic();
    });

    const navAdminBtn = $('navAdminBtn');
    if (navAdminBtn) navAdminBtn.addEventListener('click', goAdmin);

    const logoutBtn = $('logoutAdminBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => {
      setAdmin(false);
      resetTeacherForm();
      showView('schedule');
      showMessage('Admin logged out.', 'success');
    });

    const loginForm = $('adminLoginForm');
    if (loginForm) loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = $('adminLoginError');
      if (err) err.textContent = '';
      const pw = (new FormData(loginForm).get('password') || '').toString();
      if (!pw) {
        if (err) err.textContent = 'Password is required.';
        return;
      }
      if (pw !== ADMIN_PASSWORD) {
        if (err) err.textContent = 'Incorrect password.';
        return;
      }
      setAdmin(true);
      loginForm.reset();
      renderAdmin();
      showView('admin');
      showMessage('Admin access granted.', 'success');
    });

    const teacherForm = $('teacherForm');
    if (teacherForm) teacherForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = $('teacherFormError');
      if (err) err.textContent = '';
      const fd = new FormData(teacherForm);
      const result = upsertTeacher({
        name: fd.get('name'),
        working_time: fd.get('working_time'),
        notes: fd.get('notes'),
      });
      if (!result.ok) {
        if (err) err.textContent = result.error;
        return;
      }
      resetTeacherForm();
      renderAll();
      showMessage(result.message, 'success');
    });

    const cancelBtn = $('teacherCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetTeacherForm);

    const adminBody = $('adminTeachersBody');
    if (adminBody) adminBody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      if (action === 'edit') startEdit(id);
      if (action === 'delete') deleteTeacher(id);
    });

    const publicSearch = $('publicSearch');
    if (publicSearch) publicSearch.addEventListener('input', renderPublic);

    const adminSearch = $('adminSearch');
    if (adminSearch) adminSearch.addEventListener('input', renderAdmin);
  }

  // ---------- init ----------
  function init() {
    bindEvents();
    resetTeacherForm();
    renderPublic();
    showView('schedule');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

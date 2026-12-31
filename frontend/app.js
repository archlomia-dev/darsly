/**
 * DARSLY static app (GitHub Pages compatible)
 * - No backend, no tunnel, no Flask required
 * - Data stored in browser localStorage
 * - Admin manages teachers and working time
 */
(() => {
  'use strict';

  const config = window.DARSLY_CONFIG || {};
  const STORAGE_KEY = config.storageKey || 'darsly_teachers_v2';
  const ADMIN_PASSWORD = config.adminPassword || 'admin123';
  const ADMIN_SESSION_KEY = 'darsly_admin_logged_in';

  const $ = (id) => document.getElementById(id);
  const state = {
    teachers: [],
    editingId: null,
    isAdmin: sessionStorage.getItem(ADMIN_SESSION_KEY) === '1',
  };

  function uid() {
    return 't_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

  function saveTeachers() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.teachers));
  }

  function showMessage(text, type = 'info') {
    const el = $('globalMessage');
    if (!el) return;
    el.textContent = text || '';
    el.className = `global-message global-message-${type}`;
    el.classList.toggle('hidden', !text);
    if (text) {
      window.clearTimeout(showMessage._t);
      showMessage._t = window.setTimeout(() => {
        if (el.textContent === text) el.classList.add('hidden');
      }, 3500);
    }
  }

  function showView(name) {
    const views = ['scheduleView', 'adminLoginView', 'adminView'];
    views.forEach((id) => {
      const el = $(id);
      if (el) el.classList.toggle('active', id === name);
    });
    $('logoutAdminBtn').classList.toggle('hidden', !state.isAdmin);
    showMessage('');
  }

  function goAdmin() {
    if (state.isAdmin) {
      showView('adminView');
      renderAdmin();
    } else {
      showView('adminLoginView');
    }
  }

  function renderPublic() {
    const q = ($('publicSearch').value || '').trim().toLowerCase();
    const tbody = $('publicTeachersBody');
    const rows = state.teachers.filter((t) => {
      if (!q) return true;
      return (t.name + ' ' + t.working_time + ' ' + t.notes).toLowerCase().includes(q);
    });

    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="3" class="empty-cell">${q ? 'No teachers match your search.' : 'No teachers added yet.'}</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.map((t) => `
      <tr>
        <td>${escapeHtml(t.name)}</td>
        <td>${escapeHtml(t.working_time)}</td>
        <td>${escapeHtml(t.notes || '—')}</td>
      </tr>
    `).join('');
  }

  function renderAdmin() {
    const q = ($('adminSearch').value || '').trim().toLowerCase();
    const tbody = $('adminTeachersBody');
    const rows = state.teachers.filter((t) => {
      if (!q) return true;
      return (t.name + ' ' + t.working_time + ' ' + t.notes).toLowerCase().includes(q);
    });

    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="empty-cell">${q ? 'No teachers match your search.' : 'No teachers added yet. Use the form to add one.'}</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.map((t) => `
      <tr>
        <td>${escapeHtml(t.name)}</td>
        <td>${escapeHtml(t.working_time)}</td>
        <td>${escapeHtml(t.notes || '—')}</td>
        <td class="col-actions">
          <div class="table-actions">
            <button class="btn btn-secondary btn-sm" type="button" data-action="edit" data-id="${escapeHtml(t.id)}">Edit</button>
            <button class="btn btn-danger btn-sm" type="button" data-action="delete" data-id="${escapeHtml(t.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function setFormError(id, msg) {
    const el = $(id);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('visible', !!msg);
  }

  function resetTeacherForm() {
    state.editingId = null;
    $('teacherForm').reset();
    $('teacherFormTitle').textContent = 'Add teacher';
    $('teacherSaveBtn').textContent = 'Save teacher';
    $('teacherCancelBtn').classList.add('hidden');
    setFormError('teacherFormError', '');
  }

  function startEdit(id) {
    const t = state.teachers.find((x) => x.id === id);
    if (!t) return;
    state.editingId = id;
    const form = $('teacherForm');
    form.name.value = t.name;
    form.working_time.value = t.working_time;
    form.notes.value = t.notes || '';
    $('teacherFormTitle').textContent = 'Edit teacher';
    $('teacherSaveBtn').textContent = 'Update teacher';
    $('teacherCancelBtn').classList.remove('hidden');
    setFormError('teacherFormError', '');
    form.name.focus();
  }

  function deleteTeacher(id) {
    const t = state.teachers.find((x) => x.id === id);
    if (!t) return;
    const ok = window.confirm(`Delete "${t.name}" from the schedule?`);
    if (!ok) return;
    state.teachers = state.teachers.filter((x) => x.id !== id);
    saveTeachers();
    if (state.editingId === id) resetTeacherForm();
    renderPublic();
    renderAdmin();
    showMessage('Teacher removed.', 'success');
  }

  function onTeacherSubmit(e) {
    e.preventDefault();
    setFormError('teacherFormError', '');
    const form = e.currentTarget;
    const name = form.name.value.trim();
    const working_time = form.working_time.value.trim();
    const notes = form.notes.value.trim();

    if (!name) { setFormError('teacherFormError', 'Teacher name is required.'); return; }
    if (!working_time) { setFormError('teacherFormError', 'Working time is required.'); return; }

    if (state.editingId) {
      const idx = state.teachers.findIndex((t) => t.id === state.editingId);
      if (idx === -1) { setFormError('teacherFormError', 'Teacher not found.'); return; }
      state.teachers[idx] = { ...state.teachers[idx], name, working_time, notes };
      saveTeachers();
      resetTeacherForm();
      renderPublic();
      renderAdmin();
      showMessage('Teacher updated.', 'success');
      return;
    }

    state.teachers.unshift({ id: uid(), name, working_time, notes });
    saveTeachers();
    resetTeacherForm();
    renderPublic();
    renderAdmin();
    showMessage('Teacher added.', 'success');
  }

  function onAdminLogin(e) {
    e.preventDefault();
    setFormError('adminLoginError', '');
    const password = e.currentTarget.password.value;
    if (password !== ADMIN_PASSWORD) {
      setFormError('adminLoginError', 'Incorrect password.');
      return;
    }
    state.isAdmin = true;
    sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    e.currentTarget.reset();
    showView('adminView');
    renderAdmin();
    showMessage('Admin signed in.', 'success');
  }

  function logoutAdmin() {
    state.isAdmin = false;
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    resetTeacherForm();
    showView('scheduleView');
    renderPublic();
    showMessage('Signed out.', 'info');
  }

  function bind() {
    $('navScheduleBtn').addEventListener('click', () => { showView('scheduleView'); renderPublic(); });
    $('navAdminBtn').addEventListener('click', goAdmin);
    $('logoutAdminBtn').addEventListener('click', logoutAdmin);
    $('adminLoginForm').addEventListener('submit', onAdminLogin);
    $('teacherForm').addEventListener('submit', onTeacherSubmit);
    $('teacherCancelBtn').addEventListener('click', resetTeacherForm);
    $('publicSearch').addEventListener('input', renderPublic);
    $('adminSearch').addEventListener('input', renderAdmin);

    $('adminTeachersBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      if (action === 'edit') startEdit(id);
      if (action === 'delete') deleteTeacher(id);
    });
  }

  function init() {
    // No fake seed data. Start empty unless admin saved data.
    state.teachers = loadTeachers();
    bind();
    renderPublic();
    showView('scheduleView');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

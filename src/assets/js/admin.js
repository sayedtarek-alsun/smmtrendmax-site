/* SMMTRENDMAX — admin panel: services CRUD, users, wallet credit, reset links. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const toast = (m, k) => (window.toast ? window.toast(m, k) : console.log(m));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const fmt = (v) => API.money(v);

  const PLATFORMS = (window.SITE ? window.SITE.platforms : []).map((p) => ({ key: p.key, name: p.name }));
  let state = { tab: 'overview', services: [], editing: null, users: [], programs: [] };

  function setTab(tab) {
    state.tab = tab;
    $$('.tab-btn').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    $$('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
    if (tab === 'overview') loadOverview();
    if (tab === 'services') loadServices();
    if (tab === 'users') loadUsers();
    if (tab === 'orders') loadOrders();
    if (tab === 'resets') loadResets();
  }

  /* ---------------- overview ---------------- */
  async function loadOverview() {
    try {
      const data = await API.call('/api/admin/overview');
      $('#statUsers').textContent = data.users.total;
      $('#statAdmins').textContent = data.users.admins;
      $('#statServices').textContent = data.services.active + ' / ' + data.services.total;
      $('#statBalance').textContent = fmt(data.users.balance_sum) + ' ج.م';
      $('#statResets').textContent = data.reset_requests;
    } catch (err) { toast(err.message); }
  }

  /* ---------------- services ---------------- */
  function platformName(key) {
    const p = PLATFORMS.find((x) => x.key === key);
    return p ? p.name : key;
  }

  async function loadPrograms() {
    try {
      const data = await API.call('/api/admin/programs');
      state.programs = data.programs;
      const sel = $('#f_program');
      if (sel) {
        const current = sel.value;
        sel.innerHTML = '<option value="">بدون قسم</option>' +
          state.programs.map((p) => `<option value="${p.id}">${esc(p.name)} (${p.service_count})</option>`).join('');
        sel.value = current;
      }
      const list = $('#progList');
      if (list) list.textContent = state.programs.map((p) => `${p.name} (${p.service_count})`).join(' · ') || 'مفيش أقسام بعد';
    } catch (err) { toast(err.message); }
  }

  async function loadServices() {
    try {
      const data = await API.call('/api/admin/services');
      state.services = data.services;
      renderServices();
    } catch (err) { toast(err.message); }
  }

  function renderServices() {
    const q = ($('#svcFilter').value || '').trim().toLowerCase();
    const list = state.services.filter((s) =>
      !q || String(s.id).includes(q) || s.name.toLowerCase().includes(q) || s.platform.includes(q) || s.category.includes(q));
    $('#svcCount').textContent = `${list.length} خدمة`;
    $('#svcTableBody').innerHTML = list.map((s) => `
      <tr class="${s.active ? '' : 'row-off'}">
        <td class="mono">#${s.id}</td>
        <td>
          <b>${esc(s.name)}</b>
          <div class="muted small">${esc(s.category)} · ${esc(platformName(s.platform))}${s.badge ? ' · ' + (s.badge === 'hot' ? 'الأكثر طلباً' : 'فوري') : ''}</div>
        </td>
        <td class="mono">${fmt(s.price)}</td>
        <td class="mono small">${s.min}–${s.max}</td>
        <td class="small">${esc(s.time)}</td>
        <td>${s.refill ? '<span class="flag f-refill">تعويض</span>' : '<span class="flag f-norefill">بدون</span>'}</td>
        <td>${s.active ? '<span class="dot-on"></span>ظاهرة' : '<span class="dot-off"></span>مخفية'}</td>
        <td class="row-actions">
          <button class="mini" data-edit="${s.id}">تعديل</button>
          <button class="mini" data-toggle="${s.id}">${s.active ? 'إخفاء' : 'إظهار'}</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="8" class="empty-cell">مفيش خدمات.</td></tr>';

    $$('[data-edit]').forEach((b) => b.addEventListener('click', () => openEditor(Number(b.dataset.edit))));
    $$('[data-toggle]').forEach((b) => b.addEventListener('click', () => toggleService(Number(b.dataset.toggle))));
  }

  async function toggleService(id) {
    const svc = state.services.find((s) => s.id === id);
    if (!svc) return;
    try {
      await API.call('/api/admin/services/' + id, { method: 'PATCH', body: { active: !svc.active } });
      toast(svc.active ? 'اتخفت الخدمة' : 'ظهرت الخدمة', 'ok');
      loadServices();
    } catch (err) { toast(err.message); }
  }

  function openEditor(id) {
    const svc = id ? state.services.find((s) => s.id === id) : null;
    state.editing = svc || null;
    const f = $('#svcForm');
    f.reset();
    $('#editorTitle').textContent = svc ? `تعديل خدمة #${svc.id}` : 'خدمة جديدة';
    $('#f_id').value = svc ? svc.id : '';
    $('#f_id').disabled = !!svc;
    $('#f_name').value = svc ? svc.name : '';
    $('#f_platform').value = svc ? svc.platform : 'instagram';
    $('#f_category').value = svc ? svc.category : '';
    $('#f_min').value = svc ? svc.min : 100;
    $('#f_max').value = svc ? svc.max : 10000;
    $('#f_time').value = svc ? svc.time : '0–1 ساعة';
    $('#f_price').value = svc ? svc.price : 10;
    $('#f_sort').value = svc ? svc.sort : 0;
    $('#f_badge').value = svc && svc.badge ? svc.badge : '';
    $('#f_desc').value = svc && svc.description ? svc.description : '';
    $('#f_program').value = svc && svc.program_id ? String(svc.program_id) : '';
    $('#f_refill').checked = !!(svc && svc.refill);
    $('#f_cancel').checked = !!(svc && svc.cancel);
    $('#f_active').checked = svc ? !!svc.active : true;
    $('#svcEditor').hidden = false;
    $('#svcEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('#svcForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      name: $('#f_name').value.trim(),
      platform: $('#f_platform').value,
      category: $('#f_category').value.trim(),
      min: Number($('#f_min').value),
      max: Number($('#f_max').value),
      time: $('#f_time').value.trim(),
      price: Number($('#f_price').value),
      sort: Number($('#f_sort').value),
      badge: $('#f_badge').value || null,
      description: $('#f_desc').value.trim() || null,
      program_id: $('#f_program').value || null,
      refill: $('#f_refill').checked,
      cancel: $('#f_cancel').checked,
      active: $('#f_active').checked,
    };
    const err = $('#svcErr');
    err.classList.remove('show');
    try {
      if (state.editing) {
        await API.call('/api/admin/services/' + state.editing.id, { method: 'PATCH', body });
        toast('اتعدلت الخدمة', 'ok');
      } else {
        const id = $('#f_id').value.trim();
        if (id) body.id = Number(id);
        const data = await API.call('/api/admin/services', { method: 'POST', body });
        toast('اتضافت خدمة #' + data.service.id, 'ok');
      }
      $('#svcEditor').hidden = true;
      state.editing = null;
      loadServices();
      loadOverview();
    } catch (e2) {
      err.textContent = e2.message;
      err.classList.add('show');
    }
  });

  /* ---------------- users ---------------- */
  async function loadUsers() {
    const q = ($('#userFilter').value || '').trim();
    try {
      const data = await API.call('/api/admin/users?q=' + encodeURIComponent(q));
      state.users = data.users;
      $('#userTableBody').innerHTML = data.users.map((u) => `
        <tr>
          <td class="mono">#${u.id}</td>
          <td><b>${esc(u.username)}</b>${u.role === 'admin' ? ' <span class="chip-role is-admin">سيد طارق</span>' : ''}
            <div class="muted small">${esc(u.email)}</div></td>
          <td class="mono">${fmt(u.balance)}</td>
          <td class="small muted">${u.last_login_at ? new Date(u.last_login_at).toLocaleDateString('ar-EG') : '—'}</td>
          <td class="row-actions">
            <input class="mini-input" type="number" step="0.01" placeholder="مبلغ" id="amt-${u.id}">
            <button class="mini" data-credit="${u.id}">إضافة رصيد</button>
            <button class="mini" data-reset="${u.id}" title="لينك استعادة كلمة المرور">لينك استعادة</button>
          </td>
        </tr>`).join('') || '<tr><td colspan="5" class="empty-cell">مفيش مستخدمين.</td></tr>';

      $$('[data-credit]').forEach((b) => b.addEventListener('click', () => credit(Number(b.dataset.credit))));
      $$('[data-reset]').forEach((b) => b.addEventListener('click', () => makeResetLink(Number(b.dataset.reset))));
    } catch (err) { toast(err.message); }
  }

  async function credit(id) {
    const input = $('#amt-' + id);
    const amount = Number(input.value);
    if (!amount) { toast('اكتب المبلغ الأول'); return; }
    try {
      const data = await API.call('/api/admin/users/' + id + '/balance', {
        method: 'POST',
        body: { amount, note: 'شحن يدوي من لوحة التحكم' },
      });
      toast(`رصيد ${data.user.username} بقى ${fmt(data.user.balance)} ج.م`, 'ok');
      input.value = '';
      loadUsers();
      loadOverview();
    } catch (err) { toast(err.message); }
  }

  async function makeResetLink(userId) {
    try {
      const data = await API.call('/api/admin/users/' + userId + '/reset-link', { method: 'POST' });
      $('#linkOut').hidden = false;
      $('#linkValue').value = data.url;
      $('#linkOut').scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('اتعمل لينك صالح ' + data.expires_in_hours + ' ساعة', 'ok');
    } catch (err) { toast(err.message); }
  }

  /* ---------------- orders ---------------- */
  const ORDER_STATUS = [
    ['pending', 'قيد الانتظار'], ['processing', 'جاري التنفيذ'],
    ['completed', 'مكتمل'], ['canceled', 'ملغي'],
  ];

  async function loadOrders() {
    try {
      const data = await API.call('/api/admin/orders');
      $('#orderTableBody').innerHTML = data.orders.map((o) => `
        <tr>
          <td class="mono"><a class="row-link" href="/order?id=${o.id}">#${o.id}</a></td>
          <td><b>${esc(o.username)}</b></td>
          <td class="small">${esc(o.service_name)}${o.channel_name ? `<div class="muted small">${esc(o.channel_name)}</div>` : ''}${Array.isArray(o.items) && o.items.length ? `<div class="muted small">${o.items.map((i) => esc(i.label)).join(' + ')}</div>` : ''}</td>
          <td class="small"><a href="${esc(o.link)}" target="_blank" rel="noopener">${esc(o.link.replace(/^https?:\/\//, '').slice(0, 30))}…</a></td>
          <td class="mono">${Number(o.quantity).toLocaleString('en-US')}</td>
          <td class="mono">${fmt(o.charge)}</td>
          <td>
            <select class="mini-input" id="ost-${o.id}">
              ${ORDER_STATUS.map(([v, l]) => `<option value="${v}"${o.status === v ? ' selected' : ''}>${l}</option>`).join('')}
            </select>
          </td>
          <td><input class="mini-input wide" id="onote-${o.id}" value="${esc(o.progress_note || '')}" placeholder="مثال: جاري العمل على تسريع الطلب"></td>
          <td><button class="mini" data-order="${o.id}">حفظ</button></td>
        </tr>`).join('') || '<tr><td colspan="9" class="empty-cell">مفيش طلبات لسه.</td></tr>';

      $$('[data-order]').forEach((b) => b.addEventListener('click', () => saveOrder(Number(b.dataset.order))));
      // saving happens as soon as the status or the customer line changes
      data.orders.forEach((o) => {
        const st = $('#ost-' + o.id);
        const nt = $('#onote-' + o.id);
        if (st) st.addEventListener('change', () => saveOrder(o.id, true));
        if (nt) nt.addEventListener('change', () => saveOrder(o.id, true));
      });
    } catch (err) { toast(err.message); }
  }

  async function saveOrder(id, silent) {
    const status = $('#ost-' + id).value;
    const progress_note = $('#onote-' + id).value.trim();
    try {
      await API.call('/api/admin/orders/' + id, { method: 'PATCH', body: { status, progress_note } });
      toast('اتحفظ الطلب #' + id, 'ok');
      if (!silent) loadOrders();
    } catch (err) { toast(err.message); }
  }

  /* ---------------- reset requests ---------------- */
  async function loadResets() {
    try {
      const data = await API.call('/api/admin/reset-requests');
      $('#resetTableBody').innerHTML = data.requests.map((r) => `
        <tr>
          <td><b>${esc(r.username)}</b><div class="muted small">${esc(r.email)}</div></td>
          <td class="small muted">${new Date(r.created_at).toLocaleString('ar-EG')}</td>
          <td class="small muted">${new Date(r.expires_at).toLocaleString('ar-EG')}</td>
          <td><button class="mini" data-link="${r.user_id}">توليد لينك</button></td>
        </tr>`).join('') || '<tr><td colspan="4" class="empty-cell">مفيش طلبات استعادة مفتوحة.</td></tr>';
      $$('[data-link]').forEach((b) => b.addEventListener('click', () => makeResetLink(Number(b.dataset.link))));
    } catch (err) { toast(err.message); }
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    if (!API.requireLogin('/admin')) return;
    let user;
    try {
      const data = await API.call('/api/auth/me');
      user = data.user;
      API.setSession(API.getToken(), user);
    } catch (err) {
      $('#adminDenied').hidden = false;
      $('#adminLoading').hidden = true;
      return;
    }
    if (user.role !== 'admin') {
      $('#adminDenied').hidden = false;
      $('#adminLoading').hidden = true;
      return;
    }
    $('#adminRoot').hidden = false;
    $('#adminLoading').hidden = true;
    $('#who').textContent = 'سيد طارق';

    const platformSelect = $('#f_platform');
    platformSelect.innerHTML = PLATFORMS.map((p) => `<option value="${p.key}">${esc(p.name)}</option>`).join('');
    const catList = $('#catList');
    const cats = Array.from(new Set((window.SITE ? window.SITE.services : []).map((s) => s.category)));
    catList.innerHTML = cats.map((c) => `<option value="${esc(c)}"></option>`).join('');

    $$('.tab-btn').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
    $('#svcFilter').addEventListener('input', renderServices);
    $('#userFilter').addEventListener('input', () => { clearTimeout(state.userTimer); state.userTimer = setTimeout(loadUsers, 250); });
    $('#newSvcBtn').addEventListener('click', () => openEditor(null));
    $('#addProg').addEventListener('click', async () => {
      const name = $('#progName').value.trim();
      if (!name) { toast('اكتب اسم القسم'); return; }
      try {
        await API.call('/api/admin/programs', { method: 'POST', body: { name, description: $('#progDesc').value.trim() } });
        $('#progName').value = ''; $('#progDesc').value = '';
        toast('اتضاف القسم', 'ok');
        loadPrograms();
      } catch (err) { toast(err.message); }
    });
    loadPrograms();
    $('#editorCancel').addEventListener('click', () => { $('#svcEditor').hidden = true; state.editing = null; });
    $('#copyLink').addEventListener('click', async () => {
      const v = $('#linkValue').value;
      try { await navigator.clipboard.writeText(v); toast('اتنسخ', 'ok'); }
      catch (e) { $('#linkValue').select(); document.execCommand('copy'); toast('اتنسخ', 'ok'); }
    });
    $('#logoutBtn').addEventListener('click', async () => { await API.auth.logout(); location.replace('/'); });

    setTab('overview');
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

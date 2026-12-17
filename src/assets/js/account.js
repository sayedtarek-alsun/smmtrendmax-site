/* SMMTRENDMAX — account page: profile, balance, wallet history, password. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const toast = (m, k) => (window.toast ? window.toast(m, k) : console.log(m));
  const fmt = (v) => API.money(v);

  const KIND = {
    admin_credit: 'شحن من الإدارة',
    admin_debit: 'خصم من الإدارة',
    order: 'طلب خدمة',
    refund: 'استرداد',
  };

  const STATUS = {
    pending: { label: 'قيد الانتظار', cls: 'st-pending' },
    processing: { label: 'جاري التنفيذ', cls: 'st-processing' },
    completed: { label: 'مكتمل', cls: 'st-done' },
    canceled: { label: 'ملغي', cls: 'st-cancel' },
  };

  function dateLabel(iso) {
    try {
      return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) { return iso; }
  }

  async function load() {
    if (!API.requireLogin('/account')) return;
    const root = $('#accountRoot');
    try {
      const [{ user }, wallet] = await Promise.all([API.call('/api/auth/me'), API.call('/api/me/wallet')]);
      API.setSession(API.getToken(), user);
      $('#who').textContent = user.username;
      $('#whoEmail').textContent = user.email;
      $('#balance').textContent = fmt(wallet.balance);
      $('#since').textContent = dateLabel(user.created_at);
      const roleChip = $('#roleChip');
      roleChip.textContent = user.role === 'admin' ? 'سيد طارق' : 'عضو';
      roleChip.className = 'chip-role' + (user.role === 'admin' ? ' is-admin' : '');
      if (user.role === 'admin') $('#adminLink').hidden = false;

      const body = $('#txBody');
      if (!wallet.transactions.length) {
        body.innerHTML = '<tr><td colspan="4" class="empty-cell">مفيش حركات على الرصيد لسه.</td></tr>';
      } else {
        body.innerHTML = wallet.transactions.map((t) => `
          <tr>
            <td>${dateLabel(t.created_at)}</td>
            <td>${KIND[t.kind] || t.kind}</td>
            <td class="${t.amount >= 0 ? 'pos' : 'neg'}">${t.amount >= 0 ? '+' : '−'}${fmt(Math.abs(t.amount))} ج.م</td>
            <td class="muted">${(t.note || '').replace(/[<>&]/g, '')}</td>
          </tr>`).join('');
      }
      renderOrders();
      root.hidden = false;
      $('#accountLoading').hidden = true;
    } catch (err) {
      $('#accountLoading').innerHTML = `<p class="err show">${err.message}</p>`;
    }
  }

  async function renderOrders() {
    const body = $('#ordersBody');
    if (!body) return;
    try {
      const data = await API.call('/api/orders');
      if (!data.orders.length) {
        body.innerHTML = '<tr><td colspan="7" class="empty-cell">مفيش طلبات لسه. اختار خدمة من <a href="/services">الخدمات</a>.</td></tr>';
        return;
      }
      body.innerHTML = data.orders.map((o) => {
        const st = STATUS[o.status] || { label: o.status, cls: '' };
        return `<tr>
          <td class="mono"><a class="row-link" href="/order?id=${o.id}">#${o.id}</a></td>
          <td><b>${(o.service_name || '').replace(/[<>&]/g, '')}</b>${o.channel_name ? `<div class="muted small">${String(o.channel_name).replace(/[<>&]/g, '')}</div>` : ''}${Array.isArray(o.items) && o.items.length ? `<div class="muted small">${o.items.map((i) => String(i.label || '').replace(/[<>&]/g, '')).join(' + ')}</div>` : ''}</td>
          <td class="small"><a href="${String(o.link).replace(/"/g, '%22')}" target="_blank" rel="noopener">${String(o.link).replace(/^https?:\/\//, '').slice(0, 38)}…</a></td>
          <td class="mono">${Number(o.quantity).toLocaleString('en-US')}</td>
          <td class="mono">${fmt(o.charge)} ج.م</td>
          <td><span class="status-chip ${st.cls}">${st.label}</span>
            ${o.progress_note ? `<div class="progress-note">${String(o.progress_note).replace(/[<>&]/g, '')}</div>` : ''}</td>
          <td class="small muted">${dateLabel(o.created_at)}</td>
        </tr>`;
      }).join('');
    } catch (err) {
      body.innerHTML = `<tr><td colspan="7" class="empty-cell">${err.message}</td></tr>`;
    }
  }

  const logoutBtn = $('#logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await API.auth.logout();
      location.replace('/');
    });
  }

  const pwForm = $('#pwForm');
  if (pwForm) {
    pwForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const current = $('#curPw').value;
      const next = $('#newPw').value;
      const err = $('#pwErr');
      err.classList.remove('show');
      try {
        await API.auth.changePassword({ current, next });
        pwForm.reset();
        toast('اتغيرت كلمة المرور', 'ok');
      } catch (e2) {
        err.textContent = e2.message;
        err.classList.add('show');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', load);
})();

/* SMMTRENDMAX — one order in full (owner sees their own, admin sees any). */
(function () {
  const $ = (s) => document.querySelector(s);
  const STATUS = {
    pending: { label: 'قيد الانتظار', cls: 'st-pending' },
    processing: { label: 'جاري التنفيذ', cls: 'st-processing' },
    completed: { label: 'مكتمل', cls: 'st-done' },
    canceled: { label: 'ملغي', cls: 'st-cancel' },
  };
  const PLATFORM = {};
  (window.SITE ? window.SITE.platforms : []).forEach((p) => { PLATFORM[p.key] = p.name; });

  function dateLabel(iso) {
    try { return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }); }
    catch (e) { return iso; }
  }

  async function boot() {
    if (!API.requireLogin(location.pathname + location.search)) return;
    const id = new URLSearchParams(location.search).get('id');
    try {
      const data = await API.call('/api/orders/' + encodeURIComponent(id));
      const o = data.order;
      const st = STATUS[o.status] || { label: o.status, cls: '' };

      $('#orderNum').textContent = '#' + o.id;
      const chip = $('#orderStatus');
      chip.textContent = st.label;
      chip.className = 'status-chip ' + st.cls;

      $('#dService').textContent = o.service_name;
      if (o.service_description) {
        const d = document.createElement('div');
        d.className = 'muted small';
        d.textContent = o.service_description;
        $('#dService').after(d);
      }
      $('#dPlatform').textContent = PLATFORM[o.platform] || o.platform;
      $('#dCategory').textContent = o.category;
      $('#dQty').textContent = Number(o.quantity).toLocaleString('en-US');
      $('#dUnit').textContent = API.money(o.unit_price) + ' ج.م';
      $('#dCharge').textContent = API.money(o.charge) + ' ج.م';
      $('#dCreated').textContent = dateLabel(o.created_at);
      $('#dUpdated').textContent = dateLabel(o.updated_at);
      const items = Array.isArray(o.items) ? o.items : null;
      if (items && items.length) {
        $('#itemsBlock').hidden = false;
        $('#dItems').innerHTML = items.map((it) => `<li>${String(it.label || '').replace(/[<>&]/g, '')}</li>`).join('');
      }
      if (o.channel_name) {
        const ch = document.createElement('div');
        ch.className = 'channel-name';
        ch.textContent = 'القناة: ' + o.channel_name;
        $('#dLink').before(ch);
      }
      const link = $('#dLink');
      link.textContent = o.link;
      link.href = o.link;

      if (o.progress_note) {
        $('#noteBlock').hidden = false;
        $('#dNote').textContent = o.progress_note;
      }
      $('#dOwner').textContent = o.owner.username;
      if (o.owner.email) {
        $('#dOwnerEmail').textContent = o.owner.email;
        $('#ownerBlock').hidden = false;
      }
      if (data.viewer.role === 'admin') {
        $('#backAdmin').hidden = false;
        $('#adminControls').hidden = false;
        $('#ostSelect').value = o.status;
        $('#onoteInput').value = o.progress_note || '';
        const save = async () => {
          const status = $('#ostSelect').value;
          const progress_note = $('#onoteInput').value.trim();
          try {
            await API.call('/api/admin/orders/' + o.id, { method: 'PATCH', body: { status, progress_note } });
            const st = STATUS[status] || { label: status, cls: '' };
            chip.textContent = st.label;
            chip.className = 'status-chip ' + st.cls;
            if (progress_note) {
              $('#noteBlock').hidden = false;
              $('#dNote').textContent = progress_note;
            } else {
              $('#noteBlock').hidden = true;
            }
            $('#saveState').textContent = 'اتحفظ ✓';
            setTimeout(() => { $('#saveState').textContent = ''; }, 2500);
          } catch (err) {
            $('#saveState').textContent = err.message;
          }
        };
        $('#ostSelect').addEventListener('change', save);
        $('#onoteInput').addEventListener('change', save);
        $('#saveOrderBtn').addEventListener('click', save);
      }

      $('#orderLoading').hidden = true;
      $('#orderRoot').hidden = false;
    } catch (err) {
      $('#orderLoading').hidden = true;
      $('#orderDenied').hidden = false;
      $('#deniedTitle').textContent = err.status === 403 ? 'الطلب ده مش بتاعك' : 'الطلب مش موجود';
      $('#deniedMsg').textContent = err.message;
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

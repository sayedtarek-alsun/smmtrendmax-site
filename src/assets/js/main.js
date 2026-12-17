/* Interactions: sheet, ticker, counters, reveal, faq, toasts, services filters. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- mobile sheet ---------- */
  const sheet = $('#sheet');
  const openBtn = $('#menuBtn');
  const closeBtn = $('#sheetClose');
  function setSheet(open) {
    if (!sheet) return;
    sheet.classList.toggle('open', open);
    sheet.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.style.overflow = open ? 'hidden' : '';
    if (openBtn) openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && closeBtn) closeBtn.focus();
  }
  if (openBtn) openBtn.addEventListener('click', () => setSheet(true));
  if (closeBtn) closeBtn.addEventListener('click', () => setSheet(false));
  if (sheet) sheet.addEventListener('click', (e) => { if (e.target === sheet) setSheet(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setSheet(false); });
  $$('#sheet a').forEach((a) => a.addEventListener('click', () => setSheet(false)));

  /* ---------- theme chip (visual state only) ---------- */
  $$('.theme-chip span').forEach((b) => b.addEventListener('click', () => {
    $$('.theme-chip span').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  }));

  /* ---------- back to top ---------- */
  $$('[data-top]').forEach((b) => b.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------- password eye ---------- */
  $$('.eye').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = btn.parentElement.querySelector('input');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
      btn.classList.toggle('showing', show);
    });
  });

  /* ---------- toast ---------- */
  function toast(msg, kind) {
    let wrap = $('.toast-wrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
    const t = document.createElement('div');
    t.className = 'toast' + (kind === 'ok' ? ' ok' : '');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateY(8px)'; t.style.transition = 'all 200ms ease'; }, 2600);
    setTimeout(() => t.remove(), 2900);
  }
  window.toast = toast;

  /* ---------- ticker ---------- */
  $$('[data-ticker]').forEach((track) => {
    if (track.dataset.built) return;
    const list = (window.SITE ? window.SITE.platforms : []).slice();
    const chips = list.map((p) =>
      `<span class="chip p-${p.key}"><svg class="bi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><use href="#ic-${p.key}"/></svg>${p.name}</span>`
    ).join('');
    track.innerHTML = chips + chips;
    track.dataset.built = '1';
  });

  /* ---------- counters ---------- */
  function animateCount(el) {
    const raw = el.dataset.count || '';
    const target = parseFloat(raw);
    if (!isFinite(target)) return;
    const dec = (raw.split('.')[1] || '').length;
    const prefix = raw.trim().startsWith('+') ? '+' : '';
    const dur = 1200;
    const fmt = (v) => prefix + (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US'));
    if (reduce) { el.textContent = fmt(target); return; }
    const t0 = performance.now();
    function frame(now) {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = target * eased;
      el.textContent = fmt(v);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = fmt(target);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- reveal + counters on view ---------- */
  const revealEls = $$('[data-reveal]');
  revealEls.forEach((el, i) => {
    el.classList.add('reveal');
    el.style.transitionDelay = (i % 5) * 60 + 'ms';
  });
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      $$('[data-count]', en.target).forEach(animateCount);
      io.unobserve(en.target);
    });
  }, { threshold: 0.15 });
  revealEls.forEach((el) => io.observe(el));
  const counterIO = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { animateCount(en.target); counterIO.unobserve(en.target); } });
  }, { threshold: 0.4 });
  $$('[data-count]').forEach((el) => { if (!el.closest('[data-reveal]')) counterIO.observe(el); });

  /* ---------- FAQ a11y ---------- */
  $$('.faq-item').forEach((d) => {
    const sum = $('summary', d);
    if (!sum) return;
    sum.setAttribute('aria-expanded', d.open ? 'true' : 'false');
    d.addEventListener('toggle', () => sum.setAttribute('aria-expanded', d.open ? 'true' : 'false'));
  });

  /* ---------- services page ---------- */
  const svcRoot = $('#svcList');
  if (svcRoot && window.SITE) {
    const S = window.SITE;
    (async function () {
    /* the catalog comes from the API when it answers; bundled data.js is the fallback */
    try {
      const data = await window.API.call('/api/services');
      if (data && Array.isArray(data.services) && data.services.length) {
        S.services = data.services.map((s) => Object.assign({}, s, { price: Number(s.price) }));
        if (Array.isArray(data.programs)) S.programs = data.programs;
      }
    } catch (e) { /* keep the bundled catalog */ }
    const state = { platform: 'all', q: '', view: 'list', open: null };
    const pillRow = $('#pillRow');
    const search = $('#svcSearch');
    const select = $('#svcPlatform');
    const viewBtns = $$('.view-toggle button');

    if (select) {
      S.platforms.forEach((p) => {
        const o = document.createElement('option');
        o.value = p.key; o.textContent = p.name;
        select.appendChild(o);
      });
    }
    if (pillRow) {
      pillRow.innerHTML = `<button class="pill on" data-p="all">كل المنصات</button>` +
        S.platforms.map((p) => `<button class="pill p-${p.key}" data-p="${p.key}"><svg class="bi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><use href="#ic-${p.key}"/></svg>${p.name}</button>`).join('');
    }

    function flags(sv) {
      const out = [];
      if (sv.badge === 'instant') out.push('<span class="flag f-fast">فوري</span>');
      if (sv.badge === 'hot') out.push('<span class="flag f-hot">الأكثر طلباً</span>');
      if (sv.refill) out.push('<span class="flag f-refill">ضمان تعويض</span>');
      else out.push('<span class="flag f-norefill">بدون تعويض</span>');
      return out.join('');
    }

    function money(v) {
      return `${v.toLocaleString('en-US')} <span>ج.م / 1000</span>`;
    }

    function render() {
      const q = state.q.trim().toLowerCase();
      let list = S.services.filter((sv) => (state.platform === 'all' || sv.platform === state.platform));
      if (q) list = list.filter((sv) => (sv.name + ' ' + sv.id).toLowerCase().includes(q));
      if (!list.length) {
        svcRoot.innerHTML = '<div class="empty">مفيش خدمات مطابقة للبحث ده. جرّب كلمة تانية أو منصة تانية.</div>';
        return;
      }
      const groups = new Map();
      const progs = S.programs || [];
      list.forEach((sv) => {
        if (sv.program_id) {
          const prog = progs.find((p) => Number(p.id) === Number(sv.program_id));
          const key = 'prog|' + sv.program_id;
          if (!groups.has(key)) {
            groups.set(key, {
              label: prog ? prog.name : 'قسم',
              desc: prog && prog.description ? prog.description : '',
              isProgram: true,
              items: [],
            });
          }
          groups.get(key).items.push(sv);
          return;
        }
        const plat = S.platforms.find((p) => p.key === sv.platform);
        const key = sv.platform + '|' + sv.category;
        if (!groups.has(key)) groups.set(key, { label: `${sv.category} ${plat ? plat.name : ''}`, items: [] });
        groups.get(key).items.push(sv);
      });
      svcRoot.innerHTML = Array.from(groups.entries()).map(([key, g], idx) => `
        <details class="cat ${g.isProgram ? 'is-program' : ''}" ${g.isProgram || idx < 2 || state.open === key ? 'open' : ''} data-key="${key}">
          <summary><span class="cat-name">${g.isProgram ? '<span class="prog-tag">برنامج</span>' : ''}${g.label}<span class="cat-count">${g.items.length}</span></span><span class="cat-chev"><svg class="ui" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></summary>
          <div class="svc-list ${state.view === 'grid' ? 'is-grid' : ''}">
            ${g.items.map((sv) => state.view === 'grid' ? `
              <div class="svc grid-view">
                <div class="svc-id">#${sv.id}</div>
                <div class="svc-name">${sv.name} <span class="svc-flags">${flags(sv)}</span>${sv.description ? `<div class="svc-desc">${sv.description}</div>` : ''}</div>
                <div class="svc-meta">${sv.min.toLocaleString('en-US')} – ${sv.max.toLocaleString('en-US')} · ${sv.time}</div>
                <div class="svc-price">${money(sv.price)}</div>
                <a class="svc-order" href="/signup"><svg class="ui" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>اطلب</a>
              </div>` : `
              <div class="svc">
                <div class="svc-id">#${sv.id}</div>
                <div class="svc-name">${sv.name} <span class="svc-flags">${flags(sv)}</span>${sv.description ? `<div class="svc-desc">${sv.description}</div>` : ''}</div>
                <div class="svc-meta">${sv.min.toLocaleString('en-US')} – ${sv.max.toLocaleString('en-US')} · ${sv.time}</div>
                <div class="svc-price">${money(sv.price)}</div>
                <a class="svc-order" href="/signup"><svg class="ui" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>اطلب</a>
                <button class="svc-info" aria-label="تفاصيل الخدمة ${sv.id}"><svg class="ui" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg></button>
              </div>`).join('')}
          </div>
        </details>`).join('');
      $$('.cat', svcRoot).forEach((d) => d.addEventListener('toggle', () => { if (d.open) state.open = d.dataset.key; }));
      $$('.svc-info', svcRoot).forEach((b) => b.addEventListener('click', () => toast('تفاصيل الخدمة والضمان بيظهر جوه لوحة التحكم بعد تسجيل الدخول.')));
    }

    if (pillRow) pillRow.addEventListener('click', (e) => {
      const b = e.target.closest('.pill');
      if (!b) return;
      $$('.pill', pillRow).forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      state.platform = b.dataset.p;
      if (select) select.value = state.platform;
      render();
    });
    if (select) select.addEventListener('change', () => {
      state.platform = select.value;
      $$('.pill', pillRow).forEach((x) => x.classList.toggle('on', x.dataset.p === state.platform));
      render();
    });
    if (search) search.addEventListener('input', () => { state.q = search.value; render(); });
    viewBtns.forEach((b) => b.addEventListener('click', () => {
      viewBtns.forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      state.view = b.dataset.view;
      render();
    }));
    render();
    })();
  }

  /* ---------- current year ---------- */
  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();

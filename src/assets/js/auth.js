/* SMMTRENDMAX — sign in / sign up / password reset / hero login wiring. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const toast = (m, k) => (window.toast ? window.toast(m, k) : console.log(m));

  function showErr(form, message) {
    const el = $('.err', form);
    if (!el) return;
    if (message) { el.textContent = message; el.classList.add('show'); }
    else { el.classList.remove('show'); }
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) {
      btn.dataset.label = btn.dataset.label || btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = label || 'لحظة…';
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  }

  function nextUrl() {
    const next = new URLSearchParams(location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) return next;
    return '/account';
  }

  /* ---------- sign in ---------- */
  const signin = $('#signinForm');
  if (signin) {
    signin.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = $('#u', signin).value.trim();
      const password = $('#p', signin).value;
      if (!username || !password) return showErr(signin, 'اكتب اسم المستخدم وكلمة المرور الأول.');
      showErr(signin, '');
      const btn = $('.auth-btn', signin);
      busy(btn, true);
      try {
        const data = await API.auth.login({ username, password });
        API.setSession(data.token, data.user);
        toast('أهلاً بيك ' + data.user.username, 'ok');
        location.replace(nextUrl());
      } catch (err) {
        showErr(signin, err.message);
        busy(btn, false);
      }
    });
  }

  /* ---------- sign up ---------- */
  const signup = $('#signupForm');
  if (signup) {
    signup.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = $('#su', signup).value.trim();
      const email = $('#se', signup).value.trim();
      const password = $('#sp', signup).value;
      if (!username || !email || !password) return showErr(signup, 'كمّل الحقول التلاتة الأول.');
      showErr(signup, '');
      const btn = $('.auth-btn', signup);
      busy(btn, true);
      try {
        const data = await API.auth.signup({ username, email, password });
        API.setSession(data.token, data.user);
        toast('اتعمل الحساب — أهلاً بيك', 'ok');
        location.replace('/account');
      } catch (err) {
        showErr(signup, err.message);
        busy(btn, false);
      }
    });
  }

  /* ---------- hero login capsule ---------- */
  const hero = $('#heroLogin');
  if (hero) {
    hero.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = $('#heroUser', hero).value.trim();
      const password = $('#heroPass', hero).value;
      const btn = $('[type="submit"]', hero);
      if (!username || !password) { toast('اكتب اسم المستخدم وكلمة المرور'); return; }
      busy(btn, true, '…');
      try {
        const data = await API.auth.login({ username, password });
        API.setSession(data.token, data.user);
        location.replace('/account');
      } catch (err) {
        toast(err.message);
        busy(btn, false);
      }
    });
  }

  /* ---------- password reset ---------- */
  const resetRequest = $('#resetRequestForm');
  const resetConfirm = $('#resetConfirmForm');

  // A ?token= link comes from the support team: show the new-password form only.
  if (resetConfirm) {
    const token = new URLSearchParams(location.search).get('token');
    if (token) {
      resetConfirm.hidden = false;
      if (resetRequest) resetRequest.hidden = true;
      const title = $('#resetTitle');
      const sub = $('#resetSub');
      if (title) title.textContent = 'كلمة مرور جديدة';
      if (sub) sub.textContent = 'اكتب كلمة المرور الجديدة مرتين.';
    }
  }
  if (resetRequest) {
    resetRequest.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#re', resetRequest).value.trim();
      if (!email) return showErr(resetRequest, 'اكتب البريد الإلكتروني الأول.');
      showErr(resetRequest, '');
      const btn = $('.auth-btn', resetRequest);
      busy(btn, true);
      try {
        const data = await API.auth.resetRequest({ email });
        resetRequest.hidden = true;
        const done = $('#resetDone');
        if (done) { done.hidden = false; $('p', done).textContent = data.message; }
      } catch (err) {
        showErr(resetRequest, err.message);
        busy(btn, false);
      }
    });
  }
  if (resetConfirm) {
    resetConfirm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = $('#np', resetConfirm).value;
      const again = $('#np2', resetConfirm).value;
      if (password !== again) return showErr(resetConfirm, 'كلمتين المرور مش متطابقين.');
      showErr(resetConfirm, '');
      const btn = $('.auth-btn', resetConfirm);
      busy(btn, true);
      try {
        await API.auth.resetConfirm({ token: new URLSearchParams(location.search).get('token'), password });
        resetConfirm.hidden = true;
        const done = $('#resetDone');
        if (done) {
          done.hidden = false;
          $('p', done).textContent = 'تم تغيير كلمة المرور. تقدر تدخل بيها دلوقتي.';
          $('a', done).href = '/signin';
        }
      } catch (err) {
        showErr(resetConfirm, err.message);
        busy(btn, false);
      }
    });
  }
  /* ---------- sign-in methods not wired yet ---------- */
  $$('[data-soon]').forEach((el) => el.addEventListener('click', (e) => {
    e.preventDefault();
    toast(el.dataset.soon);
  }));
})();

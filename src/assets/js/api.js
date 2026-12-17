/* SMMTRENDMAX — API client, session handling and header auth state. */
window.API = (function () {
  const base = ((window.APP && window.APP.apiBase) || '').replace(/\/+$/, '');
  const TOKEN_KEY = 'smm_token';
  const USER_KEY = 'smm_user';

  const getToken = () => {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  };
  const getUser = () => {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
  };

  function setSession(token, user) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(USER_KEY);
    } catch (e) { /* private mode */ }
    paintHeader();
  }

  async function call(path, opts) {
    const options = opts || {};
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    let res;
    try {
      res = await fetch(base + path, {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch (e) {
      const err = new Error('مش قادرين نوصل للسيرفر دلوقتي. استنى لحظة وجرّب تاني.');
      err.code = 'network';
      throw err;
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok || data.ok === false) {
      const err = new Error(data.message || 'حصل خطأ غير متوقع.');
      err.code = data.error || 'http_' + res.status;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------- header state ---------- */
  function paintHeader() {
    const user = getUser();
    const signed = !!getToken() && !!user;
    document.querySelectorAll('[data-guest]').forEach((el) => { el.hidden = signed; });
    document.querySelectorAll('[data-user]').forEach((el) => { el.hidden = !signed; });
    document.querySelectorAll('[data-admin]').forEach((el) => { el.hidden = !(signed && user.role === 'admin'); });
    document.querySelectorAll('[data-username]').forEach((el) => { el.textContent = signed ? user.username : ''; });
  }

  /* Validate a stored session once per page load (keeps role/balance fresh). */
  async function refresh() {
    if (!getToken()) { paintHeader(); return null; }
    try {
      const data = await call('/api/auth/me');
      setSession(getToken(), data.user);
      return data.user;
    } catch (err) {
      if (err.status === 401) { setSession('', null); return null; }
      paintHeader();
      return getUser();
    }
  }

  const auth = {
    signup: (body) => call('/api/auth/signup', { method: 'POST', body }),
    login: (body) => call('/api/auth/login', { method: 'POST', body }),
    logout: async () => {
      try { await call('/api/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
      setSession('', null);
    },
    changePassword: (body) => call('/api/auth/change-password', { method: 'POST', body }),
    resetRequest: (body) => call('/api/auth/reset-request', { method: 'POST', body }),
    resetConfirm: (body) => call('/api/auth/reset-confirm', { method: 'POST', body }),
  };

  function money(value) {
    const n = Number(value || 0);
    return n.toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function requireLogin(next) {
    if (getToken()) return true;
    location.replace('/signin?next=' + encodeURIComponent(next || location.pathname));
    return false;
  }

  document.addEventListener('DOMContentLoaded', () => {
    paintHeader();
    refresh();
  });

  return {
    base, call, auth, getToken, getUser, setSession, refresh, paintHeader, money, requireLogin,
  };
})();

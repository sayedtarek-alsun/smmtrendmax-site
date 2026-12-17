import { q, tx } from './db.mjs';
import { hashPassword, verifyPassword, newToken, sha256, passwordProblem } from './auth.mjs';

const SESSION_DAYS = Number(process.env.SESSION_DAYS || 30);
const RESET_HOURS = Number(process.env.RESET_HOURS || 24);
const SITE_URL = (process.env.SITE_URL || 'https://smmtrendmax.onrender.com').replace(/\/+$/, '');
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS ||
    'https://smmtrendmax.onrender.com,http://localhost:8099,http://127.0.0.1:8099')
    .split(',').map((s) => s.trim()).filter(Boolean)
);

/* ------------------------------------------------------------------ */
/* plumbing                                                            */
/* ------------------------------------------------------------------ */

function json(res, status, payload, origin) {
  const body = JSON.stringify(payload);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Vary'] = 'Origin';
  }
  res.writeHead(status, headers);
  res.end(body);
}

const ok = (res, data = {}, origin, status = 200) => json(res, status, { ok: true, ...data }, origin);
const fail = (res, status, error, message, origin) => json(res, status, { ok: false, error, message }, origin);

class HttpError extends Error {
  constructor(status, error, message) {
    super(message);
    this.status = status;
    this.error = error;
  }
}

async function readBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return {};
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 200_000) throw new HttpError(413, 'too_large', 'الطلب كبير أوي.');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not object');
    return parsed;
  } catch {
    throw new HttpError(400, 'bad_json', 'البيانات المرسلة مش صحيحة.');
  }
}

const hits = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return true;
}

const clientIp = (req) =>
  (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

const publicUser = (row) => ({
  id: Number(row.id),
  username: row.username,
  email: row.email,
  role: row.role,
  status: row.status,
  balance: Number(row.balance),
  created_at: row.created_at,
});

const str = (v) => (typeof v === 'string' ? v.trim() : '');

function validUsername(v) {
  return /^[a-zA-Z0-9._-]{3,24}$/.test(v);
}
function validEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(v) && v.length <= 160;
}

/* ------------------------------------------------------------------ */
/* session helpers                                                     */
/* ------------------------------------------------------------------ */

async function createSession(userId, req) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await q(
    'insert into sessions (token_hash, user_id, expires_at, user_agent) values ($1,$2,$3,$4)',
    [sha256(token), userId, expires, String(req.headers['user-agent'] || '').slice(0, 200)]
  );
  return token;
}

async function currentUser(req) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const { rows } = await q(
    `select u.* from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)]
  );
  return rows[0] || null;
}

/* ------------------------------------------------------------------ */
/* handlers                                                            */
/* ------------------------------------------------------------------ */

async function signup({ req, res, body, origin }) {
  if (!rateLimit(`signup:${clientIp(req)}`, 10, 3600_000)) {
    throw new HttpError(429, 'rate_limited', 'محاولات كتير من نفس الجهاز. جرّب بعد شوية.');
  }
  const username = str(body.username);
  const email = str(body.email).toLowerCase();
  const password = String(body.password || '');

  if (!validUsername(username)) {
    throw new HttpError(400, 'bad_username', 'اسم المستخدم 3–24 حرف، حروف إنجليزي وأرقام و . _ - بس.');
  }
  if (!validEmail(email)) throw new HttpError(400, 'bad_email', 'اكتب بريد إلكتروني صحيح.');
  const pwProblem = passwordProblem(password);
  if (pwProblem) throw new HttpError(400, 'bad_password', pwProblem);

  const dupe = await q('select 1 from users where lower(username) = lower($1) or lower(email) = lower($2)', [username, email]);
  if (dupe.rowCount) throw new HttpError(409, 'taken', 'اسم المستخدم أو البريد مستخدم بالفعل.');

  const { rows } = await q(
    `insert into users (username, email, password_hash) values ($1,$2,$3)
     returning id, username, email, role, status, balance, created_at`,
    [username, email, hashPassword(password)]
  );
  const user = rows[0];
  const token = await createSession(user.id, req);
  return ok(res, { token, user: publicUser(user) }, origin, 201);
}

async function login({ req, res, body, origin }) {
  const identifier = str(body.username || body.email || body.identifier);
  const password = String(body.password || '');
  if (!identifier || !password) throw new HttpError(400, 'missing', 'اكتب اسم المستخدم وكلمة المرور.');
  if (!rateLimit(`login:${clientIp(req)}`, 30, 900_000) || !rateLimit(`login:${identifier.toLowerCase()}`, 10, 900_000)) {
    throw new HttpError(429, 'rate_limited', 'محاولات دخول كتير. استنى ربع ساعة وجرّب تاني.');
  }

  const { rows } = await q(
    `select * from users where lower(username) = lower($1) or lower(email) = lower($1) limit 1`,
    [identifier]
  );
  const user = rows[0];
  const good = user ? verifyPassword(password, user.password_hash) : false;
  if (!good) throw new HttpError(401, 'bad_credentials', 'اسم المستخدم أو كلمة المرور غلط.');
  if (user.status !== 'active') throw new HttpError(403, 'blocked', 'الحساب موقوف. كلّم الدعم.');

  await q('update users set last_login_at = now() where id = $1', [user.id]);
  const token = await createSession(user.id, req);
  return ok(res, { token, user: publicUser(user) }, origin);
}

async function logout({ req, res, origin }) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token) await q('delete from sessions where token_hash = $1', [sha256(token)]);
  return ok(res, {}, origin);
}

async function me({ res, user, origin }) {
  return ok(res, { user: publicUser(user) }, origin);
}

async function changePassword({ req, res, body, user, origin }) {
  const current = String(body.current || '');
  const next = String(body.next || '');
  if (!verifyPassword(current, user.password_hash)) {
    throw new HttpError(400, 'bad_current', 'كلمة المرور الحالية غلط.');
  }
  const problem = passwordProblem(next);
  if (problem) throw new HttpError(400, 'bad_password', problem);
  await q('update users set password_hash = $1 where id = $2', [hashPassword(next), user.id]);
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  await q('delete from sessions where user_id = $1 and token_hash <> $2', [user.id, sha256(token)]);
  return ok(res, {}, origin);
}

async function resetRequest({ req, res, body, origin }) {
  const email = str(body.email).toLowerCase();
  if (!validEmail(email)) throw new HttpError(400, 'bad_email', 'اكتب بريد إلكتروني صحيح.');
  if (!rateLimit(`reset:${clientIp(req)}`, 5, 3600_000)) {
    throw new HttpError(429, 'rate_limited', 'طلبات كتير. جرّب بعد ساعة.');
  }
  const { rows } = await q('select id from users where lower(email) = lower($1)', [email]);
  if (rows[0]) {
    const token = newToken();
    await q(
      `insert into password_resets (user_id, token_hash, expires_at) values ($1,$2,$3)`,
      [rows[0].id, sha256(token), new Date(Date.now() + RESET_HOURS * 3600_000)]
    );
  }
  // Same answer whether or not the address exists.
  return ok(res, { message: 'لو البريد مسجّل عندنا، هيوصلك لينك الاستعادة من الدعم.' }, origin);
}

async function resetConfirm({ res, body, origin }) {
  const token = str(body.token);
  const password = String(body.password || '');
  if (!token) throw new HttpError(400, 'bad_token', 'لينك الاستعادة ناقص.');
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, 'bad_password', problem);

  const { rows } = await q(
    `select id, user_id from password_resets
      where token_hash = $1 and used_at is null and expires_at > now() limit 1`,
    [sha256(token)]
  );
  const row = rows[0];
  if (!row) throw new HttpError(400, 'expired', 'لينك الاستعادة انتهى أو مستخدم. اطلب واحد جديد.');

  await tx(async (c) => {
    await c.query('update users set password_hash = $1 where id = $2', [hashPassword(password), row.user_id]);
    await c.query('update password_resets set used_at = now() where id = $1', [row.id]);
    await c.query('delete from sessions where user_id = $1', [row.user_id]);
  });
  return ok(res, { message: 'تم تغيير كلمة المرور. تقدر تدخل بيها دلوقتي.' }, origin);
}

async function listServices({ res, origin }) {
  const [{ rows }, { rows: programs }] = await Promise.all([
    q(`select id, name, platform, category, min, max, time, price, refill, cancel, badge, description, program_id
         from services where active = true order by sort, id`),
    q(`select id, name, description, sort from programs where active = true order by sort, id`),
  ]);
  return ok(res, {
    services: rows.map((r) => ({ ...r, price: Number(r.price) })),
    programs,
  }, origin);
}

async function myWallet({ res, user, origin }) {
  const { rows } = await q(
    `select id, amount, kind, note, created_at from wallet_tx
      where user_id = $1 order by created_at desc limit 50`,
    [user.id]
  );
  return ok(res, {
    balance: Number(user.balance),
    transactions: rows.map((r) => ({ ...r, id: Number(r.id), amount: Number(r.amount) })),
  }, origin);
}

/* ---------------------------- admin ------------------------------- */

function assertAdmin(user) {
  if (!user || user.role !== 'admin') throw new HttpError(403, 'forbidden', 'الصفحة دي للأدمن بس.');
}

async function adminOverview({ res, user, origin }) {
  assertAdmin(user);
  const [{ rows: users }, { rows: svc }, { rows: resets }] = await Promise.all([
    q(`select count(*)::int as total,
              count(*) filter (where role = 'admin')::int as admins,
              coalesce(sum(balance),0)::numeric as balance_sum
         from users`),
    q(`select count(*)::int as total, count(*) filter (where active)::int as active from services`),
    q(`select count(*)::int as total from password_resets where used_at is null and expires_at > now()`),
  ]);
  return ok(res, {
    users: users[0],
    services: svc[0],
    reset_requests: resets[0].total,
  }, origin);
}

const serviceFields = (body) => ({
  name: str(body.name),
  platform: str(body.platform).toLowerCase(),
  category: str(body.category),
  min: Number(body.min),
  max: Number(body.max),
  time: str(body.time),
  price: Number(body.price),
  refill: Boolean(body.refill),
  cancel: Boolean(body.cancel),
  badge: str(body.badge) || null,
  active: body.active === undefined ? true : Boolean(body.active),
  sort: Number.isFinite(Number(body.sort)) ? Number(body.sort) : 0,
  description: str(body.description) || null,
  program_id: body.program_id === null || body.program_id === '' || body.program_id === undefined
    ? null : Number(body.program_id),
});

function validateService(s) {
  if (!s.name || s.name.length > 160) throw new HttpError(400, 'bad_name', 'اسم الخدمة مطلوب (أقل من 160 حرف).');
  if (!s.platform) throw new HttpError(400, 'bad_platform', 'المنصة مطلوبة.');
  if (!s.category) throw new HttpError(400, 'bad_category', 'التصنيف مطلوب.');
  if (!Number.isInteger(s.min) || s.min < 1) throw new HttpError(400, 'bad_min', 'الحد الأدنى لازم رقم صحيح أكبر من صفر.');
  if (!Number.isInteger(s.max) || s.max < s.min) throw new HttpError(400, 'bad_max', 'الحد الأقصى لازم أكبر من أو يساوي الحد الأدنى.');
  if (!Number.isFinite(s.price) || s.price < 0) throw new HttpError(400, 'bad_price', 'السعر لازم رقم موجب.');
  if (!s.time) s.time = '0–1 ساعة';
  if (s.badge && !['hot', 'instant'].includes(s.badge)) s.badge = null;
}

async function adminListServices({ res, user, origin }) {
  assertAdmin(user);
  const { rows } = await q('select * from services order by sort, id');
  return ok(res, { services: rows.map((r) => ({ ...r, price: Number(r.price) })) }, origin);
}

async function adminCreateService({ res, body, user, origin }) {
  assertAdmin(user);
  const s = serviceFields(body);
  validateService(s);
  const { rows: next } = await q('select coalesce(max(id), 1000) + 1 as id from services');
  const id = Number.isInteger(Number(body.id)) && Number(body.id) > 0 ? Number(body.id) : Number(next[0].id);
  const dupe = await q('select 1 from services where id = $1', [id]);
  if (dupe.rowCount) throw new HttpError(409, 'dupe_id', `فيه خدمة بنفس الرقم #${id} بالفعل.`);
  const { rows } = await q(
    `insert into services (id, name, platform, category, min, max, time, price, refill, cancel, badge, active, sort, description, program_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,
    [id, s.name, s.platform, s.category, s.min, s.max, s.time, s.price, s.refill, s.cancel, s.badge, s.active, s.sort, s.description, s.program_id]
  );
  return ok(res, { service: { ...rows[0], price: Number(rows[0].price) } }, origin, 201);
}

async function adminUpdateService({ res, body, user, params, origin }) {
  assertAdmin(user);
  const id = Number(params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, 'bad_id', 'رقم الخدمة غلط.');
  const { rows: found } = await q('select * from services where id = $1', [id]);
  if (!found[0]) throw new HttpError(404, 'not_found', 'الخدمة مش موجودة.');
  const merged = { ...found[0], ...serviceFields({ ...found[0], ...body }) };
  const s = {
    name: merged.name, platform: merged.platform, category: merged.category,
    min: Number(merged.min), max: Number(merged.max), time: merged.time,
    price: Number(merged.price), refill: Boolean(merged.refill), cancel: Boolean(merged.cancel),
    badge: merged.badge || null, active: Boolean(merged.active), sort: Number(merged.sort) || 0,
    description: merged.description || null,
    program_id: merged.program_id === null || merged.program_id === '' ? null : Number(merged.program_id),
  };
  validateService(s);
  const { rows } = await q(
    `update services set name=$2, platform=$3, category=$4, min=$5, max=$6, time=$7, price=$8,
            refill=$9, cancel=$10, badge=$11, active=$12, sort=$13, description=$14, program_id=$15, updated_at=now()
      where id=$1 returning *`,
    [id, s.name, s.platform, s.category, s.min, s.max, s.time, s.price, s.refill, s.cancel, s.badge, s.active, s.sort, s.description, s.program_id]
  );
  return ok(res, { service: { ...rows[0], price: Number(rows[0].price) } }, origin);
}

async function adminPrograms({ res, user, origin }) {
  assertAdmin(user);
  const { rows } = await q(
    `select p.*, (select count(*) from services s where s.program_id = p.id)::int as service_count
       from programs p order by p.sort, p.id`);
  return ok(res, { programs: rows }, origin);
}

async function adminCreateProgram({ res, body, user, origin }) {
  assertAdmin(user);
  const name = str(body.name);
  if (!name || name.length > 120) throw new HttpError(400, 'bad_name', 'اسم القسم مطلوب (أقل من 120 حرف).');
  const description = str(body.description).slice(0, 300) || null;
  const sort = Number.isFinite(Number(body.sort)) ? Number(body.sort) : 0;
  const dupe = await q('select 1 from programs where lower(name) = lower($1)', [name]);
  if (dupe.rowCount) throw new HttpError(409, 'dupe', 'فيه قسم بنفس الاسم بالفعل.');
  const { rows } = await q(
    `insert into programs (name, description, sort) values ($1,$2,$3) returning *`, [name, description, sort]);
  return ok(res, { program: rows[0] }, origin, 201);
}

async function adminUpdateProgram({ res, body, user, params, origin }) {
  assertAdmin(user);
  const id = Number(params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, 'bad_id', 'رقم القسم غلط.');
  const sets = [];
  const vals = [id];
  if (body.name !== undefined) { sets.push(`name = $${vals.push(str(body.name))}`); }
  if (body.description !== undefined) { sets.push(`description = $${vals.push(str(body.description) || null)}`); }
  if (body.sort !== undefined) { sets.push(`sort = $${vals.push(Number(body.sort) || 0)}`); }
  if (body.active !== undefined) { sets.push(`active = $${vals.push(Boolean(body.active))}`); }
  if (!sets.length) throw new HttpError(400, 'nothing', 'مفيش حاجة تتعدل.');
  const { rows } = await q(`update programs set ${sets.join(', ')} where id = $1 returning *`, vals);
  if (!rows[0]) throw new HttpError(404, 'not_found', 'القسم مش موجود.');
  return ok(res, { program: rows[0] }, origin);
}

async function adminUsers({ res, user, url, origin }) {
  assertAdmin(user);
  const search = str(url.searchParams.get('q'));
  const { rows } = await q(
    `select id, username, email, role, status, balance, created_at, last_login_at
       from users
      where ($1 = '' or lower(username) like '%' || lower($1) || '%' or lower(email) like '%' || lower($1) || '%')
      order by id desc limit 100`,
    [search]
  );
  return ok(res, { users: rows.map((r) => ({ ...r, id: Number(r.id), balance: Number(r.balance) })) }, origin);
}

async function adminCredit({ res, body, user, params, origin }) {
  assertAdmin(user);
  const id = Number(params.id);
  const amount = Number(body.amount);
  const note = str(body.note).slice(0, 200) || 'شحن من الإدارة';
  if (!Number.isInteger(id)) throw new HttpError(400, 'bad_id', 'رقم المستخدم غلط.');
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) {
    throw new HttpError(400, 'bad_amount', 'المبلغ لازم رقم (موجب للشحن، سالب للخصم) وأقل من مليون.');
  }
  const rounded = Math.round(amount * 100) / 100;

  const result = await tx(async (c) => {
    const { rows } = await c.query('select id, username, balance from users where id = $1 for update', [id]);
    const target = rows[0];
    if (!target) throw new HttpError(404, 'not_found', 'المستخدم مش موجود.');
    const next = Number(target.balance) + rounded;
    if (next < 0) throw new HttpError(400, 'negative', 'الرصيد مش هيكفي للخصم ده.');
    await c.query('update users set balance = $1 where id = $2', [next.toFixed(2), id]);
    await c.query(
      `insert into wallet_tx (user_id, amount, kind, note, admin_id) values ($1,$2,$3,$4,$5)`,
      [id, rounded.toFixed(2), rounded > 0 ? 'admin_credit' : 'admin_debit', note, user.id]
    );
    return { id: Number(target.id), username: target.username, balance: Number(next.toFixed(2)) };
  });
  return ok(res, { user: result }, origin);
}

async function adminResetRequests({ res, user, origin }) {
  assertAdmin(user);
  const { rows } = await q(
    `select r.id, r.created_at, r.expires_at, u.id as user_id, u.username, u.email
       from password_resets r join users u on u.id = r.user_id
      where r.used_at is null and r.expires_at > now()
      order by r.created_at desc limit 50`
  );
  return ok(res, { requests: rows.map((r) => ({ ...r, id: Number(r.id), user_id: Number(r.user_id) })) }, origin);
}

async function adminResetLink({ res, user, params, origin }) {
  assertAdmin(user);
  const id = Number(params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, 'bad_id', 'رقم المستخدم غلط.');
  const { rows } = await q('select id from users where id = $1', [id]);
  if (!rows[0]) throw new HttpError(404, 'not_found', 'المستخدم مش موجود.');
  const token = newToken();
  await q(
    `insert into password_resets (user_id, token_hash, expires_at) values ($1,$2,$3)`,
    [id, sha256(token), new Date(Date.now() + RESET_HOURS * 3600_000)]
  );
  return ok(res, { url: `${SITE_URL}/resetpassword?token=${token}`, expires_in_hours: RESET_HOURS }, origin);
}


/* ---------------------------- orders ------------------------------- */

const ORDER_STATUS = ['pending', 'processing', 'completed', 'canceled'];

function validLink(link) {
  return /^https?:\/\/[^\s]{4,300}$/i.test(link);
}

async function createOrder({ res, body, user, origin }) {
  const serviceId = Number(body.service_id ?? body.service);
  const quantity = Math.trunc(Number(body.quantity));
  const link = str(body.link);
  const channelName = str(body.channel_name).slice(0, 120) || null;
  const items = Array.isArray(body.items) && body.items.length
    ? body.items.slice(0, 10).map((it) => ({ label: str(it && it.label).slice(0, 120), qty: Number(it && it.qty) || null }))
    : null;
  if (!Number.isInteger(serviceId)) throw new HttpError(400, 'bad_service', 'اختر خدمة صحيحة.');
  if (!Number.isInteger(quantity) || quantity <= 0) throw new HttpError(400, 'bad_quantity', 'الكمية لازم رقم صحيح أكبر من صفر.');
  if (!validLink(link)) throw new HttpError(400, 'bad_link', 'اكتب لينك صحيح يبدأ بـ http أو https.');
  if (!rateLimit(`order:${user.id}`, 30, 3600_000)) throw new HttpError(429, 'rate_limited', 'طلبات كتير. جرّب بعد شوية.');

  const result = await tx(async (c) => {
    const { rows: svcRows } = await c.query(
      'select id, name, min, max, price from services where id = $1 and active = true', [serviceId]);
    const svc = svcRows[0];
    if (!svc) throw new HttpError(404, 'service_missing', 'الخدمة مش موجودة أو متوقفة.');
    if (quantity < svc.min || quantity > svc.max) {
      throw new HttpError(400, 'out_of_range', `الكمية لازم بين ${svc.min} و ${svc.max} للخدمة دي.`);
    }
    const charge = Math.round(Number(svc.price) * quantity) / 1000;
    const chargeStr = charge.toFixed(2);

    const { rows: userRows } = await c.query('select id, balance from users where id = $1 for update', [user.id]);
    const balance = Number(userRows[0].balance);
    if (balance < charge) {
      throw new HttpError(400, 'insufficient', `الرصيد مش كافي. تكلفة الطلب ${chargeStr} ج.م ورصيدك ${balance.toFixed(2)} ج.م.`);
    }
    await c.query('update users set balance = balance - $1 where id = $2', [chargeStr, user.id]);
    const { rows: orderRows } = await c.query(
      `insert into orders (user_id, service_id, link, quantity, charge, channel_name, items) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [user.id, svc.id, link, quantity, chargeStr, channelName, items ? JSON.stringify(items) : null]);
    const order = orderRows[0];
    await c.query(
      `insert into wallet_tx (user_id, amount, kind, note) values ($1,$2,'order',$3)`,
      [user.id, (-charge).toFixed(2), `طلب #${order.id} — ${svc.name}`]);
    return {
      order: {
        ...order, id: Number(order.id), charge: Number(order.charge),
        service_name: svc.name, balance: Number((balance - charge).toFixed(2)),
      },
    };
  });
  return ok(res, result, origin, 201);
}

async function myOrders({ res, user, origin }) {
  const { rows } = await q(
    `select o.id, o.service_id, o.link, o.quantity, o.charge, o.status, o.progress_note, o.channel_name, o.items,
            o.created_at, o.updated_at, s.name as service_name, s.platform
       from orders o join services s on s.id = o.service_id
      where o.user_id = $1 order by o.created_at desc limit 100`,
    [user.id]);
  return ok(res, { orders: rows.map((r) => ({ ...r, id: Number(r.id), charge: Number(r.charge) })) }, origin);
}

async function orderDetail({ res, user, params, origin }) {
  const id = Number(params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, 'bad_id', 'رقم الطلب غلط.');
  const { rows } = await q(
    `select o.id, o.user_id, o.service_id, o.link, o.quantity, o.charge, o.status, o.progress_note, o.channel_name, o.items,
            o.created_at, o.updated_at,
            s.name as service_name, s.platform, s.category, s.price as unit_price, s.description as service_description,
            u.username, u.email
       from orders o
       join services s on s.id = o.service_id
       join users u on u.id = o.user_id
      where o.id = $1`, [id]);
  const o = rows[0];
  if (!o) throw new HttpError(404, 'not_found', 'الطلب مش موجود.');
  const isAdmin = user.role === 'admin';
  if (!isAdmin && Number(o.user_id) !== Number(user.id)) {
    throw new HttpError(403, 'forbidden', 'الطلب ده مش بتاعك.');
  }
  return ok(res, {
    order: {
      ...o, id: Number(o.id), user_id: Number(o.user_id),
      charge: Number(o.charge), unit_price: Number(o.unit_price),
      owner: isAdmin ? { username: o.username, email: o.email } : { username: o.username },
    },
    viewer: { role: user.role },
  }, origin);
}

async function adminOrders({ res, user, origin }) {
  assertAdmin(user);
  const { rows } = await q(
    `select o.id, o.link, o.quantity, o.charge, o.status, o.progress_note, o.channel_name, o.items, o.created_at,
            u.id as user_id, u.username, s.name as service_name
       from orders o
       join users u on u.id = o.user_id
       join services s on s.id = o.service_id
      order by o.created_at desc limit 100`);
  return ok(res, { orders: rows.map((r) => ({ ...r, id: Number(r.id), user_id: Number(r.user_id), charge: Number(r.charge) })) }, origin);
}

async function adminUpdateOrder({ res, body, user, params, origin }) {
  assertAdmin(user);
  const id = Number(params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, 'bad_id', 'رقم الطلب غلط.');
  const status = body.status === undefined ? null : str(body.status);
  if (status !== null && !ORDER_STATUS.includes(status)) throw new HttpError(400, 'bad_status', 'حالة غير معروفة.');
  const note = body.progress_note === undefined ? undefined : (str(body.progress_note).slice(0, 200) || null);

  const out = await tx(async (c) => {
    const { rows } = await c.query('select * from orders where id = $1 for update', [id]);
    const order = rows[0];
    if (!order) throw new HttpError(404, 'not_found', 'الطلب مش موجود.');
    const nextStatus = status || order.status;
    const nextNote = note === undefined ? order.progress_note : note;
    if (status === 'canceled' && order.status !== 'canceled') {
      await c.query('update users set balance = balance + $1 where id = $2', [order.charge, order.user_id]);
      await c.query(
        `insert into wallet_tx (user_id, amount, kind, note, admin_id) values ($1,$2,'refund',$3,$4)`,
        [order.user_id, Number(order.charge).toFixed(2), `استرداد طلب #${order.id}`, user.id]);
    }
    const { rows: updated } = await c.query(
      `update orders set status = $2, progress_note = $3, updated_at = now() where id = $1 returning *`,
      [id, nextStatus, nextNote]);
    return { order: { ...updated[0], id: Number(updated[0].id), charge: Number(updated[0].charge) } };
  });
  return ok(res, out, origin);
}

/* ------------------------------------------------------------------ */
/* routing                                                             */
/* ------------------------------------------------------------------ */

const routes = [
  ['POST', /^\/api\/auth\/signup$/, signup, 'none'],
  ['POST', /^\/api\/auth\/login$/, login, 'none'],
  ['POST', /^\/api\/auth\/logout$/, logout, 'none'],
  ['GET', /^\/api\/auth\/me$/, me, 'user'],
  ['POST', /^\/api\/auth\/change-password$/, changePassword, 'user'],
  ['POST', /^\/api\/auth\/reset-request$/, resetRequest, 'none'],
  ['POST', /^\/api\/auth\/reset-confirm$/, resetConfirm, 'none'],
  ['GET', /^\/api\/services$/, listServices, 'none'],
  ['GET', /^\/api\/me\/wallet$/, myWallet, 'user'],
  ['GET', /^\/api\/orders$/, myOrders, 'user'],
  ['GET', /^\/api\/orders\/(\d+)$/, orderDetail, 'user'],
  ['POST', /^\/api\/orders$/, createOrder, 'user'],
  ['GET', /^\/api\/admin\/orders$/, adminOrders, 'admin'],
  ['PATCH', /^\/api\/admin\/orders\/(\d+)$/, adminUpdateOrder, 'admin'],
  ['GET', /^\/api\/admin\/overview$/, adminOverview, 'admin'],
  ['GET', /^\/api\/admin\/services$/, adminListServices, 'admin'],
  ['POST', /^\/api\/admin\/services$/, adminCreateService, 'admin'],
  ['PATCH', /^\/api\/admin\/services\/(\d+)$/, adminUpdateService, 'admin'],
  ['GET', /^\/api\/admin\/programs$/, adminPrograms, 'admin'],
  ['POST', /^\/api\/admin\/programs$/, adminCreateProgram, 'admin'],
  ['PATCH', /^\/api\/admin\/programs\/(\d+)$/, adminUpdateProgram, 'admin'],
  ['GET', /^\/api\/admin\/users$/, adminUsers, 'admin'],
  ['POST', /^\/api\/admin\/users\/(\d+)\/balance$/, adminCredit, 'admin'],
  ['GET', /^\/api\/admin\/reset-requests$/, adminResetRequests, 'admin'],
  ['POST', /^\/api\/admin\/users\/(\d+)\/reset-link$/, adminResetLink, 'admin'],
];

export async function handleApi(req, res, url) {
  const origin = req.headers.origin || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : '';

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': allowOrigin || 'null',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    });
    return res.end();
  }

  if (url.pathname === '/api/health') {
    try {
      await q('select 1');
      return ok(res, { db: 'up', time: new Date().toISOString() }, allowOrigin);
    } catch (err) {
      return fail(res, 503, 'db_down', 'قاعدة البيانات مش متاحة.', allowOrigin);
    }
  }

  const route = routes.find(([method, pattern]) => method === req.method && pattern.test(url.pathname));
  if (!route) return fail(res, 404, 'not_found', 'المسار مش موجود.', allowOrigin);

  const [, pattern, handler, level] = route;
  try {
    const body = await readBody(req);
    let user = null;
    if (level !== 'none') {
      user = await currentUser(req);
      if (!user) return fail(res, 401, 'unauthenticated', 'سجّل الدخول الأول.', allowOrigin);
      if (user.status !== 'active') return fail(res, 403, 'blocked', 'الحساب موقوف.', allowOrigin);
    }
    const match = url.pathname.match(pattern);
    const params = match ? { id: match[1] } : {};
    await handler({ req, res, url, body, user, params, origin: allowOrigin });
  } catch (err) {
    if (err instanceof HttpError) {
      return fail(res, err.status, err.error, err.message, allowOrigin);
    }
    console.error('[api] unhandled', err);
    return fail(res, 500, 'server_error', 'حصل خطأ في السيرفر. جرّب تاني.', allowOrigin);
  }
}

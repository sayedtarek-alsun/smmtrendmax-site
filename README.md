# SMMTRENDMAX site

Arabic (RTL) dark landing page + service catalog + API docs + auth pages.
Static HTML/CSS/JS, zero runtime dependencies.

## Build

```bash
node build.mjs      # writes ./dist
```

## Change the brand name

Edit `config.json` only:

```json
{ "brandAr": "ترند ماكس", "brandEn": "SMMTRENDMAX" }
```

`brandEn` drives the wordmark, page titles and meta; `brandAr` drives Arabic
copy mentions. Rebuild and redeploy after editing.

## Local preview

```bash
node build.mjs && python3 -m http.server 8099 --directory dist
```

## Where the editable content lives

- `config.json` — brand name and SEO text. `brandEn` is the Latin wordmark (header,
  footer, `<title>`, meta), `brandAr` is the Arabic name used inside copy, and
  `siteTitle` / `siteDescription` build the page title and meta description.
- `src/assets/js/data.js` — every list a section renders: `platforms`, `services`
  (the catalog: id, name, platform, category, min, max, time, price in EGP per
  1000, refill/cancel flags, badges), `testimonials`, `faqs`, `payments`,
  `features`, `steps`. Edit here, rebuild, and the home page, `/services` and the
  ticker all follow.
- `src/assets/css/style.css` — the design tokens (colors, radii, shadows,
  spacing) sit at the top in `:root`.

## Deploy (Render, free static site)

- Build command: `node build.mjs`
- Publish directory: `dist`

## Backend (Phase 1)

Node 22 + Postgres. `server.mjs` serves the built site from `dist/` **and** the JSON API under `/api`.
The site is still deployed as a Render static site; the API runs as a separate Render web service.

| Env var | What it is |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (Neon, Frankfurt). Never commit it. |
| `SITE_URL` | Public site origin, used to build password-reset links. |
| `ALLOWED_ORIGINS` | Comma-separated origins allowed to call the API (CORS). |
| `PORT` | Injected by Render. |

Local run:

```bash
set -a && . ./.env && set +a      # DATABASE_URL=...
npm install
node build.mjs && node server.mjs # http://localhost:8099
```

Database:

```bash
psql "$DATABASE_URL" -f sql/schema.sql     # tables: users, sessions, services, password_resets, wallet_tx
node scripts/seed-services.mjs             # fills `services` from src/assets/js/data.js
```

API surface (all JSON, `Authorization: Bearer <token>`):

- `POST /api/auth/signup` · `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me`
- `POST /api/auth/change-password` · `POST /api/auth/reset-request` · `POST /api/auth/reset-confirm`
- `GET /api/services` (public catalog, active services only) · `GET /api/me/wallet`
- `GET /api/admin/overview` · `GET|POST /api/admin/services` · `PATCH /api/admin/services/:id`
- `GET /api/admin/users` · `POST /api/admin/users/:id/balance` · `GET /api/admin/reset-requests`
- `POST /api/admin/users/:id/reset-link`

Security: passwords are hashed with scrypt (never stored or logged in clear), session tokens are
random and stored only as SHA-256 hashes, every admin route re-checks the role server-side, all SQL
is parameterized, and the browser never holds a secret — only the API origin (generated into
`dist/assets/js/config.js` from `config.json`).

Password reset has no mail server on the free tier, so it is support-mediated: the user submits their
email, the request appears in the admin panel, and the admin generates a 24-hour link to send them.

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

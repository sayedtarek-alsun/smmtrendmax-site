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

## Deploy (Render, free static site)

- Build command: `node build.mjs`
- Publish directory: `dist`

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const brandPaths = JSON.parse(fs.readFileSync(path.join(ROOT, 'brand-icons.json'), 'utf8'));

const UI = {
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 8v.01"/><path d="M12 11v2"/><path d="m18 4 .6-1.4L20 2l-1.4-.6L18 0l-.6 1.4L16 2l1.4.6z"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".6" fill="currentColor"/>',
  code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c6.4 0 10 7 10 7a18 18 0 0 1-2.16 3.19"/><path d="M6.6 6.6A18 18 0 0 0 2 11s3.6 7 10 7a9.3 9.3 0 0 0 5.4-1.6"/><path d="M2 2l20 20"/>',
  arrowleft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  arrowup: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M6.34 17.66l-1.41 1.41"/><path d="M19.07 4.93l-1.41 1.41"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  card: '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>',
  sparkle: '<path d="M12 3v3"/><path d="M12 18v3"/><path d="M3 12h3"/><path d="M18 12h3"/><path d="m5.6 5.6 2.1 2.1"/><path d="m16.3 16.3 2.1 2.1"/><path d="m18.4 5.6-2.1 2.1"/><path d="m7.7 16.3-2.1 2.1"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>'
};

const FILL = {
  star: '<path d="M12 2l2.9 6.1 6.6.9-4.8 4.7 1.1 6.6L12 17.2 6.2 20.3l1.1-6.6L2.5 9l6.6-.9z"/>',
  dot: '<circle cx="12" cy="12" r="5"/>'
};

const GOOGLE_G = `<svg class="g-glyph" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"/></svg>`;

function brandIcon(name, cls = 'bi') {
  const d = brandPaths[name];
  if (!d) return '';
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
}

const SPRITE = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">' +
  Object.entries(brandPaths).map(([n, d]) => `<symbol id="ic-${n}" viewBox="0 0 24 24"><path d="${d}"/></symbol>`).join('') + '</svg>';

function expandIncludes(html, depth) {
  depth = depth || 0;
  if (depth > 5) return html;
  return html.replace(/\{\{include:([a-z0-9\/\-_.]+)\}\}/g, (_, rel) => {
    const fp = path.join(SRC, 'partials', rel.endsWith('.html') ? rel : rel + '.html');
    return expandIncludes(fs.readFileSync(fp, 'utf8'), depth + 1);
  });
}

function fillTokens(html) {
  html = expandIncludes(html);
  const title = cfg.siteTitle.replace(/\{brandAr\}/g, cfg.brandAr).replace(/\{brandEn\}/g, cfg.brandEn);
  return html
    .replace(/\{\{BRAND_EN\}\}/g, cfg.brandEn)
    .replace(/\{\{BRAND_AR\}\}/g, cfg.brandAr)
    .replace(/\{\{BRAND_LOWER\}\}/g, cfg.brandEn.toLowerCase())
    .replace(/\{\{BRAND_TITLE\}\}/g, title)
    .replace(/\{\{BRAND_DESC\}\}/g, cfg.siteDescription)
    .replace(/\{\{YEAR\}\}/g, String(cfg.year))
    .replace(/\{\{GOOGLE_G\}\}/g, GOOGLE_G)
    .replace(/\{\{SPRITE\}\}/g, SPRITE)
    .replace(/\{\{icon:([a-z0-9]+)\}\}/g, (_, n) => brandIcon(n))
    .replace(/\{\{uif:([a-z0-9]+)\}\}/g, (_, n) =>
      UI[n] ? `<svg class="ui fi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI[n]}</svg>` : '')
    .replace(/\{\{ui:([a-z0-9]+)\}\}/g, (_, n) =>
      UI[n] ? `<svg class="ui" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI[n]}</svg>` : '')
    .replace(/\{\{fill:([a-z0-9]+)\}\}/g, (_, n) =>
      FILL[n] ? `<svg class="ui" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${FILL[n]}</svg>` : '');
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, e.name), d = path.join(to, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'partials') walk(p); }
    else if (e.name.endsWith('.html')) {
      const rel = path.relative(SRC, p);
      const out = path.join(DIST, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const html = fillTokens(fs.readFileSync(p, 'utf8'));
      fs.writeFileSync(out, html);
      if (rel !== 'index.html' && rel.endsWith('index.html')) {
        const flat = rel.replace(/index\.html$/, '').replace(/[\/\\]$/, '') + '.html';
        fs.writeFileSync(path.join(DIST, flat), html);
      }
    }
  }
}
walk(SRC);
copyDir(path.join(SRC, 'assets'), path.join(DIST, 'assets'));

// Runtime config for the frontend: the API origin only, never a secret.
const apiBase = String(cfg.apiBase || '').replace(/\/+$/, '');
fs.writeFileSync(
  path.join(DIST, 'assets/js/config.js'),
  `window.APP = ${JSON.stringify({ apiBase, brandEn: cfg.brandEn, brandAr: cfg.brandAr })};\n`
);

fs.writeFileSync(path.join(DIST, 'robots.txt'), 'User-agent: *\nAllow: /\n');

let n = 0;
(function count(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? count(p) : n++; } })(DIST);
console.log(`built dist: ${n} files, brand=${cfg.brandEn} / ${cfg.brandAr}`);

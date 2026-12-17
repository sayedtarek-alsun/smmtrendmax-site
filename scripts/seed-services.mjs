// Seeds the services table from src/assets/js/data.js (same ids, prices and flags).
// Usage: DATABASE_URL=... node scripts/seed-services.mjs [--force]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, q } from '../api/db.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = fs.readFileSync(path.join(ROOT, 'src/assets/js/data.js'), 'utf8');

const fakeWindow = {};
new Function('window', source)(fakeWindow);
const services = fakeWindow.SITE.services;

const force = process.argv.includes('--force');
const { rows } = await q('select count(*)::int as n from services');
if (rows[0].n > 0 && !force) {
  console.log(`services table already has ${rows[0].n} rows — nothing to do (use --force to upsert).`);
  await pool.end();
  process.exit(0);
}

let inserted = 0;
for (const [index, s] of services.entries()) {
  await q(
    `insert into services (id, name, platform, category, min, max, time, price, refill, cancel, badge, active, sort)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,$12)
     on conflict (id) do update set
       name = excluded.name, platform = excluded.platform, category = excluded.category,
       min = excluded.min, max = excluded.max, time = excluded.time, price = excluded.price,
       refill = excluded.refill, cancel = excluded.cancel, badge = excluded.badge, updated_at = now()`,
    [s.id, s.name, s.platform, s.category, s.min, s.max, s.time, s.price, Boolean(s.refill), Boolean(s.cancel), s.badge || null, index]
  );
  inserted += 1;
}
console.log(`seeded ${inserted} services`);
await pool.end();

-- SMMTRENDMAX — Phase 1 schema (accounts, sessions, catalog, wallet)
-- Postgres 14+. Applied with: psql "$DATABASE_URL" -f sql/schema.sql

begin;

create table if not exists users (
  id            bigserial primary key,
  username      text        not null,
  email         text        not null,
  password_hash text        not null,
  role          text        not null default 'user'   check (role in ('user','admin')),
  status        text        not null default 'active' check (status in ('active','blocked')),
  balance       numeric(12,2) not null default 0      check (balance >= 0),
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);
create unique index if not exists users_username_key on users (lower(username));
create unique index if not exists users_email_key    on users (lower(email));

create table if not exists sessions (
  token_hash text        primary key,
  user_id    bigint      not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text
);
create index if not exists sessions_user_idx on sessions (user_id);

create table if not exists services (
  id         integer      primary key,
  name       text         not null,
  platform   text         not null,
  category   text         not null,
  min        integer      not null check (min > 0),
  max        integer      not null check (max >= min),
  time       text         not null default '',
  price      numeric(10,2) not null check (price >= 0),
  refill     boolean      not null default false,
  cancel     boolean      not null default false,
  badge      text,
  active     boolean      not null default true,
  sort       integer      not null default 0,
  created_at timestamptz  not null default now(),
  updated_at timestamptz  not null default now()
);
create index if not exists services_active_idx on services (active, sort, id);

create table if not exists password_resets (
  id         bigserial   primary key,
  user_id    bigint      not null references users(id) on delete cascade,
  token_hash text        not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index if not exists password_resets_user_idx on password_resets (user_id);

create table if not exists wallet_tx (
  id         bigserial     primary key,
  user_id    bigint        not null references users(id) on delete cascade,
  amount     numeric(12,2) not null,
  kind       text          not null check (kind in ('admin_credit','admin_debit','order','refund')),
  note       text,
  admin_id   bigint        references users(id) on delete set null,
  created_at timestamptz   not null default now()
);
create index if not exists wallet_tx_user_idx on wallet_tx (user_id, created_at desc);

commit;

-- Phase 2: orders
create table if not exists orders (
  id            bigserial     primary key,
  user_id       bigint        not null references users(id) on delete cascade,
  service_id    integer       not null references services(id),
  link          text          not null,
  quantity      integer       not null check (quantity > 0),
  charge        numeric(12,2) not null check (charge >= 0),
  status        text          not null default 'pending' check (status in ('pending','processing','completed','canceled')),
  progress_note text,
  created_at    timestamptz   not null default now(),
  updated_at    timestamptz   not null default now()
);
create index if not exists orders_user_idx on orders (user_id, created_at desc);

-- Catalog programs (sections) + service description
create table if not exists programs (
  id          serial      primary key,
  name        text        not null unique,
  description text,
  sort        integer     not null default 0,
  active      boolean     not null default true,
  created_at  timestamptz not null default now()
);
alter table services add column if not exists program_id integer references programs(id) on delete set null;
alter table services add column if not exists description text;

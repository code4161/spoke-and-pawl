export const SCHEMA = `
create table if not exists parts (
  sku text primary key, name text not null, price_cents integer not null check (price_cents > 0),
  stock integer not null check (stock >= 0), rules jsonb not null
);
create table if not exists orders (
  id uuid primary key default gen_random_uuid(), customer_id text not null, request_key text not null,
  sku text not null references parts(sku), quantity integer not null check (quantity between 1 and 10),
  total_cents integer not null check (total_cents > 0),
  status text not null default 'placed' check (status in ('placed', 'refunded')),
  created_at timestamptz not null default now(), unique (customer_id, request_key)
);
create table if not exists attempts (
  id bigint generated always as identity primary key, customer_id text not null, action text not null,
  reason text not null, created_at timestamptz not null default now()
);
create table if not exists spent_tokens (id text primary key, expires_at timestamptz not null);
create table if not exists refund_requests (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references orders(id),
  customer_id text not null, reason text not null, expires_at timestamptz not null,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'refused', 'withdrawn')),
  decided_by text, decided_at timestamptz
);
create unique index if not exists one_open_refund on refund_requests (order_id) where status in ('waiting', 'approved');
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(), customer_id text not null, slot timestamptz not null,
  bench integer not null check (bench between 1 and 2), note text not null,
  status text not null default 'booked' check (status in ('booked', 'cancelled'))
);
create unique index if not exists one_booking_per_bench on bookings (slot, bench) where status = 'booked';
create unique index if not exists one_booking_per_customer_slot on bookings (customer_id, slot) where status = 'booked';
create table if not exists rate_windows (
  bucket text not null, window_start bigint not null, count integer not null, primary key (bucket, window_start)
);
create table if not exists visitors (
  id text primary key, arm text not null check (arm in ('assistant', 'control')),
  first_seen timestamptz not null default now()
);
alter table visitors add column if not exists previewed boolean not null default false;
create table if not exists events (
  visitor_id text not null references visitors(id), kind text not null, ref text not null default '',
  created_at timestamptz not null default now(), primary key (visitor_id, kind, ref)
);
create table if not exists passkeys (
  id text primary key, customer_id text not null, public_key bytea not null, counter bigint not null
);
create table if not exists challenges (
  challenge text primary key, customer_id text not null, purpose text not null, expires_at timestamptz not null
);
`;

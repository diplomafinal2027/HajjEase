-- HajjEase core schema (PostgreSQL 14+, works on Supabase)
-- Money is stored as integer minor units (e.g. cents) together with a currency code.

create sequence if not exists booking_ref_seq start 1;
create sequence if not exists receipt_no_seq start 1;

-- ───────────── Identity ─────────────
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  role text not null default 'pilgrim' check (role in ('pilgrim','admin','staff')),
  status text not null default 'active' check (status in ('active','disabled')),
  email_verified_at timestamptz,
  failed_logins integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index users_email_lower_idx on users (lower(email));

create table profiles (
  user_id uuid primary key references users(id) on delete cascade,
  full_name text not null,
  phone text,
  address text,
  country text,
  preferred_language text not null default 'English',
  emergency_contact_name text,
  emergency_contact_phone text,
  emergency_contact_relation text,
  updated_at timestamptz not null default now()
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions (user_id);

create table auth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null check (type in ('verify_email','reset_password')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table rate_limits (
  key text primary key,
  count integer not null default 0,
  window_start timestamptz not null default now()
);

-- ───────────── Catalogue ─────────────
create table packages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tier text not null check (tier in ('Economy','Standard','Premium','VIP')),
  tagline text not null default '',
  description text not null default '',
  price_minor integer not null check (price_minor >= 0),
  currency text not null default 'USD',
  nights integer not null check (nights > 0),
  hotel_category text not null default '4-star',
  hotel_summary text not null default '',
  image_url text not null default '/hajj-ease-kaaba.jpg',
  inclusions text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table departures (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references packages(id) on delete cascade,
  season text not null,
  departure_date date not null,
  return_date date not null,
  departure_city text not null default 'Delhi',
  capacity integer not null check (capacity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (return_date > departure_date)
);
create index departures_package_idx on departures (package_id);

-- ───────────── Operations ─────────────
create table hotels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null check (city in ('Makkah','Madinah','Jeddah','Mina')),
  stars integer not null default 4 check (stars between 1 and 5),
  distance_m integer,
  address text,
  rooms_total integer not null default 0,
  created_at timestamptz not null default now()
);

create table travel_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  departure_id uuid references departures(id) on delete set null,
  capacity integer not null default 40,
  notes text,
  created_at timestamptz not null default now()
);

create table staff_assignments (
  id uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references users(id) on delete cascade,
  group_id uuid not null references travel_groups(id) on delete cascade,
  role text not null default 'leader' check (role in ('leader','assistant')),
  created_at timestamptz not null default now(),
  unique (staff_user_id, group_id)
);

-- ───────────── Bookings ─────────────
create table bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references users(id) on delete restrict,
  departure_id uuid not null references departures(id) on delete restrict,
  group_id uuid references travel_groups(id) on delete set null,
  pilgrim_count integer not null check (pilgrim_count between 1 and 10),
  room_sharing text not null default 'double' check (room_sharing in ('double','triple','quad')),
  total_minor integer not null check (total_minor >= 0),
  currency text not null default 'USD',
  status text not null default 'pending_review'
    check (status in ('pending_review','needs_correction','approved','confirmed','rejected','cancelled')),
  admin_note text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_user_idx on bookings (user_id);
create index bookings_departure_idx on bookings (departure_id);
create index bookings_group_idx on bookings (group_id);

create table booking_members (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  full_name text not null,
  relation text not null default 'self',
  gender text check (gender in ('male','female')),
  date_of_birth date,
  nationality text,
  passport_number text,
  phone text,
  is_lead boolean not null default false,
  created_at timestamptz not null default now()
);
create index booking_members_booking_idx on booking_members (booking_id);

create table documents (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  member_id uuid references booking_members(id) on delete set null,
  user_id uuid not null references users(id) on delete cascade,
  type text not null check (type in ('passport','photo','vaccination','visa','id_card','other')),
  original_name text not null,
  mime_type text not null,
  size_bytes integer not null,
  storage_path text not null,
  status text not null default 'pending' check (status in ('pending','approved','needs_correction')),
  review_note text,
  reviewer_id uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index documents_booking_idx on documents (booking_id);

-- ───────────── Money ─────────────
create table installments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  seq integer not null,
  label text not null,
  due_date date not null,
  amount_minor integer not null check (amount_minor > 0),
  paid_minor integer not null default 0 check (paid_minor >= 0),
  status text not null default 'pending' check (status in ('pending','paid')),
  created_at timestamptz not null default now(),
  unique (booking_id, seq)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete restrict,
  installment_id uuid references installments(id) on delete set null,
  user_id uuid not null references users(id) on delete restrict,
  amount_minor integer not null check (amount_minor > 0),
  currency text not null default 'USD',
  method text,
  gateway text not null check (gateway in ('razorpay','mock','manual')),
  status text not null default 'created' check (status in ('created','succeeded','failed','refunded')),
  gateway_order_id text unique,
  gateway_payment_id text unique,
  receipt_no text unique,
  failure_reason text,
  note text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_booking_idx on payments (booking_id);

-- gateway webhook idempotency: one row per delivered event id
create table payment_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  type text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);

create table refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id) on delete restrict,
  booking_id uuid not null references bookings(id) on delete restrict,
  amount_minor integer not null check (amount_minor > 0),
  reason text,
  status text not null default 'requested' check (status in ('requested','processed','rejected')),
  gateway_refund_id text,
  requested_by uuid references users(id) on delete set null,
  processed_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

-- ───────────── Logistics ─────────────
create table room_allocations (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  room_no text not null,
  check_in date,
  check_out date,
  created_at timestamptz not null default now()
);

create table transports (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references travel_groups(id) on delete set null,
  kind text not null default 'bus' check (kind in ('bus','flight','train','van')),
  provider text not null,
  route text not null,
  departs_at timestamptz,
  capacity integer,
  notes text,
  created_at timestamptz not null default now()
);

create table itinerary_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references travel_groups(id) on delete cascade,
  departure_id uuid references departures(id) on delete cascade,
  day_date date not null,
  start_time time,
  title text not null,
  location text,
  notes text,
  created_at timestamptz not null default now(),
  check (group_id is not null or departure_id is not null)
);

create table attendance (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references travel_groups(id) on delete cascade,
  member_id uuid not null references booking_members(id) on delete cascade,
  day date not null default current_date,
  status text not null check (status in ('present','absent')),
  marked_by uuid references users(id) on delete set null,
  marked_at timestamptz not null default now(),
  unique (group_id, member_id, day)
);

create table incidents (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references travel_groups(id) on delete set null,
  member_ref text,
  category text not null,
  details text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  reported_by uuid not null references users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table announcements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references travel_groups(id) on delete cascade, -- null = everyone
  title text not null,
  body text not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ───────────── Communication & governance ─────────────
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null default 'info',
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  topic text not null,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  reply text,
  replied_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references users(id) on delete set null,
  actor_role text,
  action text not null,
  entity text,
  entity_id text,
  meta jsonb not null default '{}'::jsonb,
  ip text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs (created_at desc);

create table email_outbox (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  subject text not null,
  body text not null,
  status text not null check (status in ('sent','logged','failed')),
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);

create table settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

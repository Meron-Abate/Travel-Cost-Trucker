-- Planned schema for optional cloud sync (not used by the app yet).
-- Mirrors the IndexedDB records in src/types/index.ts. Amounts use numeric to avoid float drift.

create table trips (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  destination text not null default '',
  start_date date not null,
  end_date date not null,
  budget numeric(14, 2) not null check (budget >= 0),
  currency char(3) not null,              -- budget (home) currency
  local_currency char(3) not null,        -- currency spent at the destination
  status text not null default 'auto' check (status in ('auto', 'upcoming', 'active', 'completed')),
  is_sample boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create table expenses (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  trip_id uuid not null references trips (id) on delete cascade,
  description text not null,
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null,
  category text not null,
  date_time timestamp not null,          -- local wall-clock time of the purchase
  payment_method text not null,
  rate numeric(20, 10) not null check (rate > 0),
  rate_source text not null check (rate_source in ('online', 'custom', 'same')),
  rate_as_of timestamptz,
  converted_amount numeric(14, 2) not null,
  converted_currency char(3) not null,
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create table custom_rates (
  user_id uuid not null references auth.users (id) on delete cascade,
  from_currency char(3) not null,
  to_currency char(3) not null,
  rate numeric(20, 10) not null check (rate > 0),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, from_currency, to_currency)
);

alter table trips enable row level security;
alter table expenses enable row level security;
alter table custom_rates enable row level security;

create policy "own trips" on trips for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own expenses" on expenses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own custom rates" on custom_rates for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

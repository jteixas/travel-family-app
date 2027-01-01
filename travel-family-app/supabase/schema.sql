create table if not exists public.trips (
  id uuid primary key,
  name text not null,
  destination_summary text not null default '',
  start_date date not null,
  end_date date not null,
  participants text not null default '',
  currency text not null default 'EUR',
  target_budget numeric(14, 2) not null default 0,
  notes text not null default '',
  status text not null check (status in ('planned', 'in_progress', 'completed', 'cancelled')),
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create table if not exists public.itinerary_items (
  id uuid primary key,
  trip_id uuid not null references public.trips(id),
  start_date date not null,
  end_date date,
  start_time time,
  end_time time,
  type text not null check (type in (
    'flight', 'transport', 'accommodation', 'activity', 'meal', 'free_day', 'other'
  )),
  title text not null,
  location text not null default '',
  origin text not null default '',
  destination text not null default '',
  provider text not null default '',
  booking_reference text not null default '',
  state text not null check (state in ('idea', 'pending', 'booked', 'completed', 'cancelled')),
  required boolean not null default true,
  duration_minutes integer,
  reminder_date date,
  notes text not null default '',
  sort_order integer not null default 0,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create table if not exists public.financial_records (
  id uuid primary key,
  trip_id uuid not null references public.trips(id),
  itinerary_item_id uuid references public.itinerary_items(id),
  description text not null,
  category text not null check (category in (
    'flights', 'transport', 'accommodation', 'food', 'activities', 'insurance', 'shopping', 'other'
  )),
  amount numeric(14, 2) not null,
  currency text not null default 'EUR',
  record_type text not null check (record_type in ('estimated', 'actual')),
  payment_status text not null check (payment_status in ('unpaid', 'paid')),
  occurred_at date not null,
  paid_by text not null default '',
  notes text not null default '',
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create table if not exists public.planning_tasks (
  id uuid primary key,
  trip_id uuid not null references public.trips(id),
  itinerary_item_id uuid references public.itinerary_items(id),
  title text not null,
  due_date date,
  category text not null default '',
  priority text not null check (priority in ('low', 'medium', 'high')),
  state text not null check (state in ('todo', 'done', 'not_applicable')),
  notes text not null default '',
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create index if not exists trips_updated_at_idx on public.trips(updated_at);
create index if not exists itinerary_items_trip_id_idx on public.itinerary_items(trip_id);
create index if not exists itinerary_items_updated_at_idx on public.itinerary_items(updated_at);
create index if not exists financial_records_trip_id_idx on public.financial_records(trip_id);
create index if not exists financial_records_updated_at_idx on public.financial_records(updated_at);
create index if not exists planning_tasks_trip_id_idx on public.planning_tasks(trip_id);
create index if not exists planning_tasks_updated_at_idx on public.planning_tasks(updated_at);

create or replace function public.keep_latest_sync_record()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists trips_keep_latest on public.trips;
create trigger trips_keep_latest before update on public.trips
  for each row execute function public.keep_latest_sync_record();
drop trigger if exists itinerary_items_keep_latest on public.itinerary_items;
create trigger itinerary_items_keep_latest before update on public.itinerary_items
  for each row execute function public.keep_latest_sync_record();
drop trigger if exists financial_records_keep_latest on public.financial_records;
create trigger financial_records_keep_latest before update on public.financial_records
  for each row execute function public.keep_latest_sync_record();
drop trigger if exists planning_tasks_keep_latest on public.planning_tasks;
create trigger planning_tasks_keep_latest before update on public.planning_tasks
  for each row execute function public.keep_latest_sync_record();

alter table public.trips enable row level security;
alter table public.itinerary_items enable row level security;
alter table public.financial_records enable row level security;
alter table public.planning_tasks enable row level security;

drop policy if exists "Public travel sync" on public.trips;
create policy "Public travel sync" on public.trips
  for all to anon using (true) with check (true);
drop policy if exists "Public itinerary sync" on public.itinerary_items;
create policy "Public itinerary sync" on public.itinerary_items
  for all to anon using (true) with check (true);
drop policy if exists "Public finance sync" on public.financial_records;
create policy "Public finance sync" on public.financial_records
  for all to anon using (true) with check (true);
drop policy if exists "Public task sync" on public.planning_tasks;
create policy "Public task sync" on public.planning_tasks
  for all to anon using (true) with check (true);

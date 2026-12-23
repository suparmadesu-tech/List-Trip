create table trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name varchar(150) not null check (btrim(name) <> ''),
  destination varchar(200), departure_date date, return_date date, description text,
  status varchar(20) not null default 'draft' check (status in ('draft','preparation','completed','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (return_date >= departure_date)
);
create table categories (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  name varchar(150) not null check (btrim(name) <> ''),
  position integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories(id) on delete cascade,
  name varchar(150) not null check (btrim(name) <> ''),
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit varchar(50), is_prepared boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default now()
);
create index on trips(user_id);
create index on categories(trip_id);
create index on items(category_id);

create function touch() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger t1 before update on trips for each row execute function touch();
create trigger t2 before update on categories for each row execute function touch();
create trigger t3 before update on items for each row execute function touch();

create function same_trip() returns trigger language plpgsql as $$
begin
  if (select trip_id from categories where id = old.category_id) is distinct from (select trip_id from categories where id = new.category_id)
  then raise exception 'Barang hanya bisa dipindah dalam perjalanan yang sama'; end if;
  return new;
end $$;
create trigger items_same_trip before update of category_id on items for each row execute function same_trip();

alter table trips enable row level security;
alter table categories enable row level security;
alter table items enable row level security;
create policy own on trips for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on categories for all to authenticated
  using (exists (select 1 from trips t where t.id = trip_id and t.user_id = auth.uid()))
  with check (exists (select 1 from trips t where t.id = trip_id and t.user_id = auth.uid()));
create policy own on items for all to authenticated
  using (exists (select 1 from categories c join trips t on t.id = c.trip_id where c.id = category_id and t.user_id = auth.uid()))
  with check (exists (select 1 from categories c join trips t on t.id = c.trip_id where c.id = category_id and t.user_id = auth.uid()));
grant select, insert, update, delete on trips, categories, items to authenticated;

create function delete_category(cat uuid, target uuid) returns void language plpgsql security invoker as $$
begin
  if target = cat then raise exception 'Kategori tujuan tidak valid'; end if;
  if target is not null then update items set category_id = target where category_id = cat; end if;
  delete from categories where id = cat;
end $$;

create function swap_categories(a uuid, b uuid) returns void language sql security invoker as $$
  update categories c set position = o.position from categories o
  where (c.id = a and o.id = b) or (c.id = b and o.id = a);
$$;

create function duplicate_trip(source uuid) returns uuid language plpgsql security invoker as $$
declare new_trip uuid; new_cat uuid; c record;
begin
  insert into trips (name, destination, description)
    select left(name, 140) || ' (salinan)', destination, description from trips where id = source returning id into new_trip;
  if new_trip is null then raise exception 'Perjalanan tidak ditemukan'; end if;
  for c in select * from categories where trip_id = source loop
    insert into categories (trip_id, name, position) values (new_trip, c.name, c.position) returning id into new_cat;
    insert into items (category_id, name, quantity, unit, position, created_at)
      select new_cat, name, quantity, unit, position, created_at from items where category_id = c.id;
  end loop;
  return new_trip;
end $$;
